import type { Href } from 'expo-router';

import type { SchedulePreviewItem } from '@/lib/programSchedulePreview';
import { stashTrainerPreview, type TrainerPreviewState } from '@/lib/trainerPreviewContext';

type SessionRouter = {
  push: (href: Href) => void;
};

export function formatDateParam(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export type CalendarDaySource = {
  programId?: string;
  planId?: string;
};

export function calendarDayHref(date: Date | string, source?: CalendarDaySource) {
  const dateParam = typeof date === 'string' ? date : formatDateParam(date);
  return {
    pathname: '/calendar/[date]' as const,
    params: {
      date: dateParam,
      ...(source?.programId ? { programId: source.programId } : {}),
      ...(source?.planId ? { planId: source.planId } : {}),
    },
  };
}

export function openCalendarDay(router: SessionRouter, date: Date, source?: CalendarDaySource) {
  router.push(calendarDayHref(date, source));
}

export function openScheduledSession(router: SessionRouter, item: SchedulePreviewItem) {
  const date = formatDateParam(item.date);

  if (item.id.startsWith('plan:')) {
    const planId = item.id.split(':')[1];
    router.push({
      pathname: '/athlete/plan/[id]/session',
      params: { id: planId, date },
    });
    return;
  }

  router.push({
    pathname: '/workout/[id]',
    params: { id: item.id, date },
  });
}

export function openTrainerPreviewDay(
  router: SessionRouter,
  date: Date,
  state: TrainerPreviewState,
) {
  const previewKey = stashTrainerPreview(state);
  router.push({
    pathname: '/trainer/preview/day/[date]',
    params: { date: formatDateParam(date), previewKey },
  });
}

export function openTrainerPreviewSession(
  router: SessionRouter,
  item: SchedulePreviewItem,
  state: TrainerPreviewState,
) {
  const previewKey = stashTrainerPreview(state);
  router.push({
    pathname: '/trainer/preview/session',
    params: {
      previewKey,
      itemId: item.id,
      date: formatDateParam(item.date),
    },
  });
}
