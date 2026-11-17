export type ParsedTxType = 'expense' | 'income' | 'transfer';
export type ParsedWalletType = 'Cash' | 'Bank' | 'E-Wallet';

export interface ParsedScreenshotTransaction {
  type: ParsedTxType;
  amount: number;
  categoryHint: string;
  wallet: ParsedWalletType;
  date: string; // YYYY-MM-DD
  note: string;
}

/**
 * Mengekstrak teks dari gambar base64 lalu memetakannya ke format transaksi.
 */
export async function extractTransactionFromScreenshot(
  base64Image: string
): Promise<ParsedScreenshotTransaction> {
  const apiKey = process.env.EXPO_PUBLIC_OCR_API_KEY || 'helloworld';

  const formData = new FormData();
  formData.append('base64Image', `data:image/jpeg;base64,${base64Image}`);
  formData.append('language', 'eng');
  formData.append('isOverlayRequired', 'false');
  formData.append('OCREngine', '2');

  const response = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    headers: {
      apikey: apiKey,
    },
    body: formData,
  });

  const json = await response.json();
  const rawText: string = json?.ParsedResults?.[0]?.ParsedText || '';

  if (!rawText.trim()) {
    throw new Error('Teks tidak terbaca pada gambar screenshot.');
  }

  return parseTransactionFromText(rawText);
}

/**
 * Memecah teks mentah hasil OCR menjadi nominal, tipe, dompet, kategori, dan catatan.
 */
export function parseTransactionFromText(
  rawText: string
): ParsedScreenshotTransaction {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lower = rawText.toLowerCase();

  // 1. Deteksi Nominal (Rp 50.000, Rp50.000,00, IDR 50,000)
  const amountRegex = /(?:rp\.?|idr)\s*([0-9.,]+)/i;
  let amount = 0;

  for (const line of lines) {
    const match = line.match(amountRegex);
    if (match && match[1]) {
      const cleaned = match[1]
        .replace(/[.,]\d{2}$/, '') // hapus angka sen (,00 / .00)
        .replace(/[^0-9]/g, ''); // hapus pemisah ribuan
      const parsed = parseInt(cleaned, 10);
      if (!isNaN(parsed) && parsed > 0) {
        amount = parsed;
        break;
      }
    }
  }

  // 2. Deteksi Tipe Transaksi
  let type: ParsedTxType = 'expense';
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

  // 3. Deteksi Sumber Dompet ('Cash' | 'Bank' | 'E-Wallet')
  let wallet: ParsedWalletType = 'Bank';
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

  // 4. Deteksi Kata Kunci Kategori
  let categoryHint = '';
  if (type === 'income') {
    if (lower.includes('gaji') || lower.includes('payroll')) categoryHint = 'gaji';
    else if (lower.includes('bonus') || lower.includes('hadiah')) categoryHint = 'hadiah';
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
      categoryHint = 'makan';
    } else if (
      lower.includes('goride') ||
      lower.includes('gocar') ||
      lower.includes('grab') ||
      lower.includes('maxim') ||
      lower.includes('pertamina') ||
      lower.includes('spbu') ||
      lower.includes('parkir')
    ) {
      categoryHint = 'transport';
    } else if (
      lower.includes('tokopedia') ||
      lower.includes('shopee') ||
      lower.includes('lazada') ||
      lower.includes('indomaret') ||
      lower.includes('alfamart')
    ) {
      categoryHint = 'belanja';
    } else if (
      lower.includes('pln') ||
      lower.includes('listrik') ||
      lower.includes('pulsa') ||
      lower.includes('paket data') ||
      lower.includes('wifi') ||
      lower.includes('pdam') ||
      lower.includes('bpjs')
    ) {
      categoryHint = 'tagihan';
    }
  }

  // 5. Ambil Keterangan / Nama Merchant
  const noteLine =
    lines.find(
      (line) =>
        !amountRegex.test(line) &&
        line.length > 3 &&
        !/^(transaksi berhasil|pembayaran berhasil|berhasil|sukses|rincian|total|nominal|status|selesai)/i.test(
          line
        )
    ) || 'Scan Screenshot Transaksi';

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');

  return {
    type,
    amount,
    categoryHint,
    wallet,
    date: `${y}-${m}-${d}`,
    note: noteLine.slice(0, 100),
  };
}