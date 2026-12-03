/**
 * ============================================================================
 * FILE 2: Recap.gs — Google Apps Script Khusus Rekapan Otomatis & Keep-Alive
 * ============================================================================
 * Fungsi Utama:
 * 1. `keepServerAliveAndCheckAudit()`:
 *    Dijalankan dengan Time-driven Trigger (misal setiap 10–15 menit atau setiap jam)
 *    untuk menembak website agar server tetap hidup (warm) sekaligus memicu
 *    pengecekan jadwal Auto-Delete Audit Log (harian jam 12:00 / mingguan / custom).
 *
 * 2. `pullAndSendScheduledRecap()`:
 *    Dijalankan dengan Time-driven Trigger (mingguan / bulanan / custom) untuk:
 *    - Menembak `/api/webhooks/gas-recap` di website Anda dengan tanda tangan HMAC-SHA256,
 *    - Meminta server membuatkan teks rekapan pendaftar formulir (seminggu terakhir,
 *      sebulan terakhir, atau custom hari sesuai pengaturan di dashboard),
 *    - Menerima balasan teks rekapan dari website, lalu mengirimkannya ke Gmail Admin!
 *
 * 3. `doPost(e)` (Opsional jika di-deploy sebagai Web App ke-2):
 *    Menerima push manual tombol "Kirim Rekapan Sekarang" dari halaman `/setting/notifications`.
 *
 * Script Properties yang Wajib Diisi (Project Settings -> Script Properties):
 * - APP_RECAP_WEBHOOK_URL : https://domain-anda.vercel.app/api/webhooks/gas-recap
 * - RECAP_ENDPOINT_SECRET : (samakan persis dengan RECAP_ENDPOINT_SECRET di .env aplikasi)
 * ============================================================================
 */

function signRecapRequestHmac_(secret, payloadToSign) {
  var rawBytes = Utilities.computeHmacSha256Signature(
    payloadToSign,
    secret,
    Utilities.Charset.UTF_8
  );
  var hex = '';
  for (var i = 0; i < rawBytes.length; i++) {
    var b = (rawBytes[i] < 0 ? rawBytes[i] + 256 : rawBytes[i]).toString(16);
    if (b.length === 1) hex += '0';
    hex += b;
  }
  return hex;
}

function callWebModulerRecapEndpoint_(bodyObj) {
  var props = PropertiesService.getScriptProperties();
  var endpointUrl = props.getProperty('APP_RECAP_WEBHOOK_URL');
  var endpointSecret = props.getProperty('RECAP_ENDPOINT_SECRET');

  if (!endpointUrl || !endpointSecret) {
    throw new Error(
      'Script Properties APP_RECAP_WEBHOOK_URL dan RECAP_ENDPOINT_SECRET wajib diisi terlebih dahulu.'
    );
  }

  var timestamp = String(Math.floor(new Date().getTime() / 1000));
  var rawJson = JSON.stringify(bodyObj || {});
  var signature = signRecapRequestHmac_(endpointSecret, timestamp + '.' + rawJson);

  var response = UrlFetchApp.fetch(endpointUrl, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      'X-Webhook-Timestamp': timestamp,
      'X-Webhook-Signature': signature,
    },
    payload: rawJson,
    muteHttpExceptions: true,
  });

  var statusCode = response.getResponseCode();
  var text = response.getContentText();
  if (statusCode < 200 || statusCode >= 300) {
    throw new Error('HTTP ' + statusCode + ': ' + text);
  }

  return JSON.parse(text);
}

/**
 * Pasang pada Triggers -> Time-driven -> Minutes timer (Every 15 minutes) atau Hour timer:
 * Menjaga server tetap hidup & menjalankan jadwal Auto-Delete Audit Log bila waktunya tiba.
 */
function keepServerAliveAndCheckAudit() {
  var res = callWebModulerRecapEndpoint_({
    action: 'keep_alive',
  });
  Logger.log('Keep-Alive & Audit Check Result: ' + JSON.stringify(res));
}

/**
 * Pasang pada Triggers -> Time-driven -> Week timer / Month timer / Day timer:
 * Menarik teks rekapan dari server sesuai pengaturan periode di dashboard lalu mengirim ke Gmail Admin.
 */
function pullAndSendScheduledRecap() {
  var res = callWebModulerRecapEndpoint_({
    action: 'recap',
  });

  if (!res || !res.ok) {
    Logger.log('Gagal menarik rekapan: ' + JSON.stringify(res));
    return;
  }

  if (!res.shouldSendEmail) {
    Logger.log('Rekapan dilewati: ' + (res.reason || 'Tidak aktif'));
    return;
  }

  var recipients = Array.isArray(res.recipients) ? res.recipients : [];
  if (recipients.length === 0) {
    Logger.log('Tidak ada email penerima.');
    return;
  }

  GmailApp.sendEmail(recipients.join(','), res.subject, res.body_text, {
    name: 'Rekap Otomatis Formulir & Keuangan',
  });

  // Opsional: catat log pengiriman rekap pada sheet "Log_Rekapan" bila terhubung ke Spreadsheet
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) {
    var sheet = ss.getSheetByName('Log_Rekapan') || ss.insertSheet('Log_Rekapan');
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['Waktu Kirim', 'Periode Rekapan', 'Total Pendaftar', 'Penerima Gmail']);
      sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
    }
    sheet.appendRow([
      new Date(),
      res.period_label || '-',
      res.stats ? res.stats.totalSubmissions : 0,
      recipients.join(', '),
    ]);
  }

  Logger.log('Rekapan berhasil dikirim ke: ' + recipients.join(', '));
}

/**
 * Contoh fungsi custom jika Anda ingin membuat Trigger terpisah khusus rekap 14 hari terakhir:
 */
function pullCustom14DaysRecap() {
  var res = callWebModulerRecapEndpoint_({
    action: 'recap',
    range_mode: 'custom_days',
    custom_days: 14,
    force: true,
  });

  if (res && res.ok && res.shouldSendEmail && res.recipients.length > 0) {
    GmailApp.sendEmail(res.recipients.join(','), res.subject, res.body_text, {
      name: 'Rekap Custom Formulir & Keuangan',
    });
  }
}

/**
 * Mendukung deploy sebagai Web App ke-2 (GAS_RECAP_WEBHOOK_URL) untuk tombol "Kirim Rekapan Sekarang".
 */
function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);
    var recipients = Array.isArray(payload.recipients) ? payload.recipients : [];

    if (recipients.length > 0 && payload.body_text) {
      GmailApp.sendEmail(
        recipients.join(','),
        String(payload.subject || '[Rekap Formulir]'),
        String(payload.body_text),
        { name: 'Rekap Otomatis Formulir & Keuangan' }
      );
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, deliveredTo: recipients.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
