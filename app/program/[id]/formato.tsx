import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { SessionSheetView } from '@/components/program/SessionSheetView';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { colors, spacing, typography } from '@/constants/theme';
import { useEmbeddedRouteParams } from '@/hooks/useEmbeddedRouteParams';
import { useProgram } from '@/hooks/usePrograms';
import { buildCatalogSampleWeek } from '@/lib/catalogSampleWeek';
import { normalizeRouteParam } from '@/lib/routeParams';
import { sessionSheetFromSource, type SessionSheet } from '@/lib/sessionSheet';

/** Sesiones de la semana publicada, en el formato de la ficha. */
export default function ProgramFormatScreen() {
  const params = useEmbeddedRouteParams<{ id?: string | string[] }>();
  const id = normalizeRouteParam(params.id) ?? '';
  const { program, workouts, isLoading } = useProgram(id);

  const sheets = useMemo(() => {
    if (!program) return [];
    const byId = new Map(workouts.map((workout) => [workout.id, workout]));
    const pages: { key: string; day: string; sheet: SessionSheet }[] = [];

    for (const day of buildCatalogSampleWeek(workouts)) {
      for (const session of day.sessions) {
        if (session.rest) continue;
        const workout = byId.get(session.id);
        if (!workout) continue;
        const sheet = sessionSheetFromSource({
          programName: program.name,
          title: workout.name,
          dateLabel: day.label,
          duration: workout.estimatedDuration,
          warmup: workout.warmup,
          main: workout.main,
          core: workout.core,
          cooldown: workout.cooldown,
          exercises: workout.exercises,
        });
        if (sheet) pages.push({ key: `${day.weekday}-${session.id}`, day: day.label, sheet });
      }
    }

    return pages;
  }, [program, workouts]);

  if (isLoading && !program) {
    return (
      <ScreenWrapper scrollable={false}>
        <ActivityIndicator color={colors.accent} style={styles.loader} />
      </ScreenWrapper>
    );
  }

  if (!program) {
    return (
      <ScreenWrapper>
        <Text style={styles.error}>Programación no encontrada</Text>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper>
      <Text style={styles.title}>{program.name}</Text>
      <Text style={styles.subtitle}>Así se lee cada sesión de esta programación.</Text>
      {sheets.length === 0 ? (
        <Text style={styles.empty}>Esta programación todavía no tiene sesiones para mostrar.</Text>
      ) : (
        sheets.map((page) => (
          <View key={page.key} style={styles.sheet}>
            <Text style={styles.day}>{page.day}</Text>
            <SessionSheetView sheet={page.sheet} />
          </View>
        ))
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xl },
  error: { ...typography.body, color: colors.danger, textAlign: 'center' },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.bodySmall, color: colors.textSecondary, marginBottom: spacing.md },
  empty: { ...typography.body, color: colors.textSecondary },
  sheet: { gap: spacing.xs, marginBottom: spacing.lg },
  day: { ...typography.caption, color: colors.accent, fontWeight: '800', letterSpacing: 0.4 },
});
