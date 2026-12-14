import {
  Icon, standardTabs, usePanel, UserMessage,
  type Item, type ItemViewer, type PanelTabSpec, type ThreadView,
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

export const tabs: PanelTabSpec[] = standardTabs.map(tab => {
  if (tab.tab === "changes") return {
    ...tab,
    render(panel) {
      // A returned turn may omit completed work. Its history cannot establish a rollback.
      if (panel.view?.turns.length && !panel.changes.length) return <p className="panel-empty">No recorded changes</p>;
      return tab.render(panel);
    },
  };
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
  const name = path.split("/").at(-2) || path;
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
export const workflowItem: ItemViewer = item => {
  const { body } = item;
  if (body.kind === "userMessage" && !body.from && body.workflow) {
    return <WithWorkflow item={item} path={body.workflow} />;
  }
  return null;
};
