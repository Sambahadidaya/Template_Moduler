/**
 * Menghasilkan daftar HTTP Security Headers ketat untuk disuntikkan oleh src/proxy.js.
 * Mengizinkan blob: pada frame-src, child-src, dan object-src khusus untuk pratinjau PDF lokal yang aman.
 */
export function buildSecurityHeaders() {
  const isProd = process.env.NODE_ENV === 'production';

  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'self' blob:",
    "child-src 'self' blob:",
    "object-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  const headersMap = {
    'Content-Security-Policy': cspDirectives.join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  };

  if (isProd) {
    headersMap['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  }

  return headersMap;
}
