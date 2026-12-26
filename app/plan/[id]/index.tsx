import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import { PlanCategoryContent } from '@/components/program/PlanCategoryContent';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { colors, typography } from '@/constants/theme';
import { useAthleteCededAccess } from '@/hooks/useAthleteCededAccess';
import { usePrograms } from '@/hooks/usePrograms';
import { isPlanCategoryAllowedForCededAthlete } from '@/lib/programService';
import { normalizeRouteParam } from '@/lib/routeParams';

export default function PlanCategoryScreen() {
  const params = useLocalSearchParams<{ id?: string | string[]; request?: string | string[] }>();
  const planId = normalizeRouteParam(params.id) ?? '';
  const requestPlan = normalizeRouteParam(params.request) === '1';
  const { isCeded: isCededAthlete } = useAthleteCededAccess();
  const { plans, isLoading, error } = usePrograms();
  const plan = plans.find((item) => item.id === planId);

  if (isLoading && plans.length === 0) {
    return (
      <ScreenWrapper scrollable={false}>
        <ActivityIndicator color={colors.accent} style={styles.loader} />
      </ScreenWrapper>
    );
  }

  if (error) {
    return (
      <ScreenWrapper>
        <Text style={styles.error}>{error}</Text>
      </ScreenWrapper>
    );
  }

  if (!plan || plan.category === 'standard') {
    return <Redirect href="/tabs/programs" />;
  }

  if (isCededAthlete && !isPlanCategoryAllowedForCededAthlete(plan.category)) {
    return <Redirect href="/tabs/programs" />;
  }

  return (
    <>
      <Stack.Screen options={{ title: plan.label }} />
      <PlanCategoryContent planId={planId} plan={plan} requestPlan={requestPlan} />
    </>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  error: { ...typography.bodySmall, color: colors.danger },
});
