import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AppNavigator from './navigation/AppNavigator';
import { FloatingUndoSnackbar } from './core/components/FloatingUndoSnackbar';
import {
  startAutoScanService,
  setupNotificationUndoListener,
} from './core/services/screenshotMonitor';
import { initNotificationCategories } from './core/services/notificationManager';

import { colors } from './core/theme/colors';

export default function App() {
  useEffect(() => {
    // Inisialisasi notifikasi & layanan Auto-Scan latar belakang
    initNotificationCategories();
    const cleanupNotif = setupNotificationUndoListener();
    startAutoScanService();

    return () => {
      cleanupNotif();
    };
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <AppNavigator />
      <FloatingUndoSnackbar />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});

