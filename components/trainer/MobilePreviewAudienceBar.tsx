import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/constants/theme';

export type MobilePreviewAudience = 'normal' | 'ceded' | 'trainer' | 'direction' | 'gym';

const OPTIONS: Array<{ id: MobilePreviewAudience; label: string }> = [
  { id: 'normal', label: 'Atleta normal' },
  { id: 'ceded', label: 'Atleta cedido' },
  { id: 'trainer', label: 'Entrenador' },
  { id: 'direction', label: 'Dirección' },
  { id: 'gym', label: 'Gimnasio' },
];

export function MobilePreviewAudienceBar({
  value,
  onChange,
}: {
  value: MobilePreviewAudience;
  onChange: (next: MobilePreviewAudience) => void;
}) {
  return (
    <View style={styles.modeRow}>
      {OPTIONS.map((option) => {
        const active = option.id === value;
        return (
          <Pressable
            key={option.id}
            onPress={() => onChange(option.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            style={({ pressed }) => [
              styles.modeChip,
              active && styles.modeChipActive,
              pressed && styles.modeChipPressed,
            ]}
          >
            <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  modeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  modeChipPressed: {
    opacity: 0.9,
  },
  modeChipText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  modeChipTextActive: {
    color: colors.black,
  },
});
