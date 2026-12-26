import { isKnownBlockLabel } from '@/lib/workoutContentParser';

export interface SessionSheetExercise {
  name: string;
  prescription: string;
  effort?: string;
  rest?: string;
}

export interface SessionSheetRound {
  label: string;
  detail: string;
  mark?: string;
}

export interface SessionSheetLadder {
  headers: string[];
  rows: string[][];
}

export interface SessionSheetBlock {
  index: string;
  title: string;
  timing?: string;
  intro?: string;
  exercises?: SessionSheetExercise[];
  rounds?: SessionSheetRound[];
  ladder?: SessionSheetLadder;
  notes?: string[];
  closing?: string;
}

export interface SessionSheet {
  brand: string;
  program: string;
  title: string;
  dateLabel: string;
  duration: string;
  blocks: SessionSheetBlock[];
}

export interface SessionSheetSource {
  programName: string;
  title: string;
  dateLabel: string;
  duration: string;
  warmup?: string;
  main?: string;
  core?: string;
  cooldown?: string;
  exercises?: {
    name: string;
    sets?: number;
    reps?: string;
    rest?: string;
    notes?: string;
  }[];
}

function padIndex(value: number) {
  return String(value).padStart(2, '0');
}

function linesOf(value?: string) {
  return (value ?? '')
    .split('\n')
    .map((line) => line.replace(/^[•*\-–]\s*/, '').trim())
    .filter(Boolean);
}

/** Si el texto ya viene en bloques (Fuerza, AMRAP…), cada bloque es una ficha aparte. */
function structuredBlocksOf(value?: string): Array<{ title: string; notes: string[] }> | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return null;

  const sections = trimmed
    .split(/\n\n+/)
    .map((section) => section.trim())
    .filter(Boolean);
  if (sections.length === 0) return null;

  const blocks = sections.map((section) => {
    const lines = linesOf(section);
    const header = section.split('\n')[0]?.trim() ?? '';
    const label = header.split('·')[0]?.trim() ?? '';
    return { header, label, lines };
  });

  if (!blocks.every((block) => block.header && isKnownBlockLabel(block.label))) return null;

  return blocks.map((block) => ({
    title: block.header,
    notes: block.lines.slice(1),
  }));
}

/** Convierte una sesión escrita en la misma ficha, sea de catálogo o individual. */
export function sessionSheetFromSource(source: SessionSheetSource): SessionSheet | null {
  const blocks: SessionSheetBlock[] = [];
  const push = (block: Omit<SessionSheetBlock, 'index'>) => {
    const hasBody = Boolean(
      block.intro ||
        block.exercises?.length ||
        block.rounds?.length ||
        block.ladder ||
        block.notes?.length ||
        block.closing,
    );
    if (!hasBody) return;
    blocks.push({ ...block, index: padIndex(blocks.length + 1) });
  };

  const warmupBlocks = structuredBlocksOf(source.warmup);
  if (warmupBlocks) {
    for (const block of warmupBlocks) push({ title: block.title, notes: block.notes });
  } else {
    const warmup = linesOf(source.warmup);
    push({
      title: 'Calentamiento',
      intro: warmup[0],
      notes: warmup.slice(1),
    });
  }

  const exercises = (source.exercises ?? []).filter((exercise) => exercise.name.trim());
  push({
    title: 'Strength',
    exercises: exercises.map((exercise) => ({
      name: exercise.name.trim(),
      prescription:
        exercise.sets && exercise.reps
          ? `${exercise.sets} × ${exercise.reps}`
          : exercise.reps?.trim() || '',
      rest: exercise.rest?.trim() || undefined,
    })),
    notes: exercises.map((exercise) => exercise.notes?.trim()).filter((note): note is string => Boolean(note)),
  });

  const mainBlocks = structuredBlocksOf(source.main);
  if (mainBlocks) {
    for (const block of mainBlocks) push({ title: block.title, notes: block.notes });
  } else {
    const main = linesOf(source.main);
    push({
      title: 'Parte principal',
      intro: main[0],
      notes: main.slice(1),
    });
  }

  const coreBlocks = structuredBlocksOf(source.core);
  if (coreBlocks) {
    for (const block of coreBlocks) push({ title: block.title, notes: block.notes });
  } else {
    const core = linesOf(source.core);
    push({
      title: 'Core',
      intro: core[0],
      notes: core.slice(1),
    });
  }

  const cooldownBlocks = structuredBlocksOf(source.cooldown);
  if (cooldownBlocks) {
    for (const block of cooldownBlocks) push({ title: block.title, notes: block.notes });
  } else {
    const cooldown = linesOf(source.cooldown);
    push({
      title: 'Cool down',
      intro: cooldown[0],
      notes: cooldown.slice(1),
    });
  }

  if (blocks.length === 0) return null;

  return {
    brand: 'Training ProgLine',
    program: source.programName.trim() || 'Programación',
    title: source.title.trim() || 'Sesión',
    dateLabel: source.dateLabel.trim(),
    duration: source.duration.trim(),
    blocks,
  };
}

