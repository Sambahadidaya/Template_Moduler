-- ============================================================================
-- MIGRATION 001: CORE RBAC, USERNAMES, SEQUENCES, AUDIT LOGS & RATE LIMITER
-- Prinsip Tipe Data: Hemat penyimpanan (ENUM 4-byte, SMALLINT/INT2, VARCHAR
-- terukur, BIGINT sequence untuk log kronologis).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Domain ENUMs (4-byte compact storage)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'module_code_enum') THEN
    CREATE TYPE public.module_code_enum AS ENUM ('finance', 'accounting', 'form', 'setting');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'role_level_enum') THEN
    CREATE TYPE public.role_level_enum AS ENUM ('viewer', 'editor', 'manager');
  END IF;
END $$;

-- 2. Global Sequences untuk Penomoran Jangka Panjang yang Rapi
CREATE SEQUENCE IF NOT EXISTS public.seq_audit_log_id AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_coa_number AS INTEGER START WITH 1001 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_transaction_no AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_receipt_no AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_invoice_no AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_journal_no AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_submission_no AS BIGINT START WITH 1 INCREMENT BY 1;

-- Helper generator nomor dokumen terformat (contoh: KWT-202611-000001)
CREATE OR REPLACE FUNCTION public.format_seq_number(
  p_prefix VARCHAR(8),
  p_seq REGCLASS
)
RETURNS VARCHAR(28)
LANGUAGE sql
VOLATILE
AS $$
  SELECT (
    p_prefix || '-' ||
    TO_CHAR(CURRENT_DATE, 'YYYYMM') || '-' ||
    LPAD(nextval(p_seq)::TEXT, 6, '0')
  )::VARCHAR(28);
$$;

-- Helper generator nomor akun COA otomatis bila kode tidak diinput manual
CREATE OR REPLACE FUNCTION public.next_coa_code(p_prefix VARCHAR(4) DEFAULT '1')
RETURNS VARCHAR(16)
LANGUAGE sql
VOLATILE
AS $$
  SELECT (p_prefix || '-' || LPAD(nextval('public.seq_coa_number')::TEXT, 4, '0'))::VARCHAR(16);
$$;

-- 3. Tabel Profil Admin (1:1 dengan Supabase auth.users, mendukung Email & Username)
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username VARCHAR(32) NOT NULL,
  email VARCHAR(160) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  is_superadmin BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_admins_username_format CHECK (username ~ '^[a-z0-9_.-]{3,32}$'),
  CONSTRAINT chk_admins_email_format CHECK (position('@' IN email) > 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_admins_username_lower ON public.admins (LOWER(username));
CREATE UNIQUE INDEX IF NOT EXISTS idx_admins_email_lower ON public.admins (LOWER(email));

-- Trigger sinkronisasi otomatis dari auth.users ke public.admins
CREATE OR REPLACE FUNCTION public.handle_auth_user_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username VARCHAR(32);
  v_full_name VARCHAR(120);
  v_is_super BOOLEAN;
BEGIN
  v_username := LOWER(COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
    REGEXP_REPLACE(SPLIT_PART(NEW.email, '@', 1), '[^a-z0-9_.-]', '', 'g')
  ))::VARCHAR(32);

  IF LENGTH(v_username) < 3 THEN
    v_username := ('adm_' || SUBSTRING(REPLACE(NEW.id::TEXT, '-', ''), 1, 8))::VARCHAR(32);
  END IF;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    v_username
  )::VARCHAR(120);

  v_is_super := COALESCE((NEW.raw_user_meta_data->>'is_superadmin')::BOOLEAN, false);

  INSERT INTO public.admins (id, username, email, full_name, is_superadmin, is_active, created_at, updated_at)
  VALUES (NEW.id, v_username, LOWER(NEW.email)::VARCHAR(160), v_full_name, v_is_super, true, NOW(), NOW())
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    updated_at = NOW();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_sync();

-- Backfill otomatis apabila akun Superadmin di auth.users sudah dibuat lebih dulu
INSERT INTO public.admins (id, username, email, full_name, is_superadmin, is_active)
SELECT
  u.id,
  LOWER(COALESCE(NULLIF(u.raw_user_meta_data->>'username', ''), SPLIT_PART(u.email, '@', 1)))::VARCHAR(32),
  LOWER(u.email)::VARCHAR(160),
  COALESCE(NULLIF(u.raw_user_meta_data->>'full_name', ''), 'Principal Superadmin')::VARCHAR(120),
  COALESCE((u.raw_user_meta_data->>'is_superadmin')::BOOLEAN, false),
  true
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.admins a WHERE a.id = u.id)
ON CONFLICT DO NOTHING;

