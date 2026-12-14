import { describeError, noticeFor, Store, type EngineClient, type Host, type PanelTab, type ProjectId, type ThreadId } from "@chirality/engine-ui";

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
  if (!project || !snapshot.projects.some(p => p.id === project)) return null;
  const current = snapshot.threads.find(t => t.id === thread && t.project === project);
  // An account on a different harness cannot make this conversation available.
  const available = snapshot.harnesses.some(h =>
    (!current || current.harness === h.harness) && h.install.state === "ready" &&
    (h.account.state === "signedIn" || (h.harness !== "codex" && h.account.state === "unknown")));
  return available ? Object.freeze({ project, thread: current?.id ?? null }) : null;
}

/** Own the connection outside the panels. Reading the selection never opens a session. */
export class AgentSession {
  private view: View = { phase: "idle" };
  private selection: Selection = null;
  private readonly listeners = new Set<() => void>();
  private attached = 0;
  private visible = 0;
  private unread: ThreadId | null = null;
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

  /** The Engine store keeps following a selected thread even when the panels are hidden. */
  private client(engine: EngineClient): EngineClient {
    const markRead = async (id: ThreadId) => {
      if (this.visible) await engine.markRead(id);
      else this.unread = id;
    };
    return new Proxy(engine, {
      get(target, key) {
        if (key === "markRead") return markRead;
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }

  present = () => {
    this.visible++;
    const id = this.unread;
    this.unread = null;
    if (id && this.selection?.thread === id) {
      const { store } = this.entry!;
      const thread = store.get().model!.snapshot.threads.find(t => t.id === id);
      if (thread?.unread) void store.engine.markRead(id).catch(() => undefined);
    }
    return () => { this.visible--; };
  };

  /** Let React reattach during its initial effect check before releasing the last view. */
  attach = () => {
    this.attached++;
    return () => queueMicrotask(() => {
      if (--this.attached === 0) {
        this.unsubscribe?.();
        this.unsubscribe = undefined;
        this.entry?.store.dispose();
        this.entry = undefined;
        this.unread = null;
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
        this.entry = { store: new Store(this.client(start.engine), start.host), start };
      }
      const { store, start } = this.entry;
      await store.start();
      if (this.state() !== attempt) return;
      if (start.thread) await store.selectThread(start.thread);
      else if (start.project) store.selectProject(start.project);
      if (this.state() !== attempt) return;
      const ready: View = { phase: "ready", store, panel: start.panel };
      const stopSelection = store.subscribe(() => this.publish(ready));
      const stopNotices = store.onEvent((event, before) => {
        if (this.visible) return;
        const notice = noticeFor(event, before, false);
        if (notice) void store.host.notify(notice.title, notice.body);
      });
      this.unsubscribe = () => {
        stopSelection();
        stopNotices();
      };
      this.publish(ready);
    } catch (error) {
      if (this.state() !== attempt) return;
      this.entry?.store.dispose();
      this.publish({ phase: "failed", message: describeError(error) });
    }
  }
}
