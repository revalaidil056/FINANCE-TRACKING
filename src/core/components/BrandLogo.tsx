import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, {
  Path,
  Rect,
  G,
  Defs,
  LinearGradient,
  Stop,
  Circle,
} from 'react-native-svg';
import { colors } from '../theme/colors';

interface BrandLogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 36,
  showText = false,
  subtitle,
}) => {
  // viewBox is 100 x 100
  const scale = size / 100;

  return (
    <View style={styles.container}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          {/* Gold Gradient */}
          <LinearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#D4C5B0" />
            <Stop offset="60%" stopColor="#BFA181" />
            <Stop offset="100%" stopColor="#9C8263" />
          </LinearGradient>

          {/* Accent Sand Gradient */}
          <LinearGradient id="sandGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#BFA181" />
            <Stop offset="100%" stopColor="#F4EADB" />
          </LinearGradient>
        </Defs>

        {/* Outer Rounded Luxury Badge / Shield Contour */}
        <Rect
          x="6"
          y="6"
          width="88"
          height="88"
          rx="22"
          fill="#262626"
          stroke="url(#goldGrad)"
          strokeWidth="3"
        />

        {/* Geometris Dompet (Wallet Base & Flap) */}
        <G>
          {/* Badan Dompet */}
          <Path
            d="M24 38 C24 33 28 29 33 29 H67 C72 29 76 33 76 38 V67 C76 72 72 76 67 76 H33 C28 76 24 72 24 67 Z"
            fill="none"
            stroke="#333333"
            strokeWidth="2.5"
          />

          {/* Lipatan & Saku Dompet */}
          <Path
            d="M24 45 H76"
            stroke="#333333"
            strokeWidth="2"
            strokeDasharray="3 2"
          />

          {/* Grafik Batang Finansial Naik (3 Bars) */}
          {/* Batang 1 */}
          <Rect
            x="32"
            y="54"
            width="8"
            height="16"
            rx="3"
            fill="#D4C5B0"
            opacity={0.8}
          />
          {/* Batang 2 */}
          <Rect
            x="44"
            y="46"
            width="8"
            height="24"
            rx="3"
            fill="url(#goldGrad)"
          />
          {/* Batang 3 - Paling Tinggi */}
          <Rect
            x="56"
            y="36"
            width="8"
            height="34"
            rx="3"
            fill="url(#sandGrad)"
          />

          {/* Garis Tren Pertumbuhan (Ascending Growth Arrow / Diamond) */}
          <Path
            d="M32 50 L46 41 L58 31 L68 22"
            fill="none"
            stroke="url(#sandGrad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Arrowhead / Diamond Peak */}
          <Path
            d="M60 22 H69 V31"
            fill="none"
            stroke="#F4EADB"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Titik Cahaya / Diamond Node */}
          <Circle cx="46" cy="41" r="3" fill="#D4C5B0" />
          <Circle cx="32" cy="50" r="2.5" fill="#BFA181" />
        </G>
      </Svg>

      {showText && (
        <View style={styles.textWrapper}>
          <Text style={styles.brandTitle}>
            FINANCE <Text style={styles.brandAccent}>TRACKER</Text>
          </Text>
          {subtitle ? (
            <Text style={styles.brandSubtitle}>{subtitle}</Text>
          ) : null}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  textWrapper: {
    flexDirection: 'column',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: colors.text,
  },
  brandAccent: {
    color: colors.primary,
  },
  brandSubtitle: {
    fontSize: 10,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: 1,
  },
});

export default BrandLogo;
