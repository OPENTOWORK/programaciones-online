import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { ClientStatusBadge } from '@/components/trainer/ClientStatusBadge';
import { ActionSheetModal, type ActionSheetAction } from '@/components/ui/ActionSheetModal';
import { AppIcon } from '@/components/ui/AppIcon';
import { SkeletonBlock } from '@/components/ui/SkeletonBlock';
import { borderRadius, colors, spacing, typography, withAlpha } from '@/constants/theme';
import type { AppIconName } from '@/constants/icons';
import { getTrainerAthleteDetailsHref } from '@/lib/navigation';
import { formatPlanDateDisplay } from '@/lib/planValidity';
import { pendingAlertSources } from '@/lib/trainerAthleteAlerts';
import {
  TRAINER_CLIENT_STATUS_LABELS,
  type TrainerClientRow,
  type TrainerClientStatus,
} from '@/lib/trainerOverview';
import type { AthleteSummary } from '@/lib/types';

type ClientFilter = 'all' | 'active' | 'no_plan' | 'ending_soon' | 'ended';

const FILTERS: Array<{ key: ClientFilter; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'active', label: 'Activos' },
  { key: 'no_plan', label: 'Sin programa' },
  { key: 'ending_soon', label: 'Terminan pronto' },
  { key: 'ended', label: 'Finalizados' },
];

const ACTIVE_STATUSES: TrainerClientStatus[] = ['active', 'upcoming'];

function matchesFilter(client: TrainerClientRow, filter: ClientFilter) {
  if (filter === 'all') return true;
  if (filter === 'active') return ACTIVE_STATUSES.includes(client.status);
  return client.status === filter;
}

function formatShortDate(iso?: string | null) {
  if (!iso) return '—';
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function formatValidUntil(client: TrainerClientRow) {
  if (client.status === 'no_plan') return '—';
  if (client.validUntil === null || client.validUntil === undefined) return 'Indefinido';
  return formatPlanDateDisplay(client.validUntil) || '—';
}

function formatValidFrom(client: TrainerClientRow) {
  if (!client.validFrom) return '—';
  return formatPlanDateDisplay(client.validFrom) || '—';
}

function formatRegisteredAt(iso?: string) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

type SortKey =
  | 'client'
  | 'alerts'
  | 'status'
  | 'program'
  | 'trainer'
  | 'registered'
  | 'start'
  | 'end'
  | 'lastWorkout';

type SortDirection = 'asc' | 'desc';

const TEXT_SORT = { sensitivity: 'base', numeric: true } as const;

function compareText(left: string, right: string) {
  return left.localeCompare(right, 'es', TEXT_SORT);
}

function compareOptionalText(left: string, right: string, direction: SortDirection) {
  const leftEmpty = !left || left === '—';
  const rightEmpty = !right || right === '—';
  if (leftEmpty && rightEmpty) return 0;
  if (leftEmpty) return 1;
  if (rightEmpty) return -1;
  const result = compareText(left, right);
  return direction === 'asc' ? result : -result;
}

function compareOptionalTime(left: number | null, right: number | null, direction: SortDirection) {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  const result = left - right;
  return direction === 'asc' ? result : -result;
}

function dateTime(value?: string | null) {
  if (!value) return null;
  const iso = value.length === 10 ? `${value}T12:00:00` : value;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? null : time;
}

function endSortTime(client: TrainerClientRow) {
  if (client.status === 'no_plan') return null;
  if (client.validUntil === null || client.validUntil === undefined) {
    return new Date('9999-12-31T12:00:00').getTime();
  }
  return dateTime(client.validUntil);
}

function compareClients(
  left: TrainerClientRow,
  right: TrainerClientRow,
  key: SortKey,
  direction: SortDirection,
) {
  let result = 0;

  if (key === 'client') {
    result = compareOptionalText(left.athlete.name, right.athlete.name, direction);
    if (result === 0) result = compareOptionalText(left.athlete.email, right.athlete.email, direction);
  } else if (key === 'alerts') {
    result = left.pendingAlerts - right.pendingAlerts;
    if (direction === 'desc') result = -result;
  } else if (key === 'status') {
    result = compareOptionalText(
      TRAINER_CLIENT_STATUS_LABELS[left.status],
      TRAINER_CLIENT_STATUS_LABELS[right.status],
      direction,
    );
  } else if (key === 'program') {
    result = compareOptionalText(left.planTitle ?? '', right.planTitle ?? '', direction);
  } else if (key === 'trainer') {
    result = compareOptionalText(left.assignedTrainerName ?? '', right.assignedTrainerName ?? '', direction);
  } else if (key === 'registered') {
    result = compareOptionalTime(dateTime(left.athlete.registeredAt), dateTime(right.athlete.registeredAt), direction);
  } else if (key === 'start') {
    result = compareOptionalTime(dateTime(left.validFrom), dateTime(right.validFrom), direction);
  } else if (key === 'end') {
    result = compareOptionalTime(endSortTime(left), endSortTime(right), direction);
  } else {
    result = compareOptionalTime(dateTime(left.lastWorkoutDate), dateTime(right.lastWorkoutDate), direction);
  }

  if (result !== 0) return result;
  return compareText(left.athlete.name, right.athlete.name);
}

function SortHeader({
  label,
  column,
  sortKey,
  direction,
  style,
  onPress,
}: {
  label: string;
  column: SortKey;
  sortKey: SortKey | null;
  direction: SortDirection;
  style: StyleProp<ViewStyle>;
  onPress: (column: SortKey) => void;
}) {
  const active = sortKey === column;
  const marker = active ? (direction === 'asc' ? ' ↑' : ' ↓') : '';

  return (
    <Pressable
      onPress={() => onPress(column)}
      accessibilityRole="button"
      accessibilityLabel={`Ordenar por ${label}`}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [style, styles.sortHeader, pressed && styles.sortHeaderPressed]}
    >
      <Text style={[styles.headerCell, active && styles.headerCellActive]} numberOfLines={1}>
        {label}
        {marker}
      </Text>
    </Pressable>
  );
}

