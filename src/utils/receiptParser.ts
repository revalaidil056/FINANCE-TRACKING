export type TransactionType = 'income' | 'expense' | 'transfer';
export type WalletType = 'Cash' | 'Bank' | 'E-Wallet';

export interface ParsedScreenshotTransaction {
  type: TransactionType;
  amount: number;
  category: string;
  wallet: WalletType;
  date: string; // Format YYYY-MM-DD
  note: string;
}

export function parseTransactionFromScreenshot(
  rawText: string
): ParsedScreenshotTransaction {
  const lines = rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const lower = rawText.toLowerCase();

  // 1. Ekstrak Nominal (Rp 50.000, Rp50.000,00, IDR 50,000)
  const amountRegex = /(?:rp\.?|idr)\s*([0-9.,]+)/i;
  let amount = 0;

  for (const line of lines) {
    const match = line.match(amountRegex);
    if (match && match[1]) {
      const cleaned = match[1]
        .replace(/[.,]\d{2}$/, '') // hapus sen di akhir (,00 / .00)
        .replace(/[^0-9]/g, ''); // hapus pemisah ribuan
      const parsed = parseInt(cleaned, 10);
      if (!isNaN(parsed) && parsed > 0) {
        amount = parsed;
        break;
      }
    }
  }

  // 2. Deteksi Tipe Transaksi ('income' | 'expense' | 'transfer')
  let type: TransactionType = 'expense';
  if (
    lower.includes('uang masuk') ||
    lower.includes('transfer masuk') ||
    lower.includes('dana masuk') ||
    lower.includes('kredit') ||
    lower.includes('gaji')
  ) {
    type = 'income';
  } else if (
    lower.includes('top up') ||
    lower.includes('topup') ||
    lower.includes('tarik tunai')
  ) {
    type = 'transfer';
  }

  // 3. Deteksi Dompet ('Bank' | 'E-Wallet' | 'Cash')
  let wallet: WalletType = 'Bank';
  if (
    lower.includes('gopay') ||
    lower.includes('ovo') ||
    lower.includes('dana') ||
    lower.includes('shopeepay') ||
    lower.includes('linkaja') ||
    lower.includes('qris')
  ) {
    wallet = 'E-Wallet';
  } else if (
    lower.includes('bca') ||
    lower.includes('bri') ||
    lower.includes('bni') ||
    lower.includes('mandiri') ||
    lower.includes('seabank') ||
    lower.includes('jago') ||
    lower.includes('bsi') ||
    lower.includes('cimb')
  ) {
    wallet = 'Bank';
  }

  // 4. Deteksi Kategori Otomatis
  let category =
    type === 'income'
      ? 'Lainnya'
      : type === 'transfer'
        ? 'Transfer Saldo'
        : 'Lainnya';

  if (type === 'transfer') {
    if (lower.includes('top up') || lower.includes('topup')) {
      category = 'Top Up E-Wallet';
    } else if (lower.includes('tarik tunai')) {
      category = 'Tarik Tunai';
    }
  } else if (type === 'expense') {
    if (
      lower.includes('gofood') ||
      lower.includes('grabfood') ||
      lower.includes('shopeefood') ||
      lower.includes('resto') ||
      lower.includes('kopi') ||
      lower.includes('cafe') ||
      lower.includes('makan')
    ) {
      category = 'Makanan';
    } else if (
      lower.includes('goride') ||
      lower.includes('gocar') ||
      lower.includes('grab') ||
      lower.includes('maxim') ||
      lower.includes('pertamina') ||
      lower.includes('spbu') ||
      lower.includes('parkir')
    ) {
      category = 'Transportasi';
    } else if (
      lower.includes('tokopedia') ||
      lower.includes('shopee') ||
      lower.includes('lazada') ||
      lower.includes('indomaret') ||
      lower.includes('alfamart')
    ) {
      category = 'Belanja';
    } else if (
      lower.includes('pln') ||
      lower.includes('listrik') ||
      lower.includes('pulsa') ||
      lower.includes('paket data') ||
      lower.includes('wifi') ||
      lower.includes('pdam') ||
      lower.includes('bpjs')
    ) {
      category = 'Tagihan';
    }
  }

  // 5. Ambil Nama Merchant / Keterangan Transaksi
  const noteLine =
    lines.find(
      (line) =>
        !amountRegex.test(line) &&
        line.length > 3 &&
        !/^(transaksi berhasil|pembayaran berhasil|berhasil|sukses|rincian|total|nominal|status|selesai)/i.test(
          line
        )
    ) || 'Input dari Screenshot Transaksi';

  return {
    type,
    amount,
    category,
    wallet,
    date: new Date().toISOString().split('T')[0],
    note: noteLine.slice(0, 80),
  };
}