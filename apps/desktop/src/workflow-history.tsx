import {
  Icon, standardTabs, usePanel, useStore, UserMessage,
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

export const tabs: PanelTabSpec[] = standardTabs.map(tab => tab.tab !== "workflow" ? tab : {
  ...tab,
  render(panel) {
    const path = panel.workflow ?? lastChoice(panel.view);
    if (!path) return tab.render(panel);
    if (!panel.workflows?.some(method => method.id === path)) {
      return (
        <div className="panel-workflow">
          <h2>{panel.workflows ? "Workflow unavailable" : "Workflow"}</h2>
          <code className="mono panel-workflow-path">{path}</code>
        </div>
      );
    }
    return tab.render(panel);
  },
});

function WithWorkflow({ item, path }: { item: Item; path: string }) {
  const methods = useStore(state => state.project ? state.workflows[state.project] : undefined);
  const panel = usePanel();
  if (!methods || methods.some(method => method.id === path)) return <UserMessage item={item} workflows={methods ?? []} />;

  // The ordinary chip requires a listed method when there are no attachments.
  // Put the recorded path on one control, preserving attachments and mentions on the message.
  const text = { ...item, body: { ...item.body, workflow: null } };
  return (
    <>
      <button className="quiet" style={{ justifySelf: "end" }} title={path}
        onClick={() => panel?.showWorkflow?.(path)}>
        <Icon name="book" /> Recorded workflow · {path.split("/").at(-2) || path}
      </button>
      <UserMessage item={text} workflows={methods} />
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
