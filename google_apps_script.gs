/**
 * ============================================================
 * Finance Tracker App — Google Apps Script Backend
 * (Full CRUD + AI Budget Planner + Automated Gmail Reader)
 * ============================================================
 *
 * Struktur kolom di Sheet "Transactions":
 *   A: ID
 *   B: Date
 *   C: Type
 *   D: Category
 *   E: Wallet
 *   F: TargetWallet
 *   G: Amount
 *   H: Note
 *   I: Source
 *   J: UpdatedAt
 *
 * Catatan Penting:
 *   - Pembacaan kolom pada doGet dan penulisan pada doPost dilakukan
 *     secara dinamis berdasarkan nama header (headers.indexOf('Wallet')),
 *     sehingga kebal terhadap pergeseran atau variasi susunan kolom.
 *   - Nilai wallet selalu dinormalisasi menjadi: 'Cash', 'Bank', atau 'E-Wallet'.
 * ============================================================
 */

var SHEET_NAME = 'Transactions';
var HEADERS = [
  'ID',
  'Date',
  'Type',
  'Category',
  'Wallet',
  'TargetWallet',
  'Amount',
  'Note',
  'Source',
  'UpdatedAt',
];

/**
 * Normalisasi nilai dompet (case-insensitive & trim)
 * Menghasilkan salah satu dari: 'Cash' | 'Bank' | 'E-Wallet'
 */
function normalizeWalletStr(val) {
  if (!val) return 'Cash';
  var str = String(val).trim().toLowerCase();
  if (str === 'bank' || str.indexOf('bank') !== -1 || str.indexOf('rekening') !== -1) {
    return 'Bank';
  }
  if (
    str === 'e-wallet' ||
    str === 'ewallet' ||
    str === 'e_wallet' ||
    str.indexOf('wallet') !== -1 ||
    str.indexOf('gopay') !== -1 ||
    str.indexOf('ovo') !== -1 ||
    str.indexOf('dana') !== -1 ||
    str.indexOf('shopeepay') !== -1 ||
    str.indexOf('shopee') !== -1
  ) {
    return 'E-Wallet';
  }
  return 'Cash';
}

/**
 * Mencari index kolom berdasarkan nama header (case-insensitive & fleksibel)
 */
function getHeaderIndex(headers, colName, fallbackIdx) {
  var target = colName.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i]).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (h === target) {
      return i;
    }
  }
  return typeof fallbackIdx === 'number' ? fallbackIdx : -1;
}

/**
 * Mendapatkan (atau membuat) sheet "Transactions" dengan kolom yang lengkap.
 * Otomatis melakukan migrasi jika struktur kolom pada sheet pengguna masih versi lama.
 */
function getOrCreateSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return sheet;
  }

  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h).trim();
  });
  var lastRow = sheet.getLastRow();

  var hasSource = existingHeaders.some(function (h) {
    return h.toLowerCase() === 'source';
  });
  var hasWallet = existingHeaders.some(function (h) {
    return h.toLowerCase() === 'wallet';
  });

  // Migrasi jika header belum memiliki kolom 'Source' atau 'Wallet'
  if (!hasSource || !hasWallet || existingHeaders.length < HEADERS.length) {
    if (lastRow > 1) {
      var dataRows = sheet.getRange(2, 1, lastRow - 1, existingHeaders.length).getValues();
      var migratedRows = dataRows.map(function (row) {
        if (existingHeaders.length === 9) {
          // Format 9 kolom sebelumnya: [ID, Date, Type, Category, Wallet, TargetWallet, Amount, Note, UpdatedAt]
          return [
            row[0],
            row[1],
            row[2],
            row[3],
            normalizeWalletStr(row[4]),
            row[5] || '',
            Number(row[6]) || 0,
            row[7] || '',
            'Manual', // Source
            row[8] || new Date().toISOString(),
          ];
        } else if (existingHeaders.length === 8) {
          // Format 8 kolom: [ID, Date, Type, Category, Wallet, Amount, Note, UpdatedAt]
          return [
            row[0],
            row[1],
            row[2],
            row[3],
            normalizeWalletStr(row[4]),
            '', // TargetWallet
            Number(row[5]) || 0,
            row[6] || '',
            'Manual', // Source
            row[7] || new Date().toISOString(),
          ];
        } else {
          // Format 7 kolom lama: [id, date, type, category, amount, note, createdAt]
          return [
            row[0],
            row[1],
            row[2],
            row[3],
            'Cash',
            '',
            Number(row[4]) || 0,
            row[5] || '',
            'Manual', // Source
            row[6] || new Date().toISOString(),
          ];
        }
      });

      sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getMaxColumns(), HEADERS.length)).clearContent();
      sheet.getRange(2, 1, migratedRows.length, HEADERS.length).setValues(migratedRows);
    }

    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * Mencari index baris berdasarkan ID transaksi pada kolom ID tertentu.
 */
