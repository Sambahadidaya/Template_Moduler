/**
 * Anti-SSRF Sandbox untuk Puppeteer-Core pada Vercel Serverless.
 * Memblokir seluruh permintaan jaringan keluar (http, https, ws, file, metadata IP)
 * sehingga HTML yang dirender hanya dapat memakai aset inline / data URI.
 */
export async function attachPdfNetworkSandbox(page) {
  await page.setJavaScriptEnabled(false);
  await page.setRequestInterception(true);

  page.on('request', (interceptedRequest) => {
    const url = interceptedRequest.url();
    if (url === 'about:blank' || url.startsWith('data:')) {
      interceptedRequest.continue();
      return;
    }
    interceptedRequest.abort('accessdenied');
  });
}
