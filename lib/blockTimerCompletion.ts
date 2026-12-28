const STORAGE_KEY = 'tpl-block-timer-done';

const completed = new Set<string>();
const listeners = new Set<() => void>();
let hydrated = false;

function entryKey(sessionKey: string, blockKey: string) {
  return `${sessionKey}::${blockKey}`;
}

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  if (typeof sessionStorage === 'undefined') return;

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (typeof item === 'string' && item) completed.add(item);
    }
  } catch {
    // Si el almacenamiento de la sesión no está disponible, el bloque se marca solo en memoria.
  }
}

function persist() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...completed]));
  } catch {
    // El marcado visual no depende de poder guardarlo.
  }
}

export function markBlockTimerCompleted(sessionKey: string, blockKey: string) {
  if (!sessionKey || !blockKey) return;
  hydrate();
  completed.add(entryKey(sessionKey, blockKey));
  persist();
  for (const listener of listeners) listener();
}

export function subscribeBlockTimerCompletion(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readCompletedBlockTimers(sessionKey: string): Set<string> {
  hydrate();
  const prefix = `${sessionKey}::`;
  const keys = new Set<string>();
  if (!sessionKey) return keys;

  for (const item of completed) {
    if (item.startsWith(prefix)) keys.add(item.slice(prefix.length));
  }
  return keys;
}
