import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import {
  createTransaction,
  updateTransaction,
  deleteTransaction,
  normalizeWallet,
} from '../api/transactionApi';
import type {
  Transaction,
  TransactionType,
  WalletType,
  CreateTransactionPayload,
} from '../types';
import { colors } from '../../../core/theme/colors';
import {
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
} from '../../../core/constants/categories';
import { extractTransactionFromScreenshot } from '../../../utils/receiptParser';
import CategoryGrid from '../components/CategoryGrid';

export interface AddTransactionScreenProps {
  route?: {
    params?: {
      mode?: 'add' | 'edit';
      transaction?: Transaction;
      defaultType?: TransactionType;
    };
  };
  navigation?: any;
}

const WALLET_OPTIONS: {
  key: WalletType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'Cash', label: 'Cash', icon: 'cash-outline' },
  { key: 'Bank', label: 'Bank', icon: 'business-outline' },
  { key: 'E-Wallet', label: 'E-Wallet', icon: 'phone-portrait-outline' },
];

const TYPE_OPTIONS: {
  key: TransactionType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'expense', label: 'Pengeluaran', icon: 'arrow-down-circle-outline' },
  { key: 'income', label: 'Pemasukan', icon: 'arrow-up-circle-outline' },
  { key: 'transfer', label: 'Transfer', icon: 'swap-horizontal-outline' },
];

