import { FilterXSS } from 'xss';

const DANGEROUS_BODY_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'noscript',
  'template',
  'svg',
  'math',
];

const SAFE_HTML_WHITELIST = {
  b: ['class'],
  i: ['class'],
  strong: ['class'],
  em: ['class'],
  p: ['class'],
  br: ['class'],
  ul: ['class'],
  ol: ['class'],
  li: ['class'],
  span: ['class'],
  div: ['class'],
  table: ['class'],
  thead: ['class'],
  tbody: ['class'],
  tr: ['class'],
  th: ['class'],
  td: ['class'],
};

/**
 * Sanitizer pure-JS berbasis `xss` (tanpa jsdom) agar 100% kompatibel
 * di Vercel Serverless, Next.js App Router, PWA, dan Android Capacitor.
 */
const plainTextSanitizer = new FilterXSS({
  whiteList: {},
  stripIgnoreTag: true,
  stripIgnoreTagBody: DANGEROUS_BODY_TAGS,
  allowCommentTag: false,
  css: false,
  // Pertahankan karakter teks/Markdown normal (misal `>`, `&`) di luar tag HTML
  escapeHtml: (str) => str,
});

const safeHtmlSanitizer = new FilterXSS({
  whiteList: SAFE_HTML_WHITELIST,
  stripIgnoreTag: true,
  stripIgnoreTagBody: [...DANGEROUS_BODY_TAGS, 'link', 'img'],
  allowCommentTag: false,
  css: false,
});

export function sanitizePlainText(input) {
  if (input === null || input === undefined) return '';
  return plainTextSanitizer.process(String(input)).trim();
}

export function sanitizeMarkdownInput(markdownText) {
  if (!markdownText) return '';
  // Strip raw HTML tags from Markdown source so react-markdown only renders pure Markdown syntax
  return plainTextSanitizer.process(String(markdownText)).trim();
}

export function sanitizeSafeHtml(htmlContent) {
  if (!htmlContent) return '';
  return safeHtmlSanitizer.process(String(htmlContent));
}

export function sanitizeObjectStrings(record) {
  if (!record || typeof record !== 'object') return record;
  if (Array.isArray(record)) {
    return record.map((item) => sanitizeObjectStrings(item));
  }
  const output = {};
  for (const [key, val] of Object.entries(record)) {
    if (typeof val === 'string') {
      output[key] = sanitizePlainText(val);
    } else if (val && typeof val === 'object') {
      output[key] = sanitizeObjectStrings(val);
    } else {
      output[key] = val;
    }
  }
  return output;
}
