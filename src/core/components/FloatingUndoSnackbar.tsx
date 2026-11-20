import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../theme/colors';
import {
  subscribeTransactionEvents,
  executeUndoTransaction,
  TransactionEvent,
} from '../services/screenshotProcessor';
import type { Transaction } from '../../features/transactions/types';

export const FloatingUndoSnackbar: React.FC = () => {
  const [activeTx, setActiveTx] = useState<Transaction | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoneSuccess, setUndoneSuccess] = useState(false);

  const translateY = useRef(new Animated.Value(120)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeTransactionEvents((event: TransactionEvent) => {
      if (event.type === 'ADDED') {
        setActiveTx(event.transaction);
        setUndoneSuccess(false);
        setIsUndoing(false);

        // Munculkan snackbar
        Animated.parallel([
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
            friction: 7,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 250,
            useNativeDriver: true,
          }),
        ]).start();

        // Auto dismiss setelah 7 detik
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          dismissSnackbar();
        }, 7000);
      } else if (event.type === 'UNDONE') {
        setUndoneSuccess(true);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          dismissSnackbar();
        }, 2500);
      }
    });

    return () => {
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const dismissSnackbar = () => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: 120,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setActiveTx(null);
      setUndoneSuccess(false);
      setIsUndoing(false);
    });
  };

  const handleUndo = async () => {
    if (!activeTx || isUndoing) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setIsUndoing(true);
    await executeUndoTransaction(activeTx.id);
  };

  if (!activeTx) return null;

  const formattedAmount = activeTx.amount.toLocaleString('id-ID');
  const typeText = activeTx.type === 'income' ? 'Pemasukan' : 'Pengeluaran';

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY }],
          opacity,
        },
      ]}
    >
      <View style={styles.contentRow}>
        <View style={styles.iconCircle}>
          <Ionicons
            name={undoneSuccess ? 'checkmark-circle' : 'flash'}
            size={18}
            color={undoneSuccess ? colors.income : colors.primary}
          />
        </View>

        <View style={styles.textColumn}>
          <Text style={styles.title}>
            {undoneSuccess
              ? 'Transaksi Dibatalkan ✅'
              : `Auto-Scan: Rp ${formattedAmount}`}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {undoneSuccess
              ? `Saldo dikembalikan ke ${activeTx.wallet}`
              : `${typeText} (${activeTx.wallet} • ${activeTx.note || activeTx.category})`}
          </Text>
        </View>

        {!undoneSuccess ? (
          <TouchableOpacity
            style={[styles.undoButton, isUndoing && styles.undoButtonDisabled]}
            onPress={handleUndo}
            disabled={isUndoing}
            activeOpacity={0.8}
          >
            <Text style={styles.undoButtonText}>
              {isUndoing ? 'Membatalkan...' : 'BATALKAN'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={dismissSnackbar} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 95 : 80,
    left: 16,
    right: 16,
    zIndex: 9999,
    backgroundColor: '#262626',
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(191, 161, 129, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textColumn: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  undoButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoButtonDisabled: {
    opacity: 0.6,
  },
  undoButtonText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1C1C1C',
    letterSpacing: 0.3,
  },
  closeBtn: {
    padding: 6,
  },
});

export default FloatingUndoSnackbar;
