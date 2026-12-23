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
  /** Present only for unedited supplied Library skills viewing SKILL.md (for byte-for-byte provider match). */
  readonly files?: Readonly<Record<string, string>>;
}

export interface DraftOffer {
  readonly text: string;
  readonly skill?: DraftSkillInfo;
}

export const DraftContext = createContext<ComponentType<DraftOffer> | null>(null);

export function DraftAction({ text, skill }: DraftOffer) {
  const Action = useContext(DraftContext);
  if (!Action || !text.trim()) return null;
  return createElement(Action, skill ? { text, skill } : { text });
}
