import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import type { AthleteAlertSummary } from '@/lib/types';

const READS_TABLE = 'trainer_athlete_alert_reads';
const PAGE_SIZE = 1000;
const ATHLETE_ID_CHUNK = 80;
const EMPTY_ALERTS: AthleteAlertSummary = {
  chatCount: 0,
  sessionCount: 0,
  intakeChanged: false,
  total: 0,
  chatActivityCount: 0,
  sessionActivityCount: 0,
  intakeCompleted: false,
};

type AlertReadRow = {
  athlete_id: string;
  chat_read_at: string | null;
  sessions_read_at: string | null;
  intake_read_at: string | null;
};

type MessageRow = {
  user_id: string;
  sender: string;
  created_at: string;
};

type SessionRow = {
  id: string;
  user_id: string;
  workout_name: string | null;
  updated_at: string | null;
};

type IntakeRow = {
  user_id: string;
  updated_at: string | null;
  completed_at: string | null;
};

export type AlertSource = 'chat' | 'sessions' | 'intake';

export const EMPTY_ATHLETE_ALERTS: AthleteAlertSummary = { ...EMPTY_ALERTS };

export function withAlertSourceCleared(
  alerts: AthleteAlertSummary,
  source: AlertSource,
): AthleteAlertSummary {
  const next = { ...alerts };
  if (source === 'chat') next.chatCount = 0;
  if (source === 'sessions') next.sessionCount = 0;
  if (source === 'intake') next.intakeChanged = false;
  next.total = next.chatCount + next.sessionCount + (next.intakeChanged ? 1 : 0);
  return next;
}

export function withAlertSourceReopened(
  alerts: AthleteAlertSummary,
  source: AlertSource,
): AthleteAlertSummary {
  const next = { ...alerts };
  if (source === 'chat') next.chatCount = Math.max(1, next.chatCount);
  if (source === 'sessions') next.sessionCount = Math.max(1, next.sessionCount);
  if (source === 'intake') next.intakeChanged = true;
  next.total = next.chatCount + next.sessionCount + (next.intakeChanged ? 1 : 0);
  return next;
}

export function pendingAlertSources(alerts?: AthleteAlertSummary | null): AlertSource[] {
  if (!alerts) return [];
  const sources: AlertSource[] = [];
  if (alerts.chatCount > 0) sources.push('chat');
  if (alerts.sessionCount > 0) sources.push('sessions');
  if (alerts.intakeChanged) sources.push('intake');
  return sources;
}

function timestamp(value: unknown) {
  if (typeof value !== 'string') return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function emptyAlertsByAthlete(athleteIds: string[]) {
  return Object.fromEntries(
    athleteIds.map((athleteId) => [athleteId, { ...EMPTY_ALERTS }]),
  ) as Record<string, AthleteAlertSummary>;
}

function chunkIds(ids: string[], size: number) {
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += size) {
    chunks.push(ids.slice(index, index + size));
  }
  return chunks;
}

