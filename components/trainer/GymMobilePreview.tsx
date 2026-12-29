import { StyleSheet, View } from 'react-native';

import GymDashboardScreen from '@/app/gym/index';
import GymBookingsScreen from '@/app/gym/bookings';
import GymChatScreen from '@/app/gym/chat/index';
import GymMemberChatScreen from '@/app/gym/chat/[memberId]';
import GymClassesScreen from '@/app/gym/classes';
import GymFinanceScreen from '@/app/gym/finance';
import GymLibraryScreen from '@/app/gym/library';
import GymMemberDetailScreen from '@/app/gym/members/[id]';
import GymMembersScreen from '@/app/gym/members/index';
import GymScheduleScreen from '@/app/gym/schedule';
import GymSettingsScreen from '@/app/gym/settings';
import GymShopScreen from '@/app/gym/shop/index';
import GymShopSalesScreen from '@/app/gym/shop/sales';
import GymTasksScreen from '@/app/gym/tasks';
import GymTrainingCalendarScreen from '@/app/gym/training-calendar';
import GymTrainingScreen from '@/app/gym/training';
import GymTvBoardScreen from '@/app/gym/tv/index';
import GymTvDisplayScreen from '@/app/gym/tv/[workoutId]';
import ProgramsScreen from '@/app/tabs/programs';
import { DevicePreviewPair } from '@/components/trainer/DevicePreviewFrame';
import { GymShell } from '@/components/ui/GymShell';
import { MobileShell } from '@/components/ui/MobileShell';
import { colors } from '@/constants/theme';
import { EmbeddedRouteParamsProvider } from '@/hooks/useEmbeddedRouteParams';
import { GymMobilePreviewProvider, useGymMobilePreviewMode } from '@/hooks/useGymMobilePreview';
import type { GymPreviewRoute } from '@/lib/gymMobilePreviewRoutes';

function renderGymPreviewRoute(route: GymPreviewRoute) {
  switch (route.name) {
    case 'dashboard':
      return <GymDashboardScreen />;
    case 'finance':
      return <GymFinanceScreen />;
    case 'shop':
      return <GymShopScreen />;
    case 'shop-sales':
      return <GymShopSalesScreen />;
    case 'bookings':
      return <GymBookingsScreen />;
    case 'schedule':
      return <GymScheduleScreen />;
    case 'tasks':
      return <GymTasksScreen />;
    case 'members':
      return (
        <EmbeddedRouteParamsProvider params={{ tab: route.tab }}>
          <GymMembersScreen />
        </EmbeddedRouteParamsProvider>
      );
    case 'member':
      return (
        <EmbeddedRouteParamsProvider params={{ id: route.id }}>
          <GymMemberDetailScreen />
        </EmbeddedRouteParamsProvider>
      );
    case 'chat':
      return (
        <EmbeddedRouteParamsProvider params={{ memberId: route.memberId }}>
          <GymChatScreen />
        </EmbeddedRouteParamsProvider>
      );
    case 'chat-thread':
      return (
        <EmbeddedRouteParamsProvider params={{ memberId: route.memberId }}>
          <GymMemberChatScreen />
        </EmbeddedRouteParamsProvider>
      );
    case 'classes':
      return <GymClassesScreen />;
    case 'library':
      return <GymLibraryScreen />;
    case 'training':
      return <GymTrainingScreen />;
    case 'training-calendar':
      return <GymTrainingCalendarScreen />;
    case 'tv':
      return <GymTvBoardScreen />;
    case 'tv-workout':
      return (
        <EmbeddedRouteParamsProvider
          params={{
            workoutId: route.workoutId,
            programName: route.programName,
            dateKey: route.dateKey,
          }}
        >
          <GymTvDisplayScreen />
        </EmbeddedRouteParamsProvider>
      );
    case 'settings':
      return <GymSettingsScreen />;
    case 'programs':
      return <ProgramsScreen />;
    default:
      return <GymDashboardScreen />;
  }
}

function GymPreviewPhone() {
  const { route } = useGymMobilePreviewMode();

  return (
    <View style={styles.phoneBody}>
      <GymShell>{renderGymPreviewRoute(route)}</GymShell>
    </View>
  );
}

export function GymMobilePreviewFrame() {
  return (
    <GymMobilePreviewProvider>
      <DevicePreviewPair
        render={() => (
          <MobileShell bare>
            <GymPreviewPhone />
          </MobileShell>
        )}
      />
    </GymMobilePreviewProvider>
  );
}

const styles = StyleSheet.create({
  phoneBody: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    backgroundColor: colors.background,
  },
});
