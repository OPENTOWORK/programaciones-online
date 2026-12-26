import { isTrainerRole } from '@/lib/athleteService';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import type { TrainerMessage, UserRole } from '@/lib/types';

const GROUPS_TABLE = 'chat_groups';
const MEMBERS_TABLE = 'chat_group_members';
const MESSAGES_TABLE = 'chat_group_messages';

export type NamedGroupChatPreview = {
  id: string;
  name: string;
  memberCount: number;
  lastText?: string;
  lastAt?: string;
  lastSender?: TrainerMessage['sender'];
  lastAuthorId?: string;
  unread: number;
};

export type NamedGroupChatMember = {
  id: string;
  name: string;
  email: string;
  role?: UserRole;
};

function isMissingTableError(error: { message?: string; code?: string } | null | undefined) {
  if (!error) return false;
  const message = error.message?.toLowerCase() ?? '';
  return (
    message.includes(GROUPS_TABLE) ||
    message.includes(MEMBERS_TABLE) ||
    message.includes(MESSAGES_TABLE) ||
    message.includes('schema cache') ||
    message.includes('does not exist') ||
    message.includes('could not find the table') ||
    error.code === 'PGRST205' ||
    error.code === '42P01'
  );
}

function mapRow(
  row: Record<string, unknown>,
  profileNameById: Map<string, string>,
  currentUserId?: string,
): TrainerMessage {
  const authorId = row.author_id as string;
  const sender = row.sender as TrainerMessage['sender'];
  const authorName = profileNameById.get(authorId) ?? 'Usuario';
  const isStaffMessage = sender === 'trainer';

  return {
    id: row.id as string,
    sender,
    text: row.text as string,
    timestamp: row.created_at as string,
    authorId,
    authorLabel: authorId === currentUserId ? undefined : isStaffMessage ? `Equipo · ${authorName}` : authorName,
  };
}

async function fetchGroupProfiles(groupId: string) {
  const names = new Map<string, string>();
  const supabase = getSupabase();
  if (!supabase) return names;

  const { data, error } = await supabase.rpc('chat_group_profiles', { p_group_id: groupId });
  if (error || !data) return names;

  for (const row of data as { id: string; name: string }[]) {
    names.set(row.id, row.name || 'Usuario');
  }
  return names;
}

function mapMember(row: { id: string; name: string; email?: string; role_slug?: string | null }): NamedGroupChatMember {
  const role = row.role_slug;
  return {
    id: row.id,
    name: row.name || 'Usuario',
    email: row.email ?? '',
    role:
      role === 'atleta' || role === 'entrenador' || role === 'administrador' || role === 'gimnasio'
        ? role
        : undefined,
  };
}

export async function fetchNamedGroupChatMembers(groupId: string): Promise<NamedGroupChatMember[]> {
  if (!groupId || !isSupabaseConfigured) return [];
  const supabase = getSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('chat_group_profiles', { p_group_id: groupId });
  if (error || !data) return [];

  return (data as { id: string; name: string; email?: string; role_slug?: string | null }[])
    .map(mapMember)
    .sort((left, right) => left.name.localeCompare(right.name, 'es'));
}

export async function searchNamedGroupChatCandidates(
  groupId: string,
  query: string,
): Promise<NamedGroupChatMember[]> {
  if (!groupId || !isSupabaseConfigured) return [];
  const supabase = getSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('search_chat_group_candidates', {
    p_group_id: groupId,
    p_query: query,
  });
  if (error || !data) return [];

  return (data as { id: string; name: string; email?: string; role_slug?: string | null }[]).map(mapMember);
}

export async function addNamedGroupChatMember(groupId: string, userId: string) {
  if (!groupId || !userId || !isSupabaseConfigured) {
    return { error: 'No se pudo añadir a esa persona.' };
  }
  const supabase = getSupabase();
  if (!supabase) return { error: 'Supabase no está disponible.' };

  const { error } = await supabase.from(MEMBERS_TABLE).insert({
    group_id: groupId,
    user_id: userId,
  });

  if (error) return { error: error.message ?? 'No se pudo añadir a esa persona.' };
  return {};
}

export async function removeNamedGroupChatMember(groupId: string, userId: string) {
  if (!groupId || !userId || !isSupabaseConfigured) {
    return { error: 'No se pudo quitar a esa persona.' };
  }
  const supabase = getSupabase();
  if (!supabase) return { error: 'Supabase no está disponible.' };

  const { error } = await supabase
    .from(MEMBERS_TABLE)
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId);

  if (error) return { error: error.message ?? 'No se pudo quitar a esa persona.' };
  return {};
}

