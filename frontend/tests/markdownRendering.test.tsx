import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MarkdownRenderer from '../src/shared/components/MarkdownRenderer';
import { preprocessAiMarkdown } from '../src/utils/markdownPreprocessor';

function renderMd(content: string, isStreaming = false): string {
  return renderToStaticMarkup(
    React.createElement(MarkdownRenderer, { content, isStreaming })
  );
}

let passed = 0;
let failed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err?.message || err}`);
  }
}

// 1. Headings & bold (including screenshot-style Hinglish heading)
runTest('1. Headings (H1-H6) and bold/italic render without raw syntax', () => {
  const md = [
    '# Main Title',
    '## Section Heading',
    '### Subsection',
    '#### Level 4',
    '##### Level 5',
    '###### Level 6',
    '',
    '**Details (Hinglish)** and *italic emphasis* with ~~strike~~.',
  ].join('\n');

  const html = renderMd(md);
  assert.match(html, /<h1[^>]*>Main Title<\/h1>/);
  assert.match(html, /<h2[^>]*>Section Heading<\/h2>/);
  assert.match(html, /<h3[^>]*>Subsection<\/h3>/);
  assert.match(html, /<h4[^>]*>Level 4<\/h4>/);
  assert.match(html, /<h5[^>]*>Level 5<\/h5>/);
  assert.match(html, /<h6[^>]*>Level 6<\/h6>/);
  assert.match(html, /<strong[^>]*>Details \(Hinglish\)<\/strong>/);
  assert.match(html, /<em[^>]*>italic emphasis<\/em>/);
  assert.match(html, /<del[^>]*>strike<\/del>/);
  assert.ok(!html.includes('**Details'), 'Must not contain raw **');
  assert.ok(!html.includes('## Section'), 'Must not contain raw ##');
});

// 2. Markdown tables (including when LLM omits blank line before table)
runTest('2. Markdown tables render as HTML <table> with overflow wrapper', () => {
  const md = [
    'Here is a comparison:',
    '| Paper | Dataset | Accuracy |',
    '| --- | --- | --- |',
    '| Paper A | ImageNet | 91.2% |',
    '| Paper B | CIFAR-10 | 95.4% |',
  ].join('\n');

  const html = renderMd(md);
  assert.match(html, /overflow-x-auto/);
  assert.match(html, /<table[^>]*>/);
  assert.match(html, /<thead[^>]*>/);
  assert.match(html, /<th[^>]*>Paper<\/th>/);
  assert.match(html, /<tbody[^>]*>/);
  assert.match(html, /<td[^>]*>91\.2%<\/td>/);
  assert.ok(!html.includes('| --- |'), 'Must not show raw table separator');
});

// 3. Nested bullet and numbered lists
runTest('3. Nested bullet and ordered lists render properly', () => {
  const md = [
    '- Top bullet 1',
    '  - Nested bullet A',
    '  - Nested bullet B',
    '- Top bullet 2',
    '',
    '1. First step',
    '   1. Sub-step 1',
    '   2. Sub-step 2',
    '2. Second step',
  ].join('\n');

  const html = renderMd(md);
  const ulCount = (html.match(/<ul\b/g) || []).length;
  const olCount = (html.match(/<ol\b/g) || []).length;
  assert.ok(ulCount >= 2, `Expected nested <ul>, found ${ulCount}`);
  assert.ok(olCount >= 2, `Expected nested <ol>, found ${olCount}`);
  assert.match(html, /<li[^>]*>Nested bullet A<\/li>/);
  assert.match(html, /<li[^>]*>Sub-step 1<\/li>/);
});

// 4. <br>, <br/>, <br /> in prose AND inside table cells (while keeping `<br>` in inline code)
runTest('4. <br> tags convert to real line breaks in prose & tables, preserved in inline code', () => {
  const md = [
    'Line one<br>Line two<br/>Line three<br />Line four',
    '',
    'Use `<br>` inside inline code safely.',
    '',
    '| Topic | Details | Code |',
    '|---|---|---|',
    '| **Overview** | Point 1<br>Point 2<br />Point 3 | `<br>` |',
  ].join('\n');

  const html = renderMd(md);
  const brCount = (html.match(/<br\/>/g) || []).length;
  assert.ok(brCount >= 5, `Expected at least 5 real <br/> elements (3 prose + 2 table), got ${brCount}`);
  assert.match(html, /<table[^>]*>/, 'Table must remain valid HTML table');
  assert.match(html, /<code[^>]*>&lt;br&gt;<\/code>/, 'Inline code `<br>` must remain verbatim');
  const htmlWithoutCode = html.replace(/<code[^>]*>.*?<\/code>/g, '');
  assert.ok(!htmlWithoutCode.includes('&lt;br'), 'No raw <br> should leak outside code spans');
});

// 5. Hindi + English mixed text & fullwidth citations
runTest('5. Hindi + English mixed text and fullwidth citations render cleanly', () => {
  const md = [
    '## मुख्य निष्कर्ष (Key Findings)',
    '',
    '**Details (Hinglish)**: Yeh paper transformer architecture par focus karta hai 【Source 1】.',
    '',
    '- **सटीकता (Accuracy)**: 94.5% [Source 2, Page 4]',
    '- **निष्कर्ष**: बेहतर प्रदर्शन दिखाया गया।',
  ].join('\n');

  const html = renderMd(md);
  assert.match(html, /<h2[^>]*>मुख्य निष्कर्ष \(Key Findings\)<\/h2>/);
  assert.match(html, /<strong[^>]*>Details \(Hinglish\)<\/strong>/);
  assert.match(html, />\[Source 1\]<\/span>/);
  assert.match(html, />\[Source 2, Page 4\]<\/span>/);
  assert.ok(!html.includes('【Source 1】'), 'Fullwidth brackets should be normalized');
});

// 6. Code blocks containing HTML + XSS safety outside code
runTest('6. Fenced HTML code preserved verbatim & raw <script> outside code never executes', () => {
  const md = [
    'Safe text with raw script: <script>alert("xss")</script> and <img src=x onerror="alert(1)">',
    '',
    '```html',
    '<div class="card"><br><span>Hello</span></div>',
    '```',
  ].join('\n');

  const html = renderMd(md);
  assert.ok(!/<script\b/i.test(html), 'Rendered HTML must NEVER contain an executable <script> tag');
  assert.ok(!/<img\b[^>]*onerror/i.test(html), 'Rendered HTML must NEVER contain an executable onerror handler');
  assert.match(html, />html<\/span>/i);
  assert.match(html, /card/);
  assert.match(html, /Hello/);
  const pre = preprocessAiMarkdown(md, false);
  assert.ok(
    pre.includes('```html\n<div class="card"><br><span>Hello</span></div>\n```'),
    'Preprocessor must preserve fenced code block verbatim'
  );
});

