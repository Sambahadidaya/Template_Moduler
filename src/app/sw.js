import { defaultCache } from '@serwist/next/worker';
import { NetworkOnly, Serwist } from 'serwist';

/**
 * Service Worker PWA (@serwist/next).
 * Aturan Keamanan Kritis:
 * 1. Permintaan POST (Next.js Server Actions) TIDAK PERNAH di-cache di Cache Storage browser.
 * 2. Endpoint eksternal /api/webhooks/* dipaksa NetworkOnly agar selalu meneruskan ke server.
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
