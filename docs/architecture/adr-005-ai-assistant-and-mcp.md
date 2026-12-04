# ADR-005: Modul AI Assistant, Multi-Account Failover, 6-Layer Security Guard & Remote MCP Server

- **Status:** Accepted
- **Tanggal:** 2026-12-04
- **Konteks:** Kebutuhan asisten AI terintegrasi di dalam `webmoduler1` yang mendukung multi-provider (OpenAI, Google Gemini, Anthropic, OpenAI-Compatible), multi-akun API Key dengan failover otomatis, query data internal berbasis RBAC, bantuan input transaksi Finance, serta akses remote dari ChatGPT/Claude/Gemini melalui Model Context Protocol (MCP).

---

## 1. Keputusan Arsitektur

1. **Isolasi Modul Penuh (`src/modules/ai/`):**
   - Mengikuti pola *Modular Monolith* (ADR-001) dan *Module Pages Pattern*, seluruh halaman (`/ai`, `/ai/chat`, `/ai/history`, `/ai/config`) berada di `src/modules/ai/pages/` dengan thin wrapper 1 baris di `src/app/(dashboard)/ai/*`.
   - Konfigurasi dipisah ke dalam **7 kartu modular** (Route, Config AI, Config Provider, Config API Key, Config FAQ/Data Mentah, Config Advanced, Config MCP) agar mudah dikelola dan diaudit.

2. **Native `fetch` Server-Side Provider Adapters (Tanpa SDK Berat):**
   - Komunikasi ke OpenAI, Google Gemini, Anthropic, dan OpenAI-Compatible dilakukan di sisi server menggunakan `fetch` native pada `src/modules/ai/engines/providers/*`.
   - Mendukung parameter spesifik tiap provider secara penuh (OpenAI: `temperature`, `max_completion_tokens`, `reasoning_effort`, dll.; Gemini: `maxOutputTokens`, `topP`, `topK`, `thinkingBudget`, dll.) sambil menjaga ukuran fungsi Vercel Serverless tetap kecil.

3. **Multi-Account & Multi-Provider Automatic Failover:**
   - Setiap provider dapat memiliki banyak akun API Key terenkripsi **AES-256-GCM** (`src/security/encryption.js`) dengan kolom `priority_order`.
   - Bila akun #1 mengalami error kuota/429/402/401/5xx, `failover-router.js` memberi `cooldown_until` sementara lalu langsung mengalihkan permintaan ke akun #2 pada provider yang sama, atau ke provider prioritas berikutnya.

4. **Keamanan AI 6-Lapis (Defense-in-Depth — OWASP LLM Top 10):**
   - Diimplementasikan pada `src/modules/ai/security/ai-guard.js`:
     1. Auth + Granular RBAC + Stateless PostgreSQL Sliding-Window Rate Limiter.
     2. Normalisasi Unicode & Deteksi Anti-Prompt Injection / Jailbreak (blokir/sanitasi + tulis `audit_logs`).
     3. Deterministic Zero-Trust RBAC Data Query Guard (menolak sebelum query DB/LLM jika akun tidak punya `can_read` modul terkait).
     4. Structural Prompt Isolation (`<verified_internal_data>`, `<faq_knowledge>`, `<user_input>`).
     5. Anti-SSRF untuk custom `base_url` (wajib HTTPS, blokir loopback/IP privat/cloud metadata) + timeout `AbortController`.
     6. Output Secret/PII Redactor + sanitasi `isomorphic-dompurify` + Human-in-the-Loop wajib untuk Finance AI Helper.

5. **Pengecualian Endpoint Eksternal `/api/mcp`:**
   - Sebagaimana `/api/webhooks/gas-recap` (ADR-004), `/api/mcp` adalah endpoint eksternal khusus protokol **MCP JSON-RPC 2.0 over HTTP** untuk klien AI eksternal (ChatGPT, Claude, Gemini).
   - Autentikasi menggunakan **Personal Access Token (PAT) per admin** (`Bearer wbmcp_...`), disimpan sebagai hash SHA-256, diverifikasi dengan `crypto.timingSafeEqual`, dan seluruh pemanggilan tool tetap tunduk pada `admin_page_acl` pemilik token secara real-time.

---

## 2. Konsekuensi
- **Positif:** Nol ketergantungan pada satu vendor AI; zero downtime saat kuota 1 akun habis; risiko kebocoran data lintas modul via AI atau MCP ditekan hingga nol karena pengecekan RBAC dilakukan deterministik di server.
- **Perhatian Operasional:** Wajib menjalankan migrasi `017_ai_assistant_module.sql` pada Supabase sebelum mengaktifkan modul `ai` di produksi.
