import { defaultCache } from '@serwist/next/worker';
import { NetworkOnly, Serwist } from 'serwist';

const PUBLIC_CACHEABLE_PREFIXES = [
  '/f/',
  '/offline',
  '/icons/',
  '/_next/static/',
  '/_next/image',
  '/manifest.webmanifest',
  '/robots.txt',
];

function isProtectedDocumentOrRsc({ request, url }) {
  if (url.origin !== self.location.origin) return false;
  if (PUBLIC_CACHEABLE_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    return false;
  }
  const isDocument = request.destination === 'document' || request.mode === 'navigate';
  const isRsc = request.headers.get('RSC') === '1' || url.searchParams.has('_rsc');
  return isDocument || isRsc;
}

/**
 * Service Worker PWA (@serwist/next).
 * Aturan Keamanan Kritis (OWASP):
 * 1. Permintaan POST (Next.js Server Actions) TIDAK PERNAH di-cache di Cache Storage browser.
 * 2. Endpoint eksternal /api/webhooks/* dipaksa NetworkOnly agar selalu meneruskan ke server.
 * 3. Seluruh dokumen HTML & payload RSC rute terautentikasi dipaksa NetworkOnly agar tombol Back
 *    atau sesi kedaluwarsa tidak pernah menyajikan halaman dashboard dari cache browser.
 */
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }) => url.pathname.startsWith('/api/webhooks/'),
      handler: new NetworkOnly(),
    },
    {
      matcher: isProtectedDocumentOrRsc,
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher({ request }) {
          return request.destination === 'document' && request.method === 'GET';
        },
      },
    ],
  },
});

serwist.addEventListeners();
