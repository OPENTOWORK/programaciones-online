import { useRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { BlockLoadField } from '@/components/workout/BlockLoadField';
import { borderRadius, colors, spacing, typography, withAlpha } from '@/constants/theme';
import { useMobileShellOverlayHost } from '@/hooks/useMobileShellOverlay';
import { createWebPortal } from '@/lib/createWebPortal';
import { parseBlockItemForDisplay } from '@/lib/workoutDisplayFormat';
import type { ChecklistItem } from '@/lib/sessionChecklist';
import type { SessionBlockComment } from '@/lib/sessionBlockCommentService';

interface SessionResultsPanelProps {
  items: ChecklistItem[];
  commentsByKey: Map<string, SessionBlockComment>;
  completedItems?: Record<string, boolean>;
  open: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  savingBlockKey?: string | null;
  onToggle: () => void;
  onToggleItem?: (itemKey: string) => void;
  onToggleItems?: (keys: string[], checked: boolean) => void;
  onSaveLoad: (itemKey: string, result: string) => void;
}

export function SessionResultsPanel({
  items,
  commentsByKey,
  completedItems,
  open,
  readOnly = false,
  disabled = false,
  savingBlockKey,
  onToggle,
  onToggleItem,
  onToggleItems,
  onSaveLoad,
}: SessionResultsPanelProps) {
  const overlayHost = useMobileShellOverlayHost();
  const drafts = useRef<Record<string, string>>({});

  if (items.length === 0) return null;
  if (readOnly && !items.some((item) => commentsByKey.get(item.key)?.result || completedItems?.[item.key])) {
    return null;
  }

  const keys = items.map((item) => item.key);
  const allChecked = keys.length > 0 && keys.every((key) => completedItems?.[key]);
  const persistAndClose = () => {
    if (!readOnly && !disabled) {
      for (const item of items) {
        const next = drafts.current[item.key];
        if (next == null) continue;
        const current = commentsByKey.get(item.key)?.result ?? '';
        if (next === current) continue;
        onSaveLoad(item.key, next);
      }
    }
    onToggle();
  };
  const overlay = (
    <Pressable style={styles.overlay} onPress={persistAndClose}>
      <Pressable style={styles.card} onPress={(event) => event.stopPropagation()}>
        <View style={styles.header}>
          <Text style={styles.title}>{readOnly ? 'Resultados' : 'Apuntar resultados'}</Text>
          <Pressable onPress={persistAndClose} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Text style={styles.close}>Cerrar</Text>
          </Pressable>
        </View>

        {!readOnly && onToggleItems ? (
          <Pressable
            onPress={() => onToggleItems(keys, !allChecked)}
            style={styles.markAll}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allChecked }}
            accessibilityLabel={allChecked ? 'Desmarcar todos los ejercicios' : 'Marcar todos los ejercicios'}
          >
            <View style={[styles.checkbox, allChecked && styles.checkboxChecked]}>
              {allChecked ? <Text style={styles.checkmark}>✓</Text> : null}
            </View>
            <Text style={styles.markAllText}>{allChecked ? 'Desmarcar todas' : 'Marcar todas'}</Text>
          </Pressable>
        ) : null}

        <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
          {items.map((item) => {
            const display = parseBlockItemForDisplay(item.label);
            const name = display.name || item.label;
            const detail = [display.quantity, display.load].filter(Boolean).join(' · ');
            const checked = Boolean(completedItems?.[item.key]);
            return (
              <View key={item.key} style={styles.row}>
                <Pressable
                  onPress={() => onToggleItem?.(item.key)}
                  disabled={readOnly || !onToggleItem}
                  style={styles.checkRow}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={`Marcar ${name}`}
                >
                  <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                    {checked ? <Text style={styles.checkmark}>✓</Text> : null}
                  </View>
                  <View style={styles.copy}>
                    <Text style={[styles.name, checked && styles.nameChecked]} numberOfLines={2}>
                      {name}
                    </Text>
                    {detail ? (
                      <Text style={styles.detail} numberOfLines={2}>
                        {detail}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
                <BlockLoadField
                  blockKey={item.key}
                  blockLabel={name}
                  prescription={item.label}
                  comment={commentsByKey.get(item.key)}
                  readOnly={readOnly}
                  disabled={disabled}
                  isSaving={savingBlockKey === item.key}
                  variant="form"
                  onSaveLoad={(result) => onSaveLoad(item.key, result)}
                  onDraftChange={(result) => {
                    drafts.current[item.key] = result;
                  }}
                />
              </View>
            );
          })}
        </ScrollView>

        {!readOnly ? (
          <Button title="Guardar" onPress={persistAndClose} disabled={disabled} />
        ) : null}
      </Pressable>
    </Pressable>
  );

  const containedOverlay = open && overlayHost ? createWebPortal(overlay, overlayHost) : null;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onToggle}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={readOnly ? 'Ver resultados' : 'Apuntar resultados'}
      >
        <Text style={styles.buttonText}>{readOnly ? 'Ver resultados' : 'Apuntar resultados'}</Text>
      </Pressable>

      {containedOverlay}
      {overlayHost ? null : (
        <Modal visible={open} transparent animationType="fade" onRequestClose={persistAndClose}>
          {overlay}
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.sm,
  },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: withAlpha(colors.accent, '14'),
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, '40'),
    borderRadius: borderRadius.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  buttonText: {
    ...typography.bodySmall,
    color: colors.accent,
    fontWeight: '700',
  },
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
  },
  close: {
    ...typography.bodySmall,
    color: colors.accent,
    fontWeight: '700',
  },
  markAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  markAllText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  scroll: {
    flexGrow: 0,
  },
  panel: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  row: {
    gap: 6,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  checkmark: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  name: {
    ...typography.bodySmall,
    color: colors.text,
    fontWeight: '700',
  },
  nameChecked: {
    color: colors.textMuted,
  },
  detail: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
