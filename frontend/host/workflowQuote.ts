import { mSource, msg } from "gt-react";
import type { Editor } from "@pierre/diffs/edit";
import {
  readWorkflowQuestion,
  workflowAgentSummary,
  workflowAnswer,
  workflowResultLines,
  workflowWithdrawal,
  type WorkflowBeat,
} from "@t3tools/client-runtime/workflows";
import type { WorkflowQuestion, WorkflowRun, WorkflowStep } from "@t3tools/contracts";
import { inferReviewCommentFenceLanguage } from "@t3tools/shared/reviewCommentFormat";
import type { ReviewCommentContext } from "../reviewCommentContext";

export interface WorkflowQuote {
  readonly text: string;
  readonly quote: Omit<ReviewCommentContext, "id" | "diff">;
}

export interface DefinitionSource {
  readonly name: string;
  readonly contents: string;
  readonly dirty: boolean;
  readonly stale: boolean;
  readonly errors: boolean;
  readonly editor: { readonly current: Editor<"file"> | null };
}

// Read Pierre's document at the click. The original File prop does not follow edits,
// and a DOM selection may omit lines that the virtualizer has unmounted.
export function definitionQuote(server: string, file: DefinitionSource): WorkflowQuote {
  const editor = file.editor.current;
  const document = editor?.getEditState()?.document;
  const passages = (editor?.getViewState().selections ?? []).flatMap(({ start, end }) => {
    if (!document) return [];
    if (start.line > end.line || (start.line === end.line && start.character > end.character))
      [start, end] = [end, start];
    const text = document.getText({ start, end });
    if (!text) return [];
    const last = end.line - (end.character === 0 ? 1 : 0);
    return [
      {
        text,
        first: start.line,
        last,
        label: start.line === last ? `L${start.line + 1}` : `L${start.line + 1}–L${last + 1}`,
      },
    ];
  });
  const range = passages.map((part) => part.label).join(", ");
  const state = file.dirty ? "unsaved edits" : "file on disk";
  const note = [
    `Workflow definition ${file.name}${range ? " " + range : ""} (${state})`,
    server,
    file.stale && "File changed on disk",
    file.errors && "Load errors",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    text: passages.length ? passages.map((part) => part.text).join("\n") : file.contents,
    quote: {
      sectionId: "workflow:definition",
      sectionTitle: mSource(msg("Workflow definition")),
      filePath: file.name,
      startIndex: passages[0]?.first ?? 0,
      endIndex: passages.at(-1)?.last ?? 0,
      rangeLabel: range || state,
      text: note,
      fenceLanguage: inferReviewCommentFenceLanguage(file.name),
    },
  };
}

export type RunSource =
  | { readonly kind: "summary" }
  | { readonly kind: "step"; readonly step: WorkflowBeat | WorkflowStep }
  | { readonly kind: "question"; readonly question: WorkflowQuestion }
  | { readonly kind: "result"; readonly result: WorkflowRun["result"] };

function resultText(result: WorkflowRun["result"]) {
  return workflowResultLines(result).map(({ label, value }) =>
    label === null ? value : `${label}: ${value}`,
  );
}

// Project the feed's fields only. Raw requests, answer session IDs and unsubmitted
// reasons are not part of what the person picked.
function stepText(step: WorkflowBeat | WorkflowStep) {
  const heading = `Step ${step.name} (${step.status})`;
  if (step.kind === "ask") {
    const answer = workflowAnswer(step.result);
    const withdrawal = workflowWithdrawal(step.result);
    return [
      heading,
      answer?.choice,
      answer?.reason,
      withdrawal && `Withdrawn by ${withdrawal.by}`,
      withdrawal?.reason,
    ];
  }
  if (step.kind === "agent") {
    const { said, facts } = workflowAgentSummary(step);
    return [
      heading,
      step.status === "failed" && step.detail,
      said,
      ...facts.map(({ label, value }) => `${label}: ${value}`),
    ];
  }
  if (step.kind === "run") return [heading, step.childRun?.title, step.childRun?.runId];
  return [heading, step.detail, ...resultText(step.result)];
}

export function runQuote(server: string, run: WorkflowRun, source: RunSource): WorkflowQuote {
  const version = run.version == null ? "" : ` version ${run.version}`;
  const note = `${run.workflow}${version} · observed from run ${run.runId} (${run.status}) · ${server}`;
  const lines = () => {
    switch (source.kind) {
      case "summary":
        return [
          run.title,
          `Started ${run.startedAt}`,
          run.endedAt && `Ended ${run.endedAt}`,
          run.detail,
        ];
      case "step":
        return stepText(source.step);
      case "result":
        return ["Result", run.detail, ...resultText(source.result)];
      case "question": {
        const { title, body, choices } = readWorkflowQuestion(source.question);
        return [
          `Waiting question: ${source.question.name}`,
          title,
          body,
          ...choices.map(({ value, description }) =>
            description ? `${value}: ${description}` : value,
          ),
        ];
      }
    }
  };
  return {
    text: lines().filter(Boolean).join("\n"),
    quote: {
      sectionId: "workflow:run",
      sectionTitle: mSource(msg("Workflow run")),
      filePath: run.workflow,
      startIndex: 0,
      endIndex: 0,
      rangeLabel: source.kind === "step" ? source.step.name : source.kind,
      text: note,
      fenceLanguage: "text",
    },
  };
}
