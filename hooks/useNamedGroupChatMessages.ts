import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/hooks/useAuth';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { isTrainerRole } from '@/lib/athleteService';
import {
  fetchNamedGroupChat,
  fetchNamedGroupChatMessages,
  markNamedGroupChatRead,
  sendNamedGroupChatMessage,
} from '@/lib/namedGroupChatService';
import type { TrainerMessage } from '@/lib/types';

export function useNamedGroupChatMessages(groupId: string) {
  const { user, isDemoMode } = useAuth();
  const [groupName, setGroupName] = useState('Grupo');
  const [memberCount, setMemberCount] = useState(0);
  const [messages, setMessages] = useState<TrainerMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [persistent, setPersistent] = useState(true);
  const [canAccess, setCanAccess] = useState(false);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async () => {
    if (!groupId || !user?.id) {
      setMessages([]);
      setCanAccess(false);
      setIsLoading(false);
      return;
    }

    if (isDemoMode) {
      setMessages([]);
      setPersistent(false);
      setCanAccess(false);
      setIsLoading(false);
      return;
    }

    if (!hasLoadedRef.current) setIsLoading(true);
    const [group, result] = await Promise.all([
      fetchNamedGroupChat(groupId),
      fetchNamedGroupChatMessages(groupId, user.id),
    ]);

    setGroupName(group?.name ?? 'Grupo');
    setMemberCount(group?.memberCount ?? 0);
    setMessages(result.messages);
    setPersistent(result.persistent);
    setCanAccess(Boolean(group) && result.canAccess);
    hasLoadedRef.current = true;
    setIsLoading(false);

    if (group && result.canAccess) {
      await markNamedGroupChatRead(groupId, user.id);
    }
  }, [groupId, isDemoMode, user?.id]);

  useEffect(() => {
    hasLoadedRef.current = false;
    void load();
  }, [load]);

  useFocusRefresh(() => {
    void load();
  });

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !groupId || !user?.id || !canAccess) return false;

      if (isDemoMode) {
        setMessages((current) => [
          ...current,
          {
            id: `local-group-chat-${Date.now()}`,
            sender: isTrainerRole(user.role) ? 'trainer' : 'user',
            text: trimmed,
            timestamp: new Date().toISOString(),
            authorId: user.id,
          },
        ]);
        return true;
      }

      const result = await sendNamedGroupChatMessage({
        groupId,
        text: trimmed,
        role: user.role,
      });

      if (result.error || !result.message) {
        return false;
      }

      setMessages((current) => [...current, result.message!]);
      setPersistent(result.persistent ?? true);
      await markNamedGroupChatRead(groupId, user.id);
      return true;
    },
    [canAccess, groupId, isDemoMode, user?.id, user?.role],
  );

  return {
    groupName,
    memberCount,
    messages,
    isLoading,
    isEmpty: messages.length === 0,
    canAccess,
    persistent,
    sendMessage,
    refresh: load,
  };
}
