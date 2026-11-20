/**
 * ============================================================
 * Finance Tracker App — Google Apps Script Backend
 * (Full CRUD + Balance Mutation + 1-Tap Undo + Multimodal Vision)
 * ============================================================
 *
 * Struktur kolom di Sheet "Transactions":
 *   A: ID (tx_id)
 *   B: Date
 *   C: Type
 *   D: Category
 *   E: Wallet
 *   F: TargetWallet
 *   G: Amount
 *   H: Note
 *   I: Source
 *   J: UpdatedAt
 *   K: Status (ACTIVE | UNDONE)
 *
 * Struktur kolom di Sheet "Balances":
 *   A: Wallet (Cash | Bank | E-Wallet)
 *   B: Balance (Number)
 *   C: UpdatedAt (ISO String)
 * ============================================================
 */

var SHEET_NAME = 'Transactions';
var BALANCES_SHEET_NAME = 'Balances';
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
  'Status',
];
var BALANCES_HEADERS = ['Wallet', 'Balance', 'UpdatedAt'];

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

  var hasStatus = existingHeaders.some(function (h) {
    return h.toLowerCase() === 'status';
  });

  // Migrasi jika header belum memiliki kolom 'Status'
  if (!hasStatus || existingHeaders.length < HEADERS.length) {
    if (lastRow > 1) {
      var dataRows = sheet.getRange(2, 1, lastRow - 1, existingHeaders.length).getValues();
      var migratedRows = dataRows.map(function (row) {
        var newRow = new Array(HEADERS.length);
        for (var i = 0; i < HEADERS.length; i++) {
          newRow[i] = (i < existingHeaders.length && row[i] !== undefined) ? row[i] : '';
        }
        // Pastikan Status terisi 'ACTIVE'
        var statusIdx = HEADERS.indexOf('Status');
        if (statusIdx >= 0 && !newRow[statusIdx]) {
          newRow[statusIdx] = 'ACTIVE';
        }
        return newRow;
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
 * Mendapatkan (atau membuat) sheet "Balances" untuk pelacakan saldo instan.
 */
function getOrCreateBalancesSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(BALANCES_SHEET_NAME);
  var now = new Date().toISOString();

  if (!sheet) {
    sheet = ss.insertSheet(BALANCES_SHEET_NAME);
    sheet.getRange(1, 1, 1, BALANCES_HEADERS.length).setValues([BALANCES_HEADERS]);
    sheet.getRange(1, 1, 1, BALANCES_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);

    var initRows = [
      ['Cash', 0, now],
      ['Bank', 0, now],
      ['E-Wallet', 0, now],
    ];
    sheet.getRange(2, 1, initRows.length, BALANCES_HEADERS.length).setValues(initRows);
    return sheet;
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    var defaultRows = [
      ['Cash', 0, now],
      ['Bank', 0, now],
      ['E-Wallet', 0, now],
    ];
    sheet.getRange(2, 1, defaultRows.length, BALANCES_HEADERS.length).setValues(defaultRows);
  }

  return sheet;
}

/**
 * Membaca saldo saat ini dari sheet "Balances".
 */
function getBalancesMap(bSheet) {
  var lastRow = bSheet.getLastRow();
  var map = { Cash: 0, Bank: 0, 'E-Wallet': 0 };
  if (lastRow < 2) return map;

  var values = bSheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < values.length; i++) {
    var w = normalizeWalletStr(values[i][0]);
    var b = Number(values[i][1]) || 0;
    map[w] = b;
  }
  return map;
}

/**
 * Menyimpan saldo terbaru ke sheet "Balances".
 */
function setBalancesMap(bSheet, bMap) {
  var now = new Date().toISOString();
  var rows = [
    ['Cash', Number(bMap.Cash) || 0, now],
    ['Bank', Number(bMap.Bank) || 0, now],
    ['E-Wallet', Number(bMap['E-Wallet']) || 0, now],
  ];
  bSheet.getRange(2, 1, rows.length, BALANCES_HEADERS.length).setValues(rows);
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
 * - action === "ADD_TRANSACTION" : Tambah transaksi otomatis + mutasi saldo atomic via LockService
 * - action === "UNDO_TRANSACTION": Batalkan transaksi + rollback saldo atomic via LockService
 * - action === "parse_receipt"   : Parsing screenshot multimodal via Gemini Vision
 * - action === "ai_budget_plan"  : Handler konsultasi anggaran dengan Gemini AI
 * - action === "create"          : Tambah transaksi manual
 * - action === "update"          : Perbarui transaksi
 * - action === "delete"          : Hapus transaksi
 */
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action || 'create';
    var now = new Date().toISOString();

    // ── 1. PARSE RECEIPT SCREENSHOT (Gemini Multimodal AI) ──
    if (action === 'parse_receipt') {
      return handleParseReceipt(data);
    }

    // ── 2. AI BUDGET PLAN HANDLER ──
    if (action === 'ai_budget_plan') {
      return handleAiBudgetPlan(data);
    }

    // ── 3. ATOMIC ADD_TRANSACTION DENGAN DIRECT BALANCE MUTATION ──
    if (action === 'ADD_TRANSACTION') {
      var lock = LockService.getScriptLock();
      try {
        lock.waitLock(30000);
      } catch (e) {
        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'error',
            message: 'Server sedang sibuk (lock timeout). Silakan coba beberapa saat lagi.',
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      try {
        var tx_id = data.tx_id || data.id || ('TX-' + Date.now() + '-' + Utilities.getUuid().substring(0, 4).toUpperCase());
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
        var statusCol = getHeaderIndex(headers, 'Status', 10);

        var rawWalletInput = data.wallet !== undefined ? data.wallet : data.Wallet;
        var rawTargetInput = data.targetWallet !== undefined ? data.targetWallet : data.TargetWallet;
        var standardWallet = normalizeWalletStr(rawWalletInput);
        var standardTarget = (data.type === 'transfer' && rawTargetInput)
          ? normalizeWalletStr(rawTargetInput)
          : '';
        var numAmount = Number(data.amount) || 0;
        var cleanType = String(data.type || 'expense').toLowerCase();

        var rowValues = new Array(headers.length);
        for (var k = 0; k < rowValues.length; k++) rowValues[k] = '';

        if (idCol >= 0) rowValues[idCol] = tx_id;
        if (dateCol >= 0) rowValues[dateCol] = data.date || now.split('T')[0];
        if (typeCol >= 0) rowValues[typeCol] = cleanType;
        if (catCol >= 0) rowValues[catCol] = data.category || 'Lainnya';
        if (walletCol >= 0) rowValues[walletCol] = standardWallet;
        if (targetCol >= 0) rowValues[targetCol] = standardTarget;
        if (amountCol >= 0) rowValues[amountCol] = numAmount;
        if (noteCol >= 0) rowValues[noteCol] = data.note || '';
        if (sourceCol >= 0) rowValues[sourceCol] = data.source || 'AUTO_SCREENSHOT';
        if (updatedCol >= 0) rowValues[updatedCol] = now;
        if (statusCol >= 0) rowValues[statusCol] = 'ACTIVE';

        sheet.appendRow(rowValues);

        // Mutasi Saldo pada sheet Balances
        var bSheet = getOrCreateBalancesSheet();
        var bMap = getBalancesMap(bSheet);
        if (cleanType === 'income') {
          bMap[standardWallet] = (bMap[standardWallet] || 0) + numAmount;
        } else if (cleanType === 'expense') {
          bMap[standardWallet] = (bMap[standardWallet] || 0) - numAmount;
        } else if (cleanType === 'transfer') {
          bMap[standardWallet] = (bMap[standardWallet] || 0) - numAmount;
          if (standardTarget) {
            bMap[standardTarget] = (bMap[standardTarget] || 0) + numAmount;
          }
        }
        setBalancesMap(bSheet, bMap);

        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'success',
            message: 'Transaksi berhasil disimpan dan saldo diperbarui.',
            data: {
              tx_id: tx_id,
              balances: bMap,
            },
          }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally {
        lock.releaseLock();
      }
    }

    // ── 4. ATOMIC 1-TAP UNDO_TRANSACTION ──
    if (action === 'UNDO_TRANSACTION') {
      var lock = LockService.getScriptLock();
      try {
        lock.waitLock(30000);
      } catch (e) {
        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'error',
            message: 'Server sedang sibuk (lock timeout).',
          }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      try {
        var tx_id = data.tx_id || data.id;
        if (!tx_id) {
          return ContentService
            .createTextOutput(JSON.stringify({
              status: 'error',
              message: 'tx_id transaksi diperlukan untuk undo.',
            }))
            .setMimeType(ContentService.MimeType.JSON);
        }

        var sheet = getOrCreateSheet();
        var lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);
        var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

        var idCol = getHeaderIndex(headers, 'ID', 0);
        var typeCol = getHeaderIndex(headers, 'Type', 2);
        var walletCol = getHeaderIndex(headers, 'Wallet', 4);
        var targetCol = getHeaderIndex(headers, 'TargetWallet', 5);
        var amountCol = getHeaderIndex(headers, 'Amount', 6);
        var updatedCol = getHeaderIndex(headers, 'UpdatedAt', 9);
        var statusCol = getHeaderIndex(headers, 'Status', 10);

        var rowIndex = findRowIndexById(sheet, tx_id, idCol);
        if (rowIndex === -1) {
          return ContentService
            .createTextOutput(JSON.stringify({
              status: 'error',
              message: 'Transaksi dengan ID ' + tx_id + ' tidak ditemukan.',
            }))
            .setMimeType(ContentService.MimeType.JSON);
        }

        var rowValues = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
        var currentStatus = statusCol >= 0 ? String(rowValues[statusCol]) : 'ACTIVE';
        var bSheet = getOrCreateBalancesSheet();
        var bMap = getBalancesMap(bSheet);

        if (currentStatus === 'UNDONE') {
          return ContentService
            .createTextOutput(JSON.stringify({
              status: 'success',
              message: 'Transaksi sudah dibatalkan sebelumnya.',
              data: {
                tx_id: tx_id,
                balances: bMap,
              },
            }))
            .setMimeType(ContentService.MimeType.JSON);
        }

        var txType = typeCol >= 0 ? String(rowValues[typeCol]).toLowerCase() : 'expense';
        var numAmount = amountCol >= 0 ? Number(rowValues[amountCol]) || 0 : 0;
        var wStr = walletCol >= 0 ? normalizeWalletStr(rowValues[walletCol]) : 'Cash';
        var twStr = (targetCol >= 0 && rowValues[targetCol]) ? normalizeWalletStr(rowValues[targetCol]) : '';

        // Balikkan perubahan saldo
        if (txType === 'income') {
          bMap[wStr] = (bMap[wStr] || 0) - numAmount;
        } else if (txType === 'expense') {
          bMap[wStr] = (bMap[wStr] || 0) + numAmount;
        } else if (txType === 'transfer') {
          bMap[wStr] = (bMap[wStr] || 0) + numAmount;
          if (twStr) {
            bMap[twStr] = (bMap[twStr] || 0) - numAmount;
          }
        }
        setBalancesMap(bSheet, bMap);

        // Tandai baris transaksi sebagai UNDONE
        if (statusCol >= 0) rowValues[statusCol] = 'UNDONE';
        if (updatedCol >= 0) rowValues[updatedCol] = now;
        sheet.getRange(rowIndex, 1, 1, headers.length).setValues([rowValues]);

        return ContentService
          .createTextOutput(JSON.stringify({
            status: 'success',
            message: 'Transaksi berhasil dibatalkan dan saldo dipulihkan.',
            data: {
              tx_id: tx_id,
              balances: bMap,
            },
          }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally {
        lock.releaseLock();
      }
    }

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
    var statusCol = getHeaderIndex(headers, 'Status', 10);

    var rawWalletInput = data.wallet !== undefined ? data.wallet : data.Wallet;
    var rawTargetInput = data.targetWallet !== undefined ? data.targetWallet : data.TargetWallet;
    var standardWallet = normalizeWalletStr(rawWalletInput);
    var standardTarget = (data.type === 'transfer' && rawTargetInput)
      ? normalizeWalletStr(rawTargetInput)
      : '';
    var numAmount = Number(data.amount) || 0;

    // ── 5. CREATE (Manual) ──
    if (action === 'create') {
      var id = data.id || ('TX-' + Date.now() + '-' + Utilities.getUuid().substring(0, 4).toUpperCase());
      var rowValues = new Array(headers.length);
      for (var k = 0; k < rowValues.length; k++) {
        rowValues[k] = '';
      }

      if (idCol >= 0) rowValues[idCol] = id;
      if (dateCol >= 0) rowValues[dateCol] = data.date || now.split('T')[0];
      if (typeCol >= 0) rowValues[typeCol] = data.type || 'expense';
      if (catCol >= 0) rowValues[catCol] = data.category || '';
      if (walletCol >= 0) rowValues[walletCol] = standardWallet;
      if (targetCol >= 0) rowValues[targetCol] = standardTarget;
      if (amountCol >= 0) rowValues[amountCol] = numAmount;
      if (noteCol >= 0) rowValues[noteCol] = data.note || '';
      if (sourceCol >= 0) rowValues[sourceCol] = data.source || 'Manual';
      if (updatedCol >= 0) rowValues[updatedCol] = now;
      if (statusCol >= 0) rowValues[statusCol] = 'ACTIVE';

      sheet.appendRow(rowValues);

      // Mutasi Saldo pada sheet Balances
      var bSheet = getOrCreateBalancesSheet();
      var bMap = getBalancesMap(bSheet);
      if (data.type === 'income') {
        bMap[standardWallet] = (bMap[standardWallet] || 0) + numAmount;
      } else if (data.type === 'expense') {
        bMap[standardWallet] = (bMap[standardWallet] || 0) - numAmount;
      } else if (data.type === 'transfer') {
        bMap[standardWallet] = (bMap[standardWallet] || 0) - numAmount;
        if (standardTarget) {
          bMap[standardTarget] = (bMap[standardTarget] || 0) + numAmount;
        }
      }
      setBalancesMap(bSheet, bMap);

      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          message: 'Transaksi berhasil disimpan.',
          data: { id: id, balances: bMap },
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // ── 6. UPDATE ──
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
      if (walletCol >= 0) existingRow[walletCol] = standardWallet;
      if (targetCol >= 0) existingRow[targetCol] = standardTarget;
      if (amountCol >= 0) existingRow[amountCol] = numAmount;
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

    // ── 7. DELETE ──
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
 * Mendukung query params ?balances=true untuk mendapatkan saldo ringkas.
 */
function doGet(e) {
  try {
    var bSheet = getOrCreateBalancesSheet();
    var bMap = getBalancesMap(bSheet);

    if (e && e.parameter && e.parameter.balances === 'true') {
      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          data: { balances: bMap },
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var sheet = getOrCreateSheet();
    var lastRow = sheet.getLastRow();
    var lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);

    if (lastRow <= 1) {
      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          data: [],
          balances: bMap,
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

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
    var statusIdx = getHeaderIndex(headers, 'Status', 10);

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
        status: String((statusIdx !== -1 && row[statusIdx]) ? row[statusIdx] : 'ACTIVE'),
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
        balances: bMap,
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
 * ── handleParseReceipt() ─────────────────────────────────
 * Handler parsing screenshot/foto bukti transaksi menggunakan
 * Gemini 2.5 Flash Multimodal Vision API.
 */
function handleParseReceipt(data) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: 'GEMINI_API_KEY belum diatur di Script Properties.',
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var imageBase64 = data.imageBase64;
  if (!imageBase64) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'error',
        message: 'imageBase64 diperlukan.',
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var mimeType = data.mimeType || 'image/jpeg';

  var prompt =
    'Anda adalah AI analis bukti transaksi keuangan Indonesia profesional. ' +
    'Analisis gambar ini secara teliti. Gambar ini bisa berupa screenshot mobile banking (BCA, Mandiri, BRI, BNI, CIMB, SeaBank, Bank Jago, BSI, dll), ' +
    'e-wallet (GoPay, OVO, DANA, ShopeePay, LinkAja, dll), notifikasi QRIS, transfer sukses, atau foto fisik struk belanja / kwitansi.\n\n' +
    'ATURAN ANALISIS:\n' +
    '1. Tentukan apakah gambar ini merupakan bukti notifikasi/bukti transaksi keuangan yang valid.\n' +
    '   Jika BUKAN bukti transaksi (misal foto orang, pemandangan, meme, chat umum, OTP, atau tidak terbaca), kembalikan HANYA JSON:\n' +
    '   {"isValidTransaction": false}\n\n' +
    '2. Jika gambar MERUPAKAN bukti transaksi yang sah, ekstrak data berikut dan kembalikan HANYA JSON:\n' +
    '{\n' +
    '  "isValidTransaction": true,\n' +
    '  "type": "income" (jika transfer masuk/uang masuk/kredit/top up berhasil diterima) atau "expense" (jika debit/pembayaran/transfer keluar/belanja/QRIS),\n' +
    '  "amount": number (nominal bersih angka tanpa titik/koma/simbol, contoh: 75000),\n' +
    '  "wallet": "Bank" atau "E-Wallet" atau "Cash" (sesuaikan dengan jenis institusi yang terdeteksi),\n' +
    '  "source": string (format: "SS • BCA", "SS • Mandiri", "SS • BRI", "SS • BNI", "SS • GoPay", "SS • OVO", "SS • DANA", "SS • ShopeePay", "SS • QRIS", atau "SS • Struk"),\n' +
    '  "category": string (pilih salah satu yang paling cocok: "Gaji", "Bonus", "Investasi", "Makanan & Minuman", "Tagihan & Utilitas", "Transportasi", "Belanja", "Hiburan", "Kesehatan", "Lainnya"),\n' +
    '  "date": "YYYY-MM-DD" (tanggal transaksi jika terbaca di gambar; jika tidak ada tahun gunakan tahun ini),\n' +
    '  "note": string (nama merchant/toko/penerima/pengirim atau keterangan singkat, maksimal 60 karakter)\n' +
    '}';

  try {
    var url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
      apiKey;

    var payload = {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: imageBase64,
              },
            },
          ],
        },
      ],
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
      var receiptData = JSON.parse(candidateText);

      return ContentService
        .createTextOutput(JSON.stringify({
          status: 'success',
          data: receiptData,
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
        message: 'Gagal memproses struk: ' + (err.message || 'Error tidak dikenal'),
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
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
