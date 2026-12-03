-- ============================================================================
-- MIGRATION 004: STRICT ROW LEVEL SECURITY (RLS) & SUPERADMIN BYPASS
-- Seluruh tabel WAJIB ENABLE ROW LEVEL SECURITY (Default Deny).
-- Role khusus Superadmin (is_superadmin = true) bebas hambatan di seluruh RLS.
-- ============================================================================

-- 1. Helper Functions RBAC & Superadmin
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins a
    WHERE a.id = auth.uid()
      AND a.is_superadmin = true
      AND a.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins a
    WHERE a.id = auth.uid()
      AND a.is_active = true
  );
$$;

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
        (p_action = 'approve' AND acl.can_approve = true)
      )
  );
END;
$$;

-- 2. Aktifkan RLS di Seluruh Tabel Inti
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_module_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_page_acl ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coa_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dynamic_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.print_templates ENABLE ROW LEVEL SECURITY;

-- 3. Policies: admins, admin_module_permissions, admin_page_acl
DROP POLICY IF EXISTS "admins_select_policy" ON public.admins;
CREATE POLICY "admins_select_policy" ON public.admins
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_page_access('setting', '/setting/admins', 'read'));

DROP POLICY IF EXISTS "admins_manage_policy" ON public.admins;
CREATE POLICY "admins_manage_policy" ON public.admins
  FOR ALL TO authenticated
  USING (public.has_page_access('setting', '/setting/admins', 'write'))
  WITH CHECK (public.has_page_access('setting', '/setting/admins', 'write'));

DROP POLICY IF EXISTS "module_perm_select" ON public.admin_module_permissions;
CREATE POLICY "module_perm_select" ON public.admin_module_permissions
  FOR SELECT TO authenticated
  USING (admin_id = auth.uid() OR public.has_page_access('setting', '/setting/admins', 'read'));

DROP POLICY IF EXISTS "module_perm_manage" ON public.admin_module_permissions;
CREATE POLICY "module_perm_manage" ON public.admin_module_permissions
  FOR ALL TO authenticated
  USING (public.has_page_access('setting', '/setting/admins', 'write'))
  WITH CHECK (public.has_page_access('setting', '/setting/admins', 'write'));

DROP POLICY IF EXISTS "page_acl_select" ON public.admin_page_acl;
CREATE POLICY "page_acl_select" ON public.admin_page_acl
  FOR SELECT TO authenticated
  USING (admin_id = auth.uid() OR public.has_page_access('setting', '/setting/admins', 'read'));

DROP POLICY IF EXISTS "page_acl_manage" ON public.admin_page_acl;
CREATE POLICY "page_acl_manage" ON public.admin_page_acl
  FOR ALL TO authenticated
  USING (public.has_page_access('setting', '/setting/admins', 'write'))
  WITH CHECK (public.has_page_access('setting', '/setting/admins', 'write'));

-- 4. Policies: audit_logs (Append-only)
DROP POLICY IF EXISTS "audit_logs_select" ON public.audit_logs;
CREATE POLICY "audit_logs_select" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.has_page_access('setting', '/setting', 'read'));

DROP POLICY IF EXISTS "audit_logs_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_insert" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_admin());

-- 5. Policies: coa_accounts & accounting_settings
DROP POLICY IF EXISTS "coa_public_payment_methods" ON public.coa_accounts;
CREATE POLICY "coa_public_payment_methods" ON public.coa_accounts
  FOR SELECT TO anon
  USING (is_payment_method = true AND is_active = true);

DROP POLICY IF EXISTS "coa_authenticated_read" ON public.coa_accounts;
CREATE POLICY "coa_authenticated_read" ON public.coa_accounts
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "coa_authenticated_write" ON public.coa_accounts;
CREATE POLICY "coa_authenticated_write" ON public.coa_accounts
  FOR ALL TO authenticated
  USING (public.has_page_access('accounting', '/accounting/coa', 'write'))
  WITH CHECK (public.has_page_access('accounting', '/accounting/coa', 'write'));

DROP POLICY IF EXISTS "accounting_settings_read" ON public.accounting_settings;
CREATE POLICY "accounting_settings_read" ON public.accounting_settings
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "accounting_settings_write" ON public.accounting_settings;
CREATE POLICY "accounting_settings_write" ON public.accounting_settings
  FOR ALL TO authenticated
  USING (public.has_page_access('setting', '/setting/modules', 'write'))
  WITH CHECK (public.has_page_access('setting', '/setting/modules', 'write'));

-- 6. Policies: finance_transactions
DROP POLICY IF EXISTS "finance_tx_read" ON public.finance_transactions;
CREATE POLICY "finance_tx_read" ON public.finance_transactions
  FOR SELECT TO authenticated
  USING (public.has_page_access('finance', '/finance/transactions', 'read') OR public.has_page_access('finance', '/finance', 'read'));

