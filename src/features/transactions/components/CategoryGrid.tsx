import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../core/theme/colors';
import type { CategoryConfig } from '../../../core/constants/categories';

interface CategoryGridProps {
  categories: CategoryConfig[];
  selected: string;
  onSelect: (name: string) => void;
}

const CategoryGrid: React.FC<CategoryGridProps> = ({
  categories,
  selected,
  onSelect,
}) => {
  const handlePress = (name: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelect(name);
  };

  return (
    <View style={styles.grid}>
      {categories.map((cat) => {
        const isSelected = selected === cat.name;
        return (
          <TouchableOpacity
            key={cat.id}
            style={[styles.cell, isSelected && styles.cellActive]}
            onPress={() => handlePress(cat.name)}
            activeOpacity={0.7}
          >
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: isSelected
                    ? cat.color
                    : cat.badgeBg,
                },
              ]}
            >
              <Ionicons
                name={cat.icon}
                size={20}
                color={isSelected ? '#FFFFFF' : cat.color}
              />
            </View>
            <Text
              style={[styles.label, isSelected && styles.labelActive]}
              numberOfLines={2}
            >
              {cat.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  cell: {
    width: '22%',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
  },
  cellActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(191, 161, 129, 0.08)',
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: {
    fontSize: 10,
    color: colors.textSecondary,
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: 13,
  },
  labelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});

export default CategoryGrid;
