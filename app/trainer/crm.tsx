import { Redirect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { CrmBoard } from '@/components/trainer/CrmBoard';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { isTrainerRole } from '@/lib/athleteService';

export default function TrainerCrmScreen() {
  const { user } = useAuth();

  if (!isTrainerRole(user?.role)) {
    return <Redirect href="/tabs/home" />;
  }

  return (
    <ScreenWrapper scrollable={false} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>CRM atletas</Text>
        <Text style={styles.subtitle}>
          Organiza a tus atletas por columnas, muévelos de fase y abre su ficha.
        </Text>
      </View>
      <View style={styles.board}>
        <CrmBoard />
      </View>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: 0,
    gap: spacing.md,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    ...typography.h1,
    color: colors.text,
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  board: {
    flex: 1,
    minHeight: 0,
  },
});
