/**
 * Daftar aktivasi modul tingkat produk (Milik src/core/).
 * Dibaca oleh src/proxy.js (Route Guard) dan generator sidebar dinamis.
 */
export const MODULE_REGISTRY = {
  finance: {
    id: 'finance',
    basePath: '/finance',
    enabled: true,
    locked: false,
  },
  accounting: {
    id: 'accounting',
    basePath: '/accounting',
    enabled: true,
    locked: false,
  },
  form: {
    id: 'form',
    basePath: '/form',
    enabled: true,
    locked: false,
  },
  qrcode: {
    id: 'qrcode',
    basePath: '/qrcode',
    enabled: true,
    locked: false,
  },
  ai: {
    id: 'ai',
    basePath: '/ai',
    enabled: true,
    locked: false,
  },
  setting: {
    id: 'setting',
    basePath: '/setting',
    enabled: true,
    locked: true, // Modul setting selalu aktif agar superadmin dapat mengelola modul lain
  },
};

export function isModuleEnabled(moduleId, runtimeOverrides = null) {
  const entry = MODULE_REGISTRY[moduleId];
  if (!entry) return false;
  if (entry.locked) return true;
  if (runtimeOverrides && typeof runtimeOverrides[moduleId] === 'boolean') {
    return runtimeOverrides[moduleId];
  }
  return Boolean(entry.enabled);
}

export function resolveModuleFromPath(pathname = '/') {
  if (pathname.startsWith('/f/')) {
    return 'form';
  }
  for (const mod of Object.values(MODULE_REGISTRY)) {
    if (pathname === mod.basePath || pathname.startsWith(`${mod.basePath}/`)) {
      return mod.id;
    }
  }
  return null;
}

export function isRouteAllowedByRegistry(pathname = '/', runtimeOverrides = null) {
  const moduleId = resolveModuleFromPath(pathname);
  if (!moduleId) return true;
  return isModuleEnabled(moduleId, runtimeOverrides);
}

export function getActiveModuleIds(runtimeOverrides = null) {
  return Object.keys(MODULE_REGISTRY).filter((id) => isModuleEnabled(id, runtimeOverrides));
}
