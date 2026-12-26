import { fetchAthletePlansForAthlete, fetchAthletePlansForUser } from '@/lib/athletePlanService';
import { isPdfOnlyPlanSession, parsePersonalizedPlanContent } from '@/lib/personalizedPlanContent';
import {
  buildPlanGroupValidityMap,
  getPlanValidityFromContent,
  isDateWithinPlanValidity,
  type PlanValidity,
} from '@/lib/planValidity';
import { buildSchedulePreviewItems, itemsForDate, type SchedulePreviewItem } from '@/lib/programSchedulePreview';
import { createPersonalizedPlanPreviewProgram } from '@/lib/personalizedPlanContent';
import { fetchProgramsByIds } from '@/lib/programService';
import { isVenuePlaceholderProgram } from '@/lib/standardVenueCatalog';
import { fetchActiveProgramsForUser } from '@/lib/userProgramService';
import { fetchWorkoutsByProgram } from '@/lib/workoutService';
import {
  ACTIVATION_SESSION_NAME,
  METCON_SESSION_NAME,
  PDF_SESSION_DURATION,
  REST_DAY_SESSION_NAME,
  defaultDayOrder,
  pdfSessionTitle,
} from '@/lib/trainerSessionDraft';
import { isSessionBasedAthletePlanType } from '@/lib/trainerConstants';
import type { AthletePlan, Program, Workout } from '@/lib/types';
import type { SessionDraft, SessionKind } from '@/lib/trainerSessionDraft';
import { toLocalDateString, toWeekdayIndex, type SessionSchedule } from '@/lib/sessionSchedule';

