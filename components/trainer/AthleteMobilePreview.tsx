import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import HomeScreen from '@/app/tabs/home';
import ProfileScreen from '@/app/tabs/profile';
import ProgramsScreen from '@/app/tabs/programs';
import ProgressScreen from '@/app/tabs/progress';
import TrainerScreen from '@/app/tabs/trainer';
import { AthleteMobilePreviewStack } from '@/components/trainer/AthleteMobilePreviewStack';
import { DevicePreviewPair } from '@/components/trainer/DevicePreviewFrame';
import { AppIcon } from '@/components/ui/AppIcon';
import { AthleteColorStripe } from '@/components/ui/AthleteColorStripe';
import { MobileShell } from '@/components/ui/MobileShell';
import { getAthleteColors } from '@/constants/athleteColors';
import { colors, spacing, typography } from '@/constants/theme';
import type { AppIconName } from '@/constants/icons';
import {
  AthletePreviewProvider,
  useAthletePreviewMode,
  useAthletePreviewNavigation,
  type AthletePreviewTab,
} from '@/hooks/useAthletePreviewMode';
import { CEDED_ATHLETE_MOBILE_PREVIEW_EMAIL } from '@/lib/athleteMobilePreview';
import { useAthleteTabBarHeight } from '@/lib/mobileInsets';

type PreviewTabItem = {
  id: AthletePreviewTab;
  label: string;
  icon: AppIconName;
};

const PREVIEW_TABS: PreviewTabItem[] = [
  { id: 'home', label: 'Inicio', icon: 'home' },
  { id: 'programs', label: 'Programas', icon: 'programs' },
  { id: 'progress', label: 'Progreso', icon: 'progress' },
  { id: 'trainer', label: 'Entrenador', icon: 'trainer' },
  { id: 'profile', label: 'Perfil', icon: 'profile' },
];

function PreviewTabBar() {
  const { activeTab, setActiveTab } = useAthletePreviewMode();

  return (
    <View style={styles.tabBar}>
      <AthleteColorStripe />
      {PREVIEW_TABS.map((tab) => {
        const focused = activeTab === tab.id;
        return (
          <Pressable
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            style={styles.tabItem}
          >
            <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
              <AppIcon
                name={tab.icon}
                size={22}
                color={focused ? colors.accent : colors.textMuted}
                outlined={!focused}
              />
            </View>
            <Text style={[styles.tabLabel, focused && styles.tabLabelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function PreviewTabContent() {
  const { activeTab, simulateCededAthlete, previewSubjectLoading, previewSubject } =
    useAthletePreviewMode();
  const navigation = useAthletePreviewNavigation();
  const route = navigation?.stack[navigation.stack.length - 1];
  const tabBarHeight = useAthleteTabBarHeight();
  const waitingForCededSubject = simulateCededAthlete && previewSubjectLoading;
  const cededSubjectMissing = simulateCededAthlete && !previewSubjectLoading && !previewSubject;
  const showStack = Boolean(route) && !waitingForCededSubject && !cededSubjectMissing;

  const screen = useMemo(() => {
    switch (activeTab) {
      case 'home':
        return <HomeScreen />;
      case 'programs':
        return <ProgramsScreen />;
      case 'progress':
        return <ProgressScreen />;
      case 'trainer':
        return <TrainerScreen />;
      case 'profile':
        return <ProfileScreen />;
      default:
        return <HomeScreen />;
    }
  }, [activeTab]);

  return (
    <View style={styles.phoneBody}>
      <View style={[styles.phoneContent, { paddingBottom: tabBarHeight }]}>
        {waitingForCededSubject ? (
          <View style={styles.previewLoader}>
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        ) : cededSubjectMissing ? (
          <View style={styles.previewLoader}>
            <Text style={styles.previewLoaderText}>
              No se encontró el atleta {CEDED_ATHLETE_MOBILE_PREVIEW_EMAIL}.
            </Text>
          </View>
        ) : showStack && route ? (
          <AthleteMobilePreviewStack route={route} onBack={() => navigation?.pop()} />
        ) : (
          screen
        )}
      </View>
      <View style={styles.tabBarWrap}>
        <PreviewTabBar />
      </View>
    </View>
  );
}

export function AthleteMobilePreview({ ceded = false }: { ceded?: boolean }) {
  const { palette } = getAthleteColors().theme;

  return (
    <View style={styles.page}>
      <AthletePreviewProvider ceded={ceded}>
        <View style={styles.previewArea}>
          <DevicePreviewPair
            screen={{ background: palette.background, content: palette.text }}
            render={() => (
              <MobileShell bare>
                <PreviewTabContent />
              </MobileShell>
            )}
          />
        </View>
      </AthletePreviewProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    minHeight: 0,
    gap: spacing.sm,
  },
  previewArea: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    paddingBottom: spacing.sm,
  },
  phoneBody: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    position: 'relative',
    backgroundColor: colors.background,
  },
  phoneContent: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  previewLoader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
  },
  previewLoaderText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  tabBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 8,
    width: '100%',
    position: 'relative',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    cursor: 'pointer',
  },
  tabIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconWrapActive: {
    transform: [{ scale: 1.05 }],
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
    color: colors.textMuted,
  },
  tabLabelActive: {
    color: colors.accent,
  },
});
