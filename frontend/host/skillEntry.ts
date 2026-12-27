import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { RouterHistory } from "@tanstack/react-router";
import type { AppRouter } from "../router";
import { buildThreadRouteParams, resolveThreadRouteTarget } from "../threadRoutes";
import { openDesk, readDestination } from "./transfer";

// Unlike a transfer offer, a return address survives moves between runs and definitions.
// A saved URL carries neither. Never infer a destination from the last active project.
type Origin = NonNullable<ReturnType<typeof readDestination>>;
const origins = new WeakMap<RouterHistory, Origin>();
export function rememberWorkflowOrigin(history: RouterHistory, origin: Origin) {
  origins.set(history, origin);
  const stop = history.subscribe(({ location }) => {
    if (location.pathname === "/workflows") return;
    stop();
    origins.delete(history);
  });
}

const request = { kind: "read", name: "create-workflow" } as const;

export async function developWorkflow(
  router: AppRouter,
  env: string | undefined,
  conversation: ScopedThreadRef | null = null,
) {
  if (conversation) {
    // An unreachable thread has route parameters but no mounted Skills panel.
    const target = resolveThreadRouteTarget(router.state.matches.at(-1)?.params ?? {});
    const draftId = target?.kind === "draft" ? target.draftId : null;
    if (readDestination(conversation, draftId)) return openDesk(conversation, request);
  }

  const origin = conversation ? undefined : origins.get(router.history);
  if (origin && (env === undefined || env === origin.ref.environmentId)) {
    const { draftId, ref, identity } = origin;
    if (readDestination(ref, draftId)?.identity === identity) {
      const entry = router.history.location.state.__TSR_key;
      if (draftId === null) {
        await router.navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams(ref),
        });
      } else {
        await router.navigate({ to: "/draft/$draftId", params: { draftId } });
      }
      // Cancelling the unsaved-file dialog leaves the editor and its draft in place.
      if (router.history.location.state.__TSR_key === entry) return;
      const target = resolveThreadRouteTarget(router.state.matches.at(-1)?.params ?? {});
      const arrived =
        target?.kind === "draft"
          ? target.draftId === draftId
          : target?.kind === "server" &&
            draftId === null &&
            scopedThreadKey(target.threadRef) === scopedThreadKey(ref);
      if (readDestination(ref, draftId)?.identity === identity) {
        if (arrived) openDesk(ref, request);
        return;
      }
      // The original conversation changed while T3 awaited confirmation.
      // Replace the stale destination so Back cannot return to the moved draft.
      return openFullReader(router, ref.environmentId, true);
    }
  }
  return openFullReader(router, env);
}

async function openFullReader(router: AppRouter, env: string | undefined, replace = false) {
  await router.navigate({ to: "/workflows", search: { skills: true, env }, replace });
  const location = router.state.location;
  if (location.pathname === "/workflows" && location.search.skills && location.search.env === env)
    openDesk(null, request);
}
