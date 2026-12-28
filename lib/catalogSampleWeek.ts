import { isAnnualTemplateDate } from '@/lib/annualProgramSchedule';
import {
  parseScheduleFromWorkout,
  toLocalDateString,
  toWeekdayIndex,
  WEEKDAY_OPTIONS,
  type WeekdayIndex,
} from '@/lib/sessionSchedule';
import type { Workout } from '@/lib/types';

export type CatalogSampleSession = {
  id: string;
  name: string;
  duration: string;
  rest: boolean;
};

export type CatalogSampleDay = {
  weekday: WeekdayIndex;
  label: string;
  sessions: CatalogSampleSession[];
};

function hasWorkoutContent(workout: Workout) {
  if (workout.schedule?.kind === 'pdf' || workout.schedule?.pdfStoragePath) return true;
  return Boolean(
    workout.warmup?.trim() ||
      workout.main?.trim() ||
      workout.core?.trim() ||
      workout.cooldown?.trim() ||
      workout.exercises.length > 0,
  );
}

function isRestWorkout(workout: Workout) {
  if (workout.schedule?.kind === 'rest') return true;
  const name = workout.name.trim().toLowerCase();
  return /descanso|rest day/.test(name);
}

function sessionName(workout: Workout) {
  const raw = workout.name.trim().replace(/^=\s*/, '');
  if (!raw || isRestWorkout(workout)) return 'Descanso';
  return raw;
}

function mondayKey(dateStr: string) {
  const date = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  const monday = new Date(date);
  monday.setDate(date.getDate() - toWeekdayIndex(date));
  return toLocalDateString(monday);
}

function calendarDate(workout: Workout) {
  return workout.schedule?.startDate?.trim() || workout.workoutDate || '';
}

function weekIdentity(workout: Workout) {
  const dateStr = calendarDate(workout);
  if (dateStr && isAnnualTemplateDate(dateStr)) {
    return `annual:${mondayKey(dateStr)}`;
  }
  if (dateStr && (workout.schedule?.recurrence === 'once' || workout.workoutDate)) {
    return `once:${mondayKey(dateStr)}`;
  }
  return `block:${workout.weekNumber > 0 ? workout.weekNumber : 1}`;
}

function weekdayFromLabel(label: string): WeekdayIndex | null {
  const lower = label.trim().toLowerCase();
  for (const option of WEEKDAY_OPTIONS) {
    const name = option.label.toLowerCase();
    if (lower === name || lower.startsWith(`${name} `) || lower.startsWith(`${name}·`) || lower.startsWith(`${name} ·`)) {
      return option.index;
    }
  }
  return null;
}

function weekdaysOf(workout: Workout): WeekdayIndex[] {
  const labeled = weekdayFromLabel(workout.dayLabel);
  if (labeled != null) return [labeled];

  const scheduled = (workout.schedule?.weekdays ?? []).filter(
    (day): day is WeekdayIndex => day >= 0 && day <= 6,
  );
  if (scheduled.length > 0) return scheduled;

  const dateStr = calendarDate(workout);
  if (dateStr) {
    const date = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
    if (!Number.isNaN(date.getTime())) return [toWeekdayIndex(date)];
  }

  return parseScheduleFromWorkout(workout).weekdays;
}

function trainingDayCount(workouts: Workout[]) {
  const days = new Set<WeekdayIndex>();
  for (const workout of workouts) {
    if (!hasWorkoutContent(workout) || isRestWorkout(workout)) continue;
    for (const weekday of weekdaysOf(workout)) days.add(weekday);
  }
  return days.size;
}

function toSession(workout: Workout): CatalogSampleSession {
  return {
    id: workout.id,
    name: sessionName(workout),
    duration: workout.estimatedDuration?.trim() || '',
    rest: isRestWorkout(workout) && !hasWorkoutContent(workout),
  };
}

/**
 * Una sola semana, siempre la misma, sacada de las sesiones publicadas.
 * No escribe ni reordena la programación.
 */
export function buildCatalogSampleWeek(workouts: Workout[]): CatalogSampleDay[] {
  const usable = workouts.filter((workout) => hasWorkoutContent(workout) || isRestWorkout(workout));
  if (usable.length === 0) return [];

  const groups = new Map<string, Workout[]>();
  for (const workout of usable) {
    const key = weekIdentity(workout);
    const list = groups.get(key) ?? [];
    list.push(workout);
    groups.set(key, list);
  }

  const ranked = [...groups.entries()].sort(([leftKey, leftWorkouts], [rightKey, rightWorkouts]) => {
    const leftDays = trainingDayCount(leftWorkouts);
    const rightDays = trainingDayCount(rightWorkouts);
    if (leftDays !== rightDays) return rightDays - leftDays;
    if (leftWorkouts.length !== rightWorkouts.length) return rightWorkouts.length - leftWorkouts.length;
    const leftAnnual = leftKey.startsWith('annual:') ? 1 : 0;
    const rightAnnual = rightKey.startsWith('annual:') ? 1 : 0;
    if (leftAnnual !== rightAnnual) return leftAnnual - rightAnnual;
    return leftKey.localeCompare(rightKey);
  });

  const chosen = ranked[0]?.[1] ?? [];
  const byDay = new Map<WeekdayIndex, CatalogSampleSession[]>();

  for (const workout of chosen) {
    const session = toSession(workout);
    for (const weekday of weekdaysOf(workout)) {
      const list = byDay.get(weekday) ?? [];
      if (!list.some((item) => item.id === session.id)) list.push(session);
      byDay.set(weekday, list);
    }
  }

  if (byDay.size === 0) return [];

  return WEEKDAY_OPTIONS.map((option) => ({
    weekday: option.index,
    label: option.label,
    sessions: (byDay.get(option.index) ?? []).sort((left, right) =>
      left.name.localeCompare(right.name, 'es'),
    ),
  }));
}