function findRowIndexById(sheet, id, idCol) {
  var col = typeof idCol === 'number' && idCol >= 0 ? idCol + 1 : 1;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var data = sheet.getRange(1, col, lastRow, 1).getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === String(id).trim()) {
      return i + 1;
    }
  }
  return -1;
}

/**
 * ── doPost(e) ───────────────────────────────────────────
 * Menangani request:
 * - action === "sync_emails"    : Sinkronisasi notifikasi email Gmail
 * - action === "ai_budget_plan" : Handler konsultasi anggaran dengan Gemini AI
 * - action === "create"         : Tambah transaksi baru (menulis data tepat di kolom header terkait)
 * - action === "update"         : Perbarui transaksi
 * - action === "delete"         : Hapus transaksi
 */
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action || 'create';
    var now = new Date().toISOString();

    // ── 1. SYNC EMAILS TRANSAKSI GMAIL ──
    if (data.action === 'sync_emails') {
      var importedCount = syncEmailTransactions();
      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          importedCount: typeof importedCount === 'number' ? importedCount : 0,
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // ── 2. AI BUDGET PLAN HANDLER ──
    if (action === 'ai_budget_plan') {
      return handleAiBudgetPlan(data);
    }

    var sheet = getOrCreateSheet();
    var lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

    // Dapatkan posisi kolom secara dinamis berdasarkan nama header
    var idCol = getHeaderIndex(headers, 'ID', 0);
    var dateCol = getHeaderIndex(headers, 'Date', 1);
    var typeCol = getHeaderIndex(headers, 'Type', 2);
    var catCol = getHeaderIndex(headers, 'Category', 3);
    var walletCol = getHeaderIndex(headers, 'Wallet', 4);
    var targetCol = getHeaderIndex(headers, 'TargetWallet', 5);
    var amountCol = getHeaderIndex(headers, 'Amount', 6);
    var noteCol = getHeaderIndex(headers, 'Note', 7);
    var sourceCol = getHeaderIndex(headers, 'Source', 8);
    var updatedCol = getHeaderIndex(headers, 'UpdatedAt', 9);

    var rawWalletInput = data.wallet !== undefined ? data.wallet : data.Wallet;
    var rawTargetInput = data.targetWallet !== undefined ? data.targetWallet : data.TargetWallet;
    var standardWallet = normalizeWalletStr(rawWalletInput);
    var standardTarget = (data.type === 'transfer' && rawTargetInput)
      ? normalizeWalletStr(rawTargetInput)
      : '';

    // ── 3. CREATE ──
    if (action === 'create') {
      var id = Utilities.getUuid();
      var rowValues = new Array(headers.length);
      for (var k = 0; k < rowValues.length; k++) {
        rowValues[k] = '';
      }

      if (idCol >= 0) rowValues[idCol] = id;
      if (dateCol >= 0) rowValues[dateCol] = data.date || new Date().toISOString().split('T')[0];
      if (typeCol >= 0) rowValues[typeCol] = data.type || 'expense';
      if (catCol >= 0) rowValues[catCol] = data.category || '';
      if (walletCol >= 0) rowValues[walletCol] = standardWallet; // Tulis tepat pada kolom Wallet
      if (targetCol >= 0) rowValues[targetCol] = standardTarget;
      if (amountCol >= 0) rowValues[amountCol] = Number(data.amount) || 0;
      if (noteCol >= 0) rowValues[noteCol] = data.note || '';
      if (sourceCol >= 0) rowValues[sourceCol] = data.source || 'Manual';
      if (updatedCol >= 0) rowValues[updatedCol] = now;

      sheet.appendRow(rowValues);

      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          message: 'Transaksi berhasil disimpan.',
          data: { id: id },
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // ── 4. UPDATE ──
    if (action === 'update') {
      if (!data.id) {
        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'error',
            message: 'ID transaksi diperlukan untuk update.',
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var rowIndex = findRowIndexById(sheet, data.id, idCol);
      if (rowIndex === -1) {
        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'error',
            message: 'Transaksi dengan ID tersebut tidak ditemukan.',
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var existingRow = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];

      if (idCol >= 0) existingRow[idCol] = data.id;
      if (dateCol >= 0) existingRow[dateCol] = data.date || existingRow[dateCol];
      if (typeCol >= 0) existingRow[typeCol] = data.type || existingRow[typeCol] || 'expense';
      if (catCol >= 0) existingRow[catCol] = data.category !== undefined ? data.category : existingRow[catCol];
      if (walletCol >= 0) existingRow[walletCol] = standardWallet; // Tulis tepat pada kolom Wallet
      if (targetCol >= 0) existingRow[targetCol] = standardTarget;
      if (amountCol >= 0) existingRow[amountCol] = Number(data.amount) || 0;
      if (noteCol >= 0) existingRow[noteCol] = data.note !== undefined ? data.note : existingRow[noteCol];
      if (sourceCol >= 0) existingRow[sourceCol] = data.source || existingRow[sourceCol] || 'Manual';
      if (updatedCol >= 0) existingRow[updatedCol] = now;

      sheet.getRange(rowIndex, 1, 1, headers.length).setValues([existingRow]);

      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          message: 'Transaksi berhasil diperbarui.',
          data: { id: data.id },
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // ── 5. DELETE ──
    if (action === 'delete') {
      if (!data.id) {
        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'error',
            message: 'ID transaksi diperlukan untuk penghapusan.',
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var delRowIndex = findRowIndexById(sheet, data.id, idCol);
      if (delRowIndex === -1) {
        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'error',
            message: 'Transaksi dengan ID tersebut tidak ditemukan.',
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      sheet.deleteRow(delRowIndex);

      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          message: 'Transaksi berhasil dihapus.',
          data: { id: data.id },
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: 'Action tidak dikenali: ' + action,
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: err.message || 'Terjadi kesalahan pada server.',
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * ── doGet(e) ────────────────────────────────────────────
 * Mengambil seluruh data transaksi terurut dari tanggal terbaru.
 * Membaca data berdasarkan index nama header (headers.indexOf) agar tidak bergeser.
 */
function doGet(e) {
  try {
    var sheet = getOrCreateSheet();
    var lastRow = sheet.getLastRow();
    var lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);

    if (lastRow <= 1) {
      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          data: [],
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

    // Cari posisi kolom dinamis berdasarkan nama header
    var idIdx = getHeaderIndex(headers, 'ID', 0);
    var dateIdx = getHeaderIndex(headers, 'Date', 1);
    var typeIdx = getHeaderIndex(headers, 'Type', 2);
    var catIdx = getHeaderIndex(headers, 'Category', 3);
    var walletIdx = getHeaderIndex(headers, 'Wallet', 4);
    var targetWalletIdx = getHeaderIndex(headers, 'TargetWallet', 5);
    var amountIdx = getHeaderIndex(headers, 'Amount', 6);
    var noteIdx = getHeaderIndex(headers, 'Note', 7);
    var sourceIdx = getHeaderIndex(headers, 'Source', 8);
    var updatedIdx = getHeaderIndex(headers, 'UpdatedAt', 9);

    var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

    var transactions = data.map(function (row) {
      var rawWallet = walletIdx !== -1 && row[walletIdx] !== undefined ? row[walletIdx] : 'Cash';
      var rawTarget = targetWalletIdx !== -1 && row[targetWalletIdx] !== undefined ? row[targetWalletIdx] : '';

      var cleanType = typeIdx !== -1 ? String(row[typeIdx] || 'expense').toLowerCase() : 'expense';
      var validType = (cleanType === 'income' || cleanType === 'expense' || cleanType === 'transfer')
        ? cleanType
        : 'expense';

      return {
        id: String(idIdx !== -1 ? row[idIdx] : ''),
        date: String(dateIdx !== -1 ? row[dateIdx] : ''),
        type: validType,
        category: String(catIdx !== -1 ? row[catIdx] : ''),
        wallet: normalizeWalletStr(rawWallet),
        targetWallet: rawTarget ? normalizeWalletStr(rawTarget) : '',
        amount: Number(amountIdx !== -1 ? row[amountIdx] : 0) || 0,
        note: String(noteIdx !== -1 ? row[noteIdx] : ''),
        source: String((sourceIdx !== -1 && row[sourceIdx]) ? row[sourceIdx] : 'Manual'),
        updatedAt: String(updatedIdx !== -1 ? row[updatedIdx] : ''),
      };
    });

    transactions.sort(function (a, b) {
      if (b.date > a.date) return 1;
      if (b.date < a.date) return -1;
      if (b.updatedAt > a.updatedAt) return 1;
      if (b.updatedAt < a.updatedAt) return -1;
      return 0;
    });

    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'success',
        data: transactions,
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: err.message || 'Gagal mengambil data.',
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * ── syncEmailTransactions() ─────────────────────────────
 * Membaca notifikasi email transaksi bank & e-wallet terbaru dari Gmail,
 * mengekstrak info finansial dengan Gemini AI (atau Regex Fallback),
 * dan menyimpannya otomatis ke Google Sheets.
 */
function syncEmailTransactions() {
  var labelName = 'FinanceTracker-Synced';
  var label = GmailApp.getUserLabelByName(labelName);
  if (!label) {
    label = GmailApp.createLabel(labelName);
  }

  // Cari email terbaru yang belum diproses sesuai kriteria pencarian
  var threads = GmailApp.search('newer_than:2d -label:FinanceTracker-Synced (transfer OR pembayaran OR transaksi OR debit OR kredit OR berhasil OR qris OR topup)');
  var sheet = getOrCreateSheet();
  var lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  var idCol = getHeaderIndex(headers, 'ID', 0);
  var dateCol = getHeaderIndex(headers, 'Date', 1);
  var typeCol = getHeaderIndex(headers, 'Type', 2);
  var catCol = getHeaderIndex(headers, 'Category', 3);
  var walletCol = getHeaderIndex(headers, 'Wallet', 4);
  var targetCol = getHeaderIndex(headers, 'TargetWallet', 5);
  var amountCol = getHeaderIndex(headers, 'Amount', 6);
  var noteCol = getHeaderIndex(headers, 'Note', 7);
  var sourceCol = getHeaderIndex(headers, 'Source', 8);
  var updatedCol = getHeaderIndex(headers, 'UpdatedAt', 9);

  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  var importedCount = 0;
  var now = new Date().toISOString();

  for (var t = 0; t < threads.length; t++) {
    var thread = threads[t];
    var messages = thread.getMessages();

    for (var m = 0; m < messages.length; m++) {
      var msg = messages[m];
      var sender = msg.getFrom() || '';
      var subject = msg.getSubject() || '';
      var msgDate = msg.getDate();
      var plainBody = (msg.getPlainBody() || '').substring(0, 1500);

      // Ekstrak isi email menggunakan Gemini API (gemini-2.5-flash) atau regex fallback jika API key kosong
      var parsed = null;
      if (apiKey) {
        parsed = parseEmailWithGemini(apiKey, sender, subject, plainBody, msgDate);
      }
      if (!parsed) {
        parsed = regexParseEmail(sender, subject, plainBody, msgDate);
      }

      // Abaikan promo/OTP. Simpan transaksi yang valid
      if (parsed && parsed.isTransaction && Number(parsed.amount) > 0) {
        var id = Utilities.getUuid();
        var formattedDate = Utilities.formatDate(
          msgDate || new Date(),
          Session.getScriptTimeZone() || 'Asia/Jakarta',
          'yyyy-MM-dd'
        );

        var standardEmailWallet = normalizeWalletStr(parsed.wallet || 'Bank');
        var standardEmailSource = parsed.source || (standardEmailWallet === 'E-Wallet' ? 'Email • E-Wallet' : 'Email • Bank');

        var rowValues = new Array(headers.length);
        for (var k = 0; k < rowValues.length; k++) {
          rowValues[k] = '';
        }

        if (idCol >= 0) rowValues[idCol] = id;
        if (dateCol >= 0) rowValues[dateCol] = formattedDate;
        if (typeCol >= 0) rowValues[typeCol] = parsed.type || 'expense';
        if (catCol >= 0) rowValues[catCol] = parsed.category || 'Lainnya';
        if (walletCol >= 0) rowValues[walletCol] = standardEmailWallet; // Tulis tepat pada kolom Wallet
        if (targetCol >= 0) rowValues[targetCol] = '';
        if (amountCol >= 0) rowValues[amountCol] = Number(parsed.amount);
        if (noteCol >= 0) rowValues[noteCol] = parsed.counterparty || subject;
        if (sourceCol >= 0) rowValues[sourceCol] = standardEmailSource;
        if (updatedCol >= 0) rowValues[updatedCol] = now;

        sheet.appendRow(rowValues);
        importedCount++;
      }
    }

    // Pasang label Gmail "FinanceTracker-Synced" pada thread agar tidak diproses berulang
    label.addToThread(thread);
  }

  Logger.log('syncEmailTransactions selesai. Total diimpor: ' + importedCount);
  return importedCount;
}

/**
 * ── Ekstraksi Email menggunakan Gemini 2.5 Flash ────────
 */
function parseEmailWithGemini(apiKey, sender, subject, body, date) {
  try {
    var prompt =
      'Anda adalah parser email notifikasi transaksi perbankan dan e-wallet Indonesia (seperti BCA, Mandiri, BRI, BNI, CIMB, SeaBank, Bank Jago, GoPay, OVO, DANA, ShopeePay, dll).' +
      '\nAnalisis data email berikut apakah ini bukti notifikasi transaksi keuangan yang sah (bukan email promosi, bukan kode verifikasi/OTP, bukan penawaran pinjaman, bukan login/security alert).' +
      '\nPengirim: ' + sender +
      '\nSubjek: ' + subject +
      '\nIsi: ' + body +
      '\n\nJika ini BUKAN bukti transaksi finansial valid (misalnya email promo, tawaran diskon, newsletter, atau OTP), keluarkan JSON: {"isTransaction": false}' +
      '\nJika ini BENAR bukti transaksi finansial yang sah/berhasil, keluarkan JSON berikut:' +
      '\n{' +
      '\n  "isTransaction": true,' +
      '\n  "type": "income" (uang masuk/transfer masuk/top up berhasil) atau "expense" (pembayaran/transfer keluar/debit/pembelian/QRIS),' +
      '\n  "amount": number (nominal bersih angka tanpa titik atau koma, contoh: 50000),' +
      '\n  "wallet": "Bank" atau "E-Wallet",' +
      '\n  "source": string (format: "Email • BCA", "Email • GoPay", "Email • Mandiri", "Email • DANA", "Email • BRI", "Email • BNI", dll),' +
      '\n  "counterparty": string (nama pengirim jika income, atau nama merchant/toko/penerima jika expense),' +
      '\n  "category": string (pilih salah satu: "Gaji", "Bonus", "Investasi", "Makanan & Minuman", "Tagihan & Utilitas", "Transportasi", "Belanja", "Hiburan", "Kesehatan", "Lainnya")' +
      '\n}';

    var url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
      apiKey;

    var payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    };

    var options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    };

    var res = UrlFetchApp.fetch(url, options);
    if (res.getResponseCode() === 200) {
      var json = JSON.parse(res.getContentText());
      if (json.candidates && json.candidates[0] && json.candidates[0].content) {
        var text = json.candidates[0].content.parts[0].text;
        return JSON.parse(text);
      }
    } else {
      Logger.log('Gemini API returned code ' + res.getResponseCode() + ': ' + res.getContentText());
    }
  } catch (e) {
    Logger.log('parseEmailWithGemini error: ' + e);
  }
  return null;
}

/**
 * ── Regex Fallback Parser ────────────────────────────────
 * Berjalan otomatis jika Gemini API Key belum disetel atau request limit.
 */
function regexParseEmail(sender, subject, body, date) {
  var fullText = (sender + ' ' + subject + ' ' + body).toLowerCase();

  // Abaikan OTP / Promo / Security Alert
  if (
    /\b(otp|promo|promosi|diskon|voucher|cashback up to|penawaran khusus)\b/i.test(fullText) ||
    fullText.indexOf('kode verifikasi') !== -1 ||
    fullText.indexOf('kode keamanan') !== -1 ||
    fullText.indexOf('kode rahasia') !== -1 ||
    fullText.indexOf('login baru') !== -1 ||
    fullText.indexOf('perangkat baru') !== -1 ||
    fullText.indexOf('newsletter') !== -1
  ) {
    return { isTransaction: false };
  }

  // Deteksi institusi / dompet / source
  var source = 'Email • Bank';
  var wallet = 'Bank';

  if (fullText.indexOf('bca') !== -1 || fullText.indexOf('klikbca') !== -1) {
    source = 'Email • BCA';
    wallet = 'Bank';
  } else if (fullText.indexOf('mandiri') !== -1 || fullText.indexOf('livin') !== -1) {
    source = 'Email • Mandiri';
    wallet = 'Bank';
  } else if (fullText.indexOf('bri') !== -1 || fullText.indexOf('brimo') !== -1) {
    source = 'Email • BRI';
    wallet = 'Bank';
  } else if (fullText.indexOf('bni') !== -1) {
    source = 'Email • BNI';
    wallet = 'Bank';
  } else if (fullText.indexOf('cimb') !== -1 || fullText.indexOf('octo') !== -1) {
    source = 'Email • CIMB';
    wallet = 'Bank';
  } else if (fullText.indexOf('seabank') !== -1) {
    source = 'Email • SeaBank';
    wallet = 'Bank';
  } else if (fullText.indexOf('jago') !== -1) {
    source = 'Email • Jago';
    wallet = 'Bank';
  } else if (fullText.indexOf('gopay') !== -1 || fullText.indexOf('gojek') !== -1) {
    source = 'Email • GoPay';
    wallet = 'E-Wallet';
  } else if (fullText.indexOf('ovo') !== -1) {
    source = 'Email • OVO';
    wallet = 'E-Wallet';
  } else if (fullText.indexOf('dana') !== -1) {
    source = 'Email • DANA';
    wallet = 'E-Wallet';
  } else if (fullText.indexOf('shopeepay') !== -1 || fullText.indexOf('shopee') !== -1) {
    source = 'Email • ShopeePay';
    wallet = 'E-Wallet';
  }

  // Deteksi tipe (Income vs Expense)
  var isIncome =
    fullText.indexOf('uang masuk') !== -1 ||
    fullText.indexOf('dana masuk') !== -1 ||
    fullText.indexOf('transfer diterima') !== -1 ||
    fullText.indexOf('transfer masuk') !== -1 ||
    fullText.indexOf('terima uang') !== -1 ||
    fullText.indexOf('top up berhasil') !== -1 ||
    fullText.indexOf('topup berhasil') !== -1 ||
    fullText.indexOf('kredit') !== -1 ||
    fullText.indexOf('cr') !== -1;

  var type = isIncome ? 'income' : 'expense';

  // Ekstraksi nominal Rupiah
  var amount = 0;
  var amountMatch =
    body.match(/(?:rp\.?|idr)\s*([\d\.\,]+)/i) ||
    body.match(/(?:sebesar|nominal|jumlah|total)[:\s]*(?:rp\.?|idr)?\s*([\d\.\,]+)/i) ||
    subject.match(/(?:rp\.?|idr)\s*([\d\.\,]+)/i);

  if (amountMatch && amountMatch[1]) {
    var rawDigits = amountMatch[1].replace(/[^\d]/g, '');
    amount = parseInt(rawDigits, 10) || 0;
  }

  if (amount <= 0) {
    return { isTransaction: false };
  }

  // Deteksi counterparty / merchant
  var counterparty = subject;
  var qrisMatch = body.match(/qris\s*[:\-]?\s*([a-zA-Z0-9\s\.\-]+)/i);
  var toMatch = body.match(/(?:ke|penerima|merchant|toko)\s*[:\-]?\s*([a-zA-Z0-9\s\.\-]+)/i);
  var fromMatch = body.match(/(?:dari|pengirim)\s*[:\-]?\s*([a-zA-Z0-9\s\.\-]+)/i);

  if (qrisMatch && qrisMatch[1]) {
    counterparty = 'QRIS: ' + qrisMatch[1].trim().substring(0, 30);
  } else if (isIncome && fromMatch && fromMatch[1]) {
    counterparty = 'Dari: ' + fromMatch[1].trim().substring(0, 30);
  } else if (toMatch && toMatch[1]) {
    counterparty = 'Ke: ' + toMatch[1].trim().substring(0, 30);
  }

  // Deteksi kategori otomatis
  var category = 'Lainnya';
  if (isIncome) {
    if (fullText.indexOf('gaji') !== -1 || fullText.indexOf('payroll') !== -1) {
      category = 'Gaji';
    } else if (fullText.indexOf('bonus') !== -1) {
      category = 'Bonus';
    } else if (fullText.indexOf('investasi') !== -1 || fullText.indexOf('dividen') !== -1 || fullText.indexOf('reksadana') !== -1) {
      category = 'Investasi';
    }
  } else {
    if (
      fullText.indexOf('makan') !== -1 ||
      fullText.indexOf('kopi') !== -1 ||
      fullText.indexOf('resto') !== -1 ||
      fullText.indexOf('gofood') !== -1 ||
      fullText.indexOf('grabfood') !== -1 ||
      fullText.indexOf('shopeefood') !== -1
    ) {
      category = 'Makanan & Minuman';
    } else if (
      fullText.indexOf('listrik') !== -1 ||
      fullText.indexOf('pln') !== -1 ||
      fullText.indexOf('pulsa') !== -1 ||
      fullText.indexOf('paket data') !== -1 ||
      fullText.indexOf('internet') !== -1 ||
      fullText.indexOf('indihome') !== -1 ||
      fullText.indexOf('pdam') !== -1 ||
      fullText.indexOf('bpjs') !== -1
    ) {
      category = 'Tagihan & Utilitas';
    } else if (
      fullText.indexOf('ojek') !== -1 ||
      fullText.indexOf('goride') !== -1 ||
      fullText.indexOf('gocar') !== -1 ||
      fullText.indexOf('grab') !== -1 ||
      fullText.indexOf('bensin') !== -1 ||
      fullText.indexOf('pertamina') !== -1 ||
      fullText.indexOf('spbu') !== -1 ||
      fullText.indexOf('tol') !== -1
    ) {
      category = 'Transportasi';
    } else if (
      fullText.indexOf('indomaret') !== -1 ||
      fullText.indexOf('alfamart') !== -1 ||
      fullText.indexOf('tokopedia') !== -1 ||
      fullText.indexOf('shopee') !== -1 ||
      fullText.indexOf('blibli') !== -1 ||
      fullText.indexOf('lazada') !== -1 ||
      fullText.indexOf('supermarket') !== -1 ||
      fullText.indexOf('belanja') !== -1
    ) {
      category = 'Belanja';
    } else if (
      fullText.indexOf('bioskop') !== -1 ||
      fullText.indexOf('cinema') !== -1 ||
      fullText.indexOf('xxi') !== -1 ||
      fullText.indexOf('netflix') !== -1 ||
      fullText.indexOf('spotify') !== -1 ||
      fullText.indexOf('steam') !== -1 ||
      fullText.indexOf('game') !== -1
    ) {
      category = 'Hiburan';
    } else if (
      fullText.indexOf('apotek') !== -1 ||
      fullText.indexOf('rumah sakit') !== -1 ||
      fullText.indexOf('dokter') !== -1 ||
      fullText.indexOf('klinik') !== -1 ||
      fullText.indexOf('obat') !== -1 ||
      fullText.indexOf('kimia farma') !== -1
    ) {
      category = 'Kesehatan';
    }
  }

  return {
    isTransaction: true,
    type: type,
    amount: amount,
    wallet: wallet,
    source: source,
    counterparty: counterparty,
    category: category,
  };
}

/**
 * ── Trigger Helper: setupEmailTrigger() ──────────────────
 * Jalankan fungsi ini sekali di Apps Script untuk membuat trigger otomatis
 * membaca email setiap 5 menit di latar belakang.
 */
function setupEmailTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'syncEmailTransactions') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  ScriptApp.newTrigger('syncEmailTransactions')
    .timeBased()
    .everyMinutes(5)
    .create();

  Logger.log('Trigger syncEmailTransactions per 5 menit berhasil dibuat.');
}

/**
 * ── handleAiBudgetPlan() ─────────────────────────────────
 * Handler konsultasi rencana anggaran AI menggunakan Gemini 2.5 Flash
 */
function handleAiBudgetPlan(body) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: 'GEMINI_API_KEY belum diatur di Script Properties.',
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var salary = Number(body.salary) || 0;
  var mode = body.mode || 'seimbang';
  var spendingSummary = body.spendingSummary || {};

  var promptText =
    'Anda adalah perencana keuangan AI profesional. ' +
    'Pengguna memiliki gaji bulanan sebesar Rp ' + salary.toLocaleString('id-ID') + '. ' +
    'Mode alokasi yang dipilih: "' + mode + '" (pilihan: hemat, seimbang, fleksibel). ' +
    'Ringkasan rata-rata pengeluaran sebelumnya per kategori: ' + JSON.stringify(spendingSummary) + '. ' +
    'Tugas Anda: ' +
    '1. Bagikan gaji tersebut ke tepat 6 kategori berikut: ' +
    '"Tabungan & Investasi", "Makanan & Minuman", "Tagihan & Utilitas", "Transportasi", "Hiburan", "Lainnya". ' +
    '2. Jumlah seluruh persentase harus TEPAT 100%. ' +
    '3. Berikan nominal (amount = persentase * salary) dan alasan singkat (reason) untuk setiap kategori. ' +
    '4. Berikan tepat 3 poin insight penghematan (insights) berdasarkan pola alokasi dan pengeluaran. ' +
    'Keluarkan HANYA JSON murni dengan skema: ' +
    '{"allocations":[{"category":"string","percentage":number,"amount":number,"reason":"string"}],"insights":["string","string","string"]}';

  try {
    var url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
      apiKey;
    var payload = {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.7,
      },
    };

    var options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    };

    var response = UrlFetchApp.fetch(url, options);
    var resCode = response.getResponseCode();
    var resText = response.getContentText();

    if (resCode !== 200) {
      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'error',
          message: 'Gemini API status ' + resCode + ': ' + resText.substring(0, 300),
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var parsed = JSON.parse(resText);
    if (parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content) {
      var candidateText = parsed.candidates[0].content.parts[0].text;
      var planData = JSON.parse(candidateText);

      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          data: planData,
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: 'Format output Gemini tidak sesuai.',
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: 'Gagal menghubungi Gemini: ' + (err.message || 'Error tidak dikenal'),
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
