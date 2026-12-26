import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { SessionSheetView } from '@/components/program/SessionSheetView';
import { colors, spacing, typography } from '@/constants/theme';
import { SAMPLE_SESSION_SHEET } from '@/lib/sessionSheet';

/** Las dos pantallas donde aparece la ficha, con el mismo documento de ejemplo. */
export default function SessionSheetPreviewScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Dónde se ve la ficha</Text>

      <View style={styles.frame}>
        <Text style={styles.role}>Atleta</Text>
        <Text style={styles.path}>
          Programas → abre ATHX, Calistenia, Básico u otra programación → pulsa el día. En una
          programación individual: Calendario → la sesión de ese día.
        </Text>
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>Sesión del día</Text>
          <Text style={styles.bannerText}>ATHX · 14 diciembre 2026</Text>
        </View>
        <SessionSheetView sheet={SAMPLE_SESSION_SHEET} />
        <Text style={styles.after}>Debajo sigue el registro del entreno: marcas, vídeos y sensaciones.</Text>
      </View>

      <View style={styles.frame}>
        <Text style={styles.role}>Entrenador</Text>
        <Text style={styles.path}>
          Al editar una programación, pulsa un día del calendario y se abre Vista previa. En una
          programación individual, abre la sesión del atleta: la ficha está arriba del entreno.
        </Text>
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>Vista previa</Text>
          <Text style={styles.bannerText}>
            Así verá el atleta esta sesión. No se guardan marcas ni sensaciones desde aquí.
          </Text>
        </View>
        <SessionSheetView sheet={SAMPLE_SESSION_SHEET} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF7F9',
  },
  content: {
    paddingHorizontal: 20,
    paddingVertical: 28,
    gap: 28,
  },
  pageTitle: {
    ...typography.h1,
    color: colors.text,
  },
  frame: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F3D0DB',
    backgroundColor: colors.white,
  },
  role: {
    ...typography.h2,
    color: '#C23B66',
  },
  path: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  banner: {
    marginTop: spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F3D0DB',
    backgroundColor: '#FFF1F5',
    gap: 2,
  },
  bannerTitle: {
    ...typography.body,
    color: '#C23B66',
    fontWeight: '700',
  },
  bannerText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  after: {
    ...typography.bodySmall,
    color: colors.textMuted,
  },
});
