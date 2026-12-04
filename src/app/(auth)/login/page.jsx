'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { loginCredentialsSchema } from '@/schemas/common.schema';
import { loginWithCredentialsAction } from '@/actions/auth.action';

function resolveSafeNextPath(rawNext) {
  if (typeof rawNext !== 'string') return '/';
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('://') ||
    trimmed.startsWith('/login')
  ) {
    return '/';
  }
  return trimmed;
}

/**
 * Halaman Login CMS Admin dengan Tombol Switch untuk berpindah antara
 * input Email <-> input Username (data tetap terautentikasi ke Supabase Auth).
 */
function AdminLoginForm() {
  const searchParams = useSearchParams();
  const [identifierType, setIdentifierType] = useState('email'); // 'email' | 'username'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSwitchMode = (nextMode) => {
    setIdentifierType(nextMode);
    setIdentifier('');
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const clientValidation = loginCredentialsSchema.safeParse({
      identifierType,
      identifier,
      password,
    });

    if (!clientValidation.success) {
      setErrorMsg(clientValidation.error.issues[0]?.message || 'Periksa kembali input Anda.');
      return;
    }

    setLoading(true);
    try {
      const res = await loginWithCredentialsAction(clientValidation.data);
      if (!res.ok) {
        setErrorMsg(res.error || 'Kredensial masuk tidak valid.');
        return;
      }
      const safeNext = resolveSafeNextPath(searchParams.get('next'));
      window.location.replace(safeNext);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      title="Masuk ke Panel Administrasi"
      subtitle="Gunakan akun Email atau Username yang terdaftar pada sistem autentikasi."
    >
      <div className="mb-5">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          Metode Identifikasi
        </p>
        {/* Tombol Switch Email <-> Username */}
        <div
          role="tablist"
          aria-label="Pilih mode masuk Email atau Username"
          className="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-surface-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={identifierType === 'email'}
            onClick={() => handleSwitchMode('email')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
              identifierType === 'email'
                ? 'bg-surface text-accent shadow-xs border border-border-subtle'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Icon name="Mail" size={14} />
            <span>Email</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={identifierType === 'username'}
            onClick={() => handleSwitchMode('username')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
              identifierType === 'username'
                ? 'bg-surface text-accent shadow-xs border border-border-subtle'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Icon name="User" size={14} />
            <span>Username</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {identifierType === 'email' ? (
          <Input
            label="Alamat Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="nama@institusi.id"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        ) : (
          <Input
            label="Username Admin"
            name="username"
            type="text"
            autoComplete="username"
            required
            placeholder="superadmin"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value.toLowerCase())}
          />
        )}

        <Input
          label="Kata Sandi"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Masukkan kata sandi Anda"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-md border border-danger bg-surface px-3 py-2 text-xs font-medium text-danger">
            <Icon name="AlertCircle" size={14} />
            <span>{errorMsg}</span>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={loading}>
          <Icon name="Lock" size={15} />
          <span>
            {identifierType === 'email' ? 'Masuk dengan Email' : 'Masuk dengan Username'}
          </span>
        </Button>
      </form>
    </Card>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <Card
          title="Masuk ke Panel Administrasi"
          subtitle="Memuat formulir autentikasi..."
        >
          <div className="h-48 animate-pulse rounded-md bg-surface-muted" />
        </Card>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
