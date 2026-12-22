import { useLayoutEffect, useState, useSyncExternalStore } from "react";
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

// Match the host (or system in the independent file) until the person chooses a local theme.
function watchSystem(notify: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
function watchHost(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export function useDeskTheme(standalone: boolean) {
  const [choice, setChoice] = useDeskState<boolean | null>("dark", null);
  const system = useSyncExternalStore(
    standalone ? watchSystem : watchHost,
    () =>
      standalone
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : document.documentElement.classList.contains("dark"),
    () => false,
  );
  const dark = choice ?? system;
  return [dark, () => setChoice(!dark)] as const;
}
