import { Redirect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { TrainerOverviewKpis, type TrainerKpi } from '@/components/trainer/TrainerOverviewKpis';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { SkeletonBlock } from '@/components/ui/SkeletonBlock';
import { borderRadius, colors, spacing, typography, withAlpha } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { isAdminRole } from '@/lib/athleteService';
import {
  fetchTrainerDirectory,
  type TrainerDirectory,
  type TrainerDirectoryRow,
} from '@/lib/trainerDirectory';

const TABLE_BREAKPOINT = 900;

type TrainerFilter = 'all' | 'with_clients' | 'without_clients' | 'attention';

const FILTERS: Array<{ key: TrainerFilter; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'with_clients', label: 'Con clientes' },
  { key: 'without_clients', label: 'Sin clientes' },
  { key: 'attention', label: 'Requieren atención' },
];

const EMPTY_DIRECTORY: TrainerDirectory = {
  rows: [],
  totals: { trainers: 0, clients: 0, activeClients: 0, needsAttention: 0 },
};

function matchesFilter(row: TrainerDirectoryRow, filter: TrainerFilter) {
  if (filter === 'with_clients') return row.totalClients > 0;
  if (filter === 'without_clients') return row.totalClients === 0;
  if (filter === 'attention') return row.needsAttention > 0;
  return true;
}

