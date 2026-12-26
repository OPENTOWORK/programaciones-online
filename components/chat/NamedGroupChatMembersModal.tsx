import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { borderRadius, colors, spacing, typography, withAlpha } from '@/constants/theme';
import {
  addNamedGroupChatMember,
  fetchNamedGroupChatMembers,
  removeNamedGroupChatMember,
  searchNamedGroupChatCandidates,
  type NamedGroupChatMember,
} from '@/lib/namedGroupChatService';
import type { UserRole } from '@/lib/types';

function roleLabel(role?: UserRole) {
  if (role === 'administrador') return 'Administrador';
  if (role === 'entrenador') return 'Entrenador';
  if (role === 'gimnasio') return 'Gimnasio';
  return 'Atleta';
}

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function NamedGroupChatMembersModal({
  visible,
  groupId,
  currentUserId,
  onClose,
  onChanged,
}: {
  visible: boolean;
  groupId: string;
  currentUserId?: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [members, setMembers] = useState<NamedGroupChatMember[]>([]);
  const [candidates, setCandidates] = useState<NamedGroupChatMember[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<NamedGroupChatMember | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const data = await fetchNamedGroupChatMembers(groupId);
    setMembers(data);
    setLoading(false);
  }, [groupId]);

  const loadCandidates = useCallback(
    async (nextQuery: string) => {
      const data = await searchNamedGroupChatCandidates(groupId, nextQuery);
      setCandidates(data);
    },
    [groupId],
  );

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    void loadMembers();
    void loadCandidates('');
  }, [loadCandidates, loadMembers, visible]);

  useEffect(() => {
    if (!visible) return;
    const handle = setTimeout(() => {
      void loadCandidates(query);
    }, 200);
    return () => clearTimeout(handle);
  }, [loadCandidates, query, visible]);

  const memberIds = useMemo(() => new Set(members.map((member) => member.id)), [members]);
  const visibleCandidates = candidates.filter((candidate) => !memberIds.has(candidate.id));

  const handleAdd = async (candidate: NamedGroupChatMember) => {
    setBusyId(candidate.id);
    setError(null);
    const result = await addNamedGroupChatMember(groupId, candidate.id);
    setBusyId(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    await loadMembers();
    await loadCandidates(query);
    onChanged();
  };

  const handleRemove = async () => {
    if (!pendingRemove) return;
    setBusyId(pendingRemove.id);
    setError(null);
    const result = await removeNamedGroupChatMember(groupId, pendingRemove.id);
    setBusyId(null);
    setPendingRemove(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (pendingRemove.id === currentUserId) {
      onChanged();
      onClose();
      return;
    }
    await loadMembers();
    await loadCandidates(query);
    onChanged();
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <Pressable style={styles.overlay} onPress={onClose}>
          <Pressable style={styles.card} onPress={(event) => event.stopPropagation()}>
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.title}>Miembros</Text>
                <Text style={styles.subtitle}>
                  {members.length} {members.length === 1 ? 'persona' : 'personas'} en el grupo
                </Text>
              </View>
              <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Cerrar">
                <AppIcon name="close" size={18} color={colors.textMuted} />
              </Pressable>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            {loading ? (
              <ActivityIndicator color={colors.accent} style={styles.loader} />
            ) : (
              <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                {members.map((member) => (
                  <View key={member.id} style={styles.row}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{initials(member.name)}</Text>
                    </View>
                    <View style={styles.rowCopy}>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {member.name}
                        {member.id === currentUserId ? ' · Tú' : ''}
                      </Text>
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        {roleLabel(member.role)}
                        {member.email ? ` · ${member.email}` : ''}
                      </Text>
                    </View>
                    <Button
                      title="Quitar"
                      variant="ghost"
                      size="compact"
                      onPress={() => setPendingRemove(member)}
                      disabled={busyId === member.id}
                    />
                  </View>
                ))}

                <Text style={styles.sectionTitle}>Añadir</Text>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar por nombre o correo"
                  placeholderTextColor={colors.textMuted}
                  style={styles.search}
                />
                {visibleCandidates.length === 0 ? (
                  <Text style={styles.emptySearch}>No hay coincidencias para añadir.</Text>
                ) : (
                  visibleCandidates.map((candidate) => (
                    <View key={candidate.id} style={styles.row}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials(candidate.name)}</Text>
                      </View>
                      <View style={styles.rowCopy}>
                        <Text style={styles.rowName} numberOfLines={1}>
                          {candidate.name}
                        </Text>
                        <Text style={styles.rowMeta} numberOfLines={1}>
                          {roleLabel(candidate.role)}
                          {candidate.email ? ` · ${candidate.email}` : ''}
                        </Text>
                      </View>
                      <Button
                        title="Añadir"
                        variant="outline"
                        size="compact"
                        onPress={() => void handleAdd(candidate)}
                        loading={busyId === candidate.id}
                      />
                    </View>
                  ))
                )}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmModal
        visible={Boolean(pendingRemove)}
        title="Quitar del grupo"
        message={
          pendingRemove
            ? pendingRemove.id === currentUserId
              ? 'Vas a salir del grupo y dejarás de ver este chat.'
              : `${pendingRemove.name} dejará de ver y escribir en este chat.`
            : undefined
        }
        confirmLabel="Quitar"
        destructive
        busy={Boolean(pendingRemove && busyId === pendingRemove.id)}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => void handleRemove()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '86%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...typography.h3,
    color: colors.text,
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    marginTop: 2,
  },
  error: {
    ...typography.bodySmall,
    color: colors.danger,
  },
  loader: {
    marginVertical: spacing.lg,
  },
  list: {
    maxHeight: 460,
  },
  listContent: {
    gap: spacing.xs,
    paddingBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: withAlpha(colors.accentBlue, '22'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...typography.caption,
    color: colors.accentBlue,
    fontWeight: '700',
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
  },
  rowName: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '700',
  },
  rowMeta: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 1,
  },
  sectionTitle: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '700',
    marginTop: spacing.md,
  },
  search: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    color: colors.text,
    ...typography.bodySmall,
    backgroundColor: colors.background,
  },
  emptySearch: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    paddingVertical: spacing.sm,
  },
});
