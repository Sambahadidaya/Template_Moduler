import DOMPurify from 'isomorphic-dompurify';

export function sanitizePlainText(input) {
  if (input === null || input === undefined) return '';
  const cleaned = DOMPurify.sanitize(String(input), {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  });
  return cleaned.trim();
}

export function sanitizeMarkdownInput(markdownText) {
  if (!markdownText) return '';
  // Strip raw HTML tags from Markdown source so react-markdown only renders pure Markdown syntax
  return DOMPurify.sanitize(String(markdownText), {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  }).trim();
}

export function sanitizeSafeHtml(htmlContent) {
  if (!htmlContent) return '';
  return DOMPurify.sanitize(String(htmlContent), {
    ALLOWED_TAGS: ['b', 'i', 'strong', 'em', 'p', 'br', 'ul', 'ol', 'li', 'span', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    ALLOWED_ATTR: ['class'],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'link', 'style', 'img'],
  });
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
