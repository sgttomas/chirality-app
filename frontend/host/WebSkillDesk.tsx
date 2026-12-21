import { useGT } from "gt-react";
import { DeskText } from "./DeskText";
import { deskLanguage } from "./deskLanguage";
import { SkillDesk } from "./SkillDesk";

// T3 already provides GT. The standalone entry renders SkillDesk directly.
export function WebSkillDesk() {
  const gt = useGT();
  const text = deskLanguage(gt);
  return (
    <DeskText.Provider value={text}>
      <SkillDesk />
    </DeskText.Provider>
  );
}