function clientAlertHref(client: TrainerClientRow): Href {
  const athleteId = client.athlete.id;
  const alerts = client.athlete.alerts;
  const sources = pendingAlertSources(alerts);
  if (sources.length === 1 && sources[0] === 'chat') {
    return { pathname: '/trainer/chat/[id]', params: { id: athleteId } };
  }
  if (sources.length === 1 && sources[0] === 'sessions' && alerts?.lastSessionLogId) {
    return {
      pathname: '/trainer/athlete/[id]/log/[logId]',
      params: { id: athleteId, logId: alerts.lastSessionLogId },
    };
  }
  return getTrainerAthleteDetailsHref(athleteId);
}

function RowIconAction({
  icon,
  label,
  onPress,
}: {
  icon: AppIconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.actionBtn,
        (hovered || pressed) && styles.actionBtnActive,
      ]}
    >
      <AppIcon name={icon} size={17} color={colors.accentDark} />
    </Pressable>
  );
}

export function TrainerClientsTable({
  clients,
  loading = false,
  wide,
  staff = [],
  canAssignTrainer = false,
  onAssignTrainer,
  onOpenClient,
  onOpenClientDetails,
  onOpenClientCalendar,
}: {
  clients: readonly TrainerClientRow[];
  loading?: boolean;
  wide: boolean;
  staff?: readonly AthleteSummary[];
  canAssignTrainer?: boolean;
  onAssignTrainer?: (athleteId: string, staffId: string) => Promise<string | undefined>;
  onOpenClient: (athleteId: string) => void;
  onOpenClientDetails?: (athleteId: string) => void;
  onOpenClientCalendar?: (athleteId: string) => void;
}) {
  const router = useRouter();
  const openDetails = onOpenClientDetails ?? onOpenClient;
  const openCalendar = onOpenClientCalendar ?? onOpenClient;
  const openAlert = (client: TrainerClientRow) => {
    router.push(clientAlertHref(client));
  };
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [assigningClient, setAssigningClient] = useState<TrainerClientRow | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);

  const staffActions: ActionSheetAction[] = assigningClient
    ? staff
        .filter((member) => member.role === 'entrenador' || member.role === 'administrador')
        .map((member) => ({
        key: member.id,
        label: `${member.name} · ${member.role === 'administrador' ? 'Administrador' : 'Entrenador'}`,
        disabled: assigning || member.id === assigningClient.assignedTrainerId,
        onPress: () => {
          const athleteId = assigningClient.athlete.id;
          setAssigning(true);
          setAssignError(null);
          void onAssignTrainer?.(athleteId, member.id)
            .then((error) => {
              setAssigning(false);
              if (error) {
                setAssignError(error);
                return;
              }
              setAssigningClient(null);
            })
            .catch(() => {
              setAssigning(false);
              setAssignError('No se pudo asignar el entrenador.');
            });
        },
      }))
    : [];

  const toggleSort = (column: SortKey) => {
    if (sortKey === column) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(column);
    setSortDirection('asc');
  };

  const counts = useMemo(() => {
    const result: Record<ClientFilter, number> = {
      all: clients.length,
      active: 0,
      no_plan: 0,
      ending_soon: 0,
      ended: 0,
    };

    for (const client of clients) {
      if (ACTIVE_STATUSES.includes(client.status)) result.active += 1;
      if (client.status === 'no_plan') result.no_plan += 1;
      if (client.status === 'ending_soon') result.ending_soon += 1;
      if (client.status === 'ended') result.ended += 1;
    }

    return result;
  }, [clients]);

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    const filtered = clients.filter((client) => {
      if (!matchesFilter(client, filter)) return false;
      if (!normalized) return true;
      return (
        client.athlete.name.toLowerCase().includes(normalized) ||
        client.athlete.email.toLowerCase().includes(normalized)
      );
    });

    if (!sortKey) return filtered;
    return [...filtered].sort((left, right) => compareClients(left, right, sortKey, sortDirection));
  }, [clients, filter, query, sortDirection, sortKey]);

  const assignSheet = (
    <ActionSheetModal
      visible={Boolean(assigningClient)}
      title={assigningClient ? `Entrenador de ${assigningClient.athlete.name}` : 'Entrenador'}
      subtitle="Elige un entrenador o un administrador"
      actions={staffActions}
      onClose={() => {
        if (!assigning) setAssigningClient(null);
      }}
    />
  );

  if (loading) {
    return (
      <View style={styles.wrap}>
        <View style={styles.skeletonList}>
          {[0, 1, 2].map((index) => (
            <View key={index} style={styles.skeletonRow}>
              <SkeletonBlock height={32} width={32} radius={borderRadius.full} />
              <View style={styles.flex}>
                <SkeletonBlock height={14} width="34%" />
                <SkeletonBlock height={12} width="52%" style={styles.skeletonSpacer} />
              </View>
              <SkeletonBlock height={20} width={84} radius={borderRadius.full} />
            </View>
          ))}
        </View>
        {assignSheet}
      </View>
    );
  }

  if (clients.length === 0) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.emptyText}>
          Este entrenador todavía no tiene clientes asignados en el tablero.
        </Text>
        {assignSheet}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={[styles.toolbar, !wide && styles.toolbarStacked]}>
        <View style={styles.searchBar}>
          <AppIcon name="search" size={15} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar por nombre o email..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            accessibilityLabel="Buscar cliente"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Limpiar búsqueda">
              <AppIcon name="close" size={15} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filters}>
          {FILTERS.map((option) => {
            const selected = filter === option.key;
            if (option.key !== 'all' && counts[option.key] === 0 && !selected) return null;

            return (
              <Pressable
                key={option.key}
                onPress={() => setFilter(option.key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.chip,
                  selected && styles.chipActive,
                  pressed && styles.chipPressed,
                ]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {option.label} · {counts[option.key]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {wide ? (
        <View style={styles.table}>
          <View style={styles.headerRow}>
            <SortHeader label="Cliente" column="client" sortKey={sortKey} direction={sortDirection} style={styles.colClient} onPress={toggleSort} />
            <SortHeader label="Alertas" column="alerts" sortKey={sortKey} direction={sortDirection} style={styles.colAlerts} onPress={toggleSort} />
            <SortHeader label="Estado" column="status" sortKey={sortKey} direction={sortDirection} style={styles.colStatus} onPress={toggleSort} />
            <SortHeader label="Programa actual" column="program" sortKey={sortKey} direction={sortDirection} style={styles.colProgram} onPress={toggleSort} />
            <SortHeader label="Entrenador" column="trainer" sortKey={sortKey} direction={sortDirection} style={styles.colTrainer} onPress={toggleSort} />
            <SortHeader label="Registro" column="registered" sortKey={sortKey} direction={sortDirection} style={styles.colDate} onPress={toggleSort} />
            <SortHeader label="Inicio" column="start" sortKey={sortKey} direction={sortDirection} style={styles.colDate} onPress={toggleSort} />
            <SortHeader label="Fin" column="end" sortKey={sortKey} direction={sortDirection} style={styles.colDate} onPress={toggleSort} />
            <SortHeader label="Último entreno" column="lastWorkout" sortKey={sortKey} direction={sortDirection} style={styles.colLast} onPress={toggleSort} />
            <Text style={[styles.headerCell, styles.colActions]}>Acciones</Text>
          </View>

          {visible.length === 0 ? (
            <Text style={styles.noResults}>Sin resultados para esta búsqueda.</Text>
          ) : (
            visible.map((client, index) => (
              <Pressable
                key={client.athlete.id}
                onPress={() => openCalendar(client.athlete.id)}
                accessibilityLabel={`Calendario de entrenamiento de ${client.athlete.name}`}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.bodyRow,
                  index === visible.length - 1 && styles.bodyRowLast,
                  (hovered || pressed) && styles.bodyRowHovered,
                  pressed && styles.bodyRowPressed,
                ]}
              >
                <View style={[styles.colClient, styles.clientCell]}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{client.athlete.avatarInitials}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.clientName} numberOfLines={1}>
                      {client.athlete.name}
                    </Text>
                    <Text style={styles.clientEmail} numberOfLines={1}>
                      {client.athlete.email}
                    </Text>
                  </View>
                </View>

                <View style={styles.colAlerts}>
                  {client.pendingAlerts > 0 ? (
                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation?.();
                        openAlert(client);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Ver alerta de ${client.athlete.name}`}
                      hitSlop={8}
                      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                        styles.alertBadge,
                        (hovered || pressed) && styles.alertBadgeActive,
                      ]}
                    >
                      <Text style={styles.alertBadgeText}>
                        {client.pendingAlerts > 99 ? '99+' : client.pendingAlerts}
                      </Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.cell}>—</Text>
                  )}
                </View>

                <View style={styles.colStatus}>
                  <ClientStatusBadge status={client.status} />
                </View>

                <Text style={[styles.cell, styles.colProgram]} numberOfLines={1}>
                  {client.planTitle ?? '—'}
                </Text>
                <View style={styles.colTrainer}>
                  {canAssignTrainer && onAssignTrainer ? (
                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation?.();
                        setAssignError(null);
                        setAssigningClient(client);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Asignar entrenador de ${client.athlete.name}`}
                      style={({ pressed }) => [styles.trainerBtn, pressed && styles.trainerBtnPressed]}
                    >
                      <Text style={styles.trainerBtnText} numberOfLines={1}>
                        {client.assignedTrainerName ?? 'Sin asignar'}
                      </Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.cell} numberOfLines={1}>
                      {client.assignedTrainerName ?? '—'}
                    </Text>
                  )}
                </View>
                <Text style={[styles.cell, styles.colDate]} numberOfLines={1}>
                  {formatRegisteredAt(client.athlete.registeredAt)}
                </Text>
                <Text style={[styles.cell, styles.colDate]} numberOfLines={1}>
                  {formatValidFrom(client)}
                </Text>
                <Text style={[styles.cell, styles.colDate]} numberOfLines={1}>
                  {formatValidUntil(client)}
                </Text>
                <Text style={[styles.cell, styles.colLast]} numberOfLines={1}>
                  {formatShortDate(client.lastWorkoutDate)}
                </Text>
                <View style={styles.colActions}>
                  <RowIconAction
                    icon="profile"
                    label={`Ficha de ${client.athlete.name}`}
                    onPress={() => openDetails(client.athlete.id)}
                  />
                  <RowIconAction
                    icon="calendar"
                    label={`Calendario de ${client.athlete.name}`}
                    onPress={() => openCalendar(client.athlete.id)}
                  />
                </View>
              </Pressable>
            ))
          )}
        </View>
      ) : (
        <View style={styles.cardList}>
          {visible.length === 0 ? (
            <Text style={styles.noResults}>Sin resultados para esta búsqueda.</Text>
          ) : (
            visible.map((client) => (
              <Pressable
                key={client.athlete.id}
                onPress={() => onOpenClient(client.athlete.id)}
                accessibilityLabel={`Calendario de entrenamiento de ${client.athlete.name}`}
                style={({ pressed }) => [styles.card, pressed && styles.bodyRowPressed]}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{client.athlete.avatarInitials}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.clientName} numberOfLines={1}>
                      {client.athlete.name}
                    </Text>
                    <Text style={styles.clientEmail} numberOfLines={1}>
                      {client.athlete.email}
                    </Text>
                  </View>
                  <ClientStatusBadge status={client.status} />
                </View>

                <View style={styles.cardMeta}>
                  <Text style={styles.cardMetaText} numberOfLines={1}>
                    {client.planTitle ?? 'Sin programación'}
                  </Text>
                  {canAssignTrainer && onAssignTrainer ? (
                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation?.();
                        setAssignError(null);
                        setAssigningClient(client);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Asignar entrenador de ${client.athlete.name}`}
                    >
                      <Text style={styles.cardMetaText}>
                        Entrenador: {client.assignedTrainerName ?? 'Sin asignar'}
                      </Text>
                    </Pressable>
                  ) : (
                    <Text style={styles.cardMetaText}>
                      Entrenador: {client.assignedTrainerName ?? '—'}
                    </Text>
                  )}
                  <Text style={styles.cardMetaText}>
                    Registro: {formatRegisteredAt(client.athlete.registeredAt)}
                  </Text>
                  <Text style={styles.cardMetaText}>
                    {formatValidFrom(client)} – {formatValidUntil(client)}
                  </Text>
                  <Text style={styles.cardMetaText}>
                    Último entreno: {formatShortDate(client.lastWorkoutDate)}
                  </Text>
                </View>

                <View style={styles.cardActions}>
                  <Pressable
                    onPress={(event) => {
                      event.stopPropagation?.();
                      openDetails(client.athlete.id);
                    }}
                    style={({ pressed }) => [styles.cardActionBtn, pressed && styles.cardActionBtnPressed]}
                  >
                    <AppIcon name="profile" size={16} color={colors.accentDark} />
                    <Text style={styles.cardActionText}>Ficha</Text>
                  </Pressable>
                  <Pressable
                    onPress={(event) => {
                      event.stopPropagation?.();
                      openCalendar(client.athlete.id);
                    }}
                    style={({ pressed }) => [styles.cardActionBtn, pressed && styles.cardActionBtnPressed]}
                  >
                    <AppIcon name="calendar" size={16} color={colors.accentDark} />
                    <Text style={styles.cardActionText}>Calendario</Text>
                  </Pressable>
                </View>
              </Pressable>
            ))
          )}
        </View>
      )}

      {assignError ? <Text style={styles.assignError}>{assignError}</Text> : null}

      {assignSheet}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  toolbarStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexGrow: 1,
    maxWidth: 340,
    height: 38,
    paddingHorizontal: spacing.sm + 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    ...typography.bodySmall,
    color: colors.text,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipPressed: {
    opacity: 0.85,
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  chipTextActive: {
    color: colors.black,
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
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceLight,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerCell: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    fontSize: 10,
  },
  headerCellActive: {
    color: colors.accentDark,
  },
  sortHeader: {
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  sortHeaderPressed: {
    opacity: 0.75,
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  bodyRowLast: {
    borderBottomWidth: 0,
  },
  bodyRowHovered: {
    backgroundColor: colors.surfaceLight,
  },
  bodyRowPressed: {
    opacity: 0.82,
  },
  colClient: {
    flex: 2.2,
  },
  colAlerts: {
    width: 84,
    flexShrink: 0,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  colStatus: {
    flex: 1.2,
  },
  colProgram: {
    flex: 1.6,
  },
  colTrainer: {
    flex: 1.3,
    minWidth: 0,
  },
  trainerBtn: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, '55'),
    backgroundColor: withAlpha(colors.accent, '14'),
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  trainerBtnPressed: {
    opacity: 0.8,
  },
  trainerBtnText: {
    ...typography.caption,
    color: colors.accentDark,
    fontWeight: '700',
  },
  assignError: {
    ...typography.bodySmall,
    color: colors.danger,
  },
  colDate: {
    flex: 1,
  },
  colLast: {
    flex: 1.1,
  },
  colActions: {
    width: 88,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    flexShrink: 0,
  },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, '55'),
    backgroundColor: withAlpha(colors.accent, '18'),
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  actionBtnActive: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '30'),
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  cardActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 38,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, '55'),
    backgroundColor: withAlpha(colors.accent, '18'),
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  cardActionBtnPressed: {
    opacity: 0.9,
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '30'),
  },
  cardActionText: {
    ...typography.caption,
    color: colors.accentDark,
    fontWeight: '700',
  },
  clientCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.full,
    backgroundColor: `${colors.accentBlue}22`,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    ...typography.caption,
    color: colors.accentBlue,
    fontWeight: '700',
  },
  clientName: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '600',
  },
  clientEmail: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 1,
  },
  cell: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  alertBadge: {
    minWidth: 40,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: borderRadius.full,
    backgroundColor: colors.danger,
    borderWidth: 1,
    borderColor: '#FF8A80',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...(Platform.OS === 'web'
      ? ({ cursor: 'pointer', boxShadow: '0 1px 4px rgba(255, 82, 82, 0.45)' } as object)
      : null),
  },
  alertBadgeActive: {
    backgroundColor: '#E53935',
    borderColor: '#FFCDD2',
    transform: [{ scale: 0.96 }],
  },
  alertBadgeText: {
    color: colors.white,
    fontWeight: '800',
    fontSize: 16,
    lineHeight: 18,
  },
  cardList: {
    gap: spacing.sm,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    padding: spacing.sm + 4,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardMeta: {
    gap: 2,
  },
  cardMetaText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  noResults: {
    ...typography.bodySmall,
    color: colors.textMuted,
    padding: spacing.md,
    fontStyle: 'italic',
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textMuted,
    lineHeight: 20,
  },
  skeletonList: {
    gap: spacing.sm,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  skeletonSpacer: {
    marginTop: 6,
  },
});
