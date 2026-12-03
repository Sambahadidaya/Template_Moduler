import { synchronize } from '@nozbe/watermelondb/sync';
import { getWatermelonDatabase } from '@watermelon/index';
import { pullChangesAction, pushChangesAction } from '@/actions/sync.action';
import { resolveRecordConflict } from './conflict-resolver';

let isSyncRunning = false;

/**
 * Menjalankan protokol sinkronisasi dua arah WatermelonDB <-> Next.js Server Actions
 * tanpa REST API internal.
 */
export async function runOfflineSyncEngine() {
  if (isSyncRunning) {
    return { status: 'busy', syncedAt: null };
  }

  const db = getWatermelonDatabase();
  if (!db) {
    return { status: 'unavailable', syncedAt: null };
  }

  isSyncRunning = true;
  try {
    await synchronize({
      database: db,
      pullChanges: async ({ lastPulledAt, schemaVersion }) => {
        const res = await pullChangesAction({ lastPulledAt, schemaVersion });
        if (!res?.ok) {
          throw new Error(res?.error || 'Gagal menarik perubahan dari server.');
        }
        return {
          changes: res.changes,
          timestamp: res.timestamp,
        };
      },
      pushChanges: async ({ changes, lastPulledAt }) => {
        const res = await pushChangesAction({ changes, lastPulledAt });
        if (!res?.ok) {
          throw new Error(res?.error || 'Gagal mengirim perubahan ke server.');
        }
      },
      conflictResolver: (table, local, remote) => resolveRecordConflict(table, local, remote),
      migrationsEnabledAtVersion: 1,
    });

    return {
      status: 'synced',
      syncedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      status: 'error',
      error: err?.message || 'Sinkronisasi tertunda',
      syncedAt: null,
    };
  } finally {
    isSyncRunning = false;
  }
}
