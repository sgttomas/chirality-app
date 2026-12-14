import {
  FileChange, Icon, pendingFor, shortPath, standardTabs, usePanel, useProjectRoot, useStore, UserMessage,
  type Item, type ItemViewer, type PanelTabSpec, type PanelView, type ThreadView,
} from "@chirality/engine-ui";

/** A workflow ID is the path recorded on this message. The catalogue can change independently. */
function lastChoice(view: ThreadView | undefined) {
  for (const turn of [...(view?.turns ?? [])].reverse()) {
    for (const { body } of [...turn.items].reverse()) {
      if (body.kind === "userMessage" && body.workflow) return body.workflow;
    }
  }
  return null;
}

function Changes({ panel, tab }: { panel: PanelView; tab: PanelTabSpec }) {
  const root = useProjectRoot();
  // Follow the same pending request as the composer, including a request from a subagent.
  const pending = useStore(state => pendingFor(state.model!.snapshot, state.thread));
  const proposal = pending?.request.kind === "fileChange" && (
    <section className="panel-changes" aria-label="Proposed changes" key={pending.id}>
      <strong>Proposed changes</strong>
      {pending.request.files.map(({ path, diff }) => (
        <div className="panel-diff" key={path}>
          <header className="panel-diff-head">
            <code style={{ overflowWrap: "anywhere" }} title={path}>{shortPath(path, root)}</code>
          </header>
          {/* Preserve header-like lines in both raw file contents and unified patches.
              Reading the proposal must not trigger the composer's page-wide shortcuts. */}
          <pre aria-label="Proposed text" tabIndex={0} className="mono panel-preview-text"
            style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            onKeyDown={event => event.stopPropagation()}>{diff}</pre>
        </div>
      ))}
    </section>
  );
  if (panel.changes.length) return <>
    {proposal}
    <p className="panel-empty" style={{ paddingBottom: 0 }}>Recorded patches · outcome unverified</p>
    {tab.render(panel)}
  </>;
  if (proposal) return proposal;
  // A returned turn may omit completed work. Its history cannot establish a rollback.
  if (panel.view?.turns.length) return <p className="panel-empty">No recorded changes</p>;
  return tab.render(panel);
}

export const tabs: PanelTabSpec[] = standardTabs.map(tab => {
  if (tab.tab === "changes") return { ...tab, render: panel => <Changes tab={tab} panel={panel} /> };
  if (tab.tab !== "workflow") return tab;
  return {
    ...tab,
    render(panel) {
      const path = panel.workflow ?? lastChoice(panel.view);
      if (!path) {
        if (panel.view?.turns.length) return <p className="panel-empty">No recorded workflow</p>;
        return tab.render(panel);
      }
      if (panel.workflows?.some(method => method.id === path)) {
        return <><p className="panel-empty" style={{ paddingBottom: 0 }}>Current file</p>{tab.render(panel)}</>;
      }
      return (
        <div className="panel-workflow">
          <h2>{panel.workflows ? "Workflow unavailable" : "Recorded workflow"}</h2>
          <code className="mono panel-workflow-path">{path}</code>
        </div>
      );
    },
  };
});

function WithWorkflow({ item, path }: { item: Item; path: string }) {
  const panel = usePanel();
  const listed = useStore(state => state.workflows[state.project!]?.find(method => method.id === path));
  const name = listed?.name ?? path.split("/").slice(-2).join("/");
  // Show the recorded choice once, independently of today's list. Engine still renders
  // the message, attachments and mentions. Only this presentation copy omits the chip.
  const text = { ...item, body: { ...item.body, workflow: null } };
  return (
    <>
      <button className="chip chip--workflow" style={{ justifySelf: "end" }} title={path}
        aria-label={"Recorded workflow · " + name}
        onClick={() => panel?.showWorkflow?.(path)}>
        <Icon name="book" /> {name}
      </button>
      <UserMessage item={text} workflows={[]} />
    </>
  );
}

// Keep Engine's own sender, report and navigation controls for messages from other threads.
export const historyItem: ItemViewer = item => {
  const { body } = item;
  if (body.kind === "fileChange") {
    // The pin reports a completed diff for declined patches too.
    return <div>
      <small className="faint">{item.done ? "Recorded patch · outcome unverified" : "Proposed patch"}</small>
      <FileChange item={item} />
    </div>;
  }
  if (body.kind === "userMessage" && !body.from && body.workflow) {
    return <WithWorkflow item={item} path={body.workflow} />;
  }
  return null;
};
