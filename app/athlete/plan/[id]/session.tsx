import { useAppNavigation } from '@/hooks/useAppNavigation';
import { useEmbeddedRouteParams } from '@/hooks/useEmbeddedRouteParams';
import { normalizeRouteParam } from '@/lib/routeParams';
import { useMemo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { SessionPdfCard } from '@/components/workout/SessionPdfCard';
import { SessionWorkoutView } from '@/components/workout/SessionWorkoutView';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { colors, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useShowsAthleteExperience } from '@/hooks/useAthletePreviewMode';
import { useAthleteSessionExerciseVideos } from '@/hooks/useAthleteSessionExerciseVideos';
import { useAthletePlan } from '@/hooks/useAthletePlans';
import { useSessionRunner } from '@/hooks/useSessionRunner';
import { isDateOnOrBeforeCurrentWeek } from '@/lib/athleteScheduleVisibility';
import { combineMainPartsForSave, extractExercisesFromSessionDraft } from '@/lib/sessionBlockSections';
import { isPdfOnlyPlanSession, parsePersonalizedPlanContent } from '@/lib/personalizedPlanContent';
import { formatDayLabel } from '@/lib/programSchedulePreview';
import { PDF_SESSION_DURATION, pdfSessionTitle } from '@/lib/trainerSessionDraft';
import { allowsTrainerFeedbackVideos } from '@/lib/feedbackVideoAccess';
export default function AthletePlanSessionScreen() {
  const params = useEmbeddedRouteParams<{ id?: string | string[]; date?: string | string[] }>();
  const id = normalizeRouteParam(params.id);
  const date = normalizeRouteParam(params.date);
  const router = useAppNavigation();
  const { user, isDemoMode } = useAuth();
  const showsAthleteExperience = useShowsAthleteExperience();
  const { plan, isLoading } = useAthletePlan(id ?? '');
  const { getVideoId, hasVideo } = useAthleteSessionExerciseVideos({
    athleteId: user?.id,
    trainerId: plan?.trainerId,
  });

  const scheduledDate = date ?? new Date().toISOString().slice(0, 10);
  const scheduledDateLabel = formatDayLabel(new Date(`${scheduledDate}T12:00:00`));

  const workout = useMemo(() => {
    if (!plan) return null;
    const draft = parsePersonalizedPlanContent(plan.content, (plan.sessionNumber ?? 1) - 1);
    /* El título de una sesión solo-PDF es el propio documento, igual que en el calendario. */
    const isPdfOnly = isPdfOnlyPlanSession(plan, draft);
    const sessionName =
      isPdfOnly && plan.pdfFileName
        ? pdfSessionTitle(plan.pdfFileName)
        : draft.name.trim() || `Sesión ${plan.sessionNumber ?? 1}`;
    return {
      name: sessionName,
      sessionNumber: plan.sessionNumber ?? 1,
      kind: draft.kind,
      estimatedDuration: isPdfOnly ? PDF_SESSION_DURATION : draft.estimatedDuration,
      warmup: draft.warmup,
      main: combineMainPartsForSave(draft.main, draft.metcon),
      core: draft.core,
      cooldown: draft.cooldown,
      exercises: extractExercisesFromSessionDraft(draft),
    };
  }, [plan]);

  const runner = useSessionRunner({
    userId: user?.id,
    workout: workout ?? {
      name: '',
      estimatedDuration: '60 min',
      warmup: '',
      main: '',
      cooldown: '',
      exercises: [],
    },
    logLookup: {
      athletePlanId: id,
      scheduledDate,
    },
    isDemoMode,
  });

  if (isLoading || runner.loadingLog) {
    return (
      <ScreenWrapper scrollable={false}>
        <View style={{ alignItems: 'center', gap: 8, marginTop: 32 }}>
          <ActivityIndicator color={colors.accent} />
          <Text style={{ color: colors.text }}>Cargando sesión…</Text>
        </View>
      </ScreenWrapper>
    );
  }

  if (!plan || !workout) {
    return (
      <ScreenWrapper>
        <Text style={{ color: colors.danger }}>Plan no encontrado</Text>
      </ScreenWrapper>
    );
  }

  if (showsAthleteExperience && date) {
    const sessionDate = new Date(`${date}T12:00:00`);
    if (!Number.isNaN(sessionDate.getTime()) && !isDateOnOrBeforeCurrentWeek(sessionDate)) {
      return (
        <ScreenWrapper>
          <Text style={{ color: colors.text, textAlign: 'center', marginTop: 32 }}>
            Puedes ver las sesiones de esta semana y las anteriores.
          </Text>
        </ScreenWrapper>
      );
    }
  }

  const draft = parsePersonalizedPlanContent(plan.content);

  return (
    <ScreenWrapper>
      <SessionWorkoutView
        workout={workout}
        meta={[draft.dayLabel, workout.estimatedDuration].filter(Boolean).join(' · ')}
        scheduledDateLabel={scheduledDateLabel}
        programName={plan.title}
        attachment={
          plan.pdfUrl ? (
            <SessionPdfCard fileName={plan.pdfFileName} url={plan.pdfUrl} />
          ) : null
        }
        checklist={runner.checklist}
        completed={runner.completed}
        feelings={runner.feelings}
        onFeelingsChange={runner.setFeelings}
        onToggleItem={runner.toggleItem}
        onSetItems={runner.setItems}
        onSave={() => {
          void runner.save(true).then((ok) => {
            if (!ok) return;
            if (date) {
              router.replace({
                pathname: '/calendar/[date]',
                params: { date, ...(id ? { planId: id } : {}) },
              });
              return;
            }
            router.back('/tabs/programs');
          });
        }}
        saving={runner.saving}
        error={runner.error}
        saved={runner.saved}
        logId={runner.logId}
        userId={user?.id}
        ensureLog={runner.ensureLog}
        getVideoId={getVideoId}
        hasVideo={hasVideo}
        allowFeedbackVideos={allowsTrainerFeedbackVideos({ planType: plan.planType })}
        allowBlockComments={plan.planType === 'personalized'}
      />
    </ScreenWrapper>
  );
}
