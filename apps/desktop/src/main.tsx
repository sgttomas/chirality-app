import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { applyTheme, storedTheme } from "@chirality/engine-ui";
import "@chirality/engine-ui/tokens.css";
import "@chirality/engine-ui/page.css";

import { AgentView } from "./App";
import { AgentSession } from "./agent";
import { connect } from "./connect";

function boot() {
  const theme = new URLSearchParams(location.search).get("theme");
  applyTheme(theme === "light" || theme === "dark" || theme === "system" ? theme : storedTheme());
  const session = new AgentSession(connect);
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <AgentView session={session} visible />
    </StrictMode>,
  );
}

void boot();
