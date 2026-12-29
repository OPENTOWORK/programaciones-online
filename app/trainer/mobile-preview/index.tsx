import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AthleteMobilePreview } from '@/components/trainer/AthleteMobilePreview';
import { GymMobilePreviewFrame } from '@/components/trainer/GymMobilePreview';
import {
  MobilePreviewAudienceBar,
  type MobilePreviewAudience,
} from '@/components/trainer/MobilePreviewAudienceBar';
import { TrainerMobilePreviewFrame } from '@/components/trainer/TrainerMobilePreview';
import { HeaderBackButton } from '@/components/ui/HeaderBackButton';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { colors, spacing, typography } from '@/constants/theme';
import { StaffPreviewRoleProvider } from '@/hooks/useStaffPreviewRole';

const COPY: Record<MobilePreviewAudience, { title: string; subtitle: string }> = {
  normal: {
    title: 'Vista móvil del atleta',
    subtitle:
      'Así ven la app los atletas en el móvil. Esta es la vista que se abre al entrar. Los atletas cedidos a un entrenador no ven gimnasios y en programas solo tienen nutrición.',
  },
  ceded: {
    title: 'Vista móvil del atleta cedido',
    subtitle:
      'Así ve la app un atleta cedido a un entrenador. No ve gimnasios y en programas solo tiene nutrición. Se muestra la programación de estoicoycalistenico@gmail.com.',
  },
  trainer: {
    title: 'Vista móvil del entrenador',
    subtitle:
      'Así se ve la app cuando el entrenador entra desde el móvil: inicio, planes, atletas asignados, chats y perfil.',
  },
  direction: {
    title: 'Vista móvil de dirección',
    subtitle:
      'Así se ve la app cuando dirección entra desde el móvil: todos los atletas, soporte, gimnasios y el CRM de entrenadores.',
  },
  gym: {
    title: 'Vista móvil del gimnasio',
    subtitle:
      'Así se ve el panel del gimnasio en el móvil: menú, panel de control, miembros, reservas, horario y el resto del CRM.',
  },
};

export default function TrainerMobilePreviewScreen() {
  const [audience, setAudience] = useState<MobilePreviewAudience>('normal');
  const copy = COPY[audience];

  return (
    <ScreenWrapper scrollable={false} padded={false}>
      <View style={styles.page}>
        <View style={styles.intro}>
          <View style={styles.backRow}>
            <HeaderBackButton />
          </View>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>
          <MobilePreviewAudienceBar value={audience} onChange={setAudience} />
        </View>

        <View style={styles.previewArea}>
          {audience === 'normal' || audience === 'ceded' ? (
            <AthleteMobilePreview ceded={audience === 'ceded'} />
          ) : null}
          {audience === 'trainer' ? (
            <StaffPreviewRoleProvider role="entrenador">
              <TrainerMobilePreviewFrame />
            </StaffPreviewRoleProvider>
          ) : null}
          {audience === 'direction' ? (
            <StaffPreviewRoleProvider role="administrador">
              <TrainerMobilePreviewFrame />
            </StaffPreviewRoleProvider>
          ) : null}
          {audience === 'gym' ? <GymMobilePreviewFrame /> : null}
        </View>
      </View>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    minHeight: 0,
    gap: spacing.lg,
    paddingVertical: spacing.lg,
  },
  intro: {
    gap: spacing.xs,
    maxWidth: 760,
    paddingHorizontal: spacing.lg,
  },
  backRow: {
    alignSelf: 'flex-start',
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  previewArea: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    paddingBottom: spacing.sm,
  },
});
