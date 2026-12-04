import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isRouteAllowedByRegistry } from '@core/modules/registry';
import { buildSecurityHeaders } from '@security/csp-headers';
import { getServerEnv } from '@/config/env.server';

const PUBLIC_PATH_PREFIXES = [
  '/login',
  '/f/',
  '/offline',
  '/icons/',
  '/manifest.webmanifest',
  '/sw.js',
  '/robots.txt',
  '/api/webhooks/',
  '/api/mcp',
  '/.well-known/',
];

function isPublicRoute(pathname) {
  return PUBLIC_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

function applySecurityHeaders(response) {
  const secHeaders = buildSecurityHeaders();
  for (const [key, val] of Object.entries(secHeaders)) {
    response.headers.set(key, val);
  }
  return response;
}

/**
 * Mencegah browser menyimpan halaman terproteksi ke dalam BFCache (Back-Forward Cache)
 * maupun HTTP Disk Cache (OWASP Session Management & RFC 9111).
 */
function applyNoStoreHeaders(response) {
  response.headers.set(
    'Cache-Control',
    'private, no-store, no-cache, must-revalidate, max-age=0'
  );
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');
  response.headers.set('Vary', 'Cookie');
  return response;
}

/**
 * Menghapus sisa cookie sesi Supabase yang sudah kedaluwarsa/tidak valid
 * agar tidak memicu state inkonsisten saat navigasi balik browser.
 */
function clearExpiredAuthCookies(request, response) {
  const allCookies = request.cookies.getAll();
  for (const cookie of allCookies) {
    if (cookie.name.startsWith('sb-')) {
      response.cookies.set(cookie.name, '', {
        path: '/',
        maxAge: 0,
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      });
    }
  }
  return response;
}

function resolveSafeNextPath(rawNext) {
  if (typeof rawNext !== 'string') return '/';
  const trimmed = rawNext.trim();
  const pathOnly = trimmed.split('?')[0] || '';
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    pathOnly.includes('://') ||
    pathOnly.startsWith('/login')
  ) {
    return '/';
  }
  return trimmed;
}

/**
 * Next.js 16 Proxy (Pengganti resmi middleware.js):
 * 1. Menyuntikkan Security Headers (CSP, HSTS, X-Frame-Options, nosniff)
 * 2. Mengecek status aktif modul pada src/core/modules/registry.js
 * 3. Memvalidasi sesi cookie HttpOnly untuk seluruh rute (dashboard)
 * 4. Memaksa Cache-Control: no-store pada rute privat agar tombol Back tidak membuka halaman dari BFCache
 * 5. Mendelegasikan pemeriksaan RBAC halaman mendalam ke layout.jsx & Server Actions
 */
export async function proxy(request) {
  const { pathname, search } = request.nextUrl;

  if (!isRouteAllowedByRegistry(pathname)) {
    const blockedUrl = new URL('/', request.url);
    return applyNoStoreHeaders(applySecurityHeaders(NextResponse.redirect(blockedUrl)));
  }

  const isLoginPath = pathname === '/login';
  if (isPublicRoute(pathname) && !isLoginPath) {
    return applySecurityHeaders(NextResponse.next());
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const env = getServerEnv();
  const supabase = createServerClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
          })
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isLoginPath) {
    if (user) {
      const safeNext = resolveSafeNextPath(request.nextUrl.searchParams.get('next'));
      const targetUrl = new URL(safeNext, request.url);
      return applyNoStoreHeaders(applySecurityHeaders(NextResponse.redirect(targetUrl)));
    }
    return applyNoStoreHeaders(applySecurityHeaders(response));
  }

  if (!user) {
    const loginUrl = new URL('/login', request.url);
    const fullTarget = search ? `${pathname}${search}` : pathname;
    loginUrl.searchParams.set('next', resolveSafeNextPath(fullTarget));
    const redirectResponse = NextResponse.redirect(loginUrl);
    clearExpiredAuthCookies(request, redirectResponse);
    return applyNoStoreHeaders(applySecurityHeaders(redirectResponse));
  }

  return applyNoStoreHeaders(applySecurityHeaders(response));
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
