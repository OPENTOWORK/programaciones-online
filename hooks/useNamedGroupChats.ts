import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/hooks/useAuth';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { fetchMyNamedGroupChats, type NamedGroupChatPreview } from '@/lib/namedGroupChatService';

export function useNamedGroupChats() {
  const { user, isDemoMode } = useAuth();
  const [groups, setGroups] = useState<NamedGroupChatPreview[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user?.id || isDemoMode) {
      setGroups([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const data = await fetchMyNamedGroupChats(user.id);
    setGroups(data);
    setIsLoading(false);
  }, [isDemoMode, user?.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useFocusRefresh(() => {
    void refresh();
  });

  return { groups, isLoading, refresh };
}
