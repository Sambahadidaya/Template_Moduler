-- ============================================================================
-- MIGRATION 015: NAMA ROLE ADMIN DINAMIS & GRANULAR RBAC (EDIT & DELETE)
-- ============================================================================

-- 1. Tambah kolom role_name dinamis pada public.admins
ALTER TABLE public.admins
  ADD COLUMN IF NOT EXISTS role_name VARCHAR(60) NOT NULL DEFAULT 'Admin';

-- Backfill role_name untuk Superadmin yang sudah ada
UPDATE public.admins
SET role_name = 'Superadmin'
WHERE is_superadmin = true
  AND (role_name IS NULL OR TRIM(role_name) = '' OR role_name = 'Admin');

-- Perbarui trigger sinkronisasi auth.users -> public.admins agar menyimpan role_name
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
  v_role_name VARCHAR(60);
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

  v_role_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'role_name'), ''),
    CASE WHEN v_is_super THEN 'Superadmin' ELSE 'Admin' END
  )::VARCHAR(60);

  INSERT INTO public.admins (
    id, username, email, full_name, role_name, is_superadmin, is_active, created_at, updated_at
  )
  VALUES (
    NEW.id, v_username, LOWER(NEW.email)::VARCHAR(160), v_full_name, v_role_name, v_is_super, true, NOW(), NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    updated_at = NOW();

  RETURN NEW;
END;
$$;

-- 2. Tambah kolom can_edit & can_delete pada public.admin_page_acl
ALTER TABLE public.admin_page_acl
  ADD COLUMN IF NOT EXISTS can_edit BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_delete BOOLEAN NOT NULL DEFAULT false;

-- Backfill kompatibilitas: admin lama dengan can_write = true otomatis mendapat can_edit & can_delete
UPDATE public.admin_page_acl
SET can_edit = true,
    can_delete = true
WHERE can_write = true
  AND can_edit = false
  AND can_delete = false;

-- 3. Perbarui helper RLS public.has_page_access agar mendukung aksi 'edit' & 'delete'
CREATE OR REPLACE FUNCTION public.has_page_access(
  p_module public.module_code_enum,
  p_page VARCHAR(120),
  p_action VARCHAR(16) DEFAULT 'read'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Superadmin bebas hambatan ke seluruh modul dan halaman
  IF public.is_superadmin() THEN
    RETURN true;
  END IF;

  IF NOT public.is_active_admin() THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.admin_page_acl acl
    WHERE acl.admin_id = auth.uid()
      AND acl.module_id = p_module
      AND (acl.page_path = p_page OR acl.page_path = ('/' || p_module::TEXT || '/*'))
      AND (
        (p_action = 'read' AND acl.can_read = true) OR
        (p_action = 'write' AND acl.can_write = true) OR
        (p_action = 'edit' AND acl.can_edit = true) OR
        (p_action = 'delete' AND acl.can_delete = true) OR
        (p_action = 'approve' AND acl.can_approve = true)
      )
  );
END;
$$;

-- 4. Perbarui Policy RLS untuk tabel yang mendukung operasi INSERT (write), UPDATE (edit), dan DELETE (delete)

-- 4a. coa_accounts
DROP POLICY IF EXISTS "coa_authenticated_write" ON public.coa_accounts;
DROP POLICY IF EXISTS "coa_authenticated_insert" ON public.coa_accounts;
DROP POLICY IF EXISTS "coa_authenticated_update" ON public.coa_accounts;
DROP POLICY IF EXISTS "coa_authenticated_delete" ON public.coa_accounts;

CREATE POLICY "coa_authenticated_insert" ON public.coa_accounts
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('accounting', '/accounting/coa', 'write'));

CREATE POLICY "coa_authenticated_update" ON public.coa_accounts
  FOR UPDATE TO authenticated
  USING (public.has_page_access('accounting', '/accounting/coa', 'edit'))
  WITH CHECK (public.has_page_access('accounting', '/accounting/coa', 'edit'));

CREATE POLICY "coa_authenticated_delete" ON public.coa_accounts
  FOR DELETE TO authenticated
  USING (public.has_page_access('accounting', '/accounting/coa', 'delete'));

-- 4b. admins & admin_page_acl
DROP POLICY IF EXISTS "admins_manage_policy" ON public.admins;
CREATE POLICY "admins_manage_policy" ON public.admins
  FOR ALL TO authenticated
  USING (
    public.has_page_access('setting', '/setting/admins', 'write')
    OR public.has_page_access('setting', '/setting/admins', 'edit')
    OR public.has_page_access('setting', '/setting/admins', 'delete')
  )
  WITH CHECK (
    public.has_page_access('setting', '/setting/admins', 'write')
    OR public.has_page_access('setting', '/setting/admins', 'edit')
  );

DROP POLICY IF EXISTS "page_acl_manage" ON public.admin_page_acl;
CREATE POLICY "page_acl_manage" ON public.admin_page_acl
  FOR ALL TO authenticated
  USING (
    public.has_page_access('setting', '/setting/admins', 'write')
    OR public.has_page_access('setting', '/setting/admins', 'edit')
    OR public.has_page_access('setting', '/setting/admins', 'delete')
  )
  WITH CHECK (
    public.has_page_access('setting', '/setting/admins', 'write')
    OR public.has_page_access('setting', '/setting/admins', 'edit')
  );

-- 4c. dynamic_forms & form_fields (izinkan write, edit, atau delete)
DROP POLICY IF EXISTS "forms_admin_all" ON public.dynamic_forms;
CREATE POLICY "forms_admin_all" ON public.dynamic_forms
  FOR ALL TO authenticated
  USING (
    public.has_page_access('form', '/form', 'read')
    OR public.has_page_access('form', '/form', 'edit')
    OR public.has_page_access('form', '/form', 'delete')
  )
  WITH CHECK (
    public.has_page_access('form', '/form', 'write')
    OR public.has_page_access('form', '/form', 'edit')
  );

DROP POLICY IF EXISTS "form_fields_admin_all" ON public.form_fields;
CREATE POLICY "form_fields_admin_all" ON public.form_fields
  FOR ALL TO authenticated
  USING (
    public.has_page_access('form', '/form', 'read')
    OR public.has_page_access('form', '/form', 'edit')
    OR public.has_page_access('form', '/form', 'delete')
  )
  WITH CHECK (
    public.has_page_access('form', '/form', 'write')
    OR public.has_page_access('form', '/form', 'edit')
  );

-- 4d. finance_transactions update
DROP POLICY IF EXISTS "finance_tx_update" ON public.finance_transactions;
CREATE POLICY "finance_tx_update" ON public.finance_transactions
  FOR UPDATE TO authenticated
  USING (
    public.has_page_access('finance', '/finance/transactions', 'write')
    OR public.has_page_access('finance', '/finance/transactions', 'edit')
    OR public.has_page_access('finance', '/finance/pending', 'approve')
  )
  WITH CHECK (
    public.has_page_access('finance', '/finance/transactions', 'write')
    OR public.has_page_access('finance', '/finance/transactions', 'edit')
    OR public.has_page_access('finance', '/finance/pending', 'approve')
  );
