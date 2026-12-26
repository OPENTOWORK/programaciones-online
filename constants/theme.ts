import { Platform, type ViewStyle } from 'react-native';

export type AppColorScheme = 'light' | 'dark';

export const APP_COLOR_SCHEME_STORAGE_KEY = 'app-color-scheme';

/** Colores que cambian entre claro y oscuro. */
/** Paleta de marca Training ProgLine. */
export const brandColors = {
  /** Naranja cobre/ámbar del logo (sin tono neón). */
  orange: '#D4844A',
  orangeDark: '#A85F2E',
  orangeLight: '#E8A86A',
  orangeGlow: '#F0B87A',
  /** Título principal de servicio (Personal, Training…). */
  orangeHighlight: '#FFA23A',
  /** Botón de acción: naranja intenso (más fuerte que el título). */
  orangeAction: '#FF6A00',
  /** Naranja rojizo para apartados de sesión (calendario, resúmenes). */
  orangeRed: '#FF4A12',
  /** Subtítulo y descripción: naranja visible pero por debajo del título. */
  orangeSecondary: '#E08A45',
  /** Plateado cepillado del logo Training ProgLine. */
  silver: '#CDD3DB',
  silverLight: '#EEF1F5',
  silverMid: '#B5BDC8',
  silverDark: '#8B95A3',
  silverDeep: '#6E7886',
} as const;

export type ThemeSurfacePalette = {
  background: string;
  surface: string;
  surfaceLight: string;
  surfaceGhost: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  overlay: string;
  accent: string;
  accentDark: string;
};

const THEME_CSS_VARS = {
  background: '--app-background',
  surface: '--app-surface',
  surfaceLight: '--app-surface-light',
  surfaceGhost: '--app-surface-ghost',
  border: '--app-border',
  text: '--app-text',
  textSecondary: '--app-text-secondary',
  textMuted: '--app-text-muted',
  overlay: '--app-overlay',
  accent: '--app-accent',
  accentDark: '--app-accent-dark',
} as const;

export const darkSurfacePalette: ThemeSurfacePalette = {
  background: '#0F1419',
  surface: '#1A2332',
  surfaceLight: '#243044',
  surfaceGhost: 'rgba(255, 255, 255, 0.03)',
  border: '#2D3A4F',
  text: '#F0F4F8',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  overlay: 'rgba(0, 0, 0, 0.6)',
  accent: brandColors.orange,
  accentDark: brandColors.orangeDark,
};

export const lightSurfacePalette: ThemeSurfacePalette = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  surfaceLight: '#EEF1F6',
  surfaceGhost: 'rgba(15, 23, 42, 0.04)',
  border: '#D8DEE9',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  overlay: 'rgba(15, 20, 25, 0.45)',
  accent: brandColors.orange,
  accentDark: brandColors.orangeDark,
};

export function paletteForScheme(scheme: AppColorScheme): ThemeSurfacePalette {
  return scheme === 'light' ? lightSurfacePalette : darkSurfacePalette;
}

const BRAND_COLOR_ROLES = [
  'title',
  'titleGlow',
  'tag',
  'body',
  'card',
  'cardBorder',
  'action',
  'actionInk',
  'button',
  'buttonEdge',
  'buttonShadow',
  'onButton',
  'price',
  'pill',
  'pillBorder',
  'inactive',
  'trial',
  'rest',
] as const;

/** Papeles de los colores de marca (naranjas de planes, botones…) que una paleta puede cambiar. */
export type BrandColorRole = (typeof BRAND_COLOR_ROLES)[number];

export type BrandColorOverrides = Partial<Record<BrandColorRole, string>>;

