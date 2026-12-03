import { Database } from '@nozbe/watermelondb';
import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';
import { watermelonSchema } from './schema';
import { watermelonMigrations } from './migrations';
import { CoaAccount } from './models/CoaAccount';
import { FinanceTransaction } from './models/FinanceTransaction';
import { JournalEntry } from './models/JournalEntry';
import { DynamicForm } from './models/DynamicForm';
import { FormSubmission } from './models/FormSubmission';
import { PrintTemplate } from './models/PrintTemplate';
import { SyncQueueItem } from './models/SyncQueueItem';

let dbInstance = null;

export const WATERMELON_MODELS = [
  CoaAccount,
  FinanceTransaction,
  JournalEntry,
  DynamicForm,
  FormSubmission,
  PrintTemplate,
  SyncQueueItem,
];

/**
 * Inisialisasi singleton WatermelonDB di browser/PWA & Capacitor WebView.
 * Mengembalikan null saat dieksekusi di lingkungan Node.js SSR.
 */
export function getWatermelonDatabase() {
  if (typeof window === 'undefined') return null;
  if (dbInstance) return dbInstance;

  try {
    const adapter = new LokiJSAdapter({
      schema: watermelonSchema,
      migrations: watermelonMigrations,
      dbName: 'webmoduler1_offline_v1',
      useWebWorker: false,
      useIncrementalIndexedDB: true,
    });

    dbInstance = new Database({
      adapter,
      modelClasses: WATERMELON_MODELS,
    });

    return dbInstance;
  } catch {
    return null;
  }
}

/**
 * Membersihkan seluruh cache database lokal saat admin melakukan logout (Mitigasi T-08).
 */
export async function resetLocalDatabaseOnLogout() {
  const db = getWatermelonDatabase();
  if (!db) return;

  try {
    await db.write(async () => {
      await db.unsafeResetDatabase();
    });
  } catch {
    // Abaikan apabila penyimpanan lokal sedang terkunci
  }
}
