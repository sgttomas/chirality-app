import { Activity, useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { EngineProvider, StandardLayout, useTheme, type PanelTab } from "@chirality/engine-ui";

import type { AgentSession } from "./agent";
import { tabs, workflowItem } from "./workflow-history";
import { featuredWorkflows } from "./workflows";

/** The Chirality App: projects and threads, the conversation, and the side panel. */
export function App({ panel }: { panel?: PanelTab }) {
  return <StandardLayout brand="Chirality" panel={panel} featuredWorkflows={featuredWorkflows}
    panelTabs={tabs} itemView={workflowItem} />;
}

function Panels({ session, panel }: { session: AgentSession; panel?: PanelTab }) {
  useLayoutEffect(session.present, [session]);
  return <App panel={panel} />;
}

export function AgentView({ session, visible }: { session: AgentSession; visible: boolean }) {
  const view = useSyncExternalStore(session.subscribe, session.state);
  const theme = useTheme();
  useEffect(session.attach, [session]);
  useLayoutEffect(() => {
    if (!visible) return;
    const prior = document.title;
    document.title = "Chirality";
    return () => { document.title = prior; };
  }, [session, visible]);
  useEffect(() => {
    if (visible && session.state().phase === "idle") void session.open();
  }, [session, visible]);

  // Suspend the panels' document shortcuts while retaining their state and the live store.
  return (
    <Activity mode={visible ? "visible" : "hidden"}>
      {view.phase === "ready" ? (
        <EngineProvider store={view.store}>
          <Panels session={session} panel={view.panel} />
        </EngineProvider>
      ) : (
        <div className="chirality" data-theme={theme}>
          {view.phase === "failed" ? (
            <main className="first-use">
              <div className="first-use-card" role="alert">
                <h1 className="brand">Agent couldn't start</h1>
                <p>{view.message}</p>
                <button onClick={() => void session.open()}>Try again</button>
              </div>
            </main>
          ) : <div className="app-loading" />}
        </div>
      )}
    </Activity>
  );
}