export async function fetchMyNamedGroupChats(userId: string): Promise<NamedGroupChatPreview[]> {
  if (!userId || !isSupabaseConfigured) return [];

  const supabase = getSupabase();
  if (!supabase) return [];

  const { data: memberships, error: membershipError } = await supabase
    .from(MEMBERS_TABLE)
    .select('group_id, last_read_at')
    .eq('user_id', userId);

  if (membershipError || !memberships) {
    if (isMissingTableError(membershipError)) return [];
    return [];
  }

  const groupIds = memberships.map((row) => row.group_id as string);
  if (groupIds.length === 0) return [];

  const lastReadByGroup = new Map(
    memberships.map((row) => [row.group_id as string, (row.last_read_at as string | null) ?? null]),
  );

  const [{ data: groups }, { data: members }, { data: messages }] = await Promise.all([
    supabase.from(GROUPS_TABLE).select('id, name').in('id', groupIds),
    supabase.from(MEMBERS_TABLE).select('group_id').in('group_id', groupIds),
    supabase
      .from(MESSAGES_TABLE)
      .select('id, group_id, author_id, sender, text, created_at')
      .in('group_id', groupIds)
      .order('created_at', { ascending: true }),
  ]);

  const memberCountByGroup = new Map<string, number>();
  for (const row of members ?? []) {
    const groupId = row.group_id as string;
    memberCountByGroup.set(groupId, (memberCountByGroup.get(groupId) ?? 0) + 1);
  }

  const lastByGroup = new Map<string, Record<string, unknown>>();
  const unreadByGroup = new Map<string, number>();
  for (const row of messages ?? []) {
    const groupId = row.group_id as string;
    lastByGroup.set(groupId, row as Record<string, unknown>);

    const lastReadAt = lastReadByGroup.get(groupId);
    const createdAt = row.created_at as string;
    const authorId = row.author_id as string;
    if (authorId === userId) continue;
    if (lastReadAt && createdAt <= lastReadAt) continue;
    unreadByGroup.set(groupId, (unreadByGroup.get(groupId) ?? 0) + 1);
  }

  return (groups ?? [])
    .map((group) => {
      const last = lastByGroup.get(group.id as string);
      return {
        id: group.id as string,
        name: (group.name as string) || 'Grupo',
        memberCount: memberCountByGroup.get(group.id as string) ?? 0,
        lastText: last ? String(last.text ?? '') : undefined,
        lastAt: last ? String(last.created_at ?? '') : undefined,
        lastSender: last ? (last.sender as TrainerMessage['sender']) : undefined,
        lastAuthorId: last ? String(last.author_id ?? '') : undefined,
        unread: unreadByGroup.get(group.id as string) ?? 0,
      };
    })
    .sort((left, right) => {
      if (right.unread !== left.unread) return right.unread - left.unread;
      const leftAt = left.lastAt ?? '';
      const rightAt = right.lastAt ?? '';
      if (leftAt !== rightAt) return rightAt.localeCompare(leftAt);
      return left.name.localeCompare(right.name, 'es');
    });
}

export async function fetchNamedGroupChat(groupId: string) {
  if (!groupId || !isSupabaseConfigured) return null;
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase.from(GROUPS_TABLE).select('id, name').eq('id', groupId).maybeSingle();
  if (error || !data) return null;

  const { count } = await supabase
    .from(MEMBERS_TABLE)
    .select('user_id', { count: 'exact', head: true })
    .eq('group_id', groupId);

  return {
    id: data.id as string,
    name: (data.name as string) || 'Grupo',
    memberCount: count ?? 0,
  };
}

export async function fetchNamedGroupChatMessages(
  groupId: string,
  currentUserId?: string,
): Promise<{ messages: TrainerMessage[]; persistent: boolean; canAccess: boolean }> {
  if (!groupId || !isSupabaseConfigured) {
    return { messages: [], persistent: false, canAccess: false };
  }

  const supabase = getSupabase();
  if (!supabase) return { messages: [], persistent: false, canAccess: false };

  const group = await fetchNamedGroupChat(groupId);
  if (!group) return { messages: [], persistent: true, canAccess: false };

  const { data, error } = await supabase
    .from(MESSAGES_TABLE)
    .select('id, group_id, author_id, sender, text, created_at')
    .eq('group_id', groupId)
    .order('created_at', { ascending: true });

  if (error || !data) {
    return { messages: [], persistent: !isMissingTableError(error), canAccess: true };
  }

  const profileNames = await fetchGroupProfiles(groupId);
  return {
    messages: data.map((row) => mapRow(row as Record<string, unknown>, profileNames, currentUserId)),
    persistent: true,
    canAccess: true,
  };
}

export async function sendNamedGroupChatMessage(input: {
  groupId: string;
  text: string;
  role?: UserRole;
}): Promise<{ message?: TrainerMessage; error?: string; persistent?: boolean }> {
  const trimmed = input.text.trim();
  if (!trimmed) return { error: 'Escribe un mensaje.' };
  if (!input.groupId || !isSupabaseConfigured) {
    return { error: 'El chat de grupo no está disponible todavía.', persistent: false };
  }

  const supabase = getSupabase();
  if (!supabase) return { error: 'Supabase no está disponible.' };

  const { data: sessionData } = await supabase.auth.getSession();
  const authorId = sessionData.session?.user.id;
  if (!authorId) return { error: 'Debes iniciar sesión.' };

  const sender: TrainerMessage['sender'] = isTrainerRole(input.role) ? 'trainer' : 'user';

  const { data, error } = await supabase
    .from(MESSAGES_TABLE)
    .insert({
      group_id: input.groupId,
      author_id: authorId,
      sender,
      text: trimmed,
    })
    .select('id, group_id, author_id, sender, text, created_at')
    .single();

  if (error || !data) {
    if (isMissingTableError(error)) {
      return {
        error: 'El chat de grupo no está disponible. Ejecuta: npm run supabase:named-group-chat',
        persistent: false,
      };
    }
    return { error: error?.message ?? 'No se pudo enviar el mensaje.', persistent: true };
  }

  const profileNames = await fetchGroupProfiles(input.groupId);
  return {
    message: mapRow(data as Record<string, unknown>, profileNames, authorId),
    persistent: true,
  };
}

export async function markNamedGroupChatRead(groupId: string, userId: string) {
  if (!groupId || !userId || !isSupabaseConfigured) return;
  const supabase = getSupabase();
  if (!supabase) return;

  await supabase
    .from(MEMBERS_TABLE)
    .update({ last_read_at: new Date().toISOString() })
    .eq('group_id', groupId)
    .eq('user_id', userId);
}
