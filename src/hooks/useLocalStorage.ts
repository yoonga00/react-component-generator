import { useEffect, useState } from 'react';

export function useLocalStorage<T>(key: string, fallback: T, restore: (value: unknown) => T) {
  const storageKey = `react-component-generator:${key}`;
  const [value, setValue] = useState(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      return saved === null ? fallback : restore(JSON.parse(saved));
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      // Keep the in-memory state usable when browser storage is blocked or full.
    }
  }, [storageKey, value]);

  return [value, setValue] as const;
}
