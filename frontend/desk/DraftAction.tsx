import { createContext, createElement, useContext, type ComponentType } from "react";

export const DraftContext = createContext<ComponentType<{ text: string }> | null>(null);

export function DraftAction({ text }: { text: string }) {
  const Action = useContext(DraftContext);
  if (!Action || !text.trim()) return null;
  return createElement(Action, { text });
}
