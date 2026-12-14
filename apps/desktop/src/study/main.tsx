import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@chirality/engine-ui/tokens.css";
import "@chirality/engine-ui/page.css";

import { AgentSession } from "../agent";
import { connect } from "../connect";
import { Study } from "./Study";

const session = new AgentSession(connect);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Study session={session} />
  </StrictMode>,
);
