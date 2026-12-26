import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { NamedGroupChatMembersModal } from '@/components/chat/NamedGroupChatMembersModal';
import { TrainerChatPanel } from '@/components/trainer/TrainerChatPanel';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useChatComposer } from '@/hooks/useChatComposer';
import { useNamedGroupChatMessages } from '@/hooks/useNamedGroupChatMessages';
import { isAdminRole, isTrainerRole } from '@/lib/athleteService';

export function NamedGroupChatThread({ groupId }: { groupId: string }) {
  const { user } = useAuth();
  const {
    groupName,
    memberCount,
    messages,
    isEmpty,
    isLoading,
    canAccess,
    persistent,
    sendMessage,
    refresh,
  } = useNamedGroupChatMessages(groupId);
  const isStaff = isTrainerRole(user?.role);
  const canManageMembers = isAdminRole(user?.role);
  const [membersOpen, setMembersOpen] = useState(false);

  const composer = useChatComposer({
    attachmentsEnabled: false,
    onSend: async (text) => sendMessage(text),
  });

  if (isLoading) {
    return <ActivityIndicator color={colors.accent} style={styles.loader} />;
  }

  if (!canAccess) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Chat no disponible</Text>
        <Text style={styles.emptyText}>No formas parte de este grupo.</Text>
      </View>
    );
  }

  const memberLabel = `${memberCount} ${memberCount === 1 ? 'miembro' : 'miembros'}`;

  return (
    <View style={styles.thread}>
      {!persistent ? (
        <Text style={styles.warning}>
          El chat de grupo todavía no está guardado en Supabase. Ejecuta npm run supabase:named-group-chat.
        </Text>
      ) : null}
      <TrainerChatPanel
        title={groupName}
        subtitle={canManageMembers ? `${memberLabel} · Administrar` : memberLabel}
        onSubtitlePress={canManageMembers ? () => setMembersOpen(true) : undefined}
        emptyTitle="Sin mensajes todavía"
        emptyText={
          isStaff
            ? 'Da la bienvenida o publica el primer aviso para el grupo.'
            : 'Sé el primero en escribir en este grupo.'
        }
        messages={messages}
        isEmpty={isEmpty}
        viewerRole={isStaff ? 'trainer' : 'user'}
        currentUserId={user?.id}
        composer={composer}
      />
      {canManageMembers ? (
        <NamedGroupChatMembersModal
          visible={membersOpen}
          groupId={groupId}
          currentUserId={user?.id}
          onClose={() => setMembersOpen(false)}
          onChanged={() => {
            void refresh();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  thread: {
    flex: 1,
    minHeight: 0,
  },
  loader: {
    marginTop: spacing.xl,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.text,
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  warning: {
    ...typography.caption,
    color: colors.warning,
    marginBottom: spacing.sm,
  },
});
