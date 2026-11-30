import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { api } from './api';

const REFRESH_MS = 15_000;

const visible = () => (Platform.OS === 'web' ? typeof document === 'undefined' || document.visibilityState === 'visible' : AppState.currentState === 'active');

/** GET a path; reloads when the screen comes into focus, when the app/tab comes back to the front, and every
 *  15 s while the screen is open. Data is replaced only when it actually changed, so screens that copy it into
 *  their own state (forms, the customer's quote choices) are not reset by a refresh. Pass null to skip. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const last = useRef<string | null>(null);

  const load = useCallback(
    async (quiet: boolean) => {
      if (path === null) return;
      if (!quiet) setLoading(true);
      try {
        const d = await api<T>(path);
        const json = JSON.stringify(d);
        if (json !== last.current) {
          last.current = json;
          setData(d);
        }
        setError(null);
      } catch (e) {
        if (!quiet) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [path],
  );
  const reload = useCallback(() => load(false), [load]);

  // Runs on first focus too, so no separate mount effect. While focused: refresh in the background.
  useFocusEffect(
    useCallback(() => {
      void load(false);
      const timer = setInterval(() => visible() && void load(true), REFRESH_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  // Coming back to the tab / app refreshes at once.
  useEffect(() => {
    if (path === null) return;
    const back = () => visible() && void load(true);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', back);
      return () => document.removeEventListener('visibilitychange', back);
    }
    const sub = AppState.addEventListener('change', back);
    return () => sub.remove();
  }, [path, load]);

  return { data, error, loading, reload };
}
