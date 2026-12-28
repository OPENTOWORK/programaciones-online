import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ProtectedPdfPages } from '@/components/workout/ProtectedPdfPages';
import { colors, spacing, typography } from '@/constants/theme';
import { useMobileShellOverlayHost } from '@/hooks/useMobileShellOverlay';
import { createWebPortal } from '@/lib/createWebPortal';
import { loadPdfBytes } from '@/lib/loadPdfBytes';

interface ProtectedPdfViewerProps {
  bytes?: Uint8Array;
  url?: string;
  onClose: () => void;
}

export function ProtectedPdfViewer({ bytes, url, onClose }: ProtectedPdfViewerProps) {
  const overlayHost = useMobileShellOverlayHost();
  const [pages, setPages] = useState<Uint8Array | null>(bytes ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (bytes) {
      setPages(bytes);
      setError(null);
      return;
    }

    let cancelled = false;
    setPages(null);
    setError(null);
    void loadPdfBytes({ url })
      .then((loaded) => {
        if (!cancelled) setPages(loaded);
      })
      .catch(() => {
        if (!cancelled) setError('No se pudo abrir el PDF.');
      });

    return () => {
      cancelled = true;
    };
  }, [bytes, url]);

  const overlay = (
    <View style={styles.overlay}>
      <View style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>PDF del entreno</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Text style={styles.close}>Cerrar</Text>
          </Pressable>
        </View>
        <View style={styles.frame}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!error && !pages ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : null}
          {pages ? <ProtectedPdfPages bytes={pages} /> : null}
        </View>
      </View>
    </View>
  );

  if (overlayHost) return createWebPortal(overlay, overlayHost);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      {overlay}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    padding: spacing.sm,
  },
  sheet: {
    flex: 1,
    maxHeight: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#111318',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#05070C',
  },
  sheetTitle: {
    ...typography.body,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  close: {
    ...typography.bodySmall,
    color: '#00B8D4',
    fontWeight: '700',
  },
  frame: {
    flex: 1,
    minHeight: 420,
    backgroundColor: '#111318',
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    ...typography.bodySmall,
    color: colors.danger,
    textAlign: 'center',
    padding: 16,
  },
});