-- Fungsi RPC untuk meresolusi Username -> Email pada saat Login (Hanya untuk Server Action)
CREATE OR REPLACE FUNCTION public.resolve_admin_email_by_username(p_username VARCHAR(32))
RETURNS VARCHAR(160)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email VARCHAR(160);
BEGIN
  SELECT a.email INTO v_email
  FROM public.admins a
  WHERE LOWER(a.username) = LOWER(TRIM(p_username))
    AND a.is_active = true
  LIMIT 1;

  RETURN v_email;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_admin_email_by_username(VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_admin_email_by_username(VARCHAR) TO service_role;

-- 4. Hak Akses Level Modul
CREATE TABLE IF NOT EXISTS public.admin_module_permissions (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id UUID NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
  module_id public.module_code_enum NOT NULL,
  role_level public.role_level_enum NOT NULL DEFAULT 'viewer',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_admin_module UNIQUE (admin_id, module_id)
);

-- 5. Granular RBAC Level Halaman (ACL)
CREATE TABLE IF NOT EXISTS public.admin_page_acl (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id UUID NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
  module_id public.module_code_enum NOT NULL,
  page_path VARCHAR(120) NOT NULL,
  can_read BOOLEAN NOT NULL DEFAULT true,
  can_write BOOLEAN NOT NULL DEFAULT false,
  can_approve BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_admin_page_path UNIQUE (admin_id, page_path)
);

CREATE INDEX IF NOT EXISTS idx_admin_page_acl_lookup ON public.admin_page_acl (admin_id, module_id, page_path);

-- 6. Audit Logs (Immutable / Append-Only dengan Sequence BIGINT hemat ruang)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGINT PRIMARY KEY DEFAULT nextval('public.seq_audit_log_id'),
  actor_id UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  module_id public.module_code_enum NOT NULL,
  action_name VARCHAR(64) NOT NULL,
  target_table VARCHAR(48) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  payload_diff JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash CHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs (actor_id, module_id);

CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Operasi % dilarang pada tabel immutable %', TG_OP, TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

-- 7. Stateless Sliding-Window Rate Limiter (Untuk Vercel Serverless)
CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  bucket_key VARCHAR(128) PRIMARY KEY,
  hit_count SMALLINT NOT NULL DEFAULT 1,
  window_reset_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_reset ON public.rate_limit_buckets (window_reset_at);

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key VARCHAR(128),
  p_max_hits SMALLINT,
  p_window_seconds SMALLINT
)
RETURNS TABLE (allowed BOOLEAN, remaining SMALLINT, reset_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_reset TIMESTAMPTZ := v_now + (p_window_seconds || ' seconds')::INTERVAL;
  v_hits SMALLINT;
  v_actual_reset TIMESTAMPTZ;
BEGIN
  DELETE FROM public.rate_limit_buckets WHERE window_reset_at < v_now - INTERVAL '5 minutes';

  INSERT INTO public.rate_limit_buckets (bucket_key, hit_count, window_reset_at)
  VALUES (p_bucket_key, 1, v_reset)
  ON CONFLICT (bucket_key) DO UPDATE SET
    hit_count = CASE
      WHEN public.rate_limit_buckets.window_reset_at <= v_now THEN 1::SMALLINT
      ELSE LEAST(32000, public.rate_limit_buckets.hit_count + 1)::SMALLINT
    END,
    window_reset_at = CASE
      WHEN public.rate_limit_buckets.window_reset_at <= v_now THEN v_reset
      ELSE public.rate_limit_buckets.window_reset_at
    END
  RETURNING hit_count, window_reset_at INTO v_hits, v_actual_reset;

  RETURN QUERY SELECT
    (v_hits <= p_max_hits) AS allowed,
    GREATEST(0, p_max_hits - v_hits)::SMALLINT AS remaining,
    v_actual_reset AS reset_at;
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(VARCHAR, SMALLINT, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(VARCHAR, SMALLINT, SMALLINT) TO authenticated, service_role;
