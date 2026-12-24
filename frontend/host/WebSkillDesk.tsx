import { useGT } from "gt-react";
import { DeskText } from "./DeskText";
import { deskLanguage } from "./deskLanguage";
import { SkillDesk } from "./SkillDesk";

// T3 already provides GT. The standalone entry renders SkillDesk directly.
export function WebSkillDesk({
  panel = false,
  searchSignal = 0,
  onSearchHandled,
}: {
  panel?: boolean;
  searchSignal?: number;
  onSearchHandled?: (() => void) | undefined;
}) {
  const gt = useGT();
  const text = deskLanguage(gt);
  return (
    <DeskText.Provider value={text}>
      <SkillDesk panel={panel} searchSignal={searchSignal} onSearchHandled={onSearchHandled} />
    </DeskText.Provider>
  );
}
