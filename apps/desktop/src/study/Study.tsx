import { Component, useEffect, useState, useSyncExternalStore } from "react";
import { Icon, useTheme } from "@chirality/engine-ui";

import type { AgentSession } from "../agent";
import { AgentView } from "../App";
import { Scratchpad } from "./Scratchpad";
import "./scratchpad.css";

/** An agent panel that cannot render must not unmount the in-memory comparison. */
class AgentBoundary extends Component<{ session: AgentSession; visible: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return <AgentView {...this.props} />;
    if (!this.props.visible) return null;
    return (
      <main className="first-use">
        <div className="first-use-card" role="alert">
          <h1 className="brand">Agent view unavailable</h1>
          <button onClick={() => this.setState({ failed: false })}>Try again</button>
        </div>
      </main>
    );
  }
}

export function Study({ session }: { session: AgentSession }) {
  const [agent, showAgent] = useState(false);
  const current = useSyncExternalStore(session.subscribe, session.current);
  const phase = useSyncExternalStore(session.subscribe, session.state).phase;
  const theme = useTheme();
  useEffect(() => {
    if (!agent) document.title = "Scratchpad · Chirality";
    else if (phase !== "ready") document.title = "Chirality";
  }, [agent, phase]);

  return (
    <div className="chirality" data-theme={theme}>
      <div className="study">
        <header className="study-header">
          <div className="study-brand">
            <svg width="25" height="25" viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M13 3C4 3 3 9 3 14s3 9 8 9h3V12c0-4 3-7 7-7" />
              <path d="M15 25c9 0 10-6 10-11s-3-9-8-9h-3v11c0 4-3 7-7 7" />
            </svg>
            Chirality
          </div>
          <nav aria-label="Workspace">
            <button aria-pressed={!agent} onClick={() => showAgent(false)}>
              <Icon name="compose" /> Scratchpad
            </button>
            <button aria-pressed={agent} onClick={() => showAgent(true)}
              title={current?.thread ? "Return to conversation" : "Open agent"}>
              <Icon name="terminal" /> Agent
            </button>
          </nav>
        </header>
        <main className="scratchpad" hidden={agent}>
          <Scratchpad session={session} />
        </main>
        <AgentBoundary session={session} visible={agent} />
      </div>
    </div>
  );
}
