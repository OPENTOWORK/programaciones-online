import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/constants/theme';
import type { SessionSheet, SessionSheetBlock } from '@/lib/sessionSheet';
import { formatWorkoutNoteText } from '@/lib/workoutDisplayFormat';

const INK = '#241820';
const PINK = '#C23B66';
const PINK_SOFT = '#FFF1F5';
const LINE = '#F3D0DB';

interface SessionSheetViewProps {
  sheet: SessionSheet;
  /** Cabe en la columna de un día del calendario. */
  compact?: boolean;
}

function BlockBody({ block, compact = false }: { block: SessionSheetBlock; compact?: boolean }) {
  return (
    <View style={styles.blockBody}>
      {block.intro ? <Text style={styles.intro}>{block.intro}</Text> : null}

      {block.exercises && block.exercises.length > 0 && compact ? (
        <View style={styles.compactExercises}>
          {block.exercises.map((exercise, index) => (
            <View key={`${exercise.name}-${index}`} style={styles.compactExercise}>
              <Text style={styles.compactExerciseName}>{exercise.name}</Text>
              <Text style={styles.compactExerciseMeta}>
                {[exercise.prescription, exercise.effort ? `RPE ${exercise.effort}` : '', exercise.rest]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {block.exercises && block.exercises.length > 0 && !compact ? (
        <View style={styles.table}>
          <View style={styles.tableHead}>
            <Text style={[styles.headCell, styles.exerciseCol]}>Ejercicio</Text>
            <Text style={[styles.headCell, styles.prescriptionCol]}>Series × reps</Text>
            <Text style={[styles.headCell, styles.effortCol]}>RPE</Text>
            <Text style={[styles.headCell, styles.restCol]}>Descanso</Text>
          </View>
          {block.exercises.map((exercise, index) => (
            <View key={`${exercise.name}-${index}`} style={styles.tableRow}>
              <Text style={[styles.cell, styles.exerciseCol, styles.exerciseName]}>{exercise.name}</Text>
              <Text style={[styles.cell, styles.prescriptionCol]}>{exercise.prescription}</Text>
              <Text style={[styles.cell, styles.effortCol]}>{exercise.effort ?? '—'}</Text>
              <Text style={[styles.cell, styles.restCol]}>{exercise.rest ?? '—'}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {block.rounds && block.rounds.length > 0 ? (
        <View style={styles.roundList}>
          {block.rounds.map((round, index) => (
            <View key={`${round.label}-${index}`} style={styles.roundRow}>
              <View style={styles.roundCopy}>
                <Text style={styles.roundLabel}>{round.label}</Text>
                <Text style={styles.roundDetail}>{round.detail}</Text>
              </View>
              {round.mark ? <Text style={styles.roundMark}>{round.mark}</Text> : null}
            </View>
          ))}
          {block.closing ? <Text style={styles.roundTotal}>{block.closing}</Text> : null}
        </View>
      ) : null}

      {block.ladder ? (
        <View style={styles.table}>
          <View style={styles.tableHead}>
            {block.ladder.headers.map((header, index) => (
              <Text key={`${header}-${index}`} style={[styles.headCell, styles.ladderCol]}>
                {header}
              </Text>
            ))}
          </View>
          {block.ladder.rows.map((row, rowIndex) => (
            <View key={`${row.join('|')}-${rowIndex}`} style={styles.tableRow}>
              {row.map((cell, cellIndex) => (
                <Text key={`${cell}-${cellIndex}`} style={[styles.cell, styles.ladderCol]}>
                  {cell}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}

      {block.notes?.map((note, index) => (
        <Text key={`${note}-${index}`} style={styles.note}>
          {formatWorkoutNoteText(note)}
        </Text>
      ))}

      {block.closing && !block.rounds ? <Text style={styles.closing}>{block.closing}</Text> : null}
    </View>
  );
}

/** Ficha de la sesión. Se ve en pantalla y no ofrece descarga. */
export function SessionSheetView({ sheet, compact = false }: SessionSheetViewProps) {
  const meta = [sheet.dateLabel, sheet.duration].filter(Boolean).join('  ·  ');

  return (
    <View
      style={[styles.page, compact && styles.pageCompact]}
      dataSet={{ sessionSheet: 'true' }}
      // En la web se evita el menú de guardar imagen o copiar el bloque.
      {...(Platform.OS === 'web'
        ? ({
            onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
          } as object)
        : null)}
    >
      <Text style={[styles.brand, compact && styles.brandCompact]}>
        {sheet.brand} <Text style={styles.brandMark}>/ {sheet.program}</Text>
      </Text>
      <Text style={[styles.title, compact && styles.titleCompact]}>{sheet.title}</Text>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}

      {sheet.blocks.map((block) => (
        <View key={block.index} style={styles.block}>
          <View style={styles.blockHead}>
            <Text style={styles.blockIndex}>{block.index}</Text>
            <Text style={styles.blockTitle}>{block.title}</Text>
            {block.timing ? <Text style={styles.blockTiming}>{block.timing}</Text> : null}
          </View>
          <BlockBody block={block} compact={compact} />
        </View>
      ))}

      {compact ? null : <Text style={styles.footer}>Documento de la sesión. No se puede descargar.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 18,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    marginBottom: spacing.lg,
    gap: spacing.md,
    ...(Platform.OS === 'web'
      ? ({ userSelect: 'none', WebkitUserSelect: 'none' } as object)
      : null),
  },
  pageCompact: {
    maxWidth: '100%',
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    marginBottom: 0,
    gap: spacing.sm,
  },
  brandCompact: {
    letterSpacing: 0.6,
    fontSize: 10,
  },
  titleCompact: {
    fontSize: 16,
    lineHeight: 20,
  },
  compactExercises: {
    gap: spacing.xs,
  },
  compactExercise: {
    gap: 2,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: LINE,
  },
  compactExerciseName: {
    ...typography.bodySmall,
    color: INK,
    fontWeight: '700',
  },
  compactExerciseMeta: {
    ...typography.caption,
    color: '#6E5560',
  },
  brand: {
    ...typography.caption,
    color: PINK,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  brandMark: {
    color: INK,
  },
  title: {
    ...typography.h1,
    color: INK,
    fontSize: 32,
    lineHeight: 38,
  },
  meta: {
    ...typography.bodySmall,
    color: '#6E5560',
    marginTop: -spacing.sm,
  },
  block: {
    borderTopWidth: 1,
    borderTopColor: LINE,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  blockHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  blockIndex: {
    ...typography.caption,
    color: PINK,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  blockTitle: {
    ...typography.h3,
    color: INK,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  blockTiming: {
    ...typography.bodySmall,
    color: PINK,
    fontWeight: '700',
  },
  blockBody: {
    gap: spacing.sm,
  },
  intro: {
    ...typography.body,
    color: INK,
  },
  table: {
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tableHead: {
    flexDirection: 'row',
    backgroundColor: PINK_SOFT,
    borderBottomWidth: 1,
    borderBottomColor: LINE,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: LINE,
    backgroundColor: colors.white,
  },
  headCell: {
    ...typography.caption,
    color: PINK,
    fontWeight: '800',
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
  },
  cell: {
    ...typography.bodySmall,
    color: INK,
    paddingHorizontal: spacing.sm,
    paddingVertical: 12,
  },
  exerciseCol: { flex: 2.2 },
  prescriptionCol: { flex: 1 },
  effortCol: { flex: 0.6 },
  restCol: { flex: 1 },
  ladderCol: { flex: 1 },
  exerciseName: { fontWeight: '700' },
  roundList: { gap: spacing.sm },
  roundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: 12,
    backgroundColor: PINK_SOFT,
  },
  roundCopy: { flex: 1, gap: 2 },
  roundLabel: { ...typography.body, color: INK, fontWeight: '700' },
  roundDetail: { ...typography.bodySmall, color: '#6E5560' },
  roundMark: { ...typography.body, color: PINK, fontWeight: '800' },
  roundTotal: {
    ...typography.body,
    color: PINK,
    fontWeight: '800',
    textAlign: 'right',
  },
  note: {
    ...typography.bodySmall,
    color: '#6E5560',
    lineHeight: 20,
  },
  closing: {
    ...typography.bodySmall,
    color: INK,
    fontWeight: '600',
  },
  footer: {
    ...typography.caption,
    color: '#8C7380',
    borderTopWidth: 1,
    borderTopColor: LINE,
    paddingTop: spacing.sm,
  },
});
