import { parseBlockItemForDisplay } from '@/lib/workoutDisplayFormat';

export type BlockLoadUnit = 'kg' | 's' | 'min' | 'cal';

export interface BlockLoad {
  weight: string;
  sets: string;
  reps: string;
  amount?: string;
  unit?: BlockLoadUnit;
  label?: string;
}

export interface ResultScheme {
  unit: BlockLoadUnit;
  showWeight: boolean;
  showAmount: boolean;
  showSets: boolean;
  showReps: boolean;
  amountLabel: string;
}

const UNITS: BlockLoadUnit[] = ['kg', 's', 'min', 'cal'];

export function parseBlockLoad(raw?: string | null): BlockLoad | null {
  const text = raw?.trim();
  if (!text || !text.startsWith('{')) return null;

  try {
    const parsed = JSON.parse(text) as Partial<BlockLoad>;
    const weight = typeof parsed.weight === 'string' ? parsed.weight.trim() : '';
    const sets = typeof parsed.sets === 'string' ? parsed.sets.trim() : '';
    const reps = typeof parsed.reps === 'string' ? parsed.reps.trim() : '';
    const amount = typeof parsed.amount === 'string' ? parsed.amount.trim() : '';
    const unit = UNITS.includes(parsed.unit as BlockLoadUnit) ? (parsed.unit as BlockLoadUnit) : undefined;
    const label = typeof parsed.label === 'string' ? parsed.label.trim() : '';
    if (!weight && !sets && !reps && !amount) return null;
    return {
      weight,
      sets,
      reps,
      amount: amount || undefined,
      unit,
      label: label || undefined,
    };
  } catch {
    return null;
  }
}

export function serializeBlockLoad(load: BlockLoad): string {
  const weight = load.weight.trim();
  const sets = load.sets.trim();
  const reps = load.reps.trim();
  const amount = load.amount?.trim() ?? '';
  const unit = load.unit;
  const label = load.label?.trim();
  if (!weight && !sets && !reps && !amount) return '';
  return JSON.stringify({
    weight,
    sets,
    reps,
    ...(amount ? { amount } : {}),
    ...(unit && unit !== 'kg' ? { unit } : {}),
    ...(label ? { label } : {}),
  });
}

export function formatBlockLoad(load: BlockLoad): string {
  const unit = load.unit ?? 'kg';
  const amount = (load.amount || (unit === 'kg' ? load.weight : '')).trim();
  const amountText =
    unit === 'cal'
      ? amount
        ? `${amount} cal`
        : ''
      : unit === 's'
        ? amount
          ? `${amount} s`
          : ''
        : unit === 'min'
          ? amount
            ? `${amount} min`
            : ''
          : load.weight
            ? `${load.weight} kg`
            : '';

  return [amountText, load.sets ? `${load.sets} series` : '', load.reps ? `${load.reps} repes` : '']
    .filter(Boolean)
    .join(' · ');
}

export function detectResultScheme(prescription: string): ResultScheme {
  const display = parseBlockItemForDisplay(prescription);
  const quantity = (display.quantity ?? '').trim();
  const blob = `${quantity} ${display.load ?? ''} ${prescription}`.toLowerCase();

  if (/\b\d+(?:[.,]\d+)?\s*cal(?:or[ií]as?)?\b/.test(blob) || /\bcal\b/.test(display.load ?? '')) {
    return {
      unit: 'cal',
      showWeight: false,
      showAmount: true,
      showSets: true,
      showReps: false,
      amountLabel: 'Calorías',
    };
  }

  const timeSource = quantity || (display.loadLabel === 'Tiempo' ? display.load ?? '' : '');
  const duration = String.raw`\d+(?:\s*[-–]\s*\d+)?\s*(?:s|sec(?:s|onds?)?|seg(?:undos?)?|segs?|min(?:utos?)?|mins?)\b`;
  const startsWithDuration = new RegExp(`^${duration}`, 'i').test(timeSource);
  const setsOfDuration = new RegExp(
    String.raw`^\d+(?:\s*[-–]\s*\d+)?\s*[x×]\s*(?:hold\s+)?${duration}`,
    'i',
  ).test(timeSource);
  const holdDuration =
    /\bhold\b/i.test(timeSource) &&
    new RegExp(duration, 'i').test(timeSource) &&
    !/\b(?:reps?|press(?:es)?|pull|flex)/i.test(timeSource);
  const minuteMatch = timeSource.match(/\d+(?:\s*[-–]\s*\d+)?\s*(?:min(?:utos?)?|mins?)\b/i);
  const secondMatch = timeSource.match(
    /\d+(?:\s*[-–]\s*\d+)?\s*(?:s|sec(?:s|onds?)?|seg(?:undos?)?|segs?)\b/i,
  );
  if (startsWithDuration || setsOfDuration || holdDuration || display.loadLabel === 'Tiempo') {
    const unit: BlockLoadUnit = minuteMatch && !secondMatch ? 'min' : 's';
    return {
      unit,
      showWeight: false,
      showAmount: true,
      showSets: true,
      showReps: false,
      amountLabel: unit === 'min' ? 'Tiempo (min)' : 'Tiempo (s)',
    };
  }

  return {
    unit: 'kg',
    showWeight: true,
    showAmount: false,
    showSets: true,
    showReps: true,
    amountLabel: 'Peso (kg)',
  };
}

export function loadAmount(load: BlockLoad, unit: BlockLoadUnit): string {
  if (unit === 'kg') return load.weight || load.amount || '';
  return load.amount || '';
}
