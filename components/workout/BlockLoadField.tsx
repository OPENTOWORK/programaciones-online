import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { borderRadius, colors, spacing, typography, withAlpha } from '@/constants/theme';
import {
  detectResultScheme,
  formatBlockLoad,
  loadAmount,
  parseBlockLoad,
  serializeBlockLoad,
  type BlockLoad,
} from '@/lib/blockLoad';
import type { SessionBlockComment } from '@/lib/sessionBlockCommentService';

interface BlockLoadFieldProps {
  blockKey: string;
  blockLabel?: string;
  prescription?: string;
  comment?: SessionBlockComment;
  readOnly?: boolean;
  disabled?: boolean;
  isSaving?: boolean;
  variant?: 'summary' | 'form';
  onSaveLoad: (result: string) => void;
  onDraftChange?: (result: string) => void;
}

const EMPTY: BlockLoad = { weight: '', sets: '', reps: '' };

export function BlockLoadField({
  blockKey,
  blockLabel,
  prescription,
  comment,
  readOnly = false,
  disabled = false,
  isSaving = false,
  variant = 'form',
  onSaveLoad,
  onDraftChange,
}: BlockLoadFieldProps) {
  const scheme = detectResultScheme(prescription || blockLabel || '');
  const saved = parseBlockLoad(comment?.result) ?? EMPTY;
  const [amount, setAmount] = useState(loadAmount(saved, scheme.unit));
  const [sets, setSets] = useState(saved.sets);
  const [reps, setReps] = useState(saved.reps);
  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;

  useEffect(() => {
    const next = parseBlockLoad(comment?.result) ?? EMPTY;
    setAmount(loadAmount(next, scheme.unit));
    setSets(next.sets);
    setReps(next.reps);
  }, [comment?.result, blockKey, scheme.unit]);

  const serializeCurrent = (nextAmount = amount, nextSets = sets, nextReps = reps) => {
    const nextLoad: BlockLoad =
      scheme.unit === 'kg'
        ? { weight: nextAmount, sets: nextSets, reps: nextReps, label: blockLabel }
        : { weight: '', sets: nextSets, reps: nextReps, amount: nextAmount, unit: scheme.unit, label: blockLabel };
    return serializeBlockLoad(nextLoad);
  };

  useEffect(() => {
    onDraftChangeRef.current?.(serializeCurrent());
  }, [amount, sets, reps, blockLabel, scheme.unit]);

  const commit = () => {
    if (disabled) return;
    const next = serializeCurrent();
    const current = serializeBlockLoad({ ...saved, label: saved.label ?? blockLabel });
    if (next === current) return;
    onSaveLoad(next);
  };

  if (variant === 'summary' || readOnly) {
    const load = parseBlockLoad(comment?.result);
    if (!load) return null;
    return (
      <View style={styles.summaryWrap}>
        <Text style={styles.summary}>{formatBlockLoad(load)}</Text>
      </View>
    );
  }

  const name = blockLabel?.trim();

  return (
    <View style={styles.formWrap}>
      <View style={styles.row}>
        {scheme.showAmount || scheme.showWeight ? (
          <LoadInput
            label={scheme.amountLabel}
            accessibilityLabel={name ? `${scheme.amountLabel} de ${name}` : scheme.amountLabel}
            value={amount}
            disabled={disabled}
            onChange={setAmount}
            onCommit={commit}
          />
        ) : null}
        {scheme.showSets ? (
          <LoadInput
            label="Series"
            accessibilityLabel={name ? `Series de ${name}` : 'Series'}
            value={sets}
            disabled={disabled}
            onChange={setSets}
            onCommit={commit}
          />
        ) : null}
        {scheme.showReps ? (
          <LoadInput
            label="Repes"
            accessibilityLabel={name ? `Repes de ${name}` : 'Repes'}
            value={reps}
            disabled={disabled}
            onChange={setReps}
            onCommit={commit}
          />
        ) : null}
      </View>
      {isSaving ? <Text style={styles.saving}>Guardando…</Text> : null}
    </View>
  );
}

function LoadInput({
  label,
  accessibilityLabel,
  value,
  disabled,
  onChange,
  onCommit,
}: {
  label: string;
  accessibilityLabel: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onCommit: () => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.inputWrap}>
        <TextInput
          value={value}
          onChangeText={onChange}
          onBlur={onCommit}
          onEndEditing={onCommit}
          editable={!disabled}
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, disabled && styles.inputDisabled]}
          accessibilityLabel={accessibilityLabel}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryWrap: {
    paddingBottom: 8,
  },
  summary: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  formWrap: {
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  field: {
    flex: 1,
    gap: 4,
  },
  fieldLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  inputWrap: {
    backgroundColor: withAlpha(colors.accent, '10'),
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, '33'),
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    minHeight: 36,
    justifyContent: 'center',
  },
  input: {
    ...typography.body,
    color: colors.text,
    paddingVertical: 8,
    width: '100%',
  },
  inputDisabled: {
    opacity: 0.7,
  },
  saving: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