async function fetchAllPages<T>(
  run: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await run(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return rows;
}

function readAtForMark(readThrough?: string | null) {
  const now = Date.now();
  const through = timestamp(readThrough);
  return new Date(Math.max(now, through > 0 ? through + 1 : now)).toISOString();
}

export async function fetchTrainerAthleteAlerts(
  athleteIds: string[],
): Promise<Record<string, AthleteAlertSummary>> {
  const alerts = emptyAlertsByAthlete(athleteIds);
  if (!isSupabaseConfigured || athleteIds.length === 0) return alerts;

  const supabase = getSupabase();
  if (!supabase) return alerts;

  const { data: sessionData } = await supabase.auth.getSession();
  const trainerId = sessionData.session?.user.id;
  if (!trainerId) return alerts;

  const reads: AlertReadRow[] = [];
  const messages: MessageRow[] = [];
  const sessions: SessionRow[] = [];
  const intakes: IntakeRow[] = [];

  for (const ids of chunkIds(athleteIds, ATHLETE_ID_CHUNK)) {
    const [readRows, messageRows, sessionRows, intakeRows] = await Promise.all([
      fetchAllPages<AlertReadRow>((from, to) =>
        supabase
          .from(READS_TABLE)
          .select('athlete_id, chat_read_at, sessions_read_at, intake_read_at')
          .eq('trainer_id', trainerId)
          .in('athlete_id', ids)
          .order('athlete_id')
          .range(from, to),
      ),
      fetchAllPages<MessageRow>((from, to) =>
        supabase
          .from('trainer_messages')
          .select('user_id, sender, created_at')
          .in('user_id', ids)
          .order('id')
          .range(from, to),
      ),
      fetchAllPages<SessionRow>((from, to) =>
        supabase
          .from('workout_logs')
          .select('id, user_id, workout_name, updated_at')
          .in('user_id', ids)
          .order('id')
          .range(from, to),
      ),
      fetchAllPages<IntakeRow>((from, to) =>
        supabase
          .from('athlete_intake_forms')
          .select('user_id, updated_at, completed_at')
          .in('user_id', ids)
          .not('completed_at', 'is', null)
          .order('id')
          .range(from, to),
      ),
    ]);
    reads.push(...readRows);
    messages.push(...messageRows);
    sessions.push(...sessionRows);
    intakes.push(...intakeRows);
  }

  const readsByAthlete = new Map(reads.map((row) => [row.athlete_id, row]));

  const latestTrainerReply = new Map<string, number>();
  for (const row of messages) {
    if (row.sender !== 'trainer') continue;
    const athleteId = String(row.user_id);
    latestTrainerReply.set(
      athleteId,
      Math.max(latestTrainerReply.get(athleteId) ?? 0, timestamp(row.created_at)),
    );
  }

  for (const row of messages) {
    if (row.sender !== 'user') continue;
    const athleteId = String(row.user_id);
    const alert = alerts[athleteId];
    if (!alert) continue;
    const createdAt = timestamp(row.created_at);
    alert.chatActivityCount = (alert.chatActivityCount ?? 0) + 1;
    if (createdAt >= timestamp(alert.lastChatAt)) {
      alert.lastChatAt = typeof row.created_at === 'string' ? row.created_at : alert.lastChatAt;
    }
    const readAt = Math.max(
      timestamp(readsByAthlete.get(athleteId)?.chat_read_at),
      latestTrainerReply.get(athleteId) ?? 0,
    );
    if (createdAt > readAt) alert.chatCount += 1;
  }

  for (const row of sessions) {
    const athleteId = String(row.user_id);
    const alert = alerts[athleteId];
    if (!alert) continue;
    const updatedAt = timestamp(row.updated_at);
    alert.sessionActivityCount = (alert.sessionActivityCount ?? 0) + 1;
    if (updatedAt >= timestamp(alert.lastSessionAt)) {
      alert.lastSessionAt = typeof row.updated_at === 'string' ? row.updated_at : alert.lastSessionAt;
      if (typeof row.id === 'string') alert.lastSessionLogId = row.id;
      if (typeof row.workout_name === 'string') alert.lastSessionName = row.workout_name;
    }
    const readAt = timestamp(readsByAthlete.get(athleteId)?.sessions_read_at);
    if (updatedAt > readAt) alert.sessionCount += 1;
  }

  for (const row of intakes) {
    const athleteId = String(row.user_id);
    const alert = alerts[athleteId];
    if (!alert) continue;
    const updatedAt = timestamp(row.updated_at);
    alert.intakeCompleted = true;
    if (updatedAt >= timestamp(alert.lastIntakeAt)) {
      alert.lastIntakeAt = typeof row.updated_at === 'string' ? row.updated_at : alert.lastIntakeAt;
    }
    const readAt = timestamp(readsByAthlete.get(athleteId)?.intake_read_at);
    if (updatedAt > readAt) alert.intakeChanged = true;
  }

  for (const alert of Object.values(alerts)) {
    alert.total = alert.chatCount + alert.sessionCount + (alert.intakeChanged ? 1 : 0);
  }

  return alerts;
}

export async function markAthleteAlertRead(
  athleteId: string,
  source: AlertSource,
  readThrough?: string | null,
): Promise<void> {
  await writeAlertReadAt(athleteId, source, readAtForMark(readThrough));
}

export async function markAthleteAlertUnread(
  athleteId: string,
  source: AlertSource,
): Promise<void> {
  await writeAlertReadAt(athleteId, source, null);
}

async function writeAlertReadAt(
  athleteId: string,
  source: AlertSource,
  readAt: string | null,
): Promise<void> {
  if (!isSupabaseConfigured || !athleteId) return;

  const supabase = getSupabase();
  if (!supabase) return;

  const { data: sessionData } = await supabase.auth.getSession();
  const trainerId = sessionData.session?.user.id;
  if (!trainerId) return;

  const now = new Date().toISOString();
  const readColumn = {
    chat: 'chat_read_at',
    sessions: 'sessions_read_at',
    intake: 'intake_read_at',
  }[source];

  const { error } = await supabase.from(READS_TABLE).upsert(
    {
      trainer_id: trainerId,
      athlete_id: athleteId,
      [readColumn]: readAt,
      updated_at: now,
    },
    { onConflict: 'trainer_id,athlete_id' },
  );

  if (!error) return;

  const { data: existing } = await supabase
    .from(READS_TABLE)
    .select('trainer_id')
    .eq('trainer_id', trainerId)
    .eq('athlete_id', athleteId)
    .maybeSingle();

  if (existing) {
    await supabase
      .from(READS_TABLE)
      .update({
        [readColumn]: readAt,
        updated_at: now,
      })
      .eq('trainer_id', trainerId)
      .eq('athlete_id', athleteId);
    return;
  }

  await supabase.from(READS_TABLE).insert({
    trainer_id: trainerId,
    athlete_id: athleteId,
    [readColumn]: readAt,
    updated_at: now,
  });
}

export async function markAthleteAlertSourcesRead(
  athleteId: string,
  sources: AlertSource[],
): Promise<void> {
  await Promise.all(sources.map((source) => markAthleteAlertRead(athleteId, source)));
}
