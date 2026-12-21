import { T, useGT } from "gt-react";
import { BookOpen, Workflow } from "lucide-react";
import { Link, useMatch } from "@tanstack/react-router";
import { useComposerDraftStore } from "../composerDraftStore";
import { useThreadRouteTarget } from "../hooks/useThreadRouteTarget";
import { useSidebarMobile, useSidebarVisibility } from "../components/ui/sidebar";
import type { WorkflowsSearch } from "../components/workflows/WorkflowsPage";

export function showingSkills(search: WorkflowsSearch) {
  return (
    search.skills === true &&
    !search.run &&
    !search.file &&
    !search.definitions &&
    !search.pane &&
    !search.view
  );
}

export function useToolLocation() {
  const target = useThreadRouteTarget();
  const draftEnv = useComposerDraftStore((state) =>
    target?.kind === "draft" ? state.getDraftSession(target.draftId)?.environmentId : undefined,
  );
  const match = useMatch({ from: "/_chat/workflows", shouldThrow: false });
  const env =
    target?.kind === "server" ? target.threadRef.environmentId : (draftEnv ?? match?.search.env);
  const active = !match ? null : showingSkills(match.search) ? "Skills" : "Workflows";
  return { env, active };
}

export function SkillNavigation() {
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { env, active } = useToolLocation();
  if (!useSidebarVisibility()) return null;
  const style =
    "flex h-8 flex-1 items-center justify-center gap-2 text-xs font-medium hover:bg-sidebar-row-hover rounded-md focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <nav
      aria-label={gt`Skills and workflows`}
      className="mx-3 my-1 flex shrink-0 rounded-lg border border-border/70 p-[3px] text-sidebar-foreground"
    >
      {(["Skills", "Workflows"] as const).map((name) => {
        const Icon = name === "Skills" ? BookOpen : Workflow;
        const label = (
          <>
            <Icon className="size-3.5" />
            {name === "Skills" ? <T>Skills</T> : <T>Workflows</T>}
          </>
        );
        return name === active ? (
          <span key={name} aria-current="page" className={style + " bg-sidebar-accent"}>
            {label}
          </span>
        ) : (
          <Link
            key={name}
            to="/workflows"
            search={name === "Skills" ? { skills: true, env } : { env }}
            onClick={() => {
              if (isMobile) setOpenMobile(false);
            }}
            className={style}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
