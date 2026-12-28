import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ProtectedPdfViewer } from '@/components/workout/ProtectedPdfViewer';
import { borderRadius, colors, typography, withAlpha } from '@/constants/theme';
import { fontUiSemibold } from '@/constants/fonts';
import { buildWorkoutPdf } from '@/lib/buildWorkoutPdf';
import { workoutPdfFromSource, type WorkoutPdfSource } from '@/lib/workoutPdfContent';

interface WorkoutPdfButtonProps {
  source: WorkoutPdfSource;
}

export function WorkoutPdfButton({ source }: WorkoutPdfButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);

  const open = async () => {
    setError(null);
    setLoading(true);
    try {
      const document = workoutPdfFromSource(source);
      const bytes = await buildWorkoutPdf(document);
      setPdfBytes(bytes);
    } catch {
      setError('No se pudo abrir el PDF del entreno.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => void open()}
        disabled={loading}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Ver PDF"
      >
        {loading ? (
          <ActivityIndicator color={colors.accent} size="small" />
        ) : (
          <Text style={styles.buttonText}>Ver PDF</Text>
        )}
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {pdfBytes ? <ProtectedPdfViewer bytes={pdfBytes} onClose={() => setPdfBytes(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 4,
  },
  button: {
    minHeight: 36,
    minWidth: 88,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, '55'),
    backgroundColor: withAlpha(colors.accent, '14'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.accent,
    fontSize: 13,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
  },
});
