/**
 * Konfigurasi kebijakan keamanan terpusat (Rate Limiting, Upload, MV Cooldown).
 */
export const SECURITY_CONFIG = Object.freeze({
  rateLimits: {
    login: { maxHits: 8, windowSeconds: 300 },
    publicFormSubmit: { maxHits: 10, windowSeconds: 300 },
    mvRefresh: { maxHits: 6, windowSeconds: 60 },
    serverMutation: { maxHits: 40, windowSeconds: 60 },
    hardDelete: { maxHits: 12, windowSeconds: 60 },
    sequenceReset: { maxHits: 8, windowSeconds: 60 },
    webhookGas: { maxHits: 20, windowSeconds: 60 },
  },
  upload: {
    maxBytes: 2 * 1024 * 1024, // 2 MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    webpQuality: 82,
    maxDimensionPx: 1600,
  },
  mvCooldownSeconds: 20,
});
