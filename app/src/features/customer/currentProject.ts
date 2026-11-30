import { useSyncExternalStore } from 'react';

/** Which of the customer's projects is open. Kept for the session (and in the browser between visits). */
const KEY = 'sai.customer.project';
let current: string | null = (() => {
  try {
    return globalThis.localStorage?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
})();
const listeners = new Set<() => void>();

export function setCurrentProject(id: string) {
  current = id;
  try {
    globalThis.localStorage?.setItem(KEY, id);
  } catch {
    // storage blocked: still works for this session
  }
  listeners.forEach((l) => l());
}

export function useCurrentProjectId() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
