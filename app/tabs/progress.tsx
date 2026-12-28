import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';

import { BlockLoadsCard } from '@/components/progress/BlockLoadsCard';
import { BodyMetricsChart } from '@/components/progress/BodyMetricsChart';
import { MotivationBanner } from '@/components/progress/MotivationBanner';
import { ProgressOverview } from '@/components/progress/ProgressOverview';
import { ProgressPhotos } from '@/components/progress/ProgressPhotos';
import { RepMaxCard } from '@/components/progress/RepMaxCard';
import { TrainerFeedbackCard } from '@/components/progress/TrainerFeedbackCard';
import { Card } from '@/components/ui/Card';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { usePhysicalProfile } from '@/hooks/usePhysicalProfile';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useProgress } from '@/hooks/useProgress';

export default function ProgressScreen() {
  const { user } = useAuth();
  const { progress, isLoading, reload } = useProgress();
  const { history, refresh: refreshMetrics } = usePhysicalProfile();
  useFocusRefresh(() => {
    void reload();
    void refreshMetrics();
  });

  const weeklyValue =
    progress.weeklyTarget > 0
      ? `${progress.weeklyCompleted}/${progress.weeklyTarget}`
      : `${progress.weeklyCompleted}`;

  const monthlyValue =
    progress.monthlyTarget > 0
      ? `${progress.monthlyCompleted}/${progress.monthlyTarget}`
      : `${progress.monthlyCompleted}`;

  return (
    <ScreenWrapper style={styles.screen}>
      <View style={styles.layout}>
        <Text style={styles.title}>Mi Progreso</Text>

        {isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Cargando progreso…</Text>
          </View>
        ) : (
          <MotivationBanner dense message={progress.motivationalStatus} />
        )}

        {isLoading ? null : (
        <ProgressOverview
          dense
          stats={[
            {
              icon: 'calendar',
              value: weeklyValue,
              label: 'Esta semana',
              hint: 'entrenamientos',
            },
            {
              icon: 'calendar',
              value: monthlyValue,
              label: 'Este mes',
              hint: 'entrenamientos',
            },
            {
              icon: 'streak',
              value: `${progress.streak}`,
              label: 'Racha',
              hint: progress.streak === 1 ? 'día' : 'días',
              accent: colors.accent,
            },
          ]}
        />
        )}

        <CollapsibleSection title="Historial reciente" style={styles.sectionCard}>
          <Text style={styles.sectionLead}>
            {isLoading
              ? 'Cargando historial…'
              : progress.history.length === 0
                ? 'Todavía no hay entrenamientos registrados'
                : `${progress.history.length} ${progress.history.length === 1 ? 'sesión' : 'sesiones'}`}
          </Text>
          {isLoading ? (
            <Text style={styles.emptyText}>Cargando entrenamientos…</Text>
          ) : progress.history.length === 0 ? (
            <Text style={styles.emptyText}>Cuando completes entrenamientos, aparecerán aquí.</Text>
          ) : (
            <View style={styles.historyList}>
              {progress.history.map((log) => (
                <Card key={log.id} style={styles.historyCard}>
                  <Text style={styles.historyName} numberOfLines={2}>
                    {log.workoutName}
                  </Text>
                  <Text style={styles.historyMeta} numberOfLines={1}>
                    {[
                      log.completedAt,
                      log.duration,
                      log.completedCount ? `${log.completedCount} ejercicios` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {log.results && log.results.length > 0 ? (
                    <View style={styles.historyResults}>
                      {log.results.map((result) => (
                        <View key={result.id} style={styles.historyResult}>
                          <Text style={styles.historyResultName} numberOfLines={1}>
                            {result.name}
                          </Text>
                          <Text style={styles.historyResultLoad}>{result.summary}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.historyEmptyResults}>Sin pesos ni repes apuntados</Text>
                  )}
                </Card>
              ))}
            </View>
          )}
        </CollapsibleSection>

        <CollapsibleSection title="Evolución corporal" style={styles.sectionCard}>
          <Text style={styles.sectionLead}>
            Se actualiza cada vez que registras tus datos físicos
          </Text>
          <BodyMetricsChart entries={history} embedded />
        </CollapsibleSection>

        <CollapsibleSection title="Cargas" style={styles.sectionCard}>
          <Text style={styles.sectionLead}>Resultados apuntados en cada ejercicio</Text>
          <BlockLoadsCard userId={user?.id} />
        </CollapsibleSection>

        <CollapsibleSection title="RM" style={styles.sectionCard}>
          <Text style={styles.sectionLead}>Máximos de fuerza para programar porcentajes</Text>
          <RepMaxCard dense userId={user?.id} embedded />
        </CollapsibleSection>

        <CollapsibleSection title="Fotos de progreso" style={styles.sectionCard}>
          <ProgressPhotos dense embedded />
        </CollapsibleSection>

        <CollapsibleSection title="Feedback del entrenador" style={styles.sectionCard}>
          <TrainerFeedbackCard dense embedded />
        </CollapsibleSection>
      </View>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  layout: {
    gap: spacing.sm,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    marginBottom: 2,
  },
  sectionCard: {
    marginBottom: 0,
  },
  sectionLead: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  loadingText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  historyList: {
    gap: spacing.sm,
  },
  historyCard: {
    width: '100%',
    padding: spacing.sm + 2,
    marginBottom: 0,
  },
  historyName: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '600',
  },
  historyMeta: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  historyResults: {
    gap: 6,
    marginTop: spacing.sm,
  },
  historyResult: {
    gap: 1,
  },
  historyResultName: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '600',
  },
  historyResultLoad: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  historyEmptyResults: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
});