export interface AthleteCalendarSession {
  id: string;
  source: 'program' | 'plan';
  name: string;
  dayLabel: string;
  estimatedDuration: string;
  date: Date;
  entrenoId?: string;
  athletePlanId?: string;
  programId?: string;
  blockCount: number;
  exerciseCount: number;
  kind?: SessionKind;
  hasLog?: boolean;
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function planToDraft(plan: AthletePlan): SessionDraft {
  return parsePersonalizedPlanContent(plan.content);
}

function groupHasExplicitValidFrom(sessions: AthletePlan[]) {
  return sessions.some((session) => Boolean(getPlanValidityFromContent(session.content).validFrom));
}

/** Vigencia usada solo para filtrar instancias en el calendario (no para badges). */
function validityForCalendarInstances(
  sessions: AthletePlan[],
  validity: PlanValidity,
): PlanValidity {
  if (groupHasExplicitValidFrom(sessions)) return validity;
  if (validity.validUntil === null) {
    return { validUntil: null };
  }
  if (!validity.validFrom && validity.validUntil === undefined) {
    return {};
  }
  return validity;
}

/**
 * Plan indefinido: las sesiones creadas en una fecha concreta («una sola vez») se proyectan
 * cada semana en ese mismo día, como suele esperarse en programaciones continuas.
 */
function scheduleForIndefiniteCalendar(schedule: SessionSchedule, validity: PlanValidity): SessionSchedule {
  if (validity.validUntil !== null && validity.validUntil !== undefined) {
    return schedule;
  }
  if (schedule.recurrence !== 'once' || !schedule.startDate) {
    return schedule;
  }

  const anchor = new Date(`${schedule.startDate}T12:00:00`);
  if (Number.isNaN(anchor.getTime())) return schedule;

  const weekdays =
    schedule.weekdays.length > 0 ? schedule.weekdays : [toWeekdayIndex(anchor)];

  return {
    ...schedule,
    weekdays,
    recurrence: 'weekly',
    startDate: schedule.startDate,
  };
}

export interface CatalogProgramSchedule {
  program: Program;
  workouts: Workout[];
}

export async function loadAthleteScheduleSources(
  userId: string,
  programId?: string,
  options?: { skipPlans?: boolean },
) {
  const allUserPlans = options?.skipPlans ? [] : await fetchAthletePlansForUser(userId);
  const plans = allUserPlans.filter((plan) => isSessionBasedAthletePlanType(plan.planType));
  let workouts: Workout[] = [];

  if (programId) {
    workouts = await fetchWorkoutsByProgram(programId);
  }

  return { plans, workouts };
}

/** Planes personalizados del atleta + catálogo activo (solo lectura informativa aparte). */
export async function loadTrainerAthleteScheduleSources(athleteId: string) {
  const [allPlans, activePrograms] = await Promise.all([
    fetchAthletePlansForAthlete(athleteId),
    fetchActiveProgramsForUser(athleteId),
  ]);

  // Planes propios del atleta (personalizado / gimnasio / etc.): editables en su calendario.
  const personalizedPlans = allPlans.filter((plan) => isSessionBasedAthletePlanType(plan.planType));

  // Programaciones de catálogo a las que está apuntado: viven en Programaciones, no se mezclan
  // en el editor del calendario del atleta.
  const programIds = activePrograms.map((program) => program.id);
  const programsById = await fetchProgramsByIds(programIds);

  const catalogById = new Map<string, CatalogProgramSchedule>();
  await Promise.all(
    programIds.map(async (programId) => {
      const program = programsById.get(programId);
      if (!program || isVenuePlaceholderProgram(program)) return;

      const workouts = await fetchWorkoutsByProgram(programId);
      catalogById.set(programId, { program, workouts });
    }),
  );

  const catalogPrograms = programIds
    .map((programId) => catalogById.get(programId))
    .filter((entry): entry is CatalogProgramSchedule => Boolean(entry));

  return { personalizedPlans, catalogPrograms };
}

function buildCatalogWorkoutItems(
  program: Program,
  workouts: Workout[],
  focusDate: Date,
  viewMode: 'month' | 'week' | 'day',
) {
  const items: SchedulePreviewItem[] = [];

  for (const workout of workouts) {
    const draft = {
      name: workout.name,
      dayLabel: workout.dayLabel,
      estimatedDuration: workout.estimatedDuration,
      warmup: workout.warmup,
      main: workout.main,
      metcon: '',
      core: workout.core ?? '',
      cooldown: workout.cooldown,
      exercises: workout.exercises,
      schedule: workout.schedule ?? { weekdays: [], recurrence: 'weekly' as const },
    };

    items.push(
      ...buildSchedulePreviewItems({
        program,
        workouts: [workout],
        draft,
        editingWorkoutId: workout.id,
        isNewSession: false,
        focusDate,
        viewMode,
      }),
    );
  }

  return items;
}

export function buildAthleteCalendarItems({
  plans,
  workouts,
  program,
  catalogPrograms,
  focusDate = new Date(),
  viewMode = 'week' as const,
}: {
  plans: AthletePlan[];
  workouts: Workout[];
  program?: Program;
  catalogPrograms?: CatalogProgramSchedule[];
  focusDate?: Date;
  viewMode?: 'month' | 'week' | 'day';
}): SchedulePreviewItem[] {
  const items: SchedulePreviewItem[] = [];

  if (program && workouts.length > 0) {
    items.push(...buildCatalogWorkoutItems(program, workouts, focusDate, viewMode));
  }

  for (const entry of catalogPrograms ?? []) {
    items.push(...buildCatalogWorkoutItems(entry.program, entry.workouts, focusDate, viewMode));
  }

  const validityByGroup = buildPlanGroupValidityMap(plans);

  for (const plan of plans) {
    const groupId = plan.planGroupId ?? plan.id;
    const groupSessions = plans.filter((entry) => (entry.planGroupId ?? entry.id) === groupId);
    const groupValidity = validityByGroup.get(groupId) ?? {};
    const filterValidity = validityForCalendarInstances(groupSessions, groupValidity);

    const draft = planToDraft(plan);
    const isPdfSession = isPdfOnlyPlanSession(plan, draft);
    const sessionLabel =
      draft.kind === 'activation'
        ? ACTIVATION_SESSION_NAME
        : draft.kind === 'metcon'
          ? METCON_SESSION_NAME
          : draft.kind === 'rest'
            ? REST_DAY_SESSION_NAME
            : isPdfSession && plan.pdfFileName
              ? pdfSessionTitle(plan.pdfFileName)
              : draft.name.trim() || `Sesión ${plan.sessionNumber ?? 1}`;
    const previewProgram = createPersonalizedPlanPreviewProgram(plan.title);
    const projectedSchedule = scheduleForIndefiniteCalendar(draft.schedule, groupValidity);
    items.push(
      ...buildSchedulePreviewItems({
        program: previewProgram,
        workouts: [],
        draft: { ...draft, name: sessionLabel, schedule: projectedSchedule },
        editingWorkoutId: null,
        isNewSession: true,
        focusDate,
        viewMode,
      })
        .filter((item) => isDateWithinPlanValidity(item.date, filterValidity))
        .map((item) => ({
        ...item,
        id: `plan:${plan.id}:${dateKey(item.date)}`,
        name: sessionLabel,
        isDraft: false,
        kind: isPdfSession ? ('pdf' as const) : item.kind,
        estimatedDuration: isPdfSession ? PDF_SESSION_DURATION : item.estimatedDuration,
      })),
    );
  }

  /* Cada plan aporta sus fechas por separado, así que el día queda mezclado hasta ordenarlo aquí.
   * El orden es estable, de modo que dos sesiones sin posición elegida mantienen la del plan. */
  return items.sort((left, right) => {
    const byDate = left.date.getTime() - right.date.getTime();
    if (byDate !== 0) return byDate;
    return defaultDayOrder(left) - defaultDayOrder(right);
  });
}

export function calendarItemToAthleteSession(item: SchedulePreviewItem): AthleteCalendarSession {
  const isPlan = item.id.startsWith('plan:');
  const athletePlanId = isPlan ? item.id.split(':')[1] : undefined;

  return {
    id: item.id,
    source: isPlan ? 'plan' : 'program',
    name: item.name,
    dayLabel: item.dayLabel,
    estimatedDuration: item.estimatedDuration,
    date: item.date,
    entrenoId: isPlan ? undefined : item.id,
    athletePlanId,
    blockCount: item.blockCount,
    exerciseCount: item.exerciseCount,
    kind: item.kind,
  };
}

export function sessionsForDate(items: SchedulePreviewItem[], date: Date) {
  return itemsForDate(items, date).map(calendarItemToAthleteSession);
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function eachMonthStartInRange(rangeStart: Date, rangeEnd: Date) {
  const start = startOfLocalDay(rangeStart);
  const end = startOfLocalDay(rangeEnd);
  const months: Date[] = [];
  let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
  while (cursor <= endMonth) {
    months.push(new Date(cursor));
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return months;
}

/** Fechas (YYYY-MM-DD) con descanso programado en plan personalizado o catálogo activo. */
export async function collectScheduledRestDayKeysForUser(
  userId: string,
  rangeStart: Date,
  rangeEnd: Date,
): Promise<Set<string>> {
  const rangeFrom = startOfLocalDay(rangeStart);
  const rangeTo = startOfLocalDay(rangeEnd);
  if (rangeFrom > rangeTo) return new Set();

  const { personalizedPlans, catalogPrograms } = await loadTrainerAthleteScheduleSources(userId);
  const keys = new Set<string>();

  for (const monthStart of eachMonthStartInRange(rangeFrom, rangeTo)) {
    const items = buildAthleteCalendarItems({
      plans: personalizedPlans,
      workouts: [],
      catalogPrograms,
      focusDate: monthStart,
      viewMode: 'month',
    });

    for (const item of items) {
      if (item.kind !== 'rest') continue;
      const day = startOfLocalDay(item.date);
      if (day < rangeFrom || day > rangeTo) continue;
      keys.add(toLocalDateString(day));
    }
  }

  return keys;
}
