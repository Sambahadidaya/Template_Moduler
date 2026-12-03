'use server';

import { getActiveModuleIds } from '@core/modules/registry';

export async function checkSystemHealthAction() {
  return {
    ok: true,
    mode: 'supabase_cloud',
    activeModules: getActiveModuleIds(),
    checkedAt: new Date().toISOString(),
  };
}
