import { useCallback, useEffect, useRef } from "react";

/**
 * Debounced saving: `schedule(value)` saves `delay` ms after the last call; `flush()` saves
 * now (on blur, Enter, unmount). Values equal to the last saved one are skipped.
 * `reset(value)` drops pending edits after newer text is loaded.
 */
export function useAutosave(initial: string, save: (value: string) => void, delay = 600) {
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const saved = useRef(initial);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const value = pending.current;
    pending.current = null;
    if (value === null || value === saved.current) return;
    saved.current = value;
    saveRef.current(value);
  }, []);

  const schedule = useCallback(
    (value: string) => {
      pending.current = value;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [flush, delay],
  );

  /** Forget pending edits and treat `value` as saved (after loading newer text). */
  const reset = useCallback((value: string) => {
    clearTimeout(timer.current);
    pending.current = null;
    saved.current = value;
  }, []);

  useEffect(() => flush, [flush]);
  return {
    schedule,
    flush,
    reset,
    latest: () => pending.current ?? saved.current,
    isPending: () => pending.current !== null,
  };
}
