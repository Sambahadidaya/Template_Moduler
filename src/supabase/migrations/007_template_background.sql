-- ============================================================================
-- MIGRATION 007: TEMPLATE DESIGNER COLORS & BACKGROUND IMAGE STORAGE
-- Menambahkan pengaturan warna latar kertas, warna teks, transformasi gambar
-- (fit, rotasi SMALLINT, zoom/scale SMALLINT), dan bucket privat Supabase Storage.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'bg_fit_enum') THEN
    CREATE TYPE public.bg_fit_enum AS ENUM ('cover', 'contain', 'stretch');
  END IF;
END $$;

ALTER TABLE public.print_templates
  ADD COLUMN IF NOT EXISTS bg_color CHAR(7) NOT NULL DEFAULT '#FFFFFF',
  ADD COLUMN IF NOT EXISTS text_color CHAR(7) NOT NULL DEFAULT '#09090B',
  ADD COLUMN IF NOT EXISTS bg_fit public.bg_fit_enum NOT NULL DEFAULT 'cover',
  ADD COLUMN IF NOT EXISTS bg_rotation SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bg_scale SMALLINT NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS bg_data_webp TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_print_tpl_bg_color') THEN
    ALTER TABLE public.print_templates
      ADD CONSTRAINT chk_print_tpl_bg_color CHECK (bg_color ~ '^#[0-9A-Fa-f]{6}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_print_tpl_text_color') THEN
    ALTER TABLE public.print_templates
      ADD CONSTRAINT chk_print_tpl_text_color CHECK (text_color ~ '^#[0-9A-Fa-f]{6}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_print_tpl_rotation') THEN
    ALTER TABLE public.print_templates
      ADD CONSTRAINT chk_print_tpl_rotation CHECK (bg_rotation IN (0, 90, 180, 270));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_print_tpl_scale') THEN
    ALTER TABLE public.print_templates
      ADD CONSTRAINT chk_print_tpl_scale CHECK (bg_scale BETWEEN 50 AND 300);
  END IF;
END $$;

-- Bucket Privat untuk gambar latar belakang Kwitansi / Invoice (Maks 2MB, WebP murni)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'template-backgrounds',
  'template-backgrounds',
  false,
  2097152,
  ARRAY['image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs',
  'payment-proofs',
  false,
  2097152,
  ARRAY['image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "tpl_bg_select" ON storage.objects;
CREATE POLICY "tpl_bg_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'template-backgrounds'
    AND (
      public.has_page_access('setting', '/setting/template-designer', 'read')
      OR public.has_page_access('finance', '/finance/documents', 'read')
    )
  );

DROP POLICY IF EXISTS "tpl_bg_insert" ON storage.objects;
CREATE POLICY "tpl_bg_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'template-backgrounds'
    AND public.has_page_access('setting', '/setting/template-designer', 'write')
  );