DROP POLICY IF EXISTS "finance_tx_insert" ON public.finance_transactions;
CREATE POLICY "finance_tx_insert" ON public.finance_transactions
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('finance', '/finance/transactions', 'write') OR public.has_page_access('finance', '/finance/pending', 'approve'));

DROP POLICY IF EXISTS "finance_tx_update" ON public.finance_transactions;
CREATE POLICY "finance_tx_update" ON public.finance_transactions
  FOR UPDATE TO authenticated
  USING (public.has_page_access('finance', '/finance/transactions', 'write') OR public.has_page_access('finance', '/finance/pending', 'approve'))
  WITH CHECK (public.has_page_access('finance', '/finance/transactions', 'write') OR public.has_page_access('finance', '/finance/pending', 'approve'));

-- 7. Policies: journal_entries & journal_lines (Insert & Select only; Update/Delete diblokir trigger)
DROP POLICY IF EXISTS "journal_entries_read" ON public.journal_entries;
CREATE POLICY "journal_entries_read" ON public.journal_entries
  FOR SELECT TO authenticated
  USING (public.has_page_access('accounting', '/accounting/journal', 'read') OR public.has_page_access('accounting', '/accounting', 'read'));

DROP POLICY IF EXISTS "journal_entries_insert" ON public.journal_entries;
CREATE POLICY "journal_entries_insert" ON public.journal_entries
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('accounting', '/accounting/journal', 'write'));

DROP POLICY IF EXISTS "journal_lines_read" ON public.journal_lines;
CREATE POLICY "journal_lines_read" ON public.journal_lines
  FOR SELECT TO authenticated
  USING (public.has_page_access('accounting', '/accounting/journal', 'read') OR public.has_page_access('accounting', '/accounting', 'read'));

DROP POLICY IF EXISTS "journal_lines_insert" ON public.journal_lines;
CREATE POLICY "journal_lines_insert" ON public.journal_lines
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('accounting', '/accounting/journal', 'write'));

-- 8. Policies: dynamic_forms, form_fields, form_submissions
DROP POLICY IF EXISTS "forms_public_read_published" ON public.dynamic_forms;
CREATE POLICY "forms_public_read_published" ON public.dynamic_forms
  FOR SELECT TO anon
  USING (is_published = true);

DROP POLICY IF EXISTS "forms_admin_all" ON public.dynamic_forms;
CREATE POLICY "forms_admin_all" ON public.dynamic_forms
  FOR ALL TO authenticated
  USING (public.has_page_access('form', '/form', 'read'))
  WITH CHECK (public.has_page_access('form', '/form', 'write'));

DROP POLICY IF EXISTS "form_fields_public_read" ON public.form_fields;
CREATE POLICY "form_fields_public_read" ON public.form_fields
  FOR SELECT TO anon
  USING (EXISTS (SELECT 1 FROM public.dynamic_forms f WHERE f.id = form_id AND f.is_published = true));

DROP POLICY IF EXISTS "form_fields_admin_all" ON public.form_fields;
CREATE POLICY "form_fields_admin_all" ON public.form_fields
  FOR ALL TO authenticated
  USING (public.has_page_access('form', '/form', 'read'))
  WITH CHECK (public.has_page_access('form', '/form', 'write'));

DROP POLICY IF EXISTS "public_insert_pending_only" ON public.form_submissions;
CREATE POLICY "public_insert_pending_only" ON public.form_submissions
  FOR INSERT TO anon
  WITH CHECK (
    status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.dynamic_forms f
      WHERE f.id = form_id AND f.is_published = true
    )
  );

DROP POLICY IF EXISTS "submissions_admin_read" ON public.form_submissions;
CREATE POLICY "submissions_admin_read" ON public.form_submissions
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('form', '/form', 'read')
    OR public.has_page_access('finance', '/finance/pending', 'read')
  );

DROP POLICY IF EXISTS "submissions_admin_approve" ON public.form_submissions;
CREATE POLICY "submissions_admin_approve" ON public.form_submissions
  FOR UPDATE TO authenticated
  USING (public.has_page_access('finance', '/finance/pending', 'approve'))
  WITH CHECK (public.has_page_access('finance', '/finance/pending', 'approve'));

-- 9. Policies: print_templates
DROP POLICY IF EXISTS "templates_admin_read" ON public.print_templates;
CREATE POLICY "templates_admin_read" ON public.print_templates
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('finance', '/finance/documents', 'read')
    OR public.has_page_access('setting', '/setting/template-designer', 'read')
  );

DROP POLICY IF EXISTS "templates_admin_write" ON public.print_templates;
CREATE POLICY "templates_admin_write" ON public.print_templates
  FOR ALL TO authenticated
  USING (public.has_page_access('setting', '/setting/template-designer', 'write'))
  WITH CHECK (public.has_page_access('setting', '/setting/template-designer', 'write'));