/** Ficha de muestra con la estructura del PDF de ATHX, para revisar el formato. */
export const SAMPLE_SESSION_SHEET: SessionSheet = {
  brand: 'Training ProgLine',
  program: 'ATHX',
  title: 'Strength & Conditioning',
  dateLabel: '14 diciembre 2026',
  duration: 'Duración máxima estimada: 79–95 min',
  blocks: [
    {
      index: '01',
      title: 'Calentamiento',
      timing: '8–10 min',
      intro:
        'Movilidad de hombro y escápula, activación general y series de aproximación progresivas de dominada y press.',
    },
    {
      index: '02',
      title: 'Strength',
      timing: '30–40 min',
      exercises: [
        { name: 'Weighted Strict Pull Ups', prescription: '5 × 5', effort: '8', rest: '3 min' },
        { name: 'Face Pull', prescription: '3 × 12', effort: '7', rest: '60–90 s' },
        { name: 'Strict Military Press', prescription: '3 × 4', effort: '7–8', rest: '2:30–3 min' },
      ],
      notes: [
        'Dominada: lastre estable si la técnica lo permite; 2 reps en reserva, sin impulso.',
        'Face Pull: carga moderada, control escapular y rotación externa.',
        'Strict Press: 75–82,5 % del 1RM orientativo; sin impulso ni fallo muscular.',
      ],
    },
    {
      index: '03',
      title: 'Endurance',
      timing: 'Row sustainable pace',
      intro: '3 rounds — 3 min ON / 1 min OFF · 12 min totales',
      rounds: [
        { label: 'Row 1 · 3 min ON', detail: 'Z2 alta / Z3 baja', mark: '0 min' },
        { label: 'Row 2 · 3 min ON', detail: 'Z2 alta / Z3 baja', mark: '4 min' },
        { label: 'Row 3 · 3 min ON', detail: 'Z2 alta / Z3 baja', mark: '8 min' },
      ],
      closing: '12 min',
      notes: [
        'RPE 5–6; 22–26 paladas/min. Mantener ritmo y potencia similares. Registrar metros, vatios y ritmo/500 m; buscar diferencias inferiores al 5 % en distancia entre series.',
      ],
    },
    {
      index: '04',
      title: 'Metcon',
      timing: 'For time · cap 20 min',
      ladder: {
        headers: ['30 reps', '20 reps', '10 reps'],
        rows: [
          ['30 Push Ups', '20 Push Ups', '10 Push Ups'],
          ['30 Double DB Hang Snatch', '20 Double DB Hang Snatch', '10 Double DB Hang Snatch'],
          ['30 Box Jump Over', '20 Box Jump Over', '10 Box Jump Over'],
        ],
      },
      notes: [
        '180 reps totales. Dividir las flexiones antes del fallo; snatch con carga moderada y tandas de 6–10 reps; saltos con recepción estable.',
      ],
      closing: 'Tiempos estimados: Amateur 15–22 min · Nivel medio 11–16 min · Nivel alto 7,5–11 min.',
    },
    {
      index: '05',
      title: 'Cool down',
      timing: '1.000 m run',
      notes: [
        'Carrera de descarga en Z1–Z2, RPE 2–3, ritmo conversacional, sin objetivo de tiempo y fuera del CAP (6–8 min orientativos).',
      ],
    },
  ],
};
