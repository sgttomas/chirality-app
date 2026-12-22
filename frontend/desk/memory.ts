import { useLayoutEffect, useState } from "react";
// Keep the draft during navigation in the same T3 window. Reload starts over.
const cache = new Map<string, unknown>();
export function useDeskState<T>(key: string, initial: T | (() => T)) {
  const [value, set] = useState<T>(() =>
    cache.has(key)
      ? (cache.get(key) as T)
      : typeof initial === "function"
        ? (initial as () => T)()
        : initial,
  );
  useLayoutEffect(() => {
    cache.set(key, value);
  }, [key, value]);
  return [value, set] as const;
}
