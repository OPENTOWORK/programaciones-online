import { formatSessionSectionTitle } from '@/lib/personalizedPlanContent';
import type { SessionKind } from '@/lib/trainerSessionDraft';
import type { Exercise } from '@/lib/types';
import {
  formatWorkoutNoteText,
  parseBlockItemForDisplay,
  splitBlockTimingMetadata,
} from '@/lib/workoutDisplayFormat';
import { parseFreeTextBlockContent } from '@/lib/freeTextBlockVideos';
import {
  isFreeTextBlockLabel,
  isKnownBlockLabel,
  isStructuredWorkoutContent,
  parseWorkoutContent,
} from '@/lib/workoutContentParser';

export interface WorkoutPdfItem {
  name: string;
  work: string;
  load: string;
  detail: string;
}

export interface WorkoutPdfBlock {
  label: string;
  title: string;
  timing: string;
  items: WorkoutPdfItem[];
  cues: string[];
  notes: string[];
}

export interface WorkoutPdfSection {
  title: string;
  blocks: WorkoutPdfBlock[];
}

export interface WorkoutPdfSource {
  programName?: string;
  title: string;
  dateLabel?: string;
  duration?: string;
  warmup?: string;
  main?: string;
  core?: string;
  cooldown?: string;
  sessionNumber?: number;
  kind?: SessionKind;
  exercises?: Exercise[];
}

export interface WorkoutPdfDocument {
  programName: string;
  title: string;
  dateLabel: string;
  duration: string;
  meta: string;
  sections: WorkoutPdfSection[];
}

function normalizeBlockText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function titleRepeatsLabel(label: string, title: string) {
  const normalizedLabel = normalizeBlockText(label);
  const normalizedTitle = normalizeBlockText(title);
  if (!normalizedLabel || !normalizedTitle) return false;
  if (normalizedTitle === normalizedLabel || normalizedTitle.startsWith(`${normalizedLabel} `)) {
    return true;
  }
  const escaped = normalizedLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(normalizedTitle);
}

function itemFromLine(line: string): WorkoutPdfItem {
  const display = parseBlockItemForDisplay(line);
  const work = display.quantity?.trim() ?? '';
  const load = display.load?.trim() ?? '';
  const detail = [work, load].filter(Boolean).join(' · ');

  return {
    name: display.name || line.trim(),
    work,
    load,
    detail,
  };
}

function notesFromText(text: string) {
  return formatWorkoutNoteText(text)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Deja en la cabecera solo el tiempo corto y pasa la consigna al cuerpo. */
function splitTimingAndCue(timing: string) {
  const parts = timing
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);
  const short: string[] = [];
  const cues: string[] = [];

  for (const part of parts) {
    const sentence = part.match(/^(.{1,42}?)\.\s+(.+)$/);
    if (sentence) {
      short.push(sentence[1].trim());
      cues.push(sentence[2].trim());
      continue;
    }
    if (part.length > 34 || /[.!?:]/.test(part)) cues.push(part);
    else short.push(part);
  }

  return { timing: short.join(' · '), cues };
}

function blocksFromContent(content: string): WorkoutPdfBlock[] {
  const trimmed = content.trim();
  if (!trimmed) return [];

  if (!isStructuredWorkoutContent(trimmed)) {
    const plain = parseFreeTextBlockContent(trimmed);
    const notes = notesFromText(plain.body);
    if (notes.length === 0) return [];
    return [{ label: '', title: '', timing: '', items: [], cues: [], notes }];
  }

  return parseWorkoutContent(trimmed).map((block) => {
    if (block.text !== undefined) {
      return {
        label: '',
        title: block.label,
        timing: '',
        items: [],
        cues: [],
        notes: notesFromText(block.text),
      };
    }

    if (!isKnownBlockLabel(block.label) || isFreeTextBlockLabel(block.label)) {
      return {
        label: '',
        title: block.label,
        timing: block.timing ?? '',
        items: block.items.map(itemFromLine),
        cues: [],
        notes: [],
      };
    }

    const { blockTitle, pillTiming } = splitBlockTimingMetadata(block.timing);
    const hideLabel = Boolean(blockTitle && titleRepeatsLabel(block.label, blockTitle));
    const split = splitTimingAndCue(pillTiming);

    return {
      label: hideLabel ? '' : block.label,
      title: blockTitle,
      timing: split.timing,
      items: block.items.map(itemFromLine),
      cues: split.cues,
      notes: [],
    };
  });
}

function exerciseSection(exercises: Exercise[]): WorkoutPdfSection | null {
  const items = exercises
    .filter((exercise) => exercise.name.trim())
    .map((exercise) => {
      const prescription =
        exercise.sets && exercise.reps
          ? `${exercise.sets} × ${exercise.reps}`
          : exercise.reps?.trim() || '';
      const work = [prescription, exercise.rest?.trim() ? `Descanso ${exercise.rest.trim()}` : '']
        .filter(Boolean)
        .join(' · ');
      return { name: exercise.name.trim(), work, load: '', detail: work };
    });

  if (items.length === 0) return null;

  const notes = exercises
    .map((exercise) => exercise.notes?.trim())
    .filter((note): note is string => Boolean(note));

  return {
    title: 'Ejercicios',
    blocks: [{ label: '', title: '', timing: '', items, cues: [], notes }],
  };
}

/** Arma el documento del entreno con los mismos bloques que ve el atleta. */
export function workoutPdfFromSource(source: WorkoutPdfSource): WorkoutPdfDocument {
  const sections: WorkoutPdfSection[] = [];
  const push = (title: string, content?: string) => {
    const blocks = blocksFromContent(content ?? '');
    if (blocks.length === 0) return;
    sections.push({ title, blocks });
  };

  push('Calentamiento', source.warmup);
  push(
    formatSessionSectionTitle(source.sessionNumber, source.title, source.kind),
    source.main,
  );
  push('Core / Accesorio', source.core);
  push('Vuelta a la calma', source.cooldown);

  const hasWrittenSections = Boolean(
    source.warmup?.trim() || source.main?.trim() || source.core?.trim() || source.cooldown?.trim(),
  );
  if (!hasWrittenSections) {
    const exercises = exerciseSection(source.exercises ?? []);
    if (exercises) sections.push(exercises);
  }

  return {
    programName: source.programName?.trim() || 'Training ProgLine',
    title: source.title.trim() || 'Sesión',
    dateLabel: source.dateLabel?.trim() ?? '',
    duration: source.duration?.trim() ?? '',
    meta: [source.dateLabel?.trim(), source.duration?.trim()].filter(Boolean).join('  ·  '),
    sections,
  };
}

export function workoutPdfFileName(title: string) {
  const safe = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${safe || 'entreno'}.pdf`;
}
