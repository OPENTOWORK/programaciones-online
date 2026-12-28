import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderHandlers,
  type View as RNView,
} from 'react-native';

import { AthleteWeekListView } from '@/components/schedule/AthleteWeekListView';

import { PlanGroupCalendarLegend } from '@/components/program/PlanGroupCalendarLegend';
import { DayActionsButton } from '@/components/trainer/CalendarDayActionsMenu';
import {
  athletePeriodHasVisibleDay,
  isDateVisibleForAthlete,
  type AthleteScheduleVisibility,
} from '@/lib/athleteScheduleVisibility';
import type { PersonalizedPlanGroup } from '@/lib/personalizedPlanGroups';
import { selectPlanGroupForSchedulePeriod } from '@/lib/planValidity';
import type { PopoverAnchor } from '@/components/ui/PopoverMenu';
import { borderRadius, colors, spacing, typography, withAlpha } from '@/constants/theme';
import {
  formatDayLabel,
  formatWeekRangeLabel,
  formatMonthLabel,
  getMonthGrid,
  getWeekDays,
  getWeekdayShortLabels,
  isDateInSameMonth,
  itemsForDate,
  shiftDay,
  shiftMonth,
  shiftWeek,
  uniqueItemsForWeek,
  weeklyChallengeItemsForWeek,
  buildWeeklyChallengeYearWeeks,
  formatShortWeekRange,
  formatWeekMonthLabel,
  formatYearLabel,
  listMondaysInYear,
  shiftYear,
  type SchedulePreviewItem,
  type ScheduleViewMode,
} from '@/lib/programSchedulePreview';
import { dropIndexForPosition, dropLineOffsetForIndex } from '@/lib/dragDropList';

export type ScheduleCalendarSize = 'compact' | 'large' | 'athlete';

/** Columna de un día medida en coordenadas de la ventana, como en el tablero del CRM. */
interface ColumnBounds {
  date: Date;
  x: number;
  y: number;
  width: number;
}

/** Tarjeta ya colocada, para saber por encima de cuáles ha pasado el dedo. */
interface ChipBounds {
  key: string;
  dayKey: string;
  y: number;
  height: number;
}

/** Día y hueco donde caería la sesión que se arrastra, con la altura de la línea que lo marca. */
interface DropHint {
  date: Date;
  movedKey: string;
  index: number;
  lineTop: number | null;
}

function isSameDropHint(left: DropHint | null, right: DropHint | null) {
  if (!left || !right) return left === right;
  return (
    left.index === right.index &&
    left.movedKey === right.movedKey &&
    left.lineTop === right.lineTop &&
    left.date.toDateString() === right.date.toDateString()
  );
}

export interface CalendarSessionActions {
  onEdit?: (item: SchedulePreviewItem) => void;
  onCopy?: (item: SchedulePreviewItem) => void;
  onDelete?: (item: SchedulePreviewItem) => void;
  /** `dayItems` es el día de destino ya con la sesión colocada en el hueco elegido. */
  onMoveToDate?: (
    item: SchedulePreviewItem,
    date: Date,
    dayItems?: SchedulePreviewItem[],
  ) => void;
  /** Guarda el nuevo orden de un día después de arrastrar una sesión arriba o abajo. */
  onReorderDay?: (date: Date, orderedItems: SchedulePreviewItem[]) => void;
}

export type ScheduleCalendarLayout = 'default' | 'weeklyChallenge';

interface ScheduleCalendarGridProps {
  items: SchedulePreviewItem[];
  viewMode: ScheduleViewMode;
  onViewModeChange: (mode: ScheduleViewMode) => void;
  focusDate: Date;
  onFocusDateChange: (date: Date) => void;
  size?: ScheduleCalendarSize;
  layout?: ScheduleCalendarLayout;
  selectedDate?: Date;
  onDayPress?: (date: Date, dayItems: SchedulePreviewItem[]) => void;
  /** Abre el menú de acciones rápidas (crear, copiar, plantilla…) del día. */
  onDayActionsPress?: (
    date: Date,
    dayItems: SchedulePreviewItem[],
    anchor: PopoverAnchor,
  ) => void;
  onSessionPress?: (item: SchedulePreviewItem) => void;
  /** Número de meses, semanas o días consecutivos que se muestran a la vez. */
  visiblePeriods?: number;
  onVisiblePeriodsChange?: (value: number) => void;
  /** Estira el calendario para ocupar todo el alto disponible. */
  fill?: boolean;
  /** Sesiones desplegadas dentro del calendario para ver su entrenamiento completo. */
  expandedItemIds?: readonly string[];
  onToggleItemExpanded?: (item: SchedulePreviewItem) => void;
  renderItemDetail?: (item: SchedulePreviewItem) => ReactNode;
  sessionActions?: CalendarSessionActions;
  /** Abre el menú de acciones de una sesión (editar, copiar, eliminar) junto a su botón. */
  onSessionMenuPress?: (item: SchedulePreviewItem, anchor: PopoverAnchor) => void;
  /** Casillas para seleccionar varias sesiones y actuar sobre ellas. */
  sessionSelection?: {
    selectedKeys: ReadonlySet<string>;
    onToggle: (item: SchedulePreviewItem) => void;
  };
  /** Sesión con editor de texto abierto en el calendario. */
  inlineEditingKey?: string;
  /** Al elegir una semana en la cuadrícula anual del desafío. */
  onWeeklyChallengeWeekSelect?: (monday: Date) => void;
  /** Planes mostrados en el calendario (nombre y vigencia). */
  planGroups?: PersonalizedPlanGroup[];
  /** Apila todas las semanas del año en vertical (sin scroll lateral). */
  weekYearStack?: boolean;
  /** Semana a la que hacer scroll al cargar (lunes de esa semana). */
  anchorWeekMonday?: Date | null;
  onAnchorWeekLayout?: (weekContainer: RNView) => void;
  /** Recorta la navegación del atleta: semana en curso, o pasado + presente. */
  athleteVisibility?: AthleteScheduleVisibility;
}

const VIEW_MODES: Array<{ id: ScheduleViewMode; label: string }> = [
  { id: 'month', label: 'Mes' },
  { id: 'week', label: 'Semana' },
  { id: 'day', label: 'Día' },
];

const WEEKLY_CHALLENGE_VIEW_MODES: Array<{ id: ScheduleViewMode; label: string }> = [
  { id: 'month', label: 'Meses' },
  { id: 'week', label: 'Semana' },
];

const WEEKDAY_SHORT_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const PERIOD_LABELS: Record<ScheduleViewMode, { one: string; more: string }> = {
  month: { one: 'mes', more: 'meses' },
  week: { one: 'semana', more: 'semanas' },
  day: { one: 'día', more: 'días' },
};

/** Una sesión recurrente comparte id en todas sus fechas, así que se identifica junto al día. */
export function scheduleItemKey(item: SchedulePreviewItem) {
  return `${item.id}@${item.date.toDateString()}`;
}

export function shiftSchedulePeriod(
  date: Date,
  viewMode: ScheduleViewMode,
  delta: number,
  options?: { weeklyChallengeYear?: boolean },
) {
  if (delta === 0) return date;
  if (options?.weeklyChallengeYear && viewMode === 'month') {
    return shiftYear(date, delta);
  }
  if (viewMode === 'month') return shiftMonth(date, delta);
  if (viewMode === 'week') return shiftWeek(date, delta);
  return shiftDay(date, delta);
}

const WEEKDAY_TINY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function periodLabelFor(
  date: Date,
  viewMode: ScheduleViewMode,
  size: ScheduleCalendarSize = 'compact',
  weeklyChallengeYear = false,
) {
  if (viewMode === 'month' && weeklyChallengeYear) {
    return `${formatYearLabel(date)} · 52 semanas`;
  }
  if (viewMode === 'month') return formatMonthLabel(date);
  if (viewMode === 'week') {
    return formatWeekRangeLabel(date);
  }
  return formatDayLabel(date);
}

const dayKeyOf = (date: Date) => date.toDateString();

