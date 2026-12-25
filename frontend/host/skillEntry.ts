import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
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

export async function developWorkflow(
  router: AppRouter,
  env: string | undefined,
  conversation: ScopedThreadRef | null = null,
) {
  const request = { kind: "read", name: "create-workflow" } as const;
  if (conversation) return openDesk(conversation, request);

  const origin = origins.get(router.history);
  if (origin && (env === undefined || env === origin.ref.environmentId)) {
    const { draftId, ref, identity } = origin;
    if (readDestination(ref, draftId)?.identity === identity) {
      if (draftId === null) {
        await router.navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams(ref),
        });
      } else {
        await router.navigate({ to: "/draft/$draftId", params: { draftId } });
      }
      // A blocked navigation or a redirect must never open another conversation's panel.
      const target = resolveThreadRouteTarget(router.state.matches.at(-1)?.params ?? {});
      const arrived =
        target?.kind === "draft"
          ? target.draftId === draftId
          : target?.kind === "server" &&
            draftId === null &&
            scopedThreadKey(target.threadRef) === scopedThreadKey(ref);
      if (arrived && readDestination(ref, draftId)?.identity === identity) openDesk(ref, request);
      return;
    }
  }
  await router.navigate({ to: "/workflows", search: { skills: true, env } });
  const location = router.state.location;
  if (location.pathname === "/workflows" && location.search.skills && location.search.env === env)
    openDesk(null, request);
}
