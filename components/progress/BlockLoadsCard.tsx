import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/constants/theme';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { formatBlockLoad } from '@/lib/blockLoad';
import { fetchAthleteBlockLoads, type AthleteBlockLoad } from '@/lib/sessionBlockCommentService';

export function BlockLoadsCard({ userId }: { userId?: string }) {
  const [loads, setLoads] = useState<AthleteBlockLoad[]>([]);
  const [loading, setLoading] = useState(Boolean(userId));

  const refresh = useCallback(() => {
    if (!userId) {
      setLoads([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    void fetchAthleteBlockLoads(userId)
      .then(setLoads)
      .finally(() => setLoading(false));
  }, [userId]);

  useFocusRefresh(refresh);

  if (loading) {
    return <Text style={styles.empty}>Cargando cargas…</Text>;
  }

  if (loads.length === 0) {
    return <Text style={styles.empty}>Cuando apuntes los resultados de un ejercicio, aparecerán aquí.</Text>;
  }

  return (
    <View style={styles.list}>
      {loads.map((entry) => (
        <View key={entry.id} style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>
            {entry.load.label || entry.workoutName || 'Ejercicio'}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {[entry.scheduledDate, entry.workoutName].filter(Boolean).join(' · ')}
          </Text>
          <Text style={styles.load}>{formatBlockLoad(entry.load)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  row: {
    gap: 2,
  },
  name: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '600',
  },
  meta: {
    ...typography.caption,
    color: colors.textMuted,
  },
  load: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  empty: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    lineHeight: 18,
  },
});
