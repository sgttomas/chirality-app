import { T } from "gt-react";
import { ArrowLeft, Workflow } from "lucide-react";
import { Link, useRouter, useSearch } from "@tanstack/react-router";
import { isElectron } from "../env";
import { workspaceAreaProps } from "../lib/workspaceFocus";
import { SidebarInset, useSidebar } from "../components/ui/sidebar";
import { WorkspacePageHeader } from "../components/WorkspacePageHeader";
import { useNavigateToMainApp } from "../components/sidebar/mainAppLocation";
import { DraftContext, type DraftOffer } from "./DraftAction";
import { WebSkillDesk } from "./WebSkillDesk";
import { useVisit, ordinaryMessage, reviewInChat } from "./transfer";

function ReviewDraft(offer: DraftOffer) {
  const { text, skill } = offer;
  const router = useRouter();
  const visit = useVisit(router.history);
  if (!visit || visit.workflow || visit.offer || (!skill && !ordinaryMessage(text))) return null;
  return (
    <button
      type="button"
      className="ch-btn"
      title={visit.destination.label}
      onClick={() => void reviewInChat(router, visit, offer)}
    >
      <T>To draft</T>
    </button>
  );
}

export default function SkillPage() {
  const back = useNavigateToMainApp();
  const { env } = useSearch({ from: "/_chat/workflows" });
  const sidebar = useSidebar();
  return (
    <SidebarInset {...workspaceAreaProps("workflows", 1)} className="h-dvh min-h-0 overflow-hidden">
      <WorkspacePageHeader electron={isElectron} className="border-b">
        <button
          type="button"
          className="flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          onClick={() => void back()}
        >
          <ArrowLeft className="size-4" />
          <T>Back</T>
        </button>
        <span className="text-sm font-medium">
          <T>Skills</T>
        </span>
        {(sidebar.isMobile || !sidebar.open) && (
          <Link
            className="ml-auto flex items-center gap-1.5 text-sm font-medium hover:text-primary"
            to="/workflows"
            search={{ env }}
          >
            <Workflow className="size-4" />
            <T>Workflows</T>
          </Link>
        )}
      </WorkspacePageHeader>
      <DraftContext.Provider value={ReviewDraft}>
        <WebSkillDesk />
      </DraftContext.Provider>
    </SidebarInset>
  );
}
