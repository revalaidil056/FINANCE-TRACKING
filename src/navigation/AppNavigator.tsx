import React from 'react';
import { View, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNativeStackNavigator,
  NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';

import { colors } from '../core/theme/colors';
import BrandLogo from '../core/components/BrandLogo';

import DashboardScreen from '../features/dashboard/screens/DashboardScreen';
import TransactionHistoryScreen from '../features/transactions/screens/TransactionHistoryScreen';
import AddTransactionScreen from '../features/transactions/screens/AddTransactionScreen';
import AnalysisScreen from '../features/analytics/screens/AnalyticsScreen';
import BudgetScreen from '../features/budget/screens/BudgetScreen';
import AiPlannerScreen from '../features/ai-planner/screens/AiPlannerScreen';
import type { Transaction } from '../features/transactions/types';

// ==========================================
// Type Definitions
// ==========================================

export type RootStackParamList = {
  MainTabs: undefined;
  AddTransaction:
    | {
        mode?: 'add' | 'edit';
        transaction?: Transaction;
        defaultType?: 'income' | 'expense' | 'transfer';
        autoPickImage?: boolean;
      }
    | undefined;
  AiPlanner:
    | {
        salary?: number;
      }
    | undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  History: undefined;
  AddTab: undefined;
  Analysis: undefined;
  Budget: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

// Custom Dark Luxury Navigation Theme
const DarkLuxuryTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.income,
  },
};

// ==========================================
// Custom Central Raised FAB Button
// ==========================================
interface CenterFabProps {
  onPress?: () => void;
}

const CenterFabButton: React.FC<CenterFabProps> = ({ onPress }) => {
  return (
    <View style={styles.fabWrapper} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.fabButton}
        onPress={onPress}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={32} color="#1C1C1C" />
      </TouchableOpacity>
    </View>
  );
};

// Placeholder component for middle tab
const EmptyScreen: React.FC = () => null;

// ==========================================
// Bottom Tab Navigator
// ==========================================
const MainTabNavigator: React.FC = () => {
  return (
    <Tab.Navigator
      initialRouteName="Dashboard"
      screenOptions={({ route }) => ({
        headerStyle: {
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: '700',
          fontSize: 17,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 88 : 68,
          paddingBottom: Platform.OS === 'ios' ? 28 : 10,
          paddingTop: 8,
          position: 'relative',
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home';

          if (route.name === 'Dashboard') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'History') {
            iconName = focused ? 'receipt' : 'receipt-outline';
          } else if (route.name === 'Analysis') {
            iconName = focused ? 'pie-chart' : 'pie-chart-outline';
          } else if (route.name === 'Budget') {
            iconName = focused ? 'wallet' : 'wallet-outline';
          }

          return <Ionicons name={iconName} size={22} color={color} />;
        },
      })}
    >
      {/* 1. Dashboard */}
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'Dashboard',
          headerTitle: () => (
            <BrandLogo size={32} showText subtitle="Modern Wealth Management" />
          ),
        }}
      />

      {/* 2. Riwayat */}
      <Tab.Screen
        name="History"
        component={TransactionHistoryScreen}
        options={{
          title: 'Riwayat',
          headerTitle: 'Riwayat Transaksi',
        }}
      />

      {/* 3. Central [+ FAB] Button */}
      <Tab.Screen
        name="AddTab"
        component={EmptyScreen}
        options={{
          tabBarLabel: () => null,
          tabBarButton: (props) => (
            <CenterFabButton onPress={props.onPress as () => void} />
          ),
        }}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault();
            // Buka form tambah transaksi via Stack Navigator (parent stack)
            const parent = navigation.getParent<NativeStackNavigationProp<RootStackParamList>>();
            if (parent) {
              parent.navigate('AddTransaction', { mode: 'add' });
            } else {
              (navigation as any).navigate('AddTransaction', { mode: 'add' });
            }
          },
        })}
      />

      {/* 4. Analisis */}
      <Tab.Screen
        name="Analysis"
        component={AnalysisScreen}
        options={{
          title: 'Analisis',
          headerTitle: 'Analisis Keuangan',
        }}
      />

      {/* 5. Anggaran */}
      <Tab.Screen
        name="Budget"
        component={BudgetScreen}
        options={{
          title: 'Anggaran',
          headerTitle: 'Alokasi & Anggaran',
        }}
      />
    </Tab.Navigator>
  );
};

// ==========================================
// Root Stack Navigator
// ==========================================
const AppNavigator: React.FC = () => {
  return (
    <NavigationContainer theme={DarkLuxuryTheme}>
      <Stack.Navigator
        initialRouteName="MainTabs"
        screenOptions={{
          headerStyle: {
            backgroundColor: colors.surface,
          },
          headerTintColor: colors.primary,
          headerTitleStyle: {
            color: colors.text,
            fontWeight: '700',
          },
          contentStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        {/* Main Tab Bar */}
        <Stack.Screen
          name="MainTabs"
          component={MainTabNavigator}
          options={{ headerShown: false }}
        />

        {/* Modal / Stack: Add & Edit Transaction */}
        <Stack.Screen
          name="AddTransaction"
          component={AddTransactionScreen}
          options={({ route }) => ({
            title:
              route.params?.mode === 'edit'
                ? 'Edit Transaksi'
                : 'Tambah Transaksi',
            presentation: 'modal',
            animation: 'slide_from_bottom',
            headerStyle: {
              backgroundColor: colors.surface,
            },
            headerTintColor: colors.primary,
          })}
        />

        {/* Placeholder: AI Planner Screen */}
        <Stack.Screen
          name="AiPlanner"
          component={AiPlannerScreen}
          options={{
            title: 'AI Financial Planner',
            headerStyle: {
              backgroundColor: colors.surface,
            },
            headerTintColor: colors.primary,
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

// ==========================================
// Styles
// ==========================================
const styles = StyleSheet.create({
  fabWrapper: {
    top: -18,
    justifyContent: 'center',
    alignItems: 'center',
    width: 65,
    height: 65,
  },
  fabButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
    borderWidth: 3,
    borderColor: colors.surface,
  },
});

export default AppNavigator;