function isSameDate(a: Date, b?: Date) {
  if (!b) return false;
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

function ExpandToggle({ expanded, onPress }: { expanded: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={expanded ? 'Ocultar el entrenamiento' : 'Ver todo el entrenamiento'}
      hitSlop={6}
      // @ts-expect-error atributo web para excluir del arrastre
      dataSet={{ chipControl: 'true' }}
      style={({ pressed }) => [styles.expandToggle, pressed && styles.expandTogglePressed]}
    >
      <Ionicons
        name={expanded ? 'chevron-up' : 'chevron-down'}
        size={14}
        color={expanded ? colors.accent : colors.textSecondary}
      />
    </Pressable>
  );
}

/** El asa no puede ser un Pressable: se quedaría con el gesto y el arrastre nunca empezaría. */
function ChipDragHandle({ dragHandlers }: { dragHandlers?: GestureResponderHandlers }) {
  return (
    <View
      {...dragHandlers}
      accessibilityLabel="Arrastrar sesión a otro día o a otra posición"
      style={[styles.chipIconBtn, styles.chipDragHandle]}
    >
      <Ionicons name="reorder-three" size={16} color={colors.textSecondary} />
    </View>
  );
}

/** Sesiones guardadas (plan personalizado o catálogo) que se pueden marcar para borrar en bloque. */
export function isSelectableCalendarSession(item: SchedulePreviewItem) {
  if (item.isDraft) return false;
  if (!item.id || item.id === 'draft-new') return false;
  if (item.id.startsWith('draft-new:') || item.id.startsWith('draft-new@')) return false;
  return true;
}

/** Mide su posición para que el menú se abra pegado al botón. */
function ChipMenuButton({ onPress }: { onPress: (anchor: PopoverAnchor) => void }) {
  const nodeRef = useRef<View | null>(null);

  const handlePress = () => {
    nodeRef.current?.measureInWindow((x, y, width, height) => onPress({ x, y, width, height }));
  };

  return (
    <View ref={nodeRef} collapsable={false}>
      <Pressable
        onPress={handlePress}
      accessibilityLabel="Opciones de la sesión"
      hitSlop={4}
      // @ts-expect-error atributo web para excluir del arrastre
      dataSet={{ chipControl: 'true' }}
      style={({ pressed }) => [styles.chipIconBtn, pressed && styles.chipIconBtnPressed]}
      >
        <Ionicons name="ellipsis-vertical" size={14} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

function SessionSelectionToggle({
  selected,
  onPress,
}: {
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
      accessibilityLabel={selected ? 'Quitar de la selección' : 'Seleccionar sesión'}
      hitSlop={6}
      // @ts-expect-error atributo web para excluir del arrastre
      dataSet={{ chipControl: 'true' }}
      style={({ pressed }) => [styles.selectionToggle, pressed && styles.chipIconBtnPressed]}
    >
      <Ionicons
        name={selected ? 'checkbox' : 'square-outline'}
        size={18}
        color={selected ? colors.accent : colors.textMuted}
      />
    </Pressable>
  );
}

function SessionChip({
  item,
  onPress,
  expanded = false,
  onToggleExpanded,
  onMenuPress,
  selectionChecked = false,
  onToggleSelection,
  inlineEditing = false,
  dragHandlers,
  draggable = false,
  detail,
  isDragging = false,
  size = 'compact',
  emphasis,
}: {
  item: SchedulePreviewItem;
  onPress?: (item: SchedulePreviewItem) => void;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  onMenuPress?: (anchor: PopoverAnchor) => void;
  selectionChecked?: boolean;
  onToggleSelection?: () => void;
  /** La sesión se está editando con texto libre en el calendario. */
  inlineEditing?: boolean;
  dragHandlers?: GestureResponderHandlers;
  draggable?: boolean;
  detail?: ReactNode;
  isDragging?: boolean;
  size?: ScheduleCalendarSize;
  emphasis?: 'weeklyChallenge';
}) {
  const isActivation = item.kind === 'activation';
  const isMetcon = item.kind === 'metcon';
  const isRestDay = item.kind === 'rest';
  const isPdf = item.kind === 'pdf';
  const isWeeklyChallenge = emphasis === 'weeklyChallenge';
  const isAthlete = size === 'athlete';

  const title = (
    <View style={styles.sessionChipTitleRow}>
      <Text
        style={[
          styles.sessionChipName,
          isAthlete && styles.sessionChipNameAthlete,
          isWeeklyChallenge && styles.sessionChipNameWeeklyChallenge,
          isActivation && styles.sessionChipNameActivation,
          isMetcon && styles.sessionChipNameMetcon,
          isRestDay && styles.sessionChipNameRestDay,
          isPdf && styles.sessionChipNamePdf,
        ]}
        numberOfLines={expanded ? 2 : 1}
      >
        {item.name}
      </Text>
      {isWeeklyChallenge && item.modality ? (
        <View style={styles.sessionChipModalityBadge}>
          <Text style={styles.sessionChipModalityText}>{item.modality}</Text>
        </View>
      ) : null}
    </View>
  );

  const chipStyle = [
    styles.sessionChip,
    isAthlete && styles.sessionChipAthlete,
    item.isCurrent && styles.sessionChipCurrent,
    item.isDraft && styles.sessionChipDraft,
    isActivation && styles.sessionChipActivation,
    isMetcon && styles.sessionChipMetcon,
    isRestDay && styles.sessionChipRestDay,
    isPdf && styles.sessionChipPdf,
    selectionChecked && styles.sessionChipSelected,
    inlineEditing && styles.sessionChipInlineEditing,
    expanded && styles.sessionChipExpanded,
    isWeeklyChallenge && styles.sessionChipWeeklyChallenge,
    isDragging && styles.sessionChipDragging,
    draggable && styles.sessionChipDraggable,
  ];

  const showDragHandle = draggable || Boolean(dragHandlers);
  const handlePress = onPress && !inlineEditing ? () => onPress(item) : undefined;

  return (
    <View style={chipStyle}>
      <View style={styles.sessionChipHeader}>
        {showDragHandle ? <ChipDragHandle dragHandlers={dragHandlers} /> : null}
        {handlePress ? (
          <Pressable
            onPress={handlePress}
            style={({ pressed }) => [styles.sessionChipTitleBtn, pressed && styles.sessionChipPressed]}
          >
            {title}
          </Pressable>
        ) : (
          title
        )}
        <View style={styles.sessionChipActions}>
          {onToggleSelection ? (
            <SessionSelectionToggle selected={selectionChecked} onPress={onToggleSelection} />
          ) : null}
          {onMenuPress ? <ChipMenuButton onPress={onMenuPress} /> : null}
          {onToggleExpanded ? <ExpandToggle expanded={expanded} onPress={onToggleExpanded} /> : null}
        </View>
      </View>

      {handlePress ? (
        <Pressable
          onPress={handlePress}
          disabled={inlineEditing}
          style={({ pressed }) => [styles.sessionChipBody, pressed && styles.sessionChipPressed]}
        >
          {!inlineEditing ? (
            <Text
              style={[styles.sessionChipMeta, isAthlete && styles.sessionChipMetaAthlete]}
              numberOfLines={expanded ? 3 : 1}
            >
              {isRestDay
                ? 'Descanso'
                : isPdf
                  ? 'PDF adjunto'
                  : isAthlete
                  ? item.estimatedDuration
                  : `${item.estimatedDuration}${item.blockCount > 0 ? ` · ${item.blockCount} bloque${item.blockCount === 1 ? '' : 's'}` : ''}${
                      item.exerciseCount > 0
                        ? ` · ${item.exerciseCount} ejercicio${item.exerciseCount === 1 ? '' : 's'}`
                        : ''
                    }`}
            </Text>
          ) : null}
          {item.isDraft ? <Text style={styles.sessionChipDraftLabel}>Borrador</Text> : null}

          {expanded && detail ? (
            <View style={[styles.sessionChipDetail, inlineEditing && styles.sessionChipDetailInline]}>
              {detail}
            </View>
          ) : null}
        </Pressable>
      ) : (
        <>
          {!inlineEditing ? (
            <Text
              style={[styles.sessionChipMeta, isAthlete && styles.sessionChipMetaAthlete]}
              numberOfLines={expanded ? 3 : 1}
            >
              {isRestDay
                ? 'Descanso'
                : isPdf
                  ? 'PDF adjunto'
                  : isAthlete
                  ? item.estimatedDuration
                  : `${item.estimatedDuration}${item.blockCount > 0 ? ` · ${item.blockCount} bloque${item.blockCount === 1 ? '' : 's'}` : ''}${
                      item.exerciseCount > 0
                        ? ` · ${item.exerciseCount} ejercicio${item.exerciseCount === 1 ? '' : 's'}`
                        : ''
                    }`}
            </Text>
          ) : null}
          {item.isDraft ? <Text style={styles.sessionChipDraftLabel}>Borrador</Text> : null}

          {expanded && detail ? (
            <View style={[styles.sessionChipDetail, inlineEditing && styles.sessionChipDetailInline]}>
              {detail}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

function EmptyDayBlock({
  day,
  dayItems,
  hint,
  size,
  onDayActionsPress,
  onDayPress,
}: {
  day: Date;
  dayItems: SchedulePreviewItem[];
  hint?: boolean;
  size: ScheduleCalendarSize;
  onDayActionsPress?: (
    date: Date,
    dayItems: SchedulePreviewItem[],
    anchor: PopoverAnchor,
  ) => void;
  onDayPress?: (date: Date, dayItems: SchedulePreviewItem[]) => void;
}) {
  const ref = useRef<View>(null);
  const showLabel = Boolean(hint) || size === 'athlete';
  const label = hint ? 'Soltar aquí' : '·';
  const textStyle = [
    styles.weekEmpty,
    size === 'athlete' && styles.weekEmptyAthlete,
    hint && styles.weekEmptyDropTarget,
  ];

  if (!onDayActionsPress && !onDayPress) {
    if (!showLabel) return null;
    return <Text style={textStyle}>{label}</Text>;
  }

  return (
    <Pressable
      ref={ref}
      collapsable={false}
      accessibilityRole="button"
      accessibilityLabel="Acciones del día"
      onPress={() => {
        if (onDayActionsPress) {
          ref.current?.measureInWindow((x, y, width, height) => {
            onDayActionsPress(day, dayItems, { x, y, width, height });
          });
          return;
        }
        onDayPress?.(day, dayItems);
      }}
      style={({ pressed }) => [
        styles.weekColumnEmpty,
        size === 'large' && styles.weekColumnEmptyLarge,
        styles.weekEmptyPressable,
        pressed && styles.weekEmptyPressed,
      ]}
    >
      {showLabel ? <Text style={textStyle}>{label}</Text> : null}
    </Pressable>
  );
}

/**
 * La tarjeta se arrastra igual que las fichas del CRM: el PanResponder del asa mueve la propia
 * tarjeta con un desplazamiento animado y avisa a la semana con las coordenadas de pantalla.
 */
function DraggableSessionChip({
  item,
  chipRef,
  onDragStart,
  onDragMove,
  onDragEnd,
  ...chipProps
}: Omit<ComponentProps<typeof SessionChip>, 'dragHandlers' | 'isDragging'> & {
  chipRef?: (node: View | null) => void;
  onDragStart: (item: SchedulePreviewItem) => void;
  onDragMove: (item: SchedulePreviewItem, pageX: number, pageY: number) => void;
  onDragEnd: (item: SchedulePreviewItem, pageX: number, pageY: number) => void;
}) {
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [isDragging, setIsDragging] = useState(false);

  // Las callbacks se leen de una referencia para que el gesto siempre use la semana actual.
  const handlers = useRef({ item, onDragStart, onDragMove, onDragEnd });
  handlers.current = { item, onDragStart, onDragMove, onDragEnd };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          pan.setValue({ x: 0, y: 0 });
          setIsDragging(true);
          handlers.current.onDragStart(handlers.current.item);
        },
        onPanResponderMove: (_event, gesture) => {
          pan.setValue({ x: gesture.dx, y: gesture.dy });
          handlers.current.onDragMove(handlers.current.item, gesture.moveX, gesture.moveY);
        },
        onPanResponderRelease: (_event, gesture) => {
          setIsDragging(false);
          handlers.current.onDragEnd(handlers.current.item, gesture.moveX, gesture.moveY);
          pan.setValue({ x: 0, y: 0 });
        },
        onPanResponderTerminate: (_event, gesture) => {
          setIsDragging(false);
          handlers.current.onDragEnd(handlers.current.item, gesture.moveX, gesture.moveY);
          pan.setValue({ x: 0, y: 0 });
        },
      }),
    [pan],
  );

  return (
    <Animated.View
      ref={chipRef}
      collapsable={false}
      style={[
        { transform: pan.getTranslateTransform() },
        isDragging && styles.draggingChipLayer,
      ]}
    >
      <SessionChip
        {...chipProps}
        item={item}
        draggable
        isDragging={isDragging}
        dragHandlers={panResponder.panHandlers}
      />
    </Animated.View>
  );
}

export function ScheduleCalendarGrid({
  items,
  viewMode,
  onViewModeChange,
  focusDate,
  onFocusDateChange,
  size = 'compact',
  layout = 'default',
  selectedDate,
  onDayPress,
  onDayActionsPress,
  onSessionPress,
  visiblePeriods = 1,
  onVisiblePeriodsChange,
  fill = false,
  expandedItemIds,
  onToggleItemExpanded,
  renderItemDetail,
  sessionActions,
  onSessionMenuPress,
  sessionSelection,
  inlineEditingKey,
  onWeeklyChallengeWeekSelect,
  planGroups,
  weekYearStack = false,
  anchorWeekMonday = null,
  onAnchorWeekLayout,
  athleteVisibility,
}: ScheduleCalendarGridProps) {
  const anchorWeekRef = useRef<RNView>(null);
  const weeklyChallengeYear = layout === 'weeklyChallenge';
  const nextFocusDate = (direction: -1 | 1) => {
    if (weekYearStack && viewMode === 'week') {
      return shiftYear(focusDate, direction);
    }
    return shiftSchedulePeriod(focusDate, viewMode, direction, { weeklyChallengeYear });
  };
  const canNavigate = (direction: -1 | 1) => {
    if (!athleteVisibility) return true;
    return athletePeriodHasVisibleDay(nextFocusDate(direction), viewMode, athleteVisibility);
  };
  const navigate = (direction: -1 | 1) => {
    if (!canNavigate(direction)) return;
    onFocusDateChange(nextFocusDate(direction));
  };
  const canOpenDate = (date: Date) =>
    !athleteVisibility ||
    isDateVisibleForAthlete(
      date,
      athleteVisibility === 'mixed' ? 'pastAndPresent' : athleteVisibility,
    );
  const handleDayPress = onDayPress
    ? (date: Date, dayItems: SchedulePreviewItem[]) => {
        if (!canOpenDate(date)) return;
        onDayPress(date, dayItems);
      }
    : undefined;

  const periods =
    weekYearStack && viewMode === 'week'
      ? listMondaysInYear(focusDate.getFullYear())
      : weeklyChallengeYear && viewMode === 'month'
        ? [focusDate]
        : Array.from({ length: Math.max(1, visiblePeriods) }, (_, index) =>
            shiftSchedulePeriod(focusDate, viewMode, index, { weeklyChallengeYear }),
          );
  const stretchPeriod = fill && periods.length === 1;
  const periodNames = PERIOD_LABELS[viewMode];
  const visibleViewModes = weeklyChallengeYear ? WEEKLY_CHALLENGE_VIEW_MODES : VIEW_MODES;
  const legendPlanGroup = useMemo(
    () => (planGroups ? selectPlanGroupForSchedulePeriod(planGroups, focusDate, viewMode) : null),
    [focusDate, planGroups, viewMode],
  );

  const notifyAnchorWeekLayout = useCallback(() => {
    if (!weekYearStack || !anchorWeekMonday || !onAnchorWeekLayout || !anchorWeekRef.current) return;
    onAnchorWeekLayout(anchorWeekRef.current);
  }, [anchorWeekMonday, onAnchorWeekLayout, weekYearStack]);

  useEffect(() => {
    if (!weekYearStack || !anchorWeekMonday) return;
    const frame = requestAnimationFrame(() => notifyAnchorWeekLayout());
    return () => cancelAnimationFrame(frame);
  }, [anchorWeekMonday, items.length, notifyAnchorWeekLayout, periods.length, weekYearStack]);

  return (
    <View style={fill ? styles.containerFill : undefined}>
      <View style={[styles.modeRow, size === 'athlete' && styles.modeRowAthlete]}>
        {visibleViewModes.map((mode) => {
          const active = viewMode === mode.id;
          return (
            <Pressable
              key={mode.id}
              onPress={() => onViewModeChange(mode.id)}
              style={[styles.modeBtn, size === 'athlete' && styles.modeBtnAthlete, active && styles.modeBtnActive]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  size === 'athlete' && styles.modeBtnTextAthlete,
                  active && styles.modeBtnTextActive,
                ]}
              >
                {mode.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.navRow}>
        <Pressable
          onPress={() => navigate(-1)}
          disabled={!canNavigate(-1)}
          style={[styles.navBtn, !canNavigate(-1) && styles.navBtnDisabled]}
          accessibilityLabel="Anterior"
        >
          <Ionicons name="chevron-back" size={18} color={colors.textSecondary} />
        </Pressable>
        <Text style={[styles.periodLabel, size === 'large' && styles.periodLabelLarge, size === 'athlete' && styles.periodLabelAthlete]}>
          {weekYearStack && viewMode === 'week'
            ? `${formatYearLabel(focusDate)} · ${periods.length} semanas`
            : periodLabelFor(focusDate, viewMode, size, weeklyChallengeYear)}
        </Text>
        <Pressable
          onPress={() => navigate(1)}
          disabled={!canNavigate(1)}
          style={[styles.navBtn, !canNavigate(1) && styles.navBtnDisabled]}
          accessibilityLabel="Siguiente"
        >
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      {legendPlanGroup ? (
        <PlanGroupCalendarLegend group={legendPlanGroup} focusDate={focusDate} viewMode={viewMode} />
      ) : null}

      {periods.map((periodDate, index) => {
        const isAnchorWeek =
          weekYearStack &&
          anchorWeekMonday &&
          periodDate.toDateString() === anchorWeekMonday.toDateString();
        return (
        <View
          key={periodDate.toISOString()}
          ref={isAnchorWeek ? anchorWeekRef : undefined}
          collapsable={false}
          onLayout={isAnchorWeek ? () => notifyAnchorWeekLayout() : undefined}
          style={[styles.period, stretchPeriod && styles.periodFill, index > 0 && styles.periodStacked]}
        >
          {index > 0 ? (
            <Text style={styles.periodSectionLabel}>
              {periodLabelFor(periodDate, viewMode, size, weeklyChallengeYear)}
            </Text>
          ) : null}

          {viewMode === 'month' ? (
            weeklyChallengeYear ? (
              <WeeklyChallengeYearGrid
                focusDate={focusDate}
                items={items}
                onWeekPress={(monday) => {
                  if (!canOpenDate(monday)) return;
                  onWeeklyChallengeWeekSelect?.(monday);
                  onFocusDateChange(monday);
                }}
              />
            ) : (
              <MonthView
                focusDate={periodDate}
                items={items}
                size={size}
                fit={stretchPeriod}
                selectedDate={selectedDate}
                onDayPress={handleDayPress}
                onDayActionsPress={onDayActionsPress}
                onSessionPress={onSessionPress}
              />
            )
          ) : null}
          {viewMode === 'week' ? (
            <WeekView
              focusDate={periodDate}
              items={items}
              size={size}
              layout={layout}
              fill={stretchPeriod && !weekYearStack}
              weekYearStack={weekYearStack}
              selectedDate={selectedDate}
              onDayPress={handleDayPress}
              onDayActionsPress={onDayActionsPress}
              onSessionPress={onSessionPress}
              expandedItemIds={expandedItemIds}
              onToggleItemExpanded={onToggleItemExpanded}
              renderItemDetail={renderItemDetail}
              sessionActions={sessionActions}
              onSessionMenuPress={onSessionMenuPress}
              sessionSelection={sessionSelection}
              inlineEditingKey={inlineEditingKey}
            />
          ) : null}
          {viewMode === 'day' ? (
            <DayView
              fill={stretchPeriod}
              focusDate={periodDate}
              items={items}
              onDayActionsPress={onDayActionsPress}
              onSessionPress={onSessionPress}
              expandedItemIds={expandedItemIds}
              onToggleItemExpanded={onToggleItemExpanded}
              renderItemDetail={renderItemDetail}
              onSessionMenuPress={onSessionMenuPress}
              sessionSelection={sessionSelection}
              showStartButton={size === 'athlete'}
            />
          ) : null}
        </View>
        );
      })}

      {onVisiblePeriodsChange && !weekYearStack && !(weeklyChallengeYear && viewMode === 'month') ? (
        <View style={styles.extendRow}>
          <Pressable
            onPress={() => onVisiblePeriodsChange(visiblePeriods + 1)}
            style={({ pressed }) => [styles.extendBtn, pressed && styles.extendBtnPressed]}
          >
            <Ionicons name="add" size={16} color={colors.accent} />
            <Text style={styles.extendBtnText}>Añadir {periodNames.one}</Text>
          </Pressable>
          {visiblePeriods > 1 ? (
            <Pressable
              onPress={() => onVisiblePeriodsChange(visiblePeriods - 1)}
              style={({ pressed }) => [styles.extendBtn, styles.extendBtnGhost, pressed && styles.extendBtnPressed]}
            >
              <Ionicons name="remove" size={16} color={colors.textSecondary} />
              <Text style={styles.extendBtnGhostText}>
                Quitar {periodNames.one} ({visiblePeriods} {visiblePeriods === 1 ? periodNames.one : periodNames.more})
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function monthMarkColor(item: SchedulePreviewItem) {
  if (item.kind === 'rest') return colors.restDay;
  if (item.kind === 'metcon') return colors.metcon;
  if (item.kind === 'activation') return colors.activation;
  return colors.accent;
}

function MonthView({
  focusDate,
  items,
  size,
  fit = false,
  selectedDate,
  onDayPress,
  onDayActionsPress,
  onSessionPress,
}: {
  focusDate: Date;
  items: SchedulePreviewItem[];
  size: ScheduleCalendarSize;
  /** Reparte el mes en el alto disponible, sin tapar lo que hay debajo. */
  fit?: boolean;
  selectedDate?: Date;
  onDayPress?: (date: Date, dayItems: SchedulePreviewItem[]) => void;
  onDayActionsPress?: (
    date: Date,
    dayItems: SchedulePreviewItem[],
    anchor: PopoverAnchor,
  ) => void;
  onSessionPress?: (item: SchedulePreviewItem) => void;
}) {
  const days = getMonthGrid(focusDate);
  const weekdayLabels = getWeekdayShortLabels();
  const visibleSessions = size === 'large' ? 4 : size === 'athlete' ? 1 : 2;
  const sessionLines = fit ? 1 : size === 'athlete' ? 2 : 1;
  const today = new Date();
  const weeks = Array.from({ length: days.length / 7 }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  );

  const renderDay = (day: Date) => {
          const dayItems = itemsForDate(items, day);
          const inMonth = isDateInSameMonth(day, focusDate);
          const selected = isSameDate(day, selectedDate);
          const isToday = isSameDate(day, today);
          const Wrapper = onDayPress ? Pressable : View;

          if (fit) {
            const marks = dayItems.slice(0, 3);
            return (
              <Wrapper
                key={day.toISOString()}
                onPress={onDayPress ? () => onDayPress(day, dayItems) : undefined}
                accessibilityLabel={
                  dayItems.length === 0
                    ? `${day.getDate()}, sin entreno`
                    : `${day.getDate()}, ${dayItems.length} ${dayItems.length === 1 ? 'sesión' : 'sesiones'}`
                }
                style={[
                  styles.monthCellFrame,
                  styles.monthCellFit,
                  !inMonth && styles.monthCellMuted,
                  isToday && styles.monthCellToday,
                  selected && styles.monthCellSelected,
                ]}
              >
                <View style={styles.monthFitBody}>
                  <View style={[styles.monthFitNumberWrap, isToday && styles.monthFitNumberToday]}>
                    <Text
                      style={[
                        styles.monthFitNumber,
                        !inMonth && styles.monthDayNumberMuted,
                        isToday && styles.monthFitNumberOnToday,
                      ]}
                    >
                      {day.getDate()}
                    </Text>
                  </View>
                  <View style={styles.monthFitMarks}>
                    {marks.map((item) => (
                      <View
                        key={item.id}
                        style={[styles.monthFitMark, { backgroundColor: monthMarkColor(item) }]}
                      />
                    ))}
                  </View>
                </View>
              </Wrapper>
            );
          }

          return (
            <Wrapper
              key={day.toISOString()}
              onPress={onDayPress ? () => onDayPress(day, dayItems) : undefined}
              style={[
                fit ? styles.monthCellFrame : styles.monthCell,
                !fit && size === 'large' && styles.monthCellLarge,
                size === 'athlete' && !fit && styles.monthCellAthlete,
                fit && styles.monthCellFit,
                !inMonth && styles.monthCellMuted,
                onDayPress && styles.monthCellPressable,
                selected && styles.monthCellSelected,
              ]}
            >
              <View style={styles.monthDayHeader}>
                <Text style={[styles.monthDayNumber, !inMonth && styles.monthDayNumberMuted]}>
                  {day.getDate()}
                </Text>
                {onDayActionsPress ? (
                  <DayActionsButton
                    onPress={(anchor) => onDayActionsPress(day, dayItems, anchor)}
                  />
                ) : null}
              </View>
              {dayItems.slice(0, visibleSessions).map((item) =>
                onSessionPress ? (
                  <Pressable key={item.id} onPress={() => onSessionPress(item)}>
                    <Text
                      style={[
                        styles.monthSessionDot,
                        size === 'large' && styles.monthSessionDotLarge,
                        size === 'athlete' && !fit && styles.monthSessionDotAthlete,
                        item.isCurrent && styles.monthSessionDotCurrent,
                        item.kind === 'activation' && styles.monthSessionDotActivation,
                        item.kind === 'metcon' && styles.monthSessionDotMetcon,
                        item.kind === 'rest' && styles.monthSessionDotRestDay,
                      ]}
                      numberOfLines={sessionLines}
                    >
                      {size === 'athlete' && dayItems.length > 1
                        ? `${dayItems.length} sesiones`
                        : item.name}
                    </Text>
                  </Pressable>
                ) : (
                  <Text
                    key={item.id}
                    style={[
                      styles.monthSessionDot,
                      size === 'large' && styles.monthSessionDotLarge,
                      size === 'athlete' && !fit && styles.monthSessionDotAthlete,
                      item.isCurrent && styles.monthSessionDotCurrent,
                      item.kind === 'activation' && styles.monthSessionDotActivation,
                      item.kind === 'metcon' && styles.monthSessionDotMetcon,
                      item.kind === 'rest' && styles.monthSessionDotRestDay,
                    ]}
                    numberOfLines={sessionLines}
                  >
                    {size === 'athlete' && dayItems.length > 1
                      ? `${dayItems.length} sesiones`
                      : item.name}
                  </Text>
                ),
              )}
              {size !== 'athlete' && dayItems.length > visibleSessions ? (
                <Text style={styles.monthMore}>+{dayItems.length - visibleSessions}</Text>
              ) : null}
            </Wrapper>
          );
  };

  return (
    <View style={fit ? styles.monthFill : undefined}>
      <View style={styles.monthWeekdays}>
        {weekdayLabels.map((label) => (
          <Text key={label} style={styles.monthWeekday}>
            {label}
          </Text>
        ))}
      </View>
      {fit ? (
        <View style={styles.monthRows}>
          {weeks.map((week) => (
            <View key={week[0].toISOString()} style={styles.monthRow}>
              {week.map((day) => renderDay(day))}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.monthGrid}>{days.map((day) => renderDay(day))}</View>
      )}
    </View>
  );
}

function WeeklyChallengeYearGrid({
  focusDate,
  items,
  onWeekPress,
}: {
  focusDate: Date;
  items: SchedulePreviewItem[];
  onWeekPress: (monday: Date) => void;
}) {
  const year = focusDate.getFullYear();
  const weeks = useMemo(() => buildWeeklyChallengeYearWeeks(items, year), [items, year]);
  const currentWeekStart = getWeekDays(focusDate)[0];

  return (
    <View style={styles.weeklyChallengeYearPanel}>
      <Text style={styles.weeklyChallengeYearIntro}>
        Pulsa una semana para abrir su desafío. Cada casilla muestra el hero publicado.
      </Text>
      <View style={styles.weeklyChallengeYearGrid}>
        {weeks.map((week) => {
          const selected = isSameDate(week.monday, currentWeekStart);
          const hasHero = Boolean(week.hero);
          return (
            <Pressable
              key={week.monday.toISOString()}
              onPress={() => onWeekPress(week.monday)}
              accessibilityRole="button"
              accessibilityLabel={`Semana ${week.weekIndex}, ${formatWeekMonthLabel(week.monday)}, ${formatShortWeekRange(week.monday)}`}
              style={({ pressed }) => [
                styles.weeklyChallengeYearCell,
                selected && styles.weeklyChallengeYearCellSelected,
                !hasHero && styles.weeklyChallengeYearCellEmpty,
                pressed && styles.weeklyChallengeYearCellPressed,
              ]}
            >
              <Text style={styles.weeklyChallengeYearCellMonth} numberOfLines={1}>
                {formatWeekMonthLabel(week.monday)}
              </Text>
              <Text style={styles.weeklyChallengeYearCellWeek}>S{week.weekIndex}</Text>
              <Text style={styles.weeklyChallengeYearCellDates} numberOfLines={1}>
                {formatShortWeekRange(week.monday)}
              </Text>
              {hasHero ? (
                <>
                  <Text style={styles.weeklyChallengeYearCellHero} numberOfLines={2}>
                    {week.hero!.name}
                  </Text>
                  {week.hero!.modality ? (
                    <View style={styles.weeklyChallengeYearCellBadge}>
                      <Text style={styles.weeklyChallengeYearCellBadgeText}>{week.hero!.modality}</Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <Text style={styles.weeklyChallengeYearCellEmptyText}>Sin desafío</Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function WeeklyChallengeWeekView({
  focusDate,
  items,
  fill = false,
  onDayActionsPress,
  onSessionPress,
  expandedItemIds,
  onToggleItemExpanded,
  renderItemDetail,
  onSessionMenuPress,
  sessionSelection,
  inlineEditingKey,
}: {
  focusDate: Date;
  items: SchedulePreviewItem[];
  fill?: boolean;
  onDayActionsPress?: (
    date: Date,
    dayItems: SchedulePreviewItem[],
    anchor: PopoverAnchor,
  ) => void;
  onSessionPress?: (item: SchedulePreviewItem) => void;
  expandedItemIds?: readonly string[];
  onToggleItemExpanded?: (item: SchedulePreviewItem) => void;
  renderItemDetail?: (item: SchedulePreviewItem) => ReactNode;
  onSessionMenuPress?: (item: SchedulePreviewItem, anchor: PopoverAnchor) => void;
  sessionSelection?: {
    selectedKeys: ReadonlySet<string>;
    onToggle: (item: SchedulePreviewItem) => void;
  };
  inlineEditingKey?: string;
}) {
  const weekStart = getWeekDays(focusDate)[0];
  const displayItems = weeklyChallengeItemsForWeek(items, focusDate);
  const createRef = useRef<View>(null);

  const renderChip = (item: SchedulePreviewItem) => {
    const expanded = expandedItemIds?.includes(scheduleItemKey(item)) ?? false;
    const itemKey = scheduleItemKey(item);
    const canSelect = Boolean(sessionSelection && isSelectableCalendarSession(item));
    return (
      <SessionChip
        key={itemKey}
        item={item}
        size="large"
        emphasis="weeklyChallenge"
        onPress={onSessionPress}
        expanded={expanded}
        onToggleExpanded={onToggleItemExpanded ? () => onToggleItemExpanded(item) : undefined}
        onMenuPress={onSessionMenuPress
          ? (anchor: PopoverAnchor) => onSessionMenuPress(item, anchor)
          : undefined}
        selectionChecked={canSelect && sessionSelection?.selectedKeys.has(itemKey)}
        onToggleSelection={canSelect ? () => sessionSelection?.onToggle(item) : undefined}
        inlineEditing={inlineEditingKey === itemKey}
        detail={renderItemDetail && expanded ? renderItemDetail(item) : undefined}
      />
    );
  };

  const openCreateMenu = () => {
    if (!onDayActionsPress) return;
    createRef.current?.measureInWindow((x, y, width, height) => {
      onDayActionsPress(weekStart, displayItems, { x, y, width, height });
    });
  };

  if (displayItems.length === 0 && !onDayActionsPress) {
    return null;
  }

  return (
    <View style={[styles.weeklyChallengePanel, fill && styles.weeklyChallengePanelFill]}>
      <View style={styles.weeklyChallengeHeader}>
        <Text style={styles.weeklyChallengeEyebrow}>{formatWeekRangeLabel(weekStart)}</Text>
        <Text style={styles.weeklyChallengeTitle}>Desafío de la semana</Text>
        <Text style={styles.weeklyChallengeSubtitle}>
          Un reto para toda la semana. No va ligado a un día concreto del calendario.
        </Text>
      </View>

      <View style={[styles.weeklyChallengeBody, fill && styles.weeklyChallengeBodyFill]}>
        {displayItems.length === 0 ? (
          <Pressable
            ref={createRef}
            collapsable={false}
            onPress={openCreateMenu}
            disabled={!onDayActionsPress}
            accessibilityRole="button"
            accessibilityLabel="Crear desafío de la semana"
            style={({ pressed }) => [
              styles.weeklyChallengeEmpty,
              fill && styles.weeklyChallengeEmptyFill,
              onDayActionsPress && styles.weeklyChallengeEmptyPressable,
              pressed && styles.weeklyChallengeEmptyPressed,
            ]}
          >
            <Ionicons name="flame-outline" size={36} color={colors.metcon} />
            <Text style={styles.weeklyChallengeEmptyTitle}>Sin desafío esta semana</Text>
            <Text style={styles.weeklyChallengeEmptyText}>
              {onDayActionsPress
                ? 'Pulsa aquí para crear o importar el reto semanal.'
                : 'Todavía no hay un desafío publicado para esta semana.'}
            </Text>
          </Pressable>
        ) : (
          displayItems.map((item) => renderChip(item))
        )}
      </View>

      {displayItems.length > 0 && onDayActionsPress ? (
        <Pressable
          onPress={openCreateMenu}
          style={({ pressed }) => [styles.weeklyChallengeAction, pressed && styles.weeklyChallengeEmptyPressed]}
        >
          <Ionicons name="add-circle-outline" size={18} color={colors.metcon} />
          <Text style={styles.weeklyChallengeActionText}>
            {displayItems.length > 0 ? 'Editar desafío' : 'Añadir desafío'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function WeekView({
  focusDate,
  items,
  size,
  layout = 'default',
  fill = false,
  weekYearStack = false,
  selectedDate,
  onDayPress,
  onDayActionsPress,
  onSessionPress,
  expandedItemIds,
  onToggleItemExpanded,
  renderItemDetail,
  sessionActions,
  onSessionMenuPress,
  sessionSelection,
  inlineEditingKey,
}: {
  focusDate: Date;
  items: SchedulePreviewItem[];
  size: ScheduleCalendarSize;
  layout?: ScheduleCalendarLayout;
  fill?: boolean;
  weekYearStack?: boolean;
  selectedDate?: Date;
  onDayPress?: (date: Date, dayItems: SchedulePreviewItem[]) => void;
  onDayActionsPress?: (
    date: Date,
    dayItems: SchedulePreviewItem[],
    anchor: PopoverAnchor,
  ) => void;
  onSessionPress?: (item: SchedulePreviewItem) => void;
  expandedItemIds?: readonly string[];
  onToggleItemExpanded?: (item: SchedulePreviewItem) => void;
  renderItemDetail?: (item: SchedulePreviewItem) => ReactNode;
  sessionActions?: CalendarSessionActions;
  onSessionMenuPress?: (item: SchedulePreviewItem, anchor: PopoverAnchor) => void;
  sessionSelection?: {
    selectedKeys: ReadonlySet<string>;
    onToggle: (item: SchedulePreviewItem) => void;
  };
  inlineEditingKey?: string;
}) {
  const days = getWeekDays(focusDate);
  const columnNodesRef = useRef(new Map<string, View | null>());
  const columnRefCallbacksRef = useRef(new Map<string, (node: View | null) => void>());
  const columnBoundsRef = useRef<ColumnBounds[]>([]);
  const chipNodesRef = useRef(new Map<string, View | null>());
  const chipRefCallbacksRef = useRef(new Map<string, (node: View | null) => void>());
  const chipBoundsRef = useRef<ChipBounds[]>([]);
  const [dropHint, setDropHint] = useState<DropHint | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const canDrag = Boolean(sessionActions?.onMoveToDate || sessionActions?.onReorderDay);

  /** La callback debe ser estable: si cambia en cada render, React la limpia y se pierde la medida. */
  const registerColumnRef = useCallback((day: Date) => {
    const dayKey = day.toISOString();
    const cached = columnRefCallbacksRef.current.get(dayKey);
    if (cached) return cached;

    const callback = (node: View | null) => {
      columnNodesRef.current.set(dayKey, node);
    };
    columnRefCallbacksRef.current.set(dayKey, callback);
    return callback;
  }, []);

  const registerChipRef = useCallback((itemKey: string) => {
    const cached = chipRefCallbacksRef.current.get(itemKey);
    if (cached) return cached;

    const callback = (node: View | null) => {
      chipNodesRef.current.set(itemKey, node);
    };
    chipRefCallbacksRef.current.set(itemKey, callback);
    return callback;
  }, []);

  // Las medidas se publican de golpe para que nadie lea una lista a medio hacer.
  const measureColumnBounds = useCallback(() => {
    const entries = Array.from(columnNodesRef.current.entries());
    const bounds: ColumnBounds[] = [];
    let pending = entries.length;

    if (pending === 0) {
      columnBoundsRef.current = [];
      return;
    }

    const settle = () => {
      pending -= 1;
      if (pending <= 0) columnBoundsRef.current = bounds.sort((left, right) => left.x - right.x);
    };

    entries.forEach(([dayKey, node]) => {
      if (!node) {
        settle();
        return;
      }
      node.measureInWindow((x, y, width) => {
        bounds.push({ date: new Date(dayKey), x, y, width });
        settle();
      });
    });
  }, []);

  const measureChipBounds = useCallback(() => {
    const dayByChip = new Map<string, string>();
    days.forEach((day) => {
      itemsForDate(items, day).forEach((entry) =>
        dayByChip.set(scheduleItemKey(entry), dayKeyOf(day)),
      );
    });

    const entries = Array.from(chipNodesRef.current.entries());
    const bounds: ChipBounds[] = [];
    let pending = entries.length;

    if (pending === 0) {
      chipBoundsRef.current = [];
      return;
    }

    const settle = () => {
      pending -= 1;
      if (pending <= 0) chipBoundsRef.current = bounds.sort((left, right) => left.y - right.y);
    };

    entries.forEach(([itemKey, node]) => {
      const dayKey = dayByChip.get(itemKey);
      if (!node || !dayKey) {
        settle();
        return;
      }
      node.measureInWindow((_x, y, _width, height) => {
        bounds.push({ key: itemKey, dayKey, y, height });
        settle();
      });
    });
  }, [days, items]);

  /** Columna bajo el dedo y hueco en el que quedaría la sesión, con la altura de la línea que lo marca. */
  const findDropHint = useCallback(
    (moved: SchedulePreviewItem, pageX: number, pageY: number): DropHint | null => {
      const column = columnBoundsRef.current.find(
        (bounds) => pageX >= bounds.x && pageX <= bounds.x + bounds.width,
      );
      if (!column) return null;

      const movedKey = scheduleItemKey(moved);
      const sameDay = isSameDate(column.date, moved.date);
      if (sameDay ? !sessionActions?.onReorderDay : !sessionActions?.onMoveToDate) return null;

      const columnDayKey = dayKeyOf(column.date);
      const others = chipBoundsRef.current.filter(
        (chip) => chip.dayKey === columnDayKey && chip.key !== movedKey,
      );
      const index = dropIndexForPosition(others, pageY);
      const lineY = dropLineOffsetForIndex(others, index);

      return { date: column.date, movedKey, index, lineTop: lineY === null ? null : lineY - column.y };
    },
    [sessionActions?.onMoveToDate, sessionActions?.onReorderDay],
  );

  const handleDragStart = useCallback(
    (moved: SchedulePreviewItem) => {
      measureColumnBounds();
      measureChipBounds();
      setDraggingKey(scheduleItemKey(moved));
    },
    [measureChipBounds, measureColumnBounds],
  );

  const handleDragMove = useCallback(
    (moved: SchedulePreviewItem, pageX: number, pageY: number) => {
      setDropHint((current) => {
        const next = findDropHint(moved, pageX, pageY);
        return isSameDropHint(current, next) ? current : next;
      });
    },
    [findDropHint],
  );

  const handleDragEnd = useCallback(
    (moved: SchedulePreviewItem, pageX: number, pageY: number) => {
      const target = findDropHint(moved, pageX, pageY);
      setDraggingKey(null);
      setDropHint(null);
      if (!target) return;

      const movedKey = target.movedKey;
      const dayItems = itemsForDate(items, target.date);
      const others = dayItems.filter((entry) => scheduleItemKey(entry) !== movedKey);
      const ordered = [...others];
      ordered.splice(target.index, 0, moved);

      if (!isSameDate(target.date, moved.date)) {
        sessionActions?.onMoveToDate?.(moved, target.date, ordered);
        return;
      }

      // Soltarla en su mismo hueco no es un movimiento: no hay nada que guardar.
      const unchanged = ordered.every(
        (entry, index) => scheduleItemKey(entry) === scheduleItemKey(dayItems[index]),
      );
      if (unchanged) return;

      sessionActions?.onReorderDay?.(moved.date, ordered);
    },
    [findDropHint, items, sessionActions],
  );

  const renderChip = (item: SchedulePreviewItem) => {
    const expanded = expandedItemIds?.includes(scheduleItemKey(item)) ?? false;
    const itemKey = scheduleItemKey(item);
    const canSelect = Boolean(sessionSelection && isSelectableCalendarSession(item));
    const chipProps = {
      item,
      size,
      onPress: onSessionPress,
      expanded,
      onToggleExpanded: onToggleItemExpanded ? () => onToggleItemExpanded(item) : undefined,
      onMenuPress: onSessionMenuPress
        ? (anchor: PopoverAnchor) => onSessionMenuPress(item, anchor)
        : undefined,
      selectionChecked: canSelect && sessionSelection?.selectedKeys.has(itemKey),
      onToggleSelection: canSelect
        ? () => sessionSelection?.onToggle(item)
        : undefined,
      inlineEditing: inlineEditingKey === itemKey,
      detail: renderItemDetail && expanded ? renderItemDetail(item) : undefined,
    };

    if (canDrag) {
      return (
        <DraggableSessionChip
          key={itemKey}
          {...chipProps}
          chipRef={registerChipRef(itemKey)}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
        />
      );
    }

    return <SessionChip key={itemKey} {...chipProps} />;
  };

  if (layout === 'weeklyChallenge') {
    return (
      <WeeklyChallengeWeekView
        focusDate={focusDate}
        items={items}
        fill={fill}
        onDayActionsPress={onDayActionsPress}
        onSessionPress={onSessionPress}
        expandedItemIds={expandedItemIds}
        onToggleItemExpanded={onToggleItemExpanded}
        renderItemDetail={renderItemDetail}
        onSessionMenuPress={onSessionMenuPress}
        sessionSelection={sessionSelection}
        inlineEditingKey={inlineEditingKey}
      />
    );
  }

  if (size === 'athlete') {
    return (
      <AthleteWeekListView
        focusDate={focusDate}
        items={items}
        fit={fill}
        onDayPress={onDayPress}
        onSessionPress={onSessionPress}
      />
    );
  }

  return (
    <View
      style={[
        styles.weekGridWrapper,
        fill && styles.weekGridWrapperFill,
        weekYearStack && styles.weekGridWrapperYearStack,
      ]}
    >
      <View
        collapsable={false}
        style={[
          styles.weekGrid,
          fill && styles.weekGridFill,
          size === 'athlete' && styles.weekGridAthlete,
          weekYearStack && styles.weekGridYearStack,
        ]}
        onLayout={canDrag ? measureColumnBounds : undefined}
      >
        {days.map((day) => {
        const dayItems = itemsForDate(items, day);
        const weekday =
          size === 'athlete'
            ? WEEKDAY_TINY_LABELS[day.getDay() === 0 ? 6 : day.getDay() - 1]
            : WEEKDAY_SHORT_LABELS[day.getDay() === 0 ? 6 : day.getDay() - 1];
        const selected = isSameDate(day, selectedDate);
        const hint = dropHint && isSameDate(day, dropHint.date) ? dropHint : null;
        const isDragSource = Boolean(
          draggingKey && dayItems.some((entry) => scheduleItemKey(entry) === draggingKey),
        );
        const dropLineTop = hint?.lineTop ?? null;
        const hasInlineEditor = Boolean(
          inlineEditingKey && dayItems.some((entry) => scheduleItemKey(entry) === inlineEditingKey),
        );
        const hasExpandedSession = dayItems.some((entry) =>
          expandedItemIds?.includes(scheduleItemKey(entry)),
        );
        return (
          <View
            key={day.toISOString()}
            ref={canDrag ? registerColumnRef(day) : undefined}
            collapsable={false}
            style={[
              styles.weekColumn,
              size === 'large' && styles.weekColumnLarge,
              size === 'athlete' && styles.weekColumnAthlete,
              weekYearStack && styles.weekColumnYearStack,
              fill && styles.weekColumnFill,
              !fill && hasExpandedSession && styles.weekColumnExpanded,
              selected && styles.weekColumnSelected,
              hasInlineEditor && styles.weekColumnInlineEditing,
              isDragSource && styles.weekColumnDragSource,
              hint && styles.weekColumnDropTarget,
            ]}
          >
            <Pressable
              onPress={onDayPress ? () => onDayPress(day, dayItems) : undefined}
              disabled={!onDayPress}
              style={({ pressed }) => [
                styles.weekColumnHeader,
                onDayPress && styles.weekColumnPressable,
                onDayPress && pressed && styles.weekColumnHeaderPressed,
              ]}
            >
              <View style={styles.weekColumnHeaderMain}>
                <Text style={[styles.weekColumnDay, size === 'athlete' && styles.weekColumnDayAthlete]}>
                  {weekday}
                </Text>
                <Text style={[styles.weekColumnDate, size === 'athlete' && styles.weekColumnDateAthlete]}>
                  {day.getDate()}
                </Text>
              </View>
              {onDayActionsPress ? (
                <DayActionsButton
                  size="medium"
                  onPress={(anchor) => onDayActionsPress(day, dayItems, anchor)}
                />
              ) : null}
            </Pressable>
            <View style={styles.weekColumnBody}>
              {dayItems.length === 0 ? (
                <EmptyDayBlock
                  day={day}
                  dayItems={dayItems}
                  hint={Boolean(hint)}
                  size={size}
                  onDayActionsPress={onDayActionsPress}
                  onDayPress={onDayPress}
                />
              ) : (
                dayItems.map((item) => renderChip(item))
              )}
            </View>
            {dropLineTop !== null ? (
              <View pointerEvents="none" style={[styles.dropLine, { top: dropLineTop }]} />
            ) : null}
          </View>
        );
      })}
      </View>
    </View>
  );
}

function DayView({
  fill = false,
  focusDate,
  items,
  onDayActionsPress,
  onSessionPress,
  expandedItemIds,
  onToggleItemExpanded,
  renderItemDetail,
  onSessionMenuPress,
  sessionSelection,
  showStartButton = false,
}: {
  fill?: boolean;
  focusDate: Date;
  items: SchedulePreviewItem[];
  onDayActionsPress?: (
    date: Date,
    dayItems: SchedulePreviewItem[],
    anchor: PopoverAnchor,
  ) => void;
  onSessionPress?: (item: SchedulePreviewItem) => void;
  expandedItemIds?: readonly string[];
  onToggleItemExpanded?: (item: SchedulePreviewItem) => void;
  renderItemDetail?: (item: SchedulePreviewItem) => ReactNode;
  onSessionMenuPress?: (item: SchedulePreviewItem, anchor: PopoverAnchor) => void;
  sessionSelection?: {
    selectedKeys: ReadonlySet<string>;
    onToggle: (item: SchedulePreviewItem) => void;
  };
  showStartButton?: boolean;
}) {
  const dayItems = itemsForDate(items, focusDate);

  return (
    <View style={[styles.dayView, fill && styles.dayViewFill]}>
      {onDayActionsPress ? (
        <View style={styles.dayActionsRow}>
          <Text style={styles.dayActionsLabel}>{formatDayLabel(focusDate)}</Text>
          <DayActionsButton
            size="medium"
            onPress={(anchor) => onDayActionsPress(focusDate, dayItems, anchor)}
          />
        </View>
      ) : null}
      {dayItems.length === 0 ? (
        <View style={styles.dayEmpty}>
          <Ionicons name="calendar-outline" size={28} color={colors.textMuted} />
          <Text style={styles.dayEmptyText}>No hay sesiones programadas para este día.</Text>
        </View>
      ) : (
        dayItems.map((item) => {
          const expanded = expandedItemIds?.includes(scheduleItemKey(item)) ?? false;
          const itemKey = scheduleItemKey(item);
          const canSelect = Boolean(sessionSelection && isSelectableCalendarSession(item));
          const selected = canSelect && sessionSelection?.selectedKeys.has(itemKey);

          return (
            <View key={itemKey} style={styles.daySessionBlock}>
            <View
              style={[styles.dayCard, fill && dayItems.length === 1 && styles.dayCardFill, selected && styles.sessionChipSelected]}
            >
              <View style={styles.dayCardHeader}>
                <Text style={styles.dayCardTitle}>{item.name}</Text>
                {item.isDraft ? <Text style={styles.dayCardDraft}>Borrador</Text> : null}
                <View style={styles.sessionChipActions}>
                  {canSelect ? (
                    <SessionSelectionToggle
                      selected={Boolean(selected)}
                      onPress={() => sessionSelection?.onToggle(item)}
                    />
                  ) : null}
                  {onSessionMenuPress ? (
                    <ChipMenuButton onPress={(anchor) => onSessionMenuPress(item, anchor)} />
                  ) : null}
                  {onToggleItemExpanded ? (
                    <ExpandToggle expanded={expanded} onPress={() => onToggleItemExpanded(item)} />
                  ) : null}
                </View>
              </View>
              <Pressable
                onPress={onSessionPress ? () => onSessionPress(item) : undefined}
                disabled={!onSessionPress}
                style={({ pressed }) => [onSessionPress && pressed && styles.dayCardPressed]}
              >
                <Text style={styles.dayCardMeta}>
                  {item.dayLabel} · {item.estimatedDuration}
                </Text>
                <Text style={styles.dayCardSummary}>
                  {item.kind === 'rest'
                    ? 'Día de descanso'
                    : item.kind === 'pdf'
                      ? 'PDF adjunto'
                      : `${
                          item.blockCount > 0
                            ? `${item.blockCount} bloque${item.blockCount === 1 ? '' : 's'} de metcon`
                            : 'Sin bloques de metcon'
                        }${
                          item.exerciseCount > 0
                            ? ` · ${item.exerciseCount} ejercicio${item.exerciseCount === 1 ? '' : 's'} de fuerza`
                            : ''
                        }`}
                </Text>
              </Pressable>
              {expanded && renderItemDetail ? (
                <View style={styles.dayCardDetail}>{renderItemDetail(item)}</View>
              ) : null}
            </View>
            {showStartButton && onSessionPress && item.kind !== 'rest' ? (
              <Pressable
                onPress={() => onSessionPress(item)}
                accessibilityRole="button"
                accessibilityLabel={`Empezar ${item.name}`}
                style={({ pressed }) => [styles.startBtn, pressed && styles.startBtnPressed]}
              >
                <Text style={styles.startBtnText}>Empezar</Text>
              </Pressable>
            ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  containerFill: {
    flex: 1,
    minHeight: 0,
  },
  period: {
    gap: spacing.xs,
  },
  periodFill: {
    flex: 1,
    minHeight: 0,
  },
  periodStacked: {
    marginTop: spacing.lg,
  },
  periodSectionLabel: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    fontWeight: '700',
    textAlign: 'center',
  },
  extendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  extendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '14'),
  },
  extendBtnGhost: {
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  extendBtnPressed: {
    opacity: 0.8,
  },
  extendBtnText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '700',
  },
  extendBtnGhostText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  modeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  modeBtnActive: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '18'),
  },
  modeBtnText: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '600',
  },
  modeBtnTextActive: {
    color: colors.accent,
  },
  modeRowAthlete: {
    marginBottom: spacing.sm,
  },
  modeBtnAthlete: {
    paddingVertical: 6,
  },
  modeBtnTextAthlete: {
    fontSize: 11,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navBtnDisabled: {
    opacity: 0.35,
  },
  periodLabel: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '600',
    textAlign: 'center',
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
  periodLabelLarge: {
    ...typography.h3,
    color: colors.text,
    fontWeight: '700',
    textAlign: 'center',
  },
  periodLabelAthlete: {
    fontSize: 12,
    lineHeight: 16,
  },
  monthWeekdays: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  monthWeekday: {
    flex: 1,
    textAlign: 'center',
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  monthCell: {
    width: '14.2857%',
    minHeight: 72,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    backgroundColor: colors.background,
  },
  monthCellFrame: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  monthCellLarge: {
    minHeight: 112,
    padding: spacing.xs,
  },
  monthCellAthlete: {
    minHeight: 58,
    padding: 2,
  },
  monthCellFit: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    padding: 2,
  },
  monthCellToday: {
    borderColor: withAlpha(colors.accent, '88'),
  },
  monthFitBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  monthFitNumberWrap: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  monthFitNumberToday: {
    backgroundColor: colors.accent,
  },
  monthFitNumber: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
    color: colors.text,
  },
  monthFitNumberOnToday: {
    color: colors.black,
  },
  monthFitMarks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 5,
  },
  monthFitMark: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  monthFill: {
    flex: 1,
    minHeight: 0,
  },
  monthRows: {
    flex: 1,
    minHeight: 0,
  },
  monthRow: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 0,
  },
  monthCellMuted: {
    backgroundColor: withAlpha(colors.surfaceLight, '88'),
  },
  monthCellPressable: {
    cursor: 'pointer' as const,
  },
  monthCellSelected: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '12'),
  },
  monthDayNumber: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  monthDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  monthDayNumberMuted: {
    color: colors.textMuted,
  },
  monthSessionDot: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 10,
    lineHeight: 12,
    marginBottom: 1,
  },
  monthSessionDotLarge: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 2,
  },
  monthSessionDotAthlete: {
    fontSize: 10,
    lineHeight: 13,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  monthSessionDotCurrent: {
    color: colors.accent,
    fontWeight: '700',
  },
  monthSessionDotActivation: {
    color: colors.activation,
    fontWeight: '700',
  },
  monthSessionDotMetcon: {
    color: colors.metcon,
    fontWeight: '700',
  },
  monthSessionDotRestDay: {
    color: colors.restDay,
    fontWeight: '700',
  },
  monthMore: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: 10,
  },
  weekGrid: {
    flexDirection: 'row',
    gap: spacing.xs,
    overflow: 'visible',
    alignItems: 'stretch',
  },
  weekGridAthlete: {
    gap: 4,
  },
  weekGridWrapper: {
    position: 'relative',
    overflow: 'visible',
  },
  weekGridWrapperYearStack: {
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
  weekGridYearStack: {
    width: '100%',
    maxWidth: '100%',
    flexWrap: 'nowrap',
    ...(Platform.OS === 'web' ? ({ overflowX: 'hidden' } as object) : null),
  },
  weekColumnYearStack: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  weekGridWrapperFill: {
    flex: 1,
    minHeight: 0,
  },
  weekGridFill: {
    flex: 1,
    alignItems: 'stretch',
    minHeight: 0,
  },
  weekColumn: {
    flex: 1,
    minWidth: 72,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.sm,
    padding: spacing.xs,
    gap: spacing.xs,
    minHeight: 180,
    overflow: 'visible',
    position: 'relative',
  },
  weekColumnFill: {
    alignSelf: 'stretch',
    minHeight: 0,
  },
  weekColumnBody: {
    flex: 1,
    minHeight: 0,
  },
  weekColumnEmpty: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'flex-start',
    minHeight: 120,
  },
  weekColumnEmptyLarge: {
    minHeight: 240,
  },
  weekEmptyPressable: {
    cursor: 'pointer' as const,
  },
  weekColumnLarge: {
    minHeight: 320,
    padding: spacing.sm,
  },
  weekColumnAthlete: {
    minWidth: 0,
    minHeight: 108,
    padding: 4,
    gap: 4,
  },
  weekColumnExpanded: {
    minHeight: 0,
    alignSelf: 'stretch',
  },
  weekColumnInlineEditing: {
    minHeight: 560,
    alignSelf: 'stretch',
  },
  weekColumnPressable: {
    cursor: 'pointer' as const,
  },
  weekColumnHeaderPressed: {
    opacity: 0.85,
  },
  weekEmptyPressed: {
    opacity: 0.85,
  },
  weekColumnSelected: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '10'),
  },
  weekColumnHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.xs,
    gap: spacing.xs,
  },
  weekColumnHeaderMain: {
    alignItems: 'center',
    flex: 1,
  },
  weekColumnDay: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
  },
  weekColumnDayAthlete: {
    fontSize: 10,
    lineHeight: 12,
  },
  weekColumnDate: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '700',
  },
  weekColumnDateAthlete: {
    fontSize: 13,
    lineHeight: 16,
  },
  weekColumnDropTarget: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '14'),
  },
  weekColumnDragSource: {
    borderStyle: 'dashed',
  },
  weekEmpty: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  weekEmptyAthlete: {
    marginTop: 4,
    fontSize: 16,
    lineHeight: 18,
    opacity: 0.35,
  },
  weekEmptyDropTarget: {
    color: colors.accent,
    fontWeight: '700',
  },
  dropLine: {
    position: 'absolute',
    left: spacing.xs,
    right: spacing.xs,
    height: 3,
    marginTop: -1.5,
    borderRadius: borderRadius.full,
    backgroundColor: colors.accent,
    zIndex: 10,
  },
  sessionChip: {
    backgroundColor: colors.surfaceLight,
    borderRadius: borderRadius.sm,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sessionChipAthlete: {
    padding: 4,
    borderRadius: 6,
  },
  sessionChipHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 4,
  },
  sessionChipActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  chipIconBtn: {
    width: 22,
    height: 22,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  chipIconBtnPressed: {
    opacity: 0.7,
    backgroundColor: colors.surfaceLight,
  },
  selectionToggle: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.sm,
  },
  sessionChipSelected: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '12'),
  },
  chipDragHandle: Platform.select({
    web: { cursor: 'grab', userSelect: 'none', touchAction: 'none', minWidth: 26, minHeight: 26 } as object,
    default: { minWidth: 26, minHeight: 26 },
  }),
  sessionChipDraggable: Platform.select({
    web: { cursor: 'grab', userSelect: 'none' } as object,
    default: {},
  }),
  sessionChipDragging: {
    borderColor: colors.accent,
    opacity: 0.96,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 12,
  },
  /** La tarjeta que viaja se pinta por encima del resto de la semana. */
  draggingChipLayer: {
    zIndex: 50,
    elevation: 12,
  },
  sessionChipTitleBtn: {
    flex: 1,
    minWidth: 0,
  },
  sessionChipBody: {
    flexShrink: 0,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  sessionChipExpanded: {
    borderColor: colors.accent,
    backgroundColor: colors.background,
    flexShrink: 0,
  },
  sessionChipWeeklyChallenge: {
    padding: spacing.md,
    minHeight: 140,
    borderColor: `${colors.metcon}55`,
    backgroundColor: `${colors.metcon}10`,
  },
  sessionChipNameWeeklyChallenge: {
    ...typography.h3,
    color: colors.metcon,
  },
  sessionChipInlineEditing: {
    flexGrow: 1,
    minHeight: 480,
  },
  sessionChipDetail: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexShrink: 0,
  },
  sessionChipDetailInline: {
    flexGrow: 1,
  },
  expandToggle: {
    width: 22,
    height: 22,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  expandTogglePressed: {
    opacity: 0.7,
  },
  sessionChipCurrent: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '14'),
  },
  sessionChipDraft: {
    borderStyle: 'dashed',
  },
  sessionChipActivation: {
    borderColor: `${colors.activation}66`,
    backgroundColor: `${colors.activation}1A`,
  },
  sessionChipMetcon: {
    borderColor: `${colors.metcon}66`,
    backgroundColor: `${colors.metcon}1A`,
  },
  sessionChipRestDay: {
    borderColor: `${colors.restDay}66`,
    backgroundColor: `${colors.restDay}1A`,
  },
  sessionChipPdf: {
    borderColor: withAlpha(colors.textSecondary, '55'),
    backgroundColor: withAlpha(colors.textSecondary, '12'),
  },
  sessionChipPressed: {
    opacity: 0.85,
  },
  sessionChipName: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '700',
    flexShrink: 1,
    minWidth: 0,
  },
  sessionChipTitleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  sessionChipModalityBadge: {
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: `${colors.metcon}55`,
    backgroundColor: `${colors.metcon}18`,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  sessionChipModalityText: {
    ...typography.caption,
    color: colors.metcon,
    fontWeight: '700',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  sessionChipNameAthlete: {
    fontSize: 10,
    lineHeight: 12,
  },
  sessionChipNameActivation: {
    color: colors.activation,
  },
  sessionChipNameMetcon: {
    color: colors.metcon,
  },
  sessionChipNameRestDay: {
    color: colors.restDay,
  },
  sessionChipNamePdf: {
    color: colors.textSecondary,
  },
  sessionChipMeta: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 14,
  },
  sessionChipMetaAthlete: {
    fontSize: 9,
    lineHeight: 11,
    marginTop: 1,
  },
  sessionChipDraftLabel: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '700',
    marginTop: 4,
  },
  dayActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dayActionsLabel: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '700',
  },
  dayView: {
    gap: spacing.sm,
  },
  dayViewFill: {
    flex: 1,
  },
  daySessionBlock: {
    gap: spacing.sm,
  },
  dayCardFill: {
    flex: 1,
  },
  startBtn: {
    marginTop: spacing.sm,
    minHeight: 44,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D7ECF8',
    borderWidth: 1,
    borderColor: '#9FCBE6',
  },
  startBtnPressed: {
    backgroundColor: '#C5E3F4',
  },
  startBtnText: {
    ...typography.bodySmall,
    color: '#2F6F9A',
    fontWeight: '700',
  },
  dayEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  dayEmptyText: {
    ...typography.bodySmall,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 220,
    lineHeight: 20,
  },
  dayCard: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  dayCardPressed: {
    borderColor: colors.accent,
    backgroundColor: withAlpha(colors.accent, '10'),
  },
  dayCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dayCardDetail: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dayCardTitle: {
    ...typography.body,
    color: colors.text,
    fontWeight: '700',
    flex: 1,
  },
  dayCardDraft: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '700',
  },
  dayCardMeta: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  dayCardSummary: {
    ...typography.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  weeklyChallengePanel: {
    borderWidth: 1,
    borderColor: `${colors.metcon}66`,
    borderRadius: borderRadius.lg,
    backgroundColor: `${colors.metcon}0D`,
    overflow: 'hidden',
    minHeight: 420,
  },
  weeklyChallengePanelFill: {
    flex: 1,
    minHeight: 0,
  },
  weeklyChallengeHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: `${colors.metcon}33`,
    gap: spacing.xs,
  },
  weeklyChallengeEyebrow: {
    ...typography.caption,
    color: colors.metcon,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  weeklyChallengeTitle: {
    ...typography.h1,
    color: colors.metcon,
    fontSize: 32,
    lineHeight: 38,
  },
  weeklyChallengeSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 24,
    maxWidth: 720,
  },
  weeklyChallengeBody: {
    padding: spacing.lg,
    gap: spacing.md,
    minHeight: 280,
  },
  weeklyChallengeBodyFill: {
    flex: 1,
    minHeight: 0,
  },
  weeklyChallengeEmpty: {
    flex: 1,
    minHeight: 280,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: `${colors.metcon}55`,
    borderRadius: borderRadius.lg,
    backgroundColor: `${colors.metcon}08`,
  },
  weeklyChallengeEmptyFill: {
    minHeight: 0,
  },
  weeklyChallengeEmptyPressable: Platform.select({
    web: { cursor: 'pointer' } as object,
    default: {},
  }),
  weeklyChallengeEmptyPressed: {
    opacity: 0.88,
  },
  weeklyChallengeEmptyTitle: {
    ...typography.h3,
    color: colors.metcon,
    textAlign: 'center',
  },
  weeklyChallengeEmptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: 420,
  },
  weeklyChallengeAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: `${colors.metcon}33`,
  },
  weeklyChallengeActionText: {
    ...typography.bodySmall,
    color: colors.metcon,
    fontWeight: '700',
  },
  weeklyChallengeYearPanel: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  weeklyChallengeYearIntro: {
    ...typography.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  weeklyChallengeYearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  weeklyChallengeYearCell: {
    width: '23%',
    minWidth: 148,
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    padding: spacing.sm,
    gap: 4,
    minHeight: 108,
  },
  weeklyChallengeYearCellSelected: {
    borderColor: colors.metcon,
    backgroundColor: `${colors.metcon}12`,
  },
  weeklyChallengeYearCellEmpty: {
    borderStyle: 'dashed',
    opacity: 0.85,
  },
  weeklyChallengeYearCellPressed: {
    opacity: 0.88,
  },
  weeklyChallengeYearCellMonth: {
    ...typography.caption,
    color: colors.metcon,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontSize: 10,
  },
  weeklyChallengeYearCellWeek: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  weeklyChallengeYearCellDates: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  weeklyChallengeYearCellHero: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '700',
    marginTop: 2,
  },
  weeklyChallengeYearCellBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
    backgroundColor: `${colors.metcon}22`,
  },
  weeklyChallengeYearCellBadgeText: {
    ...typography.caption,
    color: colors.metcon,
    fontWeight: '700',
    fontSize: 10,
  },
  weeklyChallengeYearCellEmptyText: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
});
