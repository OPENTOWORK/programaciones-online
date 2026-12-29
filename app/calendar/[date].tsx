import { useAppNavigation } from '@/hooks/useAppNavigation';
import { useEmbeddedRouteParams } from '@/hooks/useEmbeddedRouteParams';
import { normalizeRouteParam } from '@/lib/routeParams';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AthleteScheduleCalendar } from '@/components/schedule/AthleteScheduleCalendar';
import { Card } from '@/components/ui/Card';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { colors, spacing, typography, withAlpha } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useAthletePreviewEffectiveUser, useShowsAthleteExperience } from '@/hooks/useAthletePreviewMode';
import { usePrograms } from '@/hooks/usePrograms';
import { useProgramEntitlement } from '@/hooks/usePurchases';
import {
  buildAthleteCalendarItems,
  loadAthleteScheduleSources,
  sessionsForDate,
} from '@/lib/athleteSchedule';
import {
  filterAthleteCalendarItems,
  isDateVisibleForAthlete,
  type AthleteScheduleVisibility,
} from '@/lib/athleteScheduleVisibility';
import { canEnterHypeCatalogProgram, isPaidHypeCatalogProgram } from '@/lib/hypeCatalog';
import {
  filterActivePersonalizedPlanGroups,
  findPlanGroup,
  groupPersonalizedPlans,
} from '@/lib/personalizedPlanGroups';
import { formatDayLabel } from '@/lib/programSchedulePreview';
import { openScheduledSession } from '@/lib/sessionNavigation';
import type { AthletePlan, Program } from '@/lib/types';

function canOpenCatalogProgram(
  program: Program | undefined,
  role: string | undefined,
  hasProgramEntitlement: (programId: string) => boolean,
) {
  if (!program) return false;
  if (!isPaidHypeCatalogProgram(program)) return true;
  return canEnterHypeCatalogProgram(role) || hasProgramEntitlement(program.id);
}