// Helper date → YYYY-MM-DD
const toDateString = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const displayDate = (s: string) => {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  if (!y || !m || !d) return s;
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const AddTransactionScreen: React.FC<AddTransactionScreenProps> = ({
  route,
  navigation,
}) => {
  const existing = route?.params?.transaction;
  const isEditMode = route?.params?.mode === 'edit' || Boolean(existing);

  const [type, setType] = useState<TransactionType>(
    existing?.type || route?.params?.defaultType || 'expense'
  );
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  const [category, setCategory] = useState(existing?.category || '');
  const [wallet, setWallet] = useState<WalletType>(
    normalizeWallet(existing?.wallet)
  );
  const [targetWallet, setTargetWallet] = useState<WalletType>(
    normalizeWallet(existing?.targetWallet || 'Bank')
  );
  const [note, setNote] = useState(existing?.note || '');
  const [date, setDate] = useState(existing?.date || toDateString(new Date()));
  const [source, setSource] = useState<string>(existing?.source || 'Manual');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [scanning, setScanning] = useState(false);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  // ── Scan Screenshot Transaksi ──
  const handleScanScreenshot = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Izin Galeri Diperlukan',
        'Aktifkan izin akses foto agar aplikasi dapat membaca screenshot transaksi.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      base64: true,
    });

    if (result.canceled || !result.assets?.[0]?.base64) {
      return;
    }

    setScanning(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const parsed = await extractTransactionFromScreenshot(
        result.assets[0].base64
      );

      setType(parsed.type);
      if (parsed.amount > 0) {
        setAmount(String(parsed.amount));
      }
      setWallet(normalizeWallet(parsed.wallet));
      setDate(parsed.date);
      setNote(parsed.note);
      setSource('Screenshot');

      // Cocokkan kategori otomatis jika ada kata kunci yang sesuai
      if (parsed.type !== 'transfer' && parsed.categoryHint) {
        const targetList =
          parsed.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
        const matchedCat = (targetList as any[]).find((item) => {
          const name = typeof item === 'string' ? item : item?.name || '';
          return name.toLowerCase().includes(parsed.categoryHint);
        });
        if (matchedCat) {
          setCategory(
            typeof matchedCat === 'string' ? matchedCat : matchedCat.name
          );
        } else {
          setCategory('');
        }
      } else {
        setCategory('');
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Screenshot Berhasil Dibaca',
        'Data transaksi sudah diisi otomatis. Silakan periksa kembali sebelum mencatat.'
      );
    } catch (err: any) {
      Alert.alert(
        'Gagal Membaca Screenshot',
        err?.message || 'Pastikan gambar bukti transaksi terlihat jelas.'
      );
    } finally {
      setScanning(false);
    }
  };

  // ── Submit ──
  const handleSubmit = async () => {
    const parsed = parseInt(amount.replace(/\D/g, ''), 10);
    if (!parsed || parsed <= 0) {
      Alert.alert('Validasi', 'Masukkan nominal yang valid.');
      return;
    }

    const standardWallet = normalizeWallet(wallet);
    const standardTargetWallet =
      type === 'transfer' ? normalizeWallet(targetWallet) : undefined;

    if (type !== 'transfer' && !category) {
      Alert.alert('Validasi', 'Pilih kategori terlebih dahulu.');
      return;
    }
    if (type === 'transfer' && standardWallet === standardTargetWallet) {
      Alert.alert('Validasi', 'Dompet sumber dan tujuan harus berbeda.');
      return;
    }

    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      let result;
      if (isEditMode && existing) {
        result = await updateTransaction({
          id: existing.id,
          type,
          amount: parsed,
          category: type === 'transfer' ? 'Transfer' : category,
          wallet: standardWallet,
          targetWallet: standardTargetWallet,
          note: note.trim(),
          date,
          source: existing.source || source,
        });
      } else {
        const payload: CreateTransactionPayload = {
          type,
          amount: parsed,
          category: type === 'transfer' ? 'Transfer' : category,
          wallet: standardWallet,
          targetWallet: standardTargetWallet,
          note: note.trim(),
          date,
          source,
        };
        result = await createTransaction(payload);
      }

      if (result.status === 'success') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        if (
          !isEditMode &&
          type === 'income' &&
          category.toLowerCase().includes('gaji')
        ) {
          Alert.alert(
            'Gaji Baru Tercatat! 🎉',
            'Minta AI buatkan alokasi anggaran & target tabungan 1 tahun?',
            [
              {
                text: 'Nanti Saja',
                style: 'cancel',
                onPress: () => navigation?.goBack?.(),
              },
              {
                text: 'Buka AI Planner',
                onPress: () => {
                  navigation?.goBack?.();
                  navigation?.navigate?.('AiPlanner', { salary: parsed });
                },
              },
            ]
          );
        } else {
          Alert.alert(
            'Berhasil',
            isEditMode
              ? 'Transaksi berhasil diperbarui.'
              : 'Transaksi berhasil disimpan.',
            [{ text: 'OK', onPress: () => navigation?.goBack?.() }]
          );
        }
      } else {
        Alert.alert('Gagal', result.message ?? 'Gagal menyimpan transaksi.');
      }
    } catch {
      Alert.alert('Error', 'Terjadi kesalahan saat menyimpan transaksi.');
    } finally {
      setLoading(false);
    }
  };

  // ── Delete ──
  const handleDelete = () => {
    if (!existing?.id) return;
    Alert.alert(
      'Hapus Transaksi',
      'Apakah Anda yakin ingin menghapus transaksi ini? Tindakan ini tidak dapat dibatalkan.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            try {
              const result = await deleteTransaction(existing.id);
              if (result.status === 'success') {
                Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success
                );
                Alert.alert('Berhasil', 'Transaksi berhasil dihapus.', [
                  { text: 'OK', onPress: () => navigation?.goBack?.() },
                ]);
              } else {
                Alert.alert(
                  'Gagal',
                  result.message ?? 'Gagal menghapus transaksi.'
                );
              }
            } catch {
              Alert.alert('Error', 'Terjadi kesalahan.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Edit Badge ── */}
        {isEditMode && (
          <View style={styles.editBadge}>
            <Ionicons name="create-outline" size={14} color={colors.primary} />
            <Text style={styles.editBadgeText}>Mode Edit Transaksi</Text>
          </View>
        )}

        {/* ── Input Otomatis dari Screenshot Transaksi ── */}
        {!isEditMode && (
          <TouchableOpacity
            style={[styles.scanBtn, scanning && styles.submitBtnDisabled]}
            onPress={handleScanScreenshot}
            disabled={scanning || loading}
            activeOpacity={0.8}
          >
            {scanning ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <Ionicons
                name="scan-outline"
                size={18}
                color={colors.primary}
              />
            )}
            <Text style={styles.scanBtnText}>
              {scanning
                ? 'Membaca Screenshot...'
                : 'Isi Otomatis dari SS Transaksi'}
            </Text>
          </TouchableOpacity>
        )}

        {/* ── Type Toggle ── */}
        <View style={styles.toggleRow}>
          {TYPE_OPTIONS.map((opt) => {
            const active = type === opt.key;
            const bgColor =
              opt.key === 'expense'
                ? colors.expense
                : opt.key === 'income'
                  ? colors.income
                  : colors.info;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.toggleBtn, active && { backgroundColor: bgColor }]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setType(opt.key);
                  setCategory('');
                }}
              >
                <Ionicons
                  name={opt.icon}
                  size={16}
                  color={active ? '#FFFFFF' : colors.textMuted}
                />
                <Text
                  style={[styles.toggleText, active && styles.toggleTextActive]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Nominal ── */}
        <Text style={styles.label}>Nominal (Rp)</Text>
        <View style={styles.inputRow}>
          <Text style={styles.currencyPrefix}>Rp</Text>
          <TextInput
            style={styles.amountInput}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
        </View>

        {/* ── Wallet Source ── */}
        <Text style={styles.label}>
          {type === 'transfer' ? 'Dompet Sumber' : 'Dompet'}
        </Text>
        <View style={styles.walletRow}>
          {WALLET_OPTIONS.map((w) => {
            const active = wallet === w.key;
            return (
              <TouchableOpacity
                key={w.key}
                style={[styles.walletChip, active && styles.walletChipActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setWallet(w.key);
                }}
              >
                <Ionicons
                  name={w.icon}
                  size={16}
                  color={active ? '#1C1C1C' : colors.textSecondary}
                />
                <Text
                  style={[styles.walletText, active && styles.walletTextActive]}
                >
                  {w.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Target Wallet (Transfer only) ── */}
        {type === 'transfer' && (
          <>
            <Text style={styles.label}>Dompet Tujuan</Text>
            <View style={styles.walletRow}>
              {WALLET_OPTIONS.filter((w) => w.key !== wallet).map((w) => {
                const active = targetWallet === w.key;
                return (
                  <TouchableOpacity
                    key={w.key}
                    style={[
                      styles.walletChip,
                      active && styles.walletChipActive,
                    ]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setTargetWallet(w.key);
                    }}
                  >
                    <Ionicons
                      name={w.icon}
                      size={16}
                      color={active ? '#1C1C1C' : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.walletText,
                        active && styles.walletTextActive,
                      ]}
                    >
                      {w.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {/* ── Date Picker ── */}
        <Text style={styles.label}>Tanggal Transaksi</Text>
        <TouchableOpacity
          style={styles.dateInput}
          onPress={() => setShowDatePicker(true)}
        >
          <Ionicons
            name="calendar-outline"
            size={18}
            color={colors.textSecondary}
          />
          <Text style={styles.dateText}>{displayDate(date)}</Text>
        </TouchableOpacity>

        {showDatePicker && (
          <DateTimePicker
            value={new Date(date + 'T00:00:00')}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(event, selected) => {
              setShowDatePicker(false);
              if (selected) {
                setDate(toDateString(selected));
              }
            }}
          />
        )}

        {/* ── Category Grid (Non-Transfer) ── */}
        {type !== 'transfer' && (
          <>
            <Text style={styles.label}>
              Kategori {type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
            </Text>
            <CategoryGrid
              categories={categories}
              selected={category}
              onSelect={(catName) => {
                Haptics.selectionAsync();
                setCategory(catName);
              }}
            />
          </>
        )}

        {/* ── Catatan / Note ── */}
        <Text style={styles.label}>Catatan (Opsional)</Text>
        <TextInput
          style={styles.noteInput}
          placeholder="Toko, keperluan, atau keterangan..."
          placeholderTextColor={colors.textMuted}
          value={note}
          onChangeText={setNote}
          maxLength={100}
        />

        {/* ── Submit Button ── */}
        <TouchableOpacity
          style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color="#1C1C1C" />
          ) : (
            <Text style={styles.submitBtnText}>
              {isEditMode ? 'Simpan Perubahan' : 'Catat Transaksi'}
            </Text>
          )}
        </TouchableOpacity>

        {/* ── Delete Button (Edit mode only) ── */}
        {isEditMode && (
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={handleDelete}
            disabled={deleting}
            activeOpacity={0.8}
          >
            {deleting ? (
              <ActivityIndicator color={colors.expense} />
            ) : (
              <>
                <Ionicons
                  name="trash-outline"
                  size={16}
                  color={colors.expense}
                />
                <Text style={styles.deleteBtnText}>Hapus Transaksi</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: 16, paddingBottom: 40 },

  // Scan Screenshot Button
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(191, 161, 129, 0.12)',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    marginBottom: 16,
  },
  scanBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },

  // Edit badge
  editBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(191, 161, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.3)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  editBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },

  // Type Toggle
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 9,
    gap: 5,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  toggleTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
    marginTop: 4,
  },

  // Amount Input
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  currencyPrefix: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary,
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    paddingVertical: 12,
  },

  // Wallet Selector
  walletRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  walletChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  walletChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  walletText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  walletTextActive: {
    color: '#1C1C1C',
    fontWeight: '700',
  },

  // Date
  dateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  dateText: {
    fontSize: 14,
    color: colors.text,
    fontWeight: '500',
  },

  // Note
  noteInput: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.text,
    marginBottom: 24,
  },

  // Submit
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#1C1C1C',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },

  // Delete
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.expense,
    borderRadius: 14,
    paddingVertical: 14,
    backgroundColor: 'rgba(231, 76, 60, 0.08)',
  },
  deleteBtnText: {
    color: colors.expense,
    fontSize: 14,
    fontWeight: '700',
  },
});

export default AddTransactionScreen;