'use client';

import ReactMarkdown from 'react-markdown';
import { sanitizeMarkdownInput } from '@security/sanitizer';

/**
 * Merender deskripsi Markdown pada Formulir Publik tanpa mengizinkan raw HTML berbahaya (Anti-XSS).
 */
export function MarkdownViewer({ content = '' }) {
  const safeMd = sanitizeMarkdownInput(content);
  if (!safeMd) return null;

  return (
    <div className="prose prose-sm max-w-none text-text-secondary space-y-2 leading-relaxed">
      <ReactMarkdown skipHtml>{safeMd}</ReactMarkdown>
    </div>
  );
}
