import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScheduleCalendarGrid } from '@/components/trainer/ScheduleCalendarGrid';
import { Card } from '@/components/ui/Card';
import { borderRadius, colors, spacing, typography, withAlpha } from '@/constants/theme';
import { useTrainerMobileLayout } from '@/hooks/useTrainerMobileLayout';
import { useTrainerMobilePreviewMode } from '@/hooks/useTrainerMobilePreview';
import {
  clampAthleteFocusDate,
  filterAthleteCalendarItems,
  isDateVisibleForAthlete,
  type AthleteScheduleVisibility,
} from '@/lib/athleteScheduleVisibility';
import { buildScheduleCalendarItems } from '@/lib/scheduleCalendarItems';
import { isHypeWeeklyChallengeProgram } from '@/lib/hypeCatalog';
import type { SchedulePreviewItem, ScheduleViewMode } from '@/lib/programSchedulePreview';
import type { Program, Workout, AthletePlan } from '@/lib/types';
import type { SessionDraft } from '@/lib/trainerSessionDraft';

interface ProgramSchedulePreviewProps {
  program: Program;
  workouts: Workout[];
  draft: SessionDraft;
  editingWorkoutId?: string | null;
  isNewSession: boolean;
  additionalDrafts?: Array<{ id: string; draft: SessionDraft; isCurrent?: boolean; isDraft?: boolean }>;
  currentSessionSaved?: boolean;
  overrideItems?: SchedulePreviewItem[];
  athleteSchedule?: {
    plans: AthletePlan[];
    workouts: Workout[];
    program?: Program;
  };
  onDayPress?: (date: Date, dayItems: SchedulePreviewItem[]) => void;
  onSessionPress?: (item: SchedulePreviewItem) => void;
  /** Al pasarlo se muestra el botón para abrir el calendario a pantalla completa. */
  onExpand?: () => void;
  /** Vista compacta para el atleta: semana entera visible de un vistazo. */
  variant?: 'trainer' | 'athlete';
  initialViewMode?: ScheduleViewMode;
  hideHeader?: boolean;
  embedded?: boolean;
  /** Sin marco propio: el calendario vive dentro de otra tarjeta. */
  flush?: boolean;
  /** Recorte de fechas para el atleta. El entrenador no lo usa. */
  athleteVisibility?: AthleteScheduleVisibility;
}

