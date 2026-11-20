/**
 * Tipe transaksi: Pemasukan, Pengeluaran, atau Transfer antar dompet.
 */
export type TransactionType = 'income' | 'expense' | 'transfer';

/**
 * Jenis dompet yang tersedia.
 */
export type WalletType = 'Cash' | 'Bank' | 'E-Wallet';

/**
 * Interface utama untuk sebuah transaksi keuangan.
 */
export interface Transaction {
  /** ID unik transaksi (UUID dari server). */
  id: string;

  /** Tanggal transaksi dalam format ISO (YYYY-MM-DD). */
  date: string;

  /** Nominal transaksi dalam Rupiah (bilangan bulat positif). */
  amount: number;

  /** Tipe transaksi. */
  type: TransactionType;

  /** Kategori transaksi (misal: "Makanan & Minuman", "Gaji", "Transportasi"). */
  category: string;

  /** Dompet sumber transaksi. */
  wallet: WalletType;

  /**
   * Dompet tujuan (hanya digunakan jika type === 'transfer').
   * Saat transfer, `wallet` = sumber dan `targetWallet` = tujuan.
   */
  targetWallet?: WalletType;

  /** Catatan opsional (detail merchant, pengirim, atau keterangan manual). */
  note: string;

  /**
   * Asal transaksi: "Manual" atau sumber scan screenshot
   * (contoh: "SS • BCA", "SS • GoPay", "SS • Struk", dll).
   */
  source?: string;

  /**
   * Status transaksi: ACTIVE (aktif) atau UNDONE (dibatalkan melalui 1-Tap Undo).
   */
  status?: 'ACTIVE' | 'UNDONE';
}

/**
 * Payload yang dikirim ke Google Apps Script saat menambah transaksi baru.
 * Tidak menyertakan `id` karena akan di-generate oleh server.
 */
export type CreateTransactionPayload = Omit<Transaction, 'id'>;

/**
 * Response standar dari Google Apps Script.
 */
export interface ApiResponse<T = unknown> {
  status: 'success' | 'error';
  message?: string;
  data?: T;
}

/**
 * Saldo per dompet.
 */
export interface WalletBalance {
  Cash: number;
  Bank: number;
  'E-Wallet': number;
}

/**
 * Peta anggaran bulanan per kategori pengeluaran.
 */
export interface BudgetMap {
  [categoryId: string]: number;
}

/**
 * State filter yang digunakan di layar riwayat transaksi.
 */
export interface FilterState {
  type: TransactionType | 'all';
  wallet: WalletType | 'all';
  source: 'all' | 'ss' | 'manual';
  searchQuery: string;
}

/**
 * Section data untuk SectionList yang dikelompokkan berdasarkan tanggal.
 */
export interface TransactionSection {
  title: string;
  data: Transaction[];
}
