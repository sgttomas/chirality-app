import { describeError, Store, type EngineClient, type Host, type PanelTab, type ProjectId, type ThreadId } from "@chirality/engine-ui";

export type Start = {
  engine: EngineClient;
  host: Host;
  project?: ProjectId;
  thread?: ThreadId;
  panel?: PanelTab;
};

export type Selection = Readonly<{ project: ProjectId; thread: ThreadId | null }> | null;

type View = { phase: "idle" | "starting" }
  | { phase: "failed"; message: string }
  | { phase: "ready"; store: Store; panel?: PanelTab };

function selected(view: View): Selection {
  if (view.phase !== "ready") return null;
  const { model, project, thread } = view.store.get();
  const { snapshot } = model!;
  if (snapshot.account.state !== "signedIn" || !project || !snapshot.projects.some(p => p.id === project)) return null;
  const present = snapshot.threads.some(t => t.id === thread && t.project === project);
  return Object.freeze({ project, thread: present ? thread : null });
}

/** Own the connection outside the panels. Reading the selection never opens a session. */
export class AgentSession {
  private view: View = { phase: "idle" };
  private selection: Selection = null;
  private readonly listeners = new Set<() => void>();
  private attached = 0;
  private entry?: { store: Store; start: Start };
  private unsubscribe?: () => void;

  constructor(private readonly connect: () => Promise<Start>) {}

  current = () => this.selection;
  state = () => this.view;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => void this.listeners.delete(notify);
  };

  private publish(view: View) {
    const next = selected(view);
    if (view === this.view && this.selection?.project === next?.project && this.selection?.thread === next?.thread) return;
    this.view = view;
    this.selection = next;
    for (const notify of this.listeners) notify();
  }

  /** Let React reattach during its initial effect check before releasing the last view. */
  attach = () => {
    this.attached++;
    return () => queueMicrotask(() => {
      if (--this.attached === 0) {
        this.unsubscribe?.();
        this.unsubscribe = undefined;
        this.entry?.store.dispose();
        this.entry = undefined;
        this.publish({ phase: "idle" });
      }
    });
  };

  async open() {
    if (this.view.phase === "ready" || this.view.phase === "starting") return;
    const attempt: View = { phase: "starting" };
    this.publish(attempt);
    try {
      if (!this.entry) {
        const start = await this.connect();
        if (this.state() !== attempt) return;
        this.entry = { store: new Store(start.engine, start.host), start };
      }
      const { store, start } = this.entry;
      await store.start();
      if (this.state() !== attempt) return;
      if (start.thread) await store.selectThread(start.thread);
      else if (start.project) store.selectProject(start.project);
      if (this.state() !== attempt) return;
      const ready: View = { phase: "ready", store, panel: start.panel };
      this.unsubscribe = store.subscribe(() => this.publish(ready));
      this.publish(ready);
    } catch (error) {
      if (this.state() !== attempt) return;
      this.entry?.store.dispose();
      this.publish({ phase: "failed", message: describeError(error) });
    }
  }
}