export default function CalendarDayScreen() {
  const router = useAppNavigation();
  const params = useEmbeddedRouteParams<{
    date?: string | string[];
    programId?: string | string[];
    planId?: string | string[];
  }>();
  const date = normalizeRouteParam(params.date);
  const programIdParam = normalizeRouteParam(params.programId);
  const planIdParam = normalizeRouteParam(params.planId);
  const { user: authUser } = useAuth();
  const previewUser = useAthletePreviewEffectiveUser();
  const user = previewUser ?? authUser;
  const showsAthleteExperience = useShowsAthleteExperience();
  const { getById } = usePrograms();
  const hasProgramEntitlement = useProgramEntitlement();
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<AthletePlan[]>([]);
  const [workouts, setWorkouts] = useState<Awaited<ReturnType<typeof loadAthleteScheduleSources>>['workouts']>([]);

  const currentProgram = user?.currentProgramId ? getById(user.currentProgramId) : undefined;
  const requestedProgram = programIdParam ? getById(programIdParam) : currentProgram;
  const catalogProgram = canOpenCatalogProgram(requestedProgram, user?.role, hasProgramEntitlement)
    ? requestedProgram
    : undefined;
  const dayDate = useMemo(() => (date ? new Date(`${date}T12:00:00`) : new Date()), [date]);
  const loadProgramId = programIdParam ?? (planIdParam ? undefined : catalogProgram?.id);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!user?.id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      const data = await loadAthleteScheduleSources(user.id, loadProgramId);
      if (cancelled) return;
      const activePlanIds = new Set(
        filterActivePersonalizedPlanGroups(groupPersonalizedPlans(data.plans)).flatMap((group) =>
          group.sessions.map((session) => session.id),
        ),
      );
      setPlans(data.plans.filter((plan) => activePlanIds.has(plan.id)));
      setWorkouts(data.workouts);
      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [user?.id, loadProgramId, hasProgramEntitlement]);

  const scopedSchedule = useMemo(() => {
    if (programIdParam) {
      return {
        plans: [] as AthletePlan[],
        workouts,
        program: catalogProgram,
      };
    }

    if (planIdParam) {
      const group = findPlanGroup(groupPersonalizedPlans(plans), planIdParam);
      return {
        plans: group?.sessions ?? plans.filter((plan) => plan.id === planIdParam),
        workouts: [],
        program: undefined,
      };
    }

    if (plans.length > 0) {
      return {
        plans,
        workouts: [],
        program: undefined,
      };
    }

    return {
      plans: [] as AthletePlan[],
      workouts,
      program: catalogProgram,
    };
  }, [programIdParam, planIdParam, plans, workouts, catalogProgram]);

  const visibility: AthleteScheduleVisibility =
    scopedSchedule.plans.length > 0 ? 'pastAndPresent' : 'currentWeek';
  const dateBlocked =
    showsAthleteExperience && !isDateVisibleForAthlete(dayDate, visibility);

  const daySessions = useMemo(() => {
    const items = buildAthleteCalendarItems({
      plans: scopedSchedule.plans,
      workouts: scopedSchedule.workouts,
      program: scopedSchedule.program,
      focusDate: dayDate,
      viewMode: 'day',
    });
    const visibleItems = showsAthleteExperience ? filterAthleteCalendarItems(items, visibility) : items;
    return { items: visibleItems, sessions: sessionsForDate(visibleItems, dayDate) };
  }, [scopedSchedule, dayDate, showsAthleteExperience, visibility]);

  const sourceLabel = scopedSchedule.program?.name
    ?? scopedSchedule.plans[0]?.title
    ?? undefined;

  return (
    <ScreenWrapper>
      <SectionHeader
        title={formatDayLabel(dayDate)}
        subtitle={sourceLabel ? `${sourceLabel} · Sesiones de este día` : 'Sesiones programadas para este día'}
      />

      {loading ? (
        <ActivityIndicator color={colors.accent} style={styles.loader} />
      ) : dateBlocked ? (
        <Card>
          <Text style={styles.emptyTitle}>Fecha no disponible</Text>
          <Text style={styles.emptyText}>
            {visibility === 'currentWeek'
              ? 'Solo puedes ver las sesiones de la semana en curso.'
              : 'Puedes ver las sesiones de esta semana y las anteriores.'}
          </Text>
        </Card>
      ) : daySessions.sessions.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>Sin sesiones este día</Text>
          <Text style={styles.emptyText}>
            No tienes entrenos programados para esta fecha. Revisa tu calendario para otros días.
          </Text>
        </Card>
      ) : (
        <View style={styles.list}>
          {daySessions.sessions.map((session) => (
            <Pressable
              key={session.id}
              onPress={() => {
                const item = daySessions.items.find((entry) => entry.id === session.id);
                if (item) openScheduledSession(router, item);
              }}
              style={({ pressed }) => [styles.sessionCard, pressed && styles.sessionCardPressed]}
            >
              <Text style={styles.sessionName}>{session.name}</Text>
              <Text style={styles.sessionMeta}>
                {[sourceLabel, session.dayLabel, session.estimatedDuration].filter(Boolean).join(' · ')}
              </Text>
              <Text style={styles.sessionHint}>
                {session.kind === 'pdf'
                  ? 'Pulsa para abrir el PDF del entreno'
                  : 'Pulsa para abrir y registrar tu entreno'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <AthleteScheduleCalendar
        program={scopedSchedule.program}
        assignedPlans={scopedSchedule.plans}
        title="Calendario completo"
        athleteVisibility={showsAthleteExperience ? visibility : undefined}
      />
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xl },
  list: { gap: spacing.sm, marginBottom: spacing.lg },
  sessionCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  sessionCardPressed: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '10'),
  },
  sessionName: { ...typography.body, color: colors.text, fontWeight: '700' },
  sessionMeta: { ...typography.bodySmall, color: colors.textSecondary, marginTop: 4 },
  sessionHint: { ...typography.caption, color: colors.accent, marginTop: spacing.sm, fontWeight: '600' },
  emptyTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  emptyText: { ...typography.bodySmall, color: colors.textSecondary, lineHeight: 22 },
});
