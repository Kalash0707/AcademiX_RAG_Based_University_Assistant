import logging
import asyncio
import json
import time
import re
from collections import Counter

from app.core.gemini_client import gemini_client
from app.core.groq_client import groq_client
from app.core.config import settings

logger = logging.getLogger(__name__)

# Fallback extractive methods (used if Gemini fails)
def _extractive_summary(text: str, num_sentences: int = 8) -> str:
    sentences = re.split(r'(?<=[.!?])\s+', text.strip())
    if len(sentences) <= num_sentences:
        return text.strip()
    words = re.findall(r'\w+', text.lower())
    freq = Counter(words)
    stopwords = {'the', 'a', 'an', 'is', 'are', 'was', 'were', 'in', 'on', 'at',
                 'to', 'for', 'of', 'and', 'or', 'but', 'with', 'that', 'this',
                 'it', 'be', 'as', 'by', 'from', 'have', 'has', 'had', 'not', 'do'}
    for sw in stopwords:
        freq.pop(sw, None)
    scored = []
    for i, sent in enumerate(sentences):
        words_in = re.findall(r'\w+', sent.lower())
        score = sum(freq.get(w, 0) for w in words_in) / (len(words_in) + 1)
        if i < 5:
            score *= 1.3
        scored.append((score, i, sent))
    scored.sort(reverse=True)
    top = sorted(scored[:num_sentences], key=lambda x: x[1])
    return ' '.join(s[2] for s in top)


def _calculate_reading_time(full_text: str) -> int:
    word_count = len(full_text.split())
    return max(1, round(word_count / 200))


def _calculate_complexity(text: str) -> str:
    sentences = re.split(r'(?<=[.!?])\s+', text.strip())
    avg_sent_len = len(text.split()) / len(sentences) if sentences else 0
    if avg_sent_len > 25:
        return "High"
    elif avg_sent_len > 15:
        return "Medium"
    else:
        return "Low"


ANALYSIS_LANGUAGE_DIRECTIVES: dict[str, str] = {
    "Spanish": "Write ALL JSON string values in natural academic Spanish (Español), while keeping all JSON property keys strictly in English.",
    "French": "Write ALL JSON string values in natural academic French (Français), while keeping all JSON property keys strictly in English.",
    "German": "Write ALL JSON string values in natural academic German (Deutsch), while keeping all JSON property keys strictly in English.",
    "Hindi": "Write ALL JSON string values in natural, accurate academic Hindi (हिंदी / Devanagari script), while keeping all JSON property keys strictly in English.",
}


def _build_analysis_prompt(text: str, title: str = "Research Paper", language: str = "English (US)") -> str:
    lang_note = ANALYSIS_LANGUAGE_DIRECTIVES.get(language, "")
    lang_line = f"\n- CRITICAL LANGUAGE REQUIREMENT: {lang_note}" if lang_note else ""
    return f"""You are an expert academic research analyst. Analyze the following research paper and produce a structured JSON output.

Paper Title: {title}

Instructions:
- Read the document carefully and extract the following fields.
- Return ONLY valid JSON. No markdown, no explanations outside the JSON.
- Use concise academic language.{lang_line}
- If a section is not found, use "Not explicitly stated in the document."

Document Content (first ~60k characters):
{text[:60000]}

Required JSON structure:
{{
  "summary": "A comprehensive 4-6 sentence summary of the paper's purpose, methods, and key findings.",
  "keyInsights": [
    "Insight 1: A specific contribution or finding.",
    "Insight 2: Another key contribution or finding.",
    "Insight 3: ... up to 6 insights"
  ],
  "methodology": "Detailed description of the methods, dataset, experimental setup, and approach used.",
  "results": "Summary of the main quantitative and qualitative results, metrics, and outcomes.",
  "limitations": "Description of limitations, threats to validity, or constraints acknowledged by the authors.",
  "futureWork": "Suggested future research directions, open questions, or improvements mentioned.",
  "keyThemesCount": <integer: number of distinct research themes>,
  "confidenceScore": <float 0.0-1.0: how confident you are in this analysis based on text clarity>
}}
"""


async def _analyze_with_groq(text: str, title: str = "Research Paper", language: str = "English (US)") -> dict:
    """Analyze document using Groq with automatic model resolution."""
    try:
        prompt = _build_analysis_prompt(text, title, language=language)
        raw = await groq_client.chat_completion_async(
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
            max_tokens=2048,
            response_format={"type": "json_object"} if "llama-3" in groq_client.active_model.lower() else None,
        )
        # Try to find JSON block if not forced
        json_match = re.search(r'\{.*\}', raw, re.DOTALL)
        if json_match:
            return json.loads(json_match.group(0))
        return {}
    except Exception as e:
        logger.error(f"Groq analysis failed: {e}")
        return {}


def _parse_gemini_response(response: str) -> dict:
    """Extract and parse JSON from Gemini response string."""
    try:
        raw = response.strip() if response else ""
        json_match = re.search(r'\{.*\}', raw, re.DOTALL)
        if json_match:
            return json.loads(json_match.group(0))
    except Exception as e:
        logger.error(f"Failed to parse Gemini JSON: {e}")
    return {}


