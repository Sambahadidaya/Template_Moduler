-- ============================================================================
-- 008_form_members_field.sql
-- Dukungan Komponen Sub-Input Daftar Anggota (Repeater) pada Formulir Dinamis
-- ============================================================================

ALTER TYPE public.field_type_enum ADD VALUE IF NOT EXISTS 'members';

ALTER TABLE public.form_fields
  ADD COLUMN IF NOT EXISTS config_json JSONB NOT NULL DEFAULT '{}'::jsonb;
