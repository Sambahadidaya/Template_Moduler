/**
 * Resolusi Konflik Offline-First:
 * - SERVER-WINS & IMMUTABLE untuk transaksi berstatus 'valid' serta seluruh journal_entries terposting.
 * - LAST-WRITE-WINS untuk draf / antrean yang belum diverifikasi.
 */
export function resolveRecordConflict(tableName, localRecord, serverRecord) {
  if (!serverRecord) return localRecord;
  if (!localRecord) return serverRecord;

  if (tableName === 'journal_entries' && (serverRecord.is_posted || localRecord.is_posted)) {
    return serverRecord;
  }

  if (
    (tableName === 'finance_transactions' || tableName === 'form_submissions') &&
    (serverRecord.status === 'valid' || serverRecord.status === 'rejected')
  ) {
    return serverRecord;
  }

  const localUpdated = Number(localRecord.updated_at || 0);
  const serverUpdated = Number(serverRecord.updated_at || 0);
  return serverUpdated >= localUpdated ? serverRecord : localRecord;
}
