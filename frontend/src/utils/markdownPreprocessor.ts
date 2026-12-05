/**
 * Safe, streaming-aware Markdown preprocessor for AcademiX AI responses.
 *
 * - Never executes HTML or uses dangerouslySetInnerHTML.
 * - Preserves everything inside fenced code blocks (```...```) and inline code (`...`).
 * - Converts <br>, <br/>, <br /> outside code into real Markdown line breaks (or a
 *   table-safe line-break sentinel \u2028 inside GFM table rows so tables never break).
 * - Converts simple inline formatting tags (<b>, <strong>, <i>, <em>, <hr>) outside code.
 * - Normalizes CJK/fullwidth citation brackets like 【Source 1】 into [Source 1].
 * - Ensures GFM tables preceded immediately by text have a blank line so remark-gfm parses them.
 * - Safely closes unclosed fenced code blocks during live SSE streaming to prevent flicker.
 */

export const TABLE_LINE_BREAK_SENTINEL = '\u2028';

const HTML_ENTITY_MAP: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&mdash;': '—',
  '&ndash;': '–',
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&rdquo;': '”',
  '&ldquo;': '“',
  '&hellip;': '…',
};

function decodeSafeEntities(text: string): string {
  return text.replace(
    /&(?:nbsp|amp|quot|#39|apos|mdash|ndash|rsquo|lsquo|rdquo|ldquo|hellip);/gi,
    (match) => HTML_ENTITY_MAP[match.toLowerCase()] ?? match
  );
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed);
}

function isLikelyTableRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes('|')) return false;
  const pipeCount = (trimmed.match(/\|/g) || []).length;
  return pipeCount >= 2 || (trimmed.startsWith('|') && trimmed.endsWith('|'));
}

/**
 * Transform a non-code text segment (still protecting inline `code` spans).
 */
function transformProseSegment(segment: string): string {
  // Split around inline code spans (`...`) so HTML tags inside inline code stay untouched
  const inlineParts = segment.split(/(`[^`\n]+`)/g);
  const transformed = inlineParts
    .map((part, idx) => {
      // Odd indices are inline `code` spans — preserve verbatim
      if (idx % 2 === 1) return part;

      let s = decodeSafeEntities(part);

      // Normalize fullwidth citation brackets emitted by some models in Hindi/multilingual replies
      s = s.replace(/【\s*((?:Source|Doc)\s*\d+[^】]*)\s*】/gi, '[$1]');

      // Convert basic inline HTML formatting tags safely to Markdown equivalents
      s = s.replace(/<(?:b|strong)\b[^>]*>([\s\S]*?)<\/(?:b|strong)>/gi, '**$1**');
      s = s.replace(/<(?:i|em)\b[^>]*>([\s\S]*?)<\/(?:i|em)>/gi, '*$1*');
      s = s.replace(/<u\b[^>]*>([\s\S]*?)<\/u>/gi, '$1');
      s = s.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');
      s = s.replace(/<\/?p\b[^>]*>/gi, '\n\n');

      return s;
    })
    .join('');

  // Process line-by-line to handle <br> differently inside vs outside GFM tables
  // and ensure a blank line before GFM tables so remark-gfm always recognizes them.
  const lines = transformed.split('\n');
  const outLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
    const inTable =
      isTableSeparatorLine(line) ||
      isTableSeparatorLine(nextLine) ||
      (isLikelyTableRow(line) &&
        (isLikelyTableRow(nextLine) ||
          (outLines.length > 0 && isLikelyTableRow(outLines[outLines.length - 1]))));

    if (inTable) {
      // Ensure a blank line precedes the header row of a table
      if (
        isTableSeparatorLine(nextLine) &&
        outLines.length > 0 &&
        outLines[outLines.length - 1].trim() !== '' &&
        !isLikelyTableRow(outLines[outLines.length - 1])
      ) {
        outLines.push('');
      }
      // Replace <br> inside table cells with table-safe sentinel (rendered as <br /> in JSX),
      // while preserving any inline `code` spans verbatim.
      const tableParts = line.split(/(`[^`]+`)/g);
      line = tableParts
        .map((tp, tpIdx) => {
          if (tpIdx % 2 === 1) return tp;
          return tp.replace(/<br\s*\/?>/gi, TABLE_LINE_BREAK_SENTINEL);
        })
        .join('');
      outLines.push(line);
    } else {
      // Outside tables, convert <br> tags to Markdown hard line breaks ("  \n")
      // Protect inline code spans on this line before replacing <br>
      const lineParts = line.split(/(`[^`]+`)/g);
      const processedLine = lineParts
        .map((lp, lpIdx) => {
          if (lpIdx % 2 === 1) return lp;
          return lp.replace(/\s*<br\s*\/?>\s*/gi, '  \n');
        })
        .join('');
      outLines.push(processedLine);
    }
  }

  // Collapse excessive blank lines (3+ -> 2) for clean vertical rhythm
  return outLines.join('\n').replace(/\n{3,}/g, '\n\n');
}

/**
 * Preprocess raw AI response Markdown safely before handing to ReactMarkdown.
 */
export function preprocessAiMarkdown(raw: string, isStreaming: boolean = false): string {
  if (!raw) return '';

  // Normalize CRLF -> LF
  let text = raw.replace(/\r\n?/g, '\n');

  // Split by complete fenced code blocks (``` ... ```)
  const fenceRegex = /(```[\s\S]*?```)/g;
  const parts = text.split(fenceRegex);

  const resultParts = parts.map((part, idx) => {
    // Odd indices are complete fenced code blocks — preserve 100% verbatim
    if (idx % 2 === 1) {
      return part;
    }

    // Check if the last prose chunk starts an unclosed fenced code block (common mid-stream)
    const unclosedFenceIdx = part.indexOf('```');
    if (unclosedFenceIdx !== -1) {
      const beforeFence = part.slice(0, unclosedFenceIdx);
      const openFenceContent = part.slice(unclosedFenceIdx);
      const closedFence = isStreaming ? `${openFenceContent}\n\`\`\`` : openFenceContent;
      return transformProseSegment(beforeFence) + closedFence;
    }

    return transformProseSegment(part);
  });

  return resultParts.join('');
}
