-- ============================================================================
-- MIGRATION 017: CUSTOM BORDER RADIUS PADA FRAME LOGO QR CODE
-- Menambahkan dukungan logo_shape = 'custom' dan kolom logo_border_radius_px
-- pada tabel public.qr_design_templates secara idempoten.
-- ============================================================================

ALTER TABLE public.qr_design_templates
  ADD COLUMN IF NOT EXISTS logo_border_radius_px SMALLINT NOT NULL DEFAULT 12;

ALTER TABLE public.qr_design_templates
  DROP CONSTRAINT IF EXISTS chk_qr_tpl_logo_shape;

ALTER TABLE public.qr_design_templates
  ADD CONSTRAINT chk_qr_tpl_logo_shape
  CHECK (logo_shape IN ('square', 'rounded', 'circle', 'custom'));

ALTER TABLE public.qr_design_templates
  DROP CONSTRAINT IF EXISTS chk_qr_tpl_logo_radius;

ALTER TABLE public.qr_design_templates
  ADD CONSTRAINT chk_qr_tpl_logo_radius
  CHECK (logo_border_radius_px >= 0 AND logo_border_radius_px <= 100);
