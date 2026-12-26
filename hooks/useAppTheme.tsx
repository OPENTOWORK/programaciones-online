import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { APP_THEMES, type AppThemeDefinition, type AppThemeId } from '@/constants/appThemes';
import { getAthleteColors } from '@/constants/athleteColors';
import { applyThemePalette, type AppColorScheme } from '@/constants/theme';

interface AppThemeContextValue {
  scheme: AppColorScheme;
  theme: AppThemeDefinition;
  themeId: AppThemeId;
  nightMode: boolean;
  canChooseTheme: boolean;
  canToggleNightMode: boolean;
  setThemeId: (id: AppThemeId) => void;
  toggleNightMode: () => void;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const athleteColors = getAthleteColors();
  const theme = athleteColors.theme;
  const scheme: AppColorScheme = Platform.OS === 'web' ? theme.scheme : 'light';
  const brand = athleteColors.brand;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    applyThemePalette(theme.scheme, theme.palette, theme.id, brand);
  }, [brand, theme]);

  const value = useMemo(
    () => ({
      scheme,
      theme,
      themeId: theme.id,
      nightMode: false,
      canChooseTheme: false,
      canToggleNightMode: false,
      setThemeId: () => undefined,
      toggleNightMode: () => undefined,
    }),
    [scheme, theme],
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const value = useContext(AppThemeContext);
  if (!value) {
    const theme = getAthleteColors().theme;
    return {
      scheme: theme.scheme,
      theme,
      themeId: theme.id,
      nightMode: false,
      canChooseTheme: false,
      canToggleNightMode: false,
      setThemeId: () => undefined,
      toggleNightMode: () => undefined,
    };
  }
  return value;
}

export { APP_THEMES };
export type { AppThemeId };
