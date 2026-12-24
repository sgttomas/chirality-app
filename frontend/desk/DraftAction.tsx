import { createContext, createElement, useContext, type ComponentType } from "react";

export interface DraftSkillInfo {
  readonly name: string;
  readonly label: string;
  readonly source: string;
  readonly path: string;
  readonly edited: boolean;
  readonly edition?: string;
  readonly commit?: string;
  readonly libraryName?: string;
}

export interface DraftOffer {
  readonly text: string;
  readonly skill?: DraftSkillInfo;
  readonly brief?: boolean | undefined;
}

export const DraftContext = createContext<ComponentType<DraftOffer> | null>(null);

export function DraftAction({ text, skill, brief }: DraftOffer) {
  const Action = useContext(DraftContext);
  if (!Action || !text.trim()) return null;
  return createElement(Action, {
    text,
    ...(skill ? { skill } : {}),
    ...(brief ? { brief } : {}),
  });
}