def _format_analysis_result(parsed: dict, document_id: str, depth: str, full_text: str, reading_time: int, complexity: str, word_count: int, start_time: float, model_version: str) -> dict:
    """Format the parsed analysis result into the final schema."""
    result = {
        "summary": parsed.get("summary", ""),
        "keyInsights": parsed.get("keyInsights", []),
        "methodology": parsed.get("methodology", ""),
        "results": parsed.get("results", ""),
        "limitations": parsed.get("limitations", ""),
        "futureWork": parsed.get("futureWork", ""),
        "complexity": complexity,
        "readingTime": reading_time,
        "keyThemesCount": parsed.get("keyThemesCount", len(parsed.get("keyInsights", []))),
        "confidenceScore": parsed.get("confidenceScore", 0.85),
    }

    processing_time = int((time.time() - start_time) * 1000)
    result["documentId"] = document_id
    result["processingTime"] = processing_time
    result["modelVersion"] = model_version
    result["depth"] = depth
    result["wordCount"] = word_count

    logger.info(f"[AnalyzePipeline] {model_version} analysis complete doc={document_id} time={processing_time}ms")
    return result


async def analyze_document_pipeline(
    document_id: str,
    full_text: str,
    depth: str = "full",
    title: str = "Research Paper",
    language: str = "English (US)",
) -> dict:
    """
    AI-powered document analysis pipeline using Google Gemini.
    Falls back to extractive methods if Gemini is unavailable.
    """
    start = time.time()

    word_count = len(full_text.split())
    reading_time = _calculate_reading_time(full_text)
    complexity = _calculate_complexity(full_text)

    # Step 1: AI-powered analysis (Gemini or Groq based on settings)
    provider = settings.LLM_PROVIDER.lower()

    if depth != "limited":
        # Order of execution based on provider preference
        if provider == "groq":
            # Groq first
            try:
                parsed = await _analyze_with_groq(full_text, title, language=language)
                if parsed:
                    return _format_analysis_result(parsed, document_id, depth, full_text, reading_time, complexity, word_count, start, f"groq-{settings.GROQ_CHAT_MODEL}")
            except Exception as e:
                logger.warning(f"Groq analysis failed for {document_id}, trying Gemini fallback: {e}")
            
            # Gemini fallback
            if gemini_client.analysis_client:
                try:
                    prompt = _build_analysis_prompt(full_text, title, language=language)
                    response = await asyncio.to_thread(
                        gemini_client.generate_content,
                        model=gemini_client.chat_model_name,
                        prompt=prompt
                    )
                    parsed = _parse_gemini_response(response)
                    if parsed:
                        return _format_analysis_result(parsed, document_id, depth, full_text, reading_time, complexity, word_count, start, settings.gemini_analysis_model)
                except Exception as e:
                    logger.warning(f"Gemini fallback failed for {document_id}: {e}")
        else:
            # Gemini first (default)
            if gemini_client.analysis_client:
                try:
                    prompt = _build_analysis_prompt(full_text, title, language=language)
                    response = await asyncio.to_thread(
                        gemini_client.generate_content,
                        model=gemini_client.chat_model_name,
                        prompt=prompt
                    )
                    parsed = _parse_gemini_response(response)
                    if parsed:
                        return _format_analysis_result(parsed, document_id, depth, full_text, reading_time, complexity, word_count, start, settings.gemini_analysis_model)
                except Exception as e:
                    logger.warning(f"Gemini analysis failed for {document_id}, trying Groq fallback: {e}")
            
            # Groq fallback
            try:
                parsed = await _analyze_with_groq(full_text, title, language=language)
                if parsed:
                    return _format_analysis_result(parsed, document_id, depth, full_text, reading_time, complexity, word_count, start, f"groq-{settings.GROQ_CHAT_MODEL}")
            except Exception as e:
                logger.warning(f"Groq fallback failed for {document_id}: {e}")

    # Fallback / limited depth: extractive analysis
    num_sentences = 4 if depth == "limited" else 10
    summary = _extractive_summary(full_text, num_sentences=num_sentences)

    if depth == "limited":
        result = {
            "summary": summary + " [Analysis truncated — upload more text for full AI analysis]",
            "keyInsights": [],
            "methodology": "Premium Access Required",
            "results": "Premium Access Required",
            "limitations": "Premium Access Required",
            "futureWork": "Premium Access Required",
            "complexity": complexity,
            "readingTime": reading_time,
            "keyThemesCount": 0,
            "confidenceScore": 0.65,
        }
    else:
        result = {
            "summary": summary,
            "keyInsights": [],
            "methodology": "Methodology section not automatically detected.",
            "results": "Results section not automatically detected.",
            "limitations": "Limitations section not automatically detected.",
            "futureWork": "Future work section not automatically detected.",
            "complexity": complexity,
            "readingTime": reading_time,
            "keyThemesCount": 0,
            "confidenceScore": 0.75,
        }

    processing_time = int((time.time() - start) * 1000)
    result["documentId"] = document_id
    result["processingTime"] = processing_time
    result["modelVersion"] = "fallback-extractive-v2"
    result["depth"] = depth
    result["wordCount"] = word_count

    logger.info(f"[AnalyzePipeline] extractive fallback doc={document_id} depth={depth} time={processing_time}ms")
    return result

