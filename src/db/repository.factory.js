import { getWatermelonDatabase } from '@watermelon/index';
import { generateLocalRecordId } from '@/lib/id-generator';

const memoryStore = new Map();

function getMemoryBucket(tableName) {
  if (!memoryStore.has(tableName)) {
    memoryStore.set(tableName, new Map());
  }
  return memoryStore.get(tableName);
}

/**
 * Abstraksi Repository Offline-First untuk penulisan instan ke WatermelonDB
 * dan pencatatan antrean sinkronisasi (sync_queue_items).
 */
export function createOfflineRepository(tableName) {
  return {
    async listAll() {
      const db = getWatermelonDatabase();
      if (db) {
        try {
          const rows = await db.get(tableName).query().fetch();
          return rows.map((r) => ({ id: r.id, ...r._raw }));
        } catch {
          // Fallback ke memori lokal
        }
      }
      return Array.from(getMemoryBucket(tableName).values());
    },

    async insertOffline(payload, enqueueSync = true) {
      const id = payload.id || generateLocalRecordId();
      const now = Date.now();
      const recordData = {
        ...payload,
        id,
        created_at: payload.created_at || now,
        updated_at: now,
      };

      const db = getWatermelonDatabase();
      if (db) {
        try {
          await db.write(async () => {
            await db.get(tableName).create((rec) => {
              rec._raw.id = id;
              for (const [k, v] of Object.entries(recordData)) {
                if (k !== 'id' && v !== undefined) {
                  rec._setRaw(k, typeof v === 'object' ? JSON.stringify(v) : v);
                }
              }
            });

            if (enqueueSync && tableName !== 'sync_queue_items') {
              await db.get('sync_queue_items').create((q) => {
                q._setRaw('target_table', tableName);
                q._setRaw('record_id', id);
                q._setRaw('operation', 'create');
                q._setRaw('payload_json', JSON.stringify(recordData));
                q._setRaw('retry_count', 0);
                q._setRaw('queued_at', now);
              });
            }
          });
          return recordData;
        } catch {
          // Fallback ke memori lokal
        }
      }

      getMemoryBucket(tableName).set(id, recordData);
      return recordData;
    },

    async removeLocal(id) {
      const db = getWatermelonDatabase();
      if (db) {
        try {
          await db.write(async () => {
            const rec = await db.get(tableName).find(id);
            await rec.destroyPermanently();
          });
        } catch {
          // Abaikan apabila belum tersimpan di lokal
        }
      }
      getMemoryBucket(tableName).delete(id);
    },
  };
}
