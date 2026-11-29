import { getAppTheme, type AppThemeDefinition } from '@/constants/appThemes';
import type { BrandColorOverrides } from '@/constants/theme';

export type AthleteColorsId = 'night' | 'pastel';

/**
 * Colores del atleta, en la web y en la app instalada.
 * 'pastel' es rosa y blanco; 'night' vuelve a los de siempre.
 */
export const ATHLETE_COLORS_DEFAULT: AthleteColorsId = 'pastel';

export interface AthleteColors {
  id: AthleteColorsId;
  label: string;
  theme: AppThemeDefinition;
  brand?: BrandColorOverrides;
  /** Rosa y blanco, cada uno en su mitad (sin degradado). */
  duo?: readonly [string, string];
}

const PINK = '#E07090';
const PINK_INK = '#C23B66';
const WHITE = '#FFFFFF';

const INK = '#241820';
const INK_SECONDARY = '#6E5560';
const LINE = '#F3D0DB';

const PASTEL_THEME: AppThemeDefinition = {
  id: 'pastel',
  label: 'Rosa y blanco',
  swatch: WHITE,
  scheme: 'light',
  palette: {
    background: WHITE,
    surface: WHITE,
    surfaceLight: '#FFF1F5',
    surfaceGhost: 'rgba(194, 59, 102, 0.06)',
    border: LINE,
    text: INK,
    textSecondary: INK_SECONDARY,
    textMuted: '#8C7380',
    overlay: 'rgba(36, 24, 32, 0.4)',
    accent: PINK,
    accentDark: PINK_INK,
  },
  coverTint: 'transparent',
  coverOverlay: ['rgba(15,20,25,0.10)', 'rgba(15,20,25,0.38)', 'rgba(15,20,25,0.58)'],
};

const ATHLETE_COLORS: Record<AthleteColorsId, AthleteColors> = {
  night: {
    id: 'night',
    label: 'Actuales',
    theme: getAppTheme('night'),
  },
  pastel: {
    id: 'pastel',
    label: 'Rosa y blanco',
    theme: PASTEL_THEME,
    brand: {
      title: PINK_INK,
      titleGlow: 'transparent',
      tag: PINK_INK,
      body: INK_SECONDARY,
      card: WHITE,
      cardBorder: LINE,
      action: PINK,
      actionInk: PINK_INK,
      button: PINK,
      buttonEdge: PINK_INK,
      buttonShadow: 'rgba(224, 112, 144, 0.35)',
      onButton: WHITE,
      price: PINK_INK,
      pill: '#FFF1F5',
      pillBorder: '#F3C2D0',
      inactive: '#E4D5DB',
      trial: PINK_INK,
      rest: PINK_INK,
    },
    duo: [PINK, WHITE],
  },
};

export const ATHLETE_COLOR_OPTIONS: AthleteColors[] = [ATHLETE_COLORS.night, ATHLETE_COLORS.pastel];

export function getAthleteColors(id: AthleteColorsId = ATHLETE_COLORS_DEFAULT): AthleteColors {
  return ATHLETE_COLORS[id];
}
