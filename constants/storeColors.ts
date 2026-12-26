import { Platform } from 'react-native';

const web = Platform.OS === 'web';

/** Pantallas de compra. En la web usan el rosa y blanco del resto. En la app, azul cielo y rosa coral. */
export const storeColors = {
  background: '#FFFFFF',
  surface: web ? '#FFF1F5' : '#F7FAFC',
  border: web ? '#F3D0DB' : '#E2E8F0',
  text: web ? '#241820' : '#1F2633',
  textSecondary: web ? '#6E5560' : '#5B6576',
  textMuted: web ? '#8C7380' : '#8A93A2',
  /** En la web, el rosa de la marca. En la app, azul cielo con contraste para texto blanco. */
  primary: web ? '#C23B66' : '#1F7BB5',
  primarySoft: web ? '#FFF1F5' : '#E3F2FB',
  primaryInk: web ? '#C23B66' : '#17608E',
  /** Rosa. */
  secondary: web ? '#E07090' : '#F47C7C',
  secondarySoft: web ? '#FFF1F5' : '#FDECEC',
  secondaryInk: web ? '#C23B66' : '#C0455A',
  success: '#1E8E5A',
  successSoft: '#E5F6EE',
  warning: '#B7791F',
  warningSoft: '#FDF3E1',
  danger: '#C53030',
  dangerSoft: '#FDEAEA',
} as const;
