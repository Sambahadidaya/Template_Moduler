'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Badge } from '@ui/Badge';
import { Modal } from '@ui/Modal';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import {
  createAdminAccountAction,
  deleteAdminAccountAction,
  updateAdminAccessAction,
} from '../actions/admin-rbac.action';

export function AdminPermissionMatrix({
  initialAdmins = [],
  routesCatalog = [],
  defaultAclTemplate = [],
  currentAdminId = '',
  isCurrentUserSuperadmin = false,
}) {
  const [admins, setAdmins] = useState(initialAdmins);
  const [selectedAdminId, setSelectedAdminId] = useState(initialAdmins[0]?.id || null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingAdmin, setDeletingAdmin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [newAdminForm, setNewAdminForm] = useState({
    full_name: '',
    username: '',
    email: '',
    password: '',
    role_name: '',
    is_superadmin: false,
  });

  const selectedAdmin = admins.find((a) => a.id === selectedAdminId) || null;

  const getAclRow = (admin, routeItem) => {
    const found = (admin?.admin_page_acl || []).find(
      (acl) => acl.page_path === routeItem.page_path
    );
    return (
      found || {
        module_id: routeItem.module_id,
        page_path: routeItem.page_path,
        can_read: false,
        can_write: false,
        can_edit: false,
        can_delete: false,
        can_approve: false,
      }
    );
  };

  const toggleAclPermission = (routeItem, field) => {
    if (!selectedAdmin || selectedAdmin.is_superadmin) return;

    setAdmins((prev) =>
      prev.map((adm) => {
        if (adm.id !== selectedAdmin.id) return adm;
        const currentList = Array.isArray(adm.admin_page_acl) ? [...adm.admin_page_acl] : [];
        const idx = currentList.findIndex((item) => item.page_path === routeItem.page_path);
        if (idx >= 0) {
          const nextValue = !currentList[idx][field];
          currentList[idx] = {
            ...currentList[idx],
            [field]: nextValue,
            ...(nextValue && field !== 'can_read' ? { can_read: true } : {}),
          };
        } else {
          currentList.push({
            module_id: routeItem.module_id,
            page_path: routeItem.page_path,
            can_read: true,
            can_write: field === 'can_write',
            can_edit: field === 'can_edit',
            can_delete: field === 'can_delete',
            can_approve: field === 'can_approve',
          });
        }
        return { ...adm, admin_page_acl: currentList };
      })
    );
  };

  const updateSelectedRoleName = (value) => {
    if (!selectedAdmin) return;
    setAdmins((prev) =>
      prev.map((adm) => (adm.id === selectedAdmin.id ? { ...adm, role_name: value } : adm))
    );
  };

  const toggleSuperadminRole = () => {
    if (!selectedAdmin) return;
    setAdmins((prev) =>
      prev.map((adm) =>
        adm.id === selectedAdmin.id ? { ...adm, is_superadmin: !adm.is_superadmin } : adm
      )
    );
  };

  const handleSaveSelectedAcl = async () => {
    if (!selectedAdmin) return;
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const normalizedRoleName =
        String(selectedAdmin.role_name || '').trim() ||
        (selectedAdmin.is_superadmin ? 'Superadmin' : 'Admin');
      const res = await updateAdminAccessAction({
        admin_id: selectedAdmin.id,
        role_name: normalizedRoleName,
        is_superadmin: Boolean(selectedAdmin.is_superadmin),
        is_active: Boolean(selectedAdmin.is_active),
        page_acl: (selectedAdmin.admin_page_acl || []).map((item) => ({
          module_id: item.module_id,
          page_path: item.page_path,
          can_read: Boolean(item.can_read),
          can_write: Boolean(item.can_write),
          can_edit: Boolean(item.can_edit),
          can_delete: Boolean(item.can_delete),
          can_approve: Boolean(item.can_approve),
        })),
      });
      if (res.ok) {
        setAdmins((prev) =>
          prev.map((adm) =>
            adm.id === selectedAdmin.id ? { ...adm, role_name: normalizedRoleName } : adm
          )
        );
        setFeedback({ type: 'success', text: 'Nama role & hak akses berhasil disimpan.' });
      } else {
        setFeedback({ type: 'danger', text: res.error || 'Gagal menyimpan hak akses.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const resolvedRoleName =
        String(newAdminForm.role_name || '').trim() ||
        (newAdminForm.is_superadmin ? 'Superadmin' : 'Admin');
      const res = await createAdminAccountAction({
        ...newAdminForm,
        role_name: resolvedRoleName,
        page_acl: newAdminForm.is_superadmin ? [] : defaultAclTemplate,
      });

      if (!res.ok) {
        setFeedback({ type: 'danger', text: res.error });
        return;
      }

      setAdmins((prev) => [...prev, res.admin]);
      setSelectedAdminId(res.admin.id);
      setModalOpen(false);
      setNewAdminForm({
        full_name: '',
        username: '',
        email: '',
        password: '',
        role_name: '',
        is_superadmin: false,
      });
      setFeedback({
        type: 'success',
        text: `Akun @${res.admin.username} (${res.admin.role_name}) berhasil dibuat.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const exportAdminRows = admins.map((a) => ({
    full_name: a.full_name,
    username: `@${a.username}`,
    email: a.email,
    role: a.role_name || (a.is_superadmin ? 'Superadmin' : 'Admin'),
    status: a.is_active ? 'Aktif' : 'Nonaktif',
  }));

  return (
    <div className="space-y-4">
      {feedback.text && (
        <div
          className={`rounded-md border px-3.5 py-2 text-xs font-medium ${
            feedback.type === 'danger'
              ? 'border-danger text-danger bg-surface'
              : 'border-border-strong text-text-primary bg-surface'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card
          title="Daftar Akun Admin"
          subtitle="Login via Email maupun Username"
          className="lg:col-span-4"
          actions={
            <div className="flex items-center gap-1.5">
              <ExportMenu
                moduleId="setting"
                pagePath="/setting/admins"
                title="Daftar Akun Administrator"
                filenameBase="daftar-admin"
                columns={[
                  { key: 'full_name', header: 'Nama Lengkap', widthWeight: 1.6 },
                  { key: 'username', header: 'Username', widthWeight: 1.2 },
                  { key: 'email', header: 'Email', widthWeight: 1.8 },
                  { key: 'role', header: 'Peran', widthWeight: 1 },
                  { key: 'status', header: 'Status', widthWeight: 0.8 },
                ]}
                rows={exportAdminRows}
              />
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Icon name="UserPlus" size={14} />
                <span>Tambah</span>
              </Button>
            </div>
          }
        >
          <div className="space-y-2">
            {admins.map((adm) => {
              const isSelected = adm.id === selectedAdminId;
              return (
                <button
                  key={adm.id}
                  type="button"
                  onClick={() => setSelectedAdminId(adm.id)}
                  className={`w-full rounded-md border p-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-accent bg-surface-muted'
                      : 'border-border-subtle bg-surface hover:bg-surface-muted'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text-primary">{adm.full_name}</span>
                    <Badge variant={adm.is_superadmin ? 'primary' : 'neutral'}>
                      {adm.role_name || (adm.is_superadmin ? 'Superadmin' : 'Admin')}
                    </Badge>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-text-secondary">@{adm.username}</p>
                  <p className="text-[11px] text-text-muted">{adm.email}</p>
                </button>
              );
            })}
          </div>
        </Card>

        <Card
          title={selectedAdmin ? `Matriks Izin: ${selectedAdmin.full_name}` : 'Pilih Admin'}
          subtitle={
            selectedAdmin?.is_superadmin
              ? 'Superadmin memiliki akses penuh tanpa dibatasi RLS maupun RBAC.'
              : 'Atur nama role serta izin Baca, Tulis, Edit, Hapus, dan Approve per halaman.'
          }
          className="lg:col-span-8"
          actions={
            selectedAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={
                    selectedAdmin.id === currentAdminId ||
                    (selectedAdmin.is_superadmin && !isCurrentUserSuperadmin) ||
                    (selectedAdmin.is_superadmin &&
                      admins.filter((a) => a.is_superadmin && a.is_active).length <= 1)
                  }
                  title={
                    selectedAdmin.id === currentAdminId
                      ? 'Tidak dapat menghapus akun yang sedang login'
                      : 'Hapus akun admin secara permanen'
                  }
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <Icon name="Trash2" size={14} />
                  <span>Hapus Akun</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={toggleSuperadminRole}>
                  <Icon name="ShieldCheck" size={14} />
                  <span>
                    {selectedAdmin.is_superadmin ? 'Ke Admin Reguler' : 'Ke Superadmin'}
                  </span>
                </Button>
                <Button size="sm" loading={saving} onClick={handleSaveSelectedAcl}>
                  <Icon name="Save" size={14} />
                  <span>Simpan Izin</span>
                </Button>
              </div>
            )
          }
        >
          {selectedAdmin && (
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-12 items-end rounded-md border border-border-subtle bg-surface-muted/60 p-3">
              <div className="sm:col-span-7">
                <Input
                  label="Nama Role / Jabatan Admin"
                  placeholder="Contoh: Bendahara, Staf Keuangan, Operator Form"
                  maxLength={60}
                  value={selectedAdmin.role_name || ''}
                  onChange={(e) => updateSelectedRoleName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-5 text-[11px] text-text-muted leading-relaxed">
                Label role ini ditampilkan pada daftar admin dan topbar. Klik{' '}
                <strong className="text-text-primary">Simpan Izin</strong> untuk menyimpan perubahan.
              </div>
            </div>
          )}

          {selectedAdmin?.is_superadmin ? (
            <div className="rounded-md border border-border-strong bg-surface-muted p-4 text-xs text-text-primary space-y-1">
              <p className="font-semibold">Hak Akses Superadmin Aktif</p>
              <p className="text-text-secondary leading-relaxed">
                Akun <strong>@{selectedAdmin.username}</strong> ({selectedAdmin.email}) melewati seluruh kebijakan Row Level Security (RLS) dan RBAC halaman pada semua modul.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border-subtle">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted text-text-secondary">
                    <th className="px-3 py-2 font-semibold">Modul & Halaman</th>
                    <th className="px-2.5 py-2 text-center font-semibold">Baca</th>
                    <th className="px-2.5 py-2 text-center font-semibold">Tulis</th>
                    <th className="px-2.5 py-2 text-center font-semibold">Edit</th>
                    <th className="px-2.5 py-2 text-center font-semibold">Hapus</th>
                    <th className="px-2.5 py-2 text-center font-semibold">Approve</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {routesCatalog.map((routeItem) => {
                    const acl = getAclRow(selectedAdmin, routeItem);
                    return (
                      <tr key={routeItem.page_path} className="hover:bg-surface-muted/60">
                        <td className="px-3 py-2">
                          <p className="font-medium text-text-primary">{routeItem.label}</p>
                          <p className="font-mono text-[11px] text-text-muted">
                            {routeItem.page_path}
                          </p>
                        </td>
                        {['can_read', 'can_write', 'can_edit', 'can_delete', 'can_approve'].map(
                          (permKey) => (
                            <td key={permKey} className="px-2.5 py-2 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(acl[permKey])}
                                onChange={() => toggleAclPermission(routeItem, permKey)}
                                className="h-4 w-4 accent-accent cursor-pointer"
                              />
                            </td>
                          )
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Buat Akun Admin / Superadmin"
        description="Akun terdaftar ke Supabase Auth dan dapat masuk via Email ataupun Username."
      >
        <form onSubmit={handleCreateAdmin} className="space-y-3.5">
          <Input
            label="Nama Lengkap"
            name="full_name"
            required
            placeholder="Contoh: Rina Kusuma"
            value={newAdminForm.full_name}
            onChange={(e) => setNewAdminForm((p) => ({ ...p, full_name: e.target.value }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Username"
              name="username"
              required
              placeholder="rina.finance"
              value={newAdminForm.username}
              onChange={(e) =>
                setNewAdminForm((p) => ({ ...p, username: e.target.value.toLowerCase() }))
              }
            />
            <Input
              label="Email"
              name="email"
              type="email"
              required
              placeholder="rina@organisasi.id"
              value={newAdminForm.email}
              onChange={(e) => setNewAdminForm((p) => ({ ...p, email: e.target.value }))}
            />
          </div>
          <Input
            label="Nama Role / Jabatan Admin"
            name="role_name"
            required
            maxLength={60}
            placeholder="Contoh: Bendahara, Staf Akuntansi, Operator Form"
            value={newAdminForm.role_name}
            onChange={(e) => setNewAdminForm((p) => ({ ...p, role_name: e.target.value }))}
          />
          <Input
            label="Kata Sandi Awal"
            name="password"
            type="password"
            required
            minLength={8}
            placeholder="Minimal 8 karakter"
            value={newAdminForm.password}
            onChange={(e) => setNewAdminForm((p) => ({ ...p, password: e.target.value }))}
          />

          <label className="flex items-start gap-2.5 rounded-md border border-border-subtle bg-surface-muted p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={newAdminForm.is_superadmin}
              onChange={(e) => {
                const checked = e.target.checked;
                setNewAdminForm((p) => ({
                  ...p,
                  is_superadmin: checked,
                  role_name:
                    checked && (!p.role_name.trim() || p.role_name.trim().toLowerCase() === 'admin')
                      ? 'Superadmin'
                      : p.role_name,
                }));
              }}
              className="mt-0.5 h-4 w-4 accent-accent"
            />
            <div className="text-xs">
              <p className="font-semibold text-text-primary">Tetapkan sebagai Superadmin</p>
              <p className="text-text-muted">
                Akses penuh ke seluruh modul tanpa terhalang kebijakan RLS maupun RBAC.
              </p>
            </div>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              <Icon name="Check" size={14} />
              <span>Simpan Akun</span>
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteDialog
        open={deleteDialogOpen && Boolean(selectedAdmin)}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={async () => {
          if (!selectedAdmin) return;
          setDeletingAdmin(true);
          setFeedback({ type: '', text: '' });
          try {
            const res = await deleteAdminAccountAction({ admin_id: selectedAdmin.id });
            if (!res?.ok) {
              setFeedback({ type: 'danger', text: res?.error || 'Gagal menghapus akun admin.' });
              return;
            }
            const remaining = admins.filter((a) => a.id !== selectedAdmin.id);
            setAdmins(remaining);
            setSelectedAdminId(remaining[0]?.id || null);
            setDeleteDialogOpen(false);
            setFeedback({
              type: 'success',
              text: `Akun @${selectedAdmin.username} (${selectedAdmin.email}) berhasil dihapus permanen.`,
            });
          } finally {
            setDeletingAdmin(false);
          }
        }}
        title="Peringatan Hapus Akun Admin"
        entityLabel={
          selectedAdmin ? `${selectedAdmin.full_name} (@${selectedAdmin.username})` : ''
        }
        impactItems={[
          'Akun login pada Supabase Auth (auth.users) akan dihapus permanen.',
          'Profil admin dan seluruh matriks hak akses RBAC per halaman ikut terhapus.',
          'Riwayat jejak Audit Log lama dari admin ini tetap terjaga (actor_id di-set NULL).',
        ]}
        submitting={deletingAdmin}
      />
    </div>
  );
}