export default function TrainerDirectoryScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= TABLE_BREAKPOINT;

  const [directory, setDirectory] = useState<TrainerDirectory>(EMPTY_DIRECTORY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TrainerFilter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDirectory(await fetchTrainerDirectory());
    } catch (loadError) {
      setDirectory(EMPTY_DIRECTORY);
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los entrenadores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusRefresh(load);

  const visibleRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return directory.rows.filter((row) => {
      if (!matchesFilter(row, filter)) return false;
      if (!needle) return true;
      const haystack = `${row.trainer.name} ${row.trainer.email ?? ''} ${row.specialty ?? ''}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [directory.rows, filter, query]);

  if (!isAdminRole(user?.role)) {
    return <Redirect href="/tabs/trainer" />;
  }

  const kpis: TrainerKpi[] = [
    {
      key: 'trainers',
      label: 'Entrenadores',
      value: directory.totals.trainers,
      icon: 'profile',
      tone: 'neutral',
      onPress: () => setFilter('all'),
    },
    {
      key: 'clients',
      label: 'Clientes asignados',
      value: directory.totals.clients,
      icon: 'stats',
      tone: 'neutral',
      onPress: () => setFilter('with_clients'),
    },
    {
      key: 'active',
      label: 'Clientes activos',
      value: directory.totals.activeClients,
      icon: 'check',
      tone: 'positive',
    },
    {
      key: 'attention',
      label: 'Requieren atención',
      value: directory.totals.needsAttention,
      icon: 'info',
      tone: directory.totals.needsAttention > 0 ? 'warning' : 'neutral',
      onPress: () => setFilter('attention'),
    },
  ];

  const openTrainer = (trainerId: string) => {
    router.push({ pathname: '/trainer/staff/[id]', params: { id: trainerId } });
  };

  return (
    <ScreenWrapper>
      <View style={[styles.header, !wide && styles.headerStacked]}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>CRM entrenadores</Text>
          <Text style={styles.subtitle}>
            Solo entrenadores. Cada ficha muestra sus clientes, la información profesional, las notas internas y el rol.
          </Text>
        </View>
        <Button title="Actualizar" variant="outline" size="compact" onPress={() => void load()} />
      </View>

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Button title="Reintentar" variant="outline" size="compact" onPress={() => void load()} />
        </View>
      ) : null}

      <TrainerOverviewKpis kpis={kpis} loading={loading} columns={wide ? 4 : 2} />

      <View style={styles.searchBar}>
        <AppIcon name="search" size={15} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar por nombre, email o especialidad..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          accessibilityLabel="Buscar entrenador"
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Limpiar">
            <AppIcon name="close" size={15} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.chips}>
        {FILTERS.map((option) => {
          const selected = filter === option.key;
          return (
            <Pressable
              key={option.key}
              onPress={() => setFilter(option.key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [styles.chip, selected && styles.chipActive, pressed && styles.pressed]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.skeletonList}>
          <SkeletonBlock height={54} />
          <SkeletonBlock height={54} />
        </View>
      ) : directory.rows.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Todavía no hay entrenadores</Text>
          <Text style={styles.emptyText}>
            Cuando una cuenta tenga el rol entrenador, aparecerá aquí con sus clientes.
          </Text>
        </View>
      ) : visibleRows.length === 0 ? (
        <Text style={styles.noResults}>Ningún entrenador coincide con estos filtros.</Text>
      ) : wide ? (
        <View style={styles.table}>
          <View style={styles.headerRow}>
            <Text style={[styles.headerCell, styles.colTrainer]}>Entrenador</Text>
            <Text style={[styles.headerCell, styles.colSpecialty]}>Especialidad</Text>
            <Text style={[styles.headerCell, styles.colModality]}>Modalidad</Text>
            <Text style={[styles.headerCell, styles.colNumber]}>Clientes</Text>
            <Text style={[styles.headerCell, styles.colNumber]}>Activos</Text>
            <Text style={[styles.headerCell, styles.colNumber]}>Atención</Text>
          </View>
          {visibleRows.map((row, index) => (
            <Pressable
              key={row.trainer.id}
              onPress={() => openTrainer(row.trainer.id)}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ficha de ${row.trainer.name}`}
              style={({ pressed }) => [
                styles.bodyRow,
                index === visibleRows.length - 1 && styles.bodyRowLast,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.colTrainer}>
                <Text style={styles.name} numberOfLines={1}>
                  {row.trainer.name}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {row.trainer.email ?? 'Sin email'}
                </Text>
              </View>
              <Text style={[styles.cell, styles.colSpecialty]} numberOfLines={1}>
                {row.specialty ?? 'Sin definir'}
              </Text>
              <Text style={[styles.cell, styles.colModality]}>{row.modalityLabel}</Text>
              <Text style={[styles.cell, styles.colNumber]}>{row.totalClients}</Text>
              <Text style={[styles.cell, styles.colNumber]}>{row.activeClients}</Text>
              <Text style={[styles.cell, styles.colNumber, row.needsAttention > 0 && styles.attention]}>
                {row.needsAttention}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.cardList}>
          {visibleRows.map((row) => (
            <Pressable
              key={row.trainer.id}
              onPress={() => openTrainer(row.trainer.id)}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ficha de ${row.trainer.name}`}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <Text style={styles.name}>{row.trainer.name}</Text>
              <Text style={styles.meta}>{row.trainer.email ?? 'Sin email'}</Text>
              <Text style={styles.meta}>
                {row.specialty ?? 'Sin especialidad'} · {row.modalityLabel}
              </Text>
              <Text style={styles.meta}>
                {row.totalClients} clientes · {row.activeClients} activos · {row.needsAttention} requieren atención
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  headerStacked: {
    flexDirection: 'column',
  },
  headerCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...typography.h1,
    color: colors.text,
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  errorText: {
    ...typography.bodySmall,
    color: colors.danger,
    flex: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    height: 42,
  },
  searchInput: {
    flex: 1,
    ...typography.bodySmall,
    color: colors.text,
    height: '100%',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '1A'),
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.accent,
    fontWeight: '600',
  },
  table: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  headerCell: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '600',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  bodyRowLast: {},
  colTrainer: { flex: 1.4, minWidth: 0 },
  colSpecialty: { flex: 1, minWidth: 0 },
  colModality: { width: 96 },
  colNumber: { width: 72, textAlign: 'right' },
  name: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '600',
  },
  meta: {
    ...typography.caption,
    color: colors.textMuted,
  },
  cell: {
    ...typography.bodySmall,
    color: colors.text,
  },
  attention: {
    color: colors.warning,
    fontWeight: '600',
  },
  cardList: { gap: spacing.sm },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: 2,
    backgroundColor: colors.surface,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.text,
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textMuted,
    textAlign: 'center',
  },
  noResults: {
    ...typography.bodySmall,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  skeletonList: { gap: spacing.sm },
  pressed: { opacity: 0.75 },
});
