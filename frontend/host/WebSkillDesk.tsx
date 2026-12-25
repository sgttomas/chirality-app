import { useGT } from "gt-react";
import { DeskText } from "./DeskText";
import { deskLanguage } from "./deskLanguage";
import { useSkillEntry } from "./transfer";
import { SkillDesk } from "./SkillDesk";

// T3 already provides GT. The standalone entry renders SkillDesk directly.
export function WebSkillDesk({ threadKey }: { threadKey?: string }) {
  const gt = useGT();
  const text = deskLanguage(gt);
  const { request, handled } = useSkillEntry(threadKey);
  return (
    <DeskText.Provider value={text}>
      <SkillDesk panel={threadKey !== undefined} request={request} onHandled={handled} />
    </DeskText.Provider>
  );
}
