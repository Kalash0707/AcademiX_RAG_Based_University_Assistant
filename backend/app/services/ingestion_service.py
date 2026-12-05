"""
Document ingestion service - handles PDF, URL, and text input
"""
import asyncio
import logging
from typing import Tuple
from urllib.parse import urlparse
import pypdf
import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

MAX_URL_CONTENT_BYTES = 25 * 1024 * 1024  # 25 MB safety limit


def _parse_html_content(raw_html: bytes) -> str:
    """CPU-bound HTML parsing helper (run in worker thread to avoid blocking event loop)."""
    soup = BeautifulSoup(raw_html, 'html.parser')

    # Remove scripts, styles, navigation, footer, and ads
    for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "svg", "iframe", "aside"]):
        tag.decompose()

    # Prefer main / article content if available
    main_container = soup.find('main') or soup.find('article') or soup.find('body') or soup
    raw_text = main_container.get_text()

    # Clean up whitespace and excessive line breaks
    lines = (line.strip() for line in raw_text.splitlines())
    chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
    return '\n'.join(chunk for chunk in chunks if chunk)


class DocumentIngestionService:
    """Service for ingesting documents from various sources"""
    
    @staticmethod
    def extract_text_from_pdf(file_path: str) -> str:
        """
        Extract text from PDF file path.
        """
        try:
            text = []
            with open(file_path, 'rb') as file:
                pdf_reader = pypdf.PdfReader(file)
                for page in pdf_reader.pages:
                    extracted = page.extract_text()
                    if extracted:
                        text.append(extracted)
            
            extracted_text = "\n".join(text)
            logger.info(f"Extracted {len(extracted_text)} characters from PDF: {file_path}")
            return extracted_text
        except Exception as e:
            logger.error(f"Error extracting PDF text: {str(e)}")
            raise ValueError(f"Failed to read PDF file: {str(e)}")
    
    @staticmethod
    async def extract_text_from_url(url: str) -> str:
        """
        Extract text from URL, handling standard web pages and direct PDF downloads.
        Includes robust browser headers, redirect handling, and clear error reporting.
        """
        # 1. URL Scheme Validation
        parsed = urlparse(url.strip())
        if not parsed.scheme or parsed.scheme.lower() not in ("http", "https"):
            raise ValueError("Invalid URL format. The URL must start with http:// or https://")
        if not parsed.netloc:
            raise ValueError("Invalid URL: missing domain host name.")

        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf;q=0.8,*/*;q=0.7",
            "Accept-Language": "en-US,en;q=0.9",
        }

        try:
            async with httpx.AsyncClient(timeout=35.0, follow_redirects=True, headers=headers) as client:
                response = await client.get(url)
                response.raise_for_status()

            if len(response.content) > MAX_URL_CONTENT_BYTES:
                raise ValueError("The linked resource exceeds the 25 MB size limit.")

            content_type = response.headers.get("content-type", "").lower()
            
            # If URL points directly to a PDF
            if "application/pdf" in content_type or url.lower().endswith(".pdf") or response.content[:4] == b"%PDF":
                logger.info(f"URL points to a PDF ({len(response.content)} bytes). Extracting via PDF pipeline...")
                from app.pipelines.ml_process import extract_text_from_pdf
                pdf_text, _ = await extract_text_from_pdf(response.content, filename=url.split("/")[-1] or "document.pdf")
                if not pdf_text.strip():
                    raise ValueError("The linked PDF document appears to be empty or unscannable.")
                return pdf_text

            # Parse HTML content off the main event loop
            text = await asyncio.to_thread(_parse_html_content, response.content)
            
            if not text or len(text.strip()) < 50:
                raise ValueError("The webpage contains insufficient extractable text (it may require JavaScript, login, or be protected).")
            
            logger.info(f"Extracted {len(text)} characters from URL: {url}")
            return text

        except httpx.HTTPStatusError as e:
            status_code = e.response.status_code
            if status_code == 403:
                raise ValueError(f"Access forbidden (HTTP 403). The website at {parsed.netloc} blocks automated scrapers or requires authentication.")
            elif status_code == 404:
                raise ValueError(f"Page not found (HTTP 404). Please verify the URL: {url}")
            else:
                raise ValueError(f"Webpage request failed with HTTP status {status_code} ({e.response.reason_phrase}).")
        except httpx.ConnectTimeout:
            raise ValueError("Connection timed out while trying to reach the webpage. The host server took too long to respond.")
        except httpx.ReadTimeout:
            raise ValueError("Read timeout while downloading webpage content. The host server response was interrupted.")
        except httpx.ConnectError:
            raise ValueError(f"Could not connect to {parsed.netloc}. Please check your internet connection and the website address.")
        except httpx.RequestError as e:
            raise ValueError(f"Network error while fetching URL: {str(e)}")
        except Exception as e:
            logger.error(f"Error extracting URL text: {str(e)}")
            raise
    
    @staticmethod
    def validate_text(text: str) -> Tuple[bool, str]:
        """
        Validate extracted text
        """
        if not text or not text.strip():
            return False, "Text is empty"
        
        if len(text.strip()) < 30:
            return False, "Text is too short (minimum 30 characters required)"
        
        return True, ""


document_ingestion_service = DocumentIngestionService()