export function ProgramSchedulePreview({
  program,
  workouts,
  draft,
  editingWorkoutId,
  isNewSession,
  additionalDrafts,
  currentSessionSaved,
  overrideItems,
  athleteSchedule,
  onDayPress,
  onSessionPress,
  onExpand,
  variant = 'trainer',
  initialViewMode,
  hideHeader = false,
  embedded = false,
  flush = false,
  athleteVisibility,
}: ProgramSchedulePreviewProps) {
  const mobileLayout = useTrainerMobileLayout();
  const preview = useTrainerMobilePreviewMode();
  const isAthlete = variant === 'athlete' || mobileLayout || preview.enabled;
  const isWeeklyChallenge = isHypeWeeklyChallengeProgram(program);
  const [viewMode, setViewMode] = useState<ScheduleViewMode>(
    initialViewMode ?? (isWeeklyChallenge ? 'week' : isAthlete ? 'day' : 'week'),
  );
  const [focusDate, setFocusDate] = useState(() => new Date());

  useEffect(() => {
    if (!athleteVisibility) return;
    setFocusDate((current) => clampAthleteFocusDate(current, athleteVisibility));
  }, [athleteVisibility]);

  const handleFocusDateChange = (next: Date) => {
    setFocusDate(athleteVisibility ? clampAthleteFocusDate(next, athleteVisibility) : next);
  };

  const handleWeeklyChallengeWeekSelect = (monday: Date) => {
    if (
      athleteVisibility &&
      !isDateVisibleForAthlete(
        monday,
        athleteVisibility === 'mixed' ? 'pastAndPresent' : athleteVisibility,
      )
    ) {
      return;
    }
    setFocusDate(monday);
    setViewMode('week');
  };

  const items = useMemo(() => {
    const built = buildScheduleCalendarItems(
      {
        program,
        workouts,
        draft,
        editingWorkoutId,
        isNewSession,
        additionalDrafts,
        currentSessionSaved,
        overrideItems,
        athleteSchedule,
      },
      focusDate,
      viewMode,
    );
    return athleteVisibility ? filterAthleteCalendarItems(built, athleteVisibility) : built;
  }, [
    program,
    workouts,
    draft,
    editingWorkoutId,
    isNewSession,
    additionalDrafts,
    currentSessionSaved,
    overrideItems,
    athleteSchedule,
    focusDate,
    viewMode,
    athleteVisibility,
  ]);

  return (
    <Card style={[styles.panel, isAthlete && styles.panelAthlete, embedded && styles.panelEmbedded, flush && styles.panelFlush]}>
      {!isAthlete && !hideHeader ? (
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Vista de programación</Text>
            <Text style={styles.subtitle}>
              {onSessionPress
                ? 'Pulsa un día o una sesión para abrir la vista previa'
                : 'Previsualiza cómo verá el atleta el calendario'}
            </Text>
          </View>
          {onExpand ? (
            <Pressable
              onPress={onExpand}
              accessibilityLabel="Abrir calendario ampliado"
              style={({ pressed }) => [styles.expandBtn, pressed && styles.expandBtnPressed]}
            >
              <Ionicons name="expand-outline" size={16} color={colors.accent} />
              <Text style={styles.expandBtnText}>Vista ampliada</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {isAthlete ? (
        <ScheduleCalendarGrid
          items={items}
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            if (isWeeklyChallenge && mode !== 'week' && mode !== 'month') return;
            setViewMode(mode);
          }}
          focusDate={focusDate}
          onFocusDateChange={handleFocusDateChange}
          onDayPress={onDayPress}
          onSessionPress={onSessionPress}
          size="athlete"
          fill
          layout={isWeeklyChallenge ? 'weeklyChallenge' : 'default'}
          onWeeklyChallengeWeekSelect={isWeeklyChallenge ? handleWeeklyChallengeWeekSelect : undefined}
          athleteVisibility={athleteVisibility}
        />
      ) : embedded ? (
        <ScheduleCalendarGrid
          items={items}
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            if (isWeeklyChallenge && mode !== 'week' && mode !== 'month') return;
            setViewMode(mode);
          }}
          focusDate={focusDate}
          onFocusDateChange={setFocusDate}
          onDayPress={onDayPress}
          onSessionPress={onSessionPress}
          layout={isWeeklyChallenge ? 'weeklyChallenge' : 'default'}
          onWeeklyChallengeWeekSelect={isWeeklyChallenge ? handleWeeklyChallengeWeekSelect : undefined}
        />
      ) : (
        <ScrollView style={styles.body} nestedScrollEnabled showsVerticalScrollIndicator={false}>
          <ScheduleCalendarGrid
            items={items}
            viewMode={viewMode}
            onViewModeChange={(mode) => {
              if (isWeeklyChallenge && mode !== 'week' && mode !== 'month') return;
              setViewMode(mode);
            }}
            focusDate={focusDate}
            onFocusDateChange={setFocusDate}
            onDayPress={onDayPress}
            onSessionPress={onSessionPress}
            layout={isWeeklyChallenge ? 'weeklyChallenge' : 'default'}
            onWeeklyChallengeWeekSelect={isWeeklyChallenge ? handleWeeklyChallengeWeekSelect : undefined}
          />
        </ScrollView>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  panel: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    flex: 1,
    minHeight: 520,
  },
  panelAthlete: {
    padding: spacing.md,
    minHeight: 0,
    flex: 1,
  },
  panelEmbedded: {
    flex: 0,
    minHeight: 0,
    padding: spacing.md,
    marginBottom: 0,
  },
  panelFlush: {
    flex: 1,
    minHeight: 0,
    padding: 0,
    marginBottom: 0,
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...typography.h3,
    color: colors.text,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 4,
    lineHeight: 18,
  },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '14'),
  },
  expandBtnPressed: {
    opacity: 0.8,
  },
  expandBtnText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
});
