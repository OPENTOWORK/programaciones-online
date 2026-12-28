import { getPreviewDateRange, getWeekDays, type ScheduleViewMode } from '@/lib/programSchedulePreview';
import { parseScheduleFromWorkout, sessionOccursOnDate } from '@/lib/sessionSchedule';
import type { SchedulePreviewItem } from '@/lib/programSchedulePreview';
import type { Workout } from '@/lib/types';

/** Training: solo la semana en curso. Personalizado: pasado y semana en curso. */
export type AthleteScheduleVisibility = 'currentWeek' | 'pastAndPresent' | 'mixed';

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function currentWeekBounds(reference = new Date()) {
  const days = getWeekDays(reference);
  return { start: days[0], end: days[6] };
}

export function isDateInCurrentWeek(date: Date, reference = new Date()) {
  const day = startOfDay(date).getTime();
  const { start, end } = currentWeekBounds(reference);
  return day >= start.getTime() && day <= end.getTime();
}

export function isDateOnOrBeforeCurrentWeek(date: Date, reference = new Date()) {
  return startOfDay(date).getTime() <= currentWeekBounds(reference).end.getTime();
}

export function isDateVisibleForAthlete(
  date: Date,
  visibility: AthleteScheduleVisibility,
  reference = new Date(),
) {
  if (visibility === 'currentWeek') return isDateInCurrentWeek(date, reference);
  return isDateOnOrBeforeCurrentWeek(date, reference);
}

export function isAthletePlanCalendarItem(item: Pick<SchedulePreviewItem, 'id'>) {
  return item.id.startsWith('plan:');
}

export function isAthleteCalendarItemVisible(
  item: SchedulePreviewItem,
  visibility: AthleteScheduleVisibility,
  reference = new Date(),
) {
  if (visibility === 'mixed') {
    return isAthletePlanCalendarItem(item)
      ? isDateOnOrBeforeCurrentWeek(item.date, reference)
      : isDateInCurrentWeek(item.date, reference);
  }

  return isDateVisibleForAthlete(item.date, visibility, reference);
}

export function filterAthleteCalendarItems(
  items: SchedulePreviewItem[],
  visibility: AthleteScheduleVisibility,
  reference = new Date(),
) {
  return items.filter((item) => isAthleteCalendarItemVisible(item, visibility, reference));
}

export function athletePeriodHasVisibleDay(
  focusDate: Date,
  viewMode: ScheduleViewMode,
  visibility: AthleteScheduleVisibility,
  reference = new Date(),
) {
  const range = getPreviewDateRange(viewMode, focusDate);
  for (
    let cursor = startOfDay(range.start);
    cursor.getTime() <= range.end.getTime();
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1)
  ) {
    if (isDateVisibleForAthlete(cursor, visibility === 'mixed' ? 'pastAndPresent' : visibility, reference)) {
      return true;
    }
  }
  return false;
}

export function clampAthleteFocusDate(
  date: Date,
  visibility: AthleteScheduleVisibility,
  reference = new Date(),
) {
  const day = startOfDay(date);
  const { start, end } = currentWeekBounds(reference);

  if (visibility === 'currentWeek') {
    if (day.getTime() < start.getTime()) return start;
    if (day.getTime() > end.getTime()) return end;
    return day;
  }

  if (day.getTime() > end.getTime()) return end;
  return day;
}

export function workoutOccursInCurrentWeek(workout: Workout, reference = new Date()) {
  const schedule = parseScheduleFromWorkout(workout);
  return getWeekDays(reference).some((day) => sessionOccursOnDate(schedule, day, reference));
}

export function catalogWorkoutVisibleToAthlete(
  workout: Workout,
  scheduledDate?: string,
  reference = new Date(),
) {
  if (scheduledDate) {
    const date = new Date(`${scheduledDate}T12:00:00`);
    if (Number.isNaN(date.getTime())) return false;
    return isDateInCurrentWeek(date, reference);
  }

  return workoutOccursInCurrentWeek(workout, reference);
}
