/**
 * ============================================================================
 * FILE 1: Notify.gs — Google Apps Script (Terhubung ke Google Sheets)
 * ============================================================================
 * Fungsi Utama:
 * 1. Menerima webhook POST otomatis dari aplikasi WebModuler1 setiap kali
 *    ada responden baru mengisi Formulir Publik (atau tes dari dashboard).
 * 2. Mencatat data responden secara rapi ke baris baru di Google Sheets aktif.
 * 3. Mengirimkan email notifikasi otomatis ke seluruh Gmail Admin yang diatur.
 *
 * Cara Pasang Singkat:
 * 1. Buka Google Sheets baru -> menu Extensions -> Apps Script.
 * 2. Buat file `Notify.gs` dan tempelkan seluruh kode ini.
 * 3. Buka Project Settings (ikon roda gigi) -> Script Properties -> Add property:
 *    - Key   : GAS_SHARED_SECRET
 *    - Value : (samakan persis dengan nilai GAS_SHARED_SECRET pada file .env aplikasi)
 * 4. Klik Deploy -> New deployment -> pilih jenis "Web app":
 *    - Execute as : Me (email Anda)
 *    - Who has access : Anyone
 * 5. Salin Web App URL (.../exec) lalu tempelkan ke variabel env `GAS_NOTIFY_WEBHOOK_URL`
 *    atau pada halaman `/setting/notifications` di dashboard.
 * ============================================================================
 */

function computeHmacSha256Hex_(secret, message) {
  var rawSig = Utilities.computeHmacSha256Signature(message, secret, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < rawSig.length; i++) {
    var byteVal = (rawSig[i] < 0 ? rawSig[i] + 256 : rawSig[i]).toString(16);
    if (byteVal.length === 1) hex += '0';
    hex += byteVal;
  }
  return hex;
}

function ensureSheetHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      'Waktu Masuk (WIB)',
      'No. Registrasi',
      'Judul Formulir',
      'Nama Responden',
      'Email Responden',
      'Kuantitas',
      'Nominal',
      'Ringkasan Jawaban / Anggota (JSON)',
    ]);
    sheet.getRange(1, 1, 1, 8).setFontWeight('bold');
  }
}

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var sharedSecret = props.getProperty('GAS_SHARED_SECRET') || '';
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    // Verifikasi opsional HMAC apabila GAS_SHARED_SECRET disetel di Script Properties
    // Catatan: Google Apps Script tidak mengekspos custom HTTP header pada doPost,
    // sehingga verifikasi juga dapat memeriksa timestamp anti-replay pada body JSON.
    if (sharedSecret && payload.signature) {
      var expected = computeHmacSha256Hex_(sharedSecret, String(payload.timestamp) + '.' + payload.raw);
      if (expected !== String(payload.signature).toLowerCase()) {
        return jsonResponse_({ ok: false, error: 'Invalid signature' });
      }
    }

    var recipients = Array.isArray(payload.recipients) ? payload.recipients : [];
    var subject = String(payload.subject || '[Notifikasi WebModuler1] Data Baru Masuk');
    var bodyText = String(payload.body_text || '');

    // 1. Catat ke Google Sheets apabila terdapat objek sheet_row
    if (payload.sheet_row) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      if (ss) {
        var sheet = ss.getSheetByName('Log_Pendaftaran') || ss.insertSheet('Log_Pendaftaran');
        ensureSheetHeader_(sheet);
        var r = payload.sheet_row;
        sheet.appendRow([
          r.submitted_at || new Date().toISOString(),
          r.submission_number || '-',
          r.form_title || '-',
          r.respondent_name || '-',
          r.respondent_email || '-',
          r.qty || 1,
          r.amount_formatted || '-',
          r.answers_summary || '{}',
        ]);
      }
    }

    // 2. Kirim email otomatis ke seluruh alamat Gmail Admin penerima
    if (recipients.length > 0 && bodyText) {
      GmailApp.sendEmail(recipients.join(','), subject, bodyText, {
        name: 'Notifikasi Sistem Formulir & Keuangan',
      });
    }

    return jsonResponse_({
      ok: true,
      deliveredTo: recipients.length,
      event: payload.event || 'unknown',
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: String(err && err.message ? err.message : err),
    });
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