function brandCssVar(role: BrandColorRole) {
  return `--app-brand-${role.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

/** Rosa y blanco del atleta en la app instalada. En web el atleta usa las variables CSS. */
const nativeAthleteBrand: BrandColorOverrides = {
  title: '#C23B66',
  titleGlow: 'transparent',
  tag: '#C23B66',
  body: '#6E5560',
  card: '#FFFFFF',
  cardBorder: '#F3D0DB',
  action: '#E07090',
  actionInk: '#C23B66',
  button: '#E07090',
  buttonEdge: '#C23B66',
  buttonShadow: 'rgba(224, 112, 144, 0.35)',
  onButton: '#FFFFFF',
  price: '#C23B66',
  pill: '#FFF1F5',
  pillBorder: '#F3C2D0',
  inactive: '#E4D5DB',
  trial: '#C23B66',
  rest: '#C23B66',
};

/** Color de marca: en web lo pisa la paleta activa; en la app instalada es el rosa del atleta. */
export function brandColor(role: BrandColorRole, fallback: string) {
  if (Platform.OS === 'web') return `var(${brandCssVar(role)}, ${fallback})`;
  return nativeAthleteBrand[role] ?? fallback;
}

export function brandCssVars(overrides: BrandColorOverrides = {}): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const role of BRAND_COLOR_ROLES) {
    const value = overrides[role];
    if (value) vars[brandCssVar(role)] = value;
  }
  return vars;
}

export function cssVarsFromPalette(palette: ThemeSurfacePalette): Record<string, string> {
  return {
    [THEME_CSS_VARS.background]: palette.background,
    [THEME_CSS_VARS.surface]: palette.surface,
    [THEME_CSS_VARS.surfaceLight]: palette.surfaceLight,
    [THEME_CSS_VARS.surfaceGhost]: palette.surfaceGhost,
    [THEME_CSS_VARS.border]: palette.border,
    [THEME_CSS_VARS.text]: palette.text,
    [THEME_CSS_VARS.textSecondary]: palette.textSecondary,
    [THEME_CSS_VARS.textMuted]: palette.textMuted,
    [THEME_CSS_VARS.overlay]: palette.overlay,
    [THEME_CSS_VARS.accent]: palette.accent,
    [THEME_CSS_VARS.accentDark]: palette.accentDark,
  };
}

export function rootThemeCss(scheme: AppColorScheme = 'dark') {
  const vars = cssVarsFromPalette(paletteForScheme(scheme));
  const body = Object.entries(vars)
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');
  return `:root { color-scheme: ${scheme}; ${body} }`;
}

/** Nombres de las variables de marca, para poder quitarlas al cambiar de paleta. */
export function brandCssVariableNames() {
  return BRAND_COLOR_ROLES.map(brandCssVar);
}

export function applyThemePalette(
  scheme: AppColorScheme,
  palette: ThemeSurfacePalette,
  themeId: string = scheme,
  brand?: BrandColorOverrides,
) {
  if (typeof document === 'undefined') return;

  const vars = { ...cssVarsFromPalette(palette), ...brandCssVars(brand) };
  const root = document.documentElement;

  root.setAttribute('data-theme', themeId);
  root.style.colorScheme = scheme;

  for (const role of BRAND_COLOR_ROLES) {
    root.style.removeProperty(brandCssVar(role));
  }
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }

  document.body.style.background = palette.background;

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  themeMeta?.setAttribute('content', palette.background);

  try {
    window.localStorage.setItem(APP_COLOR_SCHEME_STORAGE_KEY, scheme);
  } catch {
    // ignore storage failures
  }
}

export function applyAppColorScheme(scheme: AppColorScheme) {
  applyThemePalette(scheme, paletteForScheme(scheme));
}

/** Aísla la paleta de un contenedor (p. ej. vista móvil del atleta) sin cambiar el tema global. */
export function scopedThemeContainerStyle(
  palette: ThemeSurfacePalette,
  scheme: AppColorScheme = 'dark',
  brand?: BrandColorOverrides,
): ViewStyle {
  if (Platform.OS !== 'web') {
    return {
      flex: 1,
      minHeight: 0,
      backgroundColor: palette.background,
    };
  }

  return {
    flex: 1,
    minHeight: 0,
    backgroundColor: palette.background,
    colorScheme: scheme,
    ...cssVarsFromPalette(palette),
    ...brandCssVars(brand),
  } as ViewStyle;
}

function themeToken(cssVar: string, fallback: string) {
  return Platform.OS === 'web' ? `var(${cssVar})` : fallback;
}

/** Convierte un color de tema + alpha hex en un valor usable en web (CSS vars) y nativo. */
export function withAlpha(color: string, hexAlpha: string) {
  if (color.startsWith('var(')) {
    const pct = Math.round((parseInt(hexAlpha, 16) / 255) * 100);
    // Prefijo var() para que react-native-web no descarte color-mix.
    return `var(--app-alpha, color-mix(in srgb, ${color} ${pct}%, transparent))`;
  }
  return `${color}${hexAlpha}`;
}

const nativeAthleteSurface: ThemeSurfacePalette = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceLight: '#FFF1F5',
  surfaceGhost: 'rgba(194, 59, 102, 0.06)',
  border: '#F3D0DB',
  text: '#241820',
  textSecondary: '#6E5560',
  textMuted: '#8C7380',
  overlay: 'rgba(36, 24, 32, 0.4)',
  accent: '#E07090',
  accentDark: '#C23B66',
};

/** Rosa y blanco de la web pública y del atleta, antes de que cargue la sesión. */
export function publicWebCssVars(): Record<string, string> {
  return { ...cssVarsFromPalette(nativeAthleteSurface), ...brandCssVars(nativeAthleteBrand) };
}

export function publicWebRootCss() {
  const body = Object.entries(publicWebCssVars())
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');
  return `:root { color-scheme: light; ${body} }`;
}

export const colors = {
  background: themeToken(THEME_CSS_VARS.background, nativeAthleteSurface.background),
  surface: themeToken(THEME_CSS_VARS.surface, nativeAthleteSurface.surface),
  surfaceLight: themeToken(THEME_CSS_VARS.surfaceLight, nativeAthleteSurface.surfaceLight),
  surfaceGhost: themeToken(THEME_CSS_VARS.surfaceGhost, nativeAthleteSurface.surfaceGhost),
  border: themeToken(THEME_CSS_VARS.border, nativeAthleteSurface.border),
  text: themeToken(THEME_CSS_VARS.text, nativeAthleteSurface.text),
  textSecondary: themeToken(THEME_CSS_VARS.textSecondary, nativeAthleteSurface.textSecondary),
  textMuted: themeToken(THEME_CSS_VARS.textMuted, nativeAthleteSurface.textMuted),
  overlay: themeToken(THEME_CSS_VARS.overlay, nativeAthleteSurface.overlay),
  accent: themeToken(THEME_CSS_VARS.accent, nativeAthleteSurface.accent),
  accentDark: themeToken(THEME_CSS_VARS.accentDark, nativeAthleteSurface.accentDark),
  /** Naranja rojizo para apartados de sesión (p. ej. «Parte principal»). */
  accentVivid: brandColors.orangeRed,
  /** En la web es el rosa de la paleta. En la app sigue siendo el azul de apoyo. */
  accentBlue: Platform.OS === 'web' ? '#C23B66' : '#00B8D4',
  /** Naranja claro de marca para activación y avisos. */
  activation: brandColors.orangeLight,
  /** Azul para las sesiones de metcon. */
  metcon: '#4C9AFF',
  /** Azul apagado para los días de descanso. */
  restDay: '#7C9CBF',
  warning: brandColors.orangeLight,
  danger: '#FF5252',
  success: '#4ADE80',
  white: '#FFFFFF',
  black: '#000000',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
};

export const typography = {
  h1: { fontSize: 28, fontWeight: '700' as const, lineHeight: 34 },
  h2: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  h3: { fontSize: 18, fontWeight: '600' as const, lineHeight: 24 },
  body: { fontSize: 16, fontWeight: '400' as const, lineHeight: 22 },
  bodySmall: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
  button: { fontSize: 16, fontWeight: '600' as const, lineHeight: 20 },
};

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
};

export const levelColors = {
  principiante: '#4ADE80',
  intermedio: Platform.OS === 'web' ? '#C23B66' : brandColors.orangeLight,
  avanzado: '#FF5252',
};

export const statusColors = {
  disponible: colors.accent,
  activa: colors.accent,
  bloqueada: '#64748B',
  personalizada: '#B388FF',
};

export const goalLabels = {
  fuerza: 'Fuerza',
  hipertrofia: 'Hipertrofia',
  'pérdida de grasa': 'Pérdida de grasa',
  rendimiento: 'Rendimiento',
  movilidad: 'Movilidad',
};

export const categoryLabels = {
  standard: 'Base · Training',
  hype: 'Training · Performance',
  personalized: 'Personal · Coaching',
  nutrition: 'Nutrition · Plan',
  home_training: 'Home · Coaching',
  gym_training: 'Gym · Programming',
};
