import { financeManifest } from '@modules/finance/manifest';
import { accountingManifest } from '@modules/accounting/manifest';
import { formManifest } from '@modules/form/manifest';
import { qrcodeManifest } from '@modules/qrcode/manifest';
import { aiManifest } from '@modules/ai/manifest';
import { settingManifest } from '@modules/setting/manifest';
import { isModuleEnabled } from './registry';

const ALL_MANIFESTS = [
  financeManifest,
  accountingManifest,
  formManifest,
  qrcodeManifest,
  aiManifest,
  settingManifest,
].sort((a, b) => a.order - b.order);

export function getAllModuleManifests() {
  return ALL_MANIFESTS;
}

export function getEnabledModuleManifests(runtimeOverrides = null) {
  return ALL_MANIFESTS.filter((manifest) => isModuleEnabled(manifest.id, runtimeOverrides));
}

export function getModuleManifestById(moduleId) {
  return ALL_MANIFESTS.find((manifest) => manifest.id === moduleId) || null;
}
