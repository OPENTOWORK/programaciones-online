import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AthleteTrainerChatScreen } from '@/components/chat/AthleteTrainerChatScreen';
import { TrainerClientsTable } from '@/components/trainer/TrainerClientsTable';
import { AppIcon } from '@/components/ui/AppIcon';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { colors, spacing, typography } from '@/constants/theme';
import { useAthletePreviewMode, useEffectiveRole } from '@/hooks/useAthletePreviewMode';
import { useAuth } from '@/hooks/useAuth';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { fetchTeamStaffProfiles, isAdminRole, isTrainerRole } from '@/lib/athleteService';
import { assignAthleteStaff } from '@/lib/trainerCrm';
import type { AthleteSummary } from '@/lib/types';
import { getTrainerAthleteDetailsHref, getTrainerAthleteProfileHref } from '@/lib/navigation';
import { EMPTY_TRAINER_OVERVIEW, fetchTrainerOverview, type TrainerOverview } from '@/lib/trainerOverview';

const TABLE_BREAKPOINT = 900;

function TrainerAthletesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const tableLayout = width >= TABLE_BREAKPOINT;

  const [overview, setOverview] = useState<TrainerOverview>(EMPTY_TRAINER_OVERVIEW);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [staff, setStaff] = useState<AthleteSummary[]>([]);
  const hasLoadedRef = useRef(false);
  const role = useEffectiveRole();
  const admin = isAdminRole(role);

  const loadOverview = useCallback(async () => {
    if (!user?.id) {
      hasLoadedRef.current = false;
      setOverview(EMPTY_TRAINER_OVERVIEW);
      setStaff([]);
      setOverviewLoading(false);
      return;
    }

    const silent = hasLoadedRef.current;
    if (!silent) setOverviewLoading(true);
    try {
      const [nextOverview, nextStaff] = await Promise.all([
        fetchTrainerOverview(user.id, { athleteScope: isAdminRole(role) ? 'all' : 'assigned' }),
        isAdminRole(role) ? fetchTeamStaffProfiles() : Promise.resolve([]),
      ]);
      setOverview(nextOverview);
      setStaff(nextStaff);
      hasLoadedRef.current = true;
    } catch {
      if (!silent) setOverview(EMPTY_TRAINER_OVERVIEW);
    } finally {
      if (!silent) setOverviewLoading(false);
    }
  }, [role, user?.id]);

  useFocusRefresh(loadOverview);

  const openClientCalendar = useCallback(
    (athleteId: string) => {
      router.push(getTrainerAthleteProfileHref(athleteId));
    },
    [router],
  );

  const openClientDetails = useCallback(
    (athleteId: string) => {
      router.push(getTrainerAthleteDetailsHref(athleteId));
    },
    [router],
  );

  return (
    <ScreenWrapper style={styles.screen}>
      <View style={styles.page}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Mis atletas</Text>
          <Pressable
            onPress={() => router.push('/trainer/crm')}
            accessibilityRole="button"
            accessibilityLabel="Abrir CRM atletas"
            style={({ pressed }) => [styles.crmLink, pressed && styles.crmLinkPressed]}
          >
            <AppIcon name="kanban" size={16} color={colors.accent} />
            <Text style={styles.crmLinkText}>Abrir CRM atletas</Text>
          </Pressable>
        </View>

        <View style={styles.listSection}>
          <TrainerClientsTable
            clients={overview.clients}
            loading={overviewLoading}
            wide={tableLayout}
            staff={staff}
            canAssignTrainer={admin}
            onAssignTrainer={
              admin
                ? async (athleteId, staffId) => {
                    const result = await assignAthleteStaff(athleteId, staffId);
                    if (result.error) return result.error;
                    const assigned = staff.find((member) => member.id === staffId);
                    setOverview((current) => ({
                      ...current,
                      clients: current.clients.map((client) =>
                        client.athlete.id === athleteId
                          ? {
                              ...client,
                              assignedTrainerId: staffId,
                              assignedTrainerName: assigned?.name,
                            }
                          : client,
                      ),
                    }));
                    void loadOverview();
                    return undefined;
                  }
                : undefined
            }
            onOpenClient={openClientCalendar}
            onOpenClientDetails={openClientDetails}
            onOpenClientCalendar={openClientCalendar}
          />
        </View>
      </View>
    </ScreenWrapper>
  );
}

export default function TrainerScreen() {
  const preview = useAthletePreviewMode();
  const role = useEffectiveRole();

  if (isTrainerRole(role) && !preview.enabled) {
    return <TrainerAthletesScreen />;
  }

  return <AthleteTrainerChatScreen />;
}

const styles = StyleSheet.create({
  screen: {
    paddingBottom: spacing.xl,
  },
  page: {
    gap: spacing.lg,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  title: {
    ...typography.h1,
    color: colors.text,
  },
  crmLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  crmLinkPressed: {
    opacity: 0.75,
  },
  crmLinkText: {
    ...typography.bodySmall,
    color: colors.accent,
    fontWeight: '600',
  },
  listSection: {
    gap: spacing.sm,
  },
});