// 7. Source citations & links & blockquotes & horizontal rules
runTest('7. Citations, blockquotes, horizontal rules, and external links render properly', () => {
  const md = [
    '> "Transformers dispense with recurrence entirely." [Source 1, Page 1]',
    '',
    '---',
    '',
    'See full paper at https://arxiv.org/abs/1706.03762 [Doc 2, Page 3].',
  ].join('\n');

  const html = renderMd(md);
  assert.match(html, /<blockquote[^>]*>/);
  assert.match(html, /<hr[^>]*\/>/);
  assert.match(html, /<a[^>]*href="https:\/\/arxiv\.org\/abs\/1706\.03762"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.match(html, />\[Source 1, Page 1\]<\/span>/);
  assert.match(html, />\[Doc 2, Page 3\]<\/span>/);
});

// 8. Long structured research answer
runTest('8. Long structured research answer renders all blocks cleanly', () => {
  const md = [
    '# Comprehensive Literature Review',
    '',
    '## 1. Executive Summary',
    'This review synthesizes **three** foundational papers [Source 1].',
    '',
    '## 2. Methodology Comparison',
    '| Study | Model | Metric | Notes |',
    '|---|---|---|---|',
    '| Alpha | CNN | F1 = 0.88 | Baseline<br>Fast inference |',
    '| Beta | ViT | F1 = 0.93 | Higher accuracy<br>More VRAM |',
    '',
    '## 3. Implementation Snippet',
    '```python',
    'def score(tp, fp, fn):',
    '    return 2 * tp / (2 * tp + fp + fn)',
    '```',
  ].join('\n');

  const html = renderMd(md);
  assert.match(html, /<h1[^>]*>Comprehensive Literature Review<\/h1>/);
  assert.match(html, /<table[^>]*>/);
  assert.match(html, /Baseline<br\/>Fast inference/);
  assert.match(html, />python<\/span>/i);
  assert.match(html, /def/);
});

// 9. Streaming incomplete Markdown (partial bold, unclosed code fence, partial table)
runTest('9. Streaming incomplete Markdown renders safely without throwing, and completes cleanly', () => {
  const partial1 = '## Analysis\n\n**Key finding: still streaming';
  const partial2 = 'Here is code:\n```python\ndef compute(x):\n    return x * 2';
  const partial3 = '| Col A | Col B |\n|---|---|\n| val1 | val2';

  const html1 = renderMd(partial1, true);
  assert.match(html1, /<h2[^>]*>Analysis<\/h2>/);
  assert.ok(html1.includes('Key finding: still streaming'));

  const html2 = renderMd(partial2, true);
  assert.match(html2, />python<\/span>/i, 'Unclosed streaming fence should still render in CodeBlock');
  assert.ok(html2.includes('compute'));

  const html3 = renderMd(partial3, true);
  assert.ok(html3.includes('val1'));

  const complete2 = `${partial2}\n\`\`\`\n\nDone!`;
  const htmlComplete = renderMd(complete2, false);
  assert.match(htmlComplete, />python<\/span>/i);
  assert.match(htmlComplete, /<p[^>]*>Done!<\/p>/);
});

// 10. Saved DB chat history record expansion + rendering
runTest('10. Saved MongoDB history entry renders Markdown answer cleanly', () => {
  const dbRecord = {
    _id: 'hist_123',
    query: 'Explain methodology',
    answer: '**Methodology**<br>1. Data collection<br>2. Model training [Source 1]\n\nNote line 1<br>Note line 2',
    sources: [{ documentId: 'doc_1', index: 1, title: 'Paper A', pageNumber: 2 }],
    timestamp: '2026-01-01T00:00:00Z',
  };

  const html = renderMd(dbRecord.answer, false);
  assert.match(html, /<strong[^>]*>Methodology<\/strong>/);
  assert.match(html, /<ol[^>]*>/);
  assert.match(html, /<li[^>]*>Data collection<\/li>/);
  assert.match(html, /Note line 1<br\/>\s*Note line 2/);
  assert.match(html, />\[Source 1\]<\/span>/);
  assert.ok(!html.includes('**Methodology**'));
  assert.ok(!html.includes('&lt;br&gt;'));
});

// 11. Language-less and single-line fenced code blocks render via CodeBlock
runTest('11. Language-less and single-line fenced code blocks render in CodeBlock', () => {
  const md = [
    '```',
    'echo "single line"',
    '```',
  ].join('\n');

  const html = renderMd(md, false);
  assert.match(html, />text<\/span>/i);
  assert.match(html, /Copy/);
  assert.match(html, /single line/);
});

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
