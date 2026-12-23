import { ChevronRightIcon, MessageSquarePlusIcon, XIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useState } from "react";
import { FileSurfaceAction } from "~/components/files/fileSurfaceChrome";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import type { CellChange } from "./compare";
import { MARK_LINES } from "./marks";
import { changePlace, changeText } from "./quote";
import type { Comparison } from "./useComparison";

const SHOWN = 500;

export function ChangeList(props: {
  readonly comparison: Exclude<Comparison, { state: "off" }>;
  readonly selected: { readonly sheet: string; readonly row: number; readonly col: number } | null;
  readonly onOpen: (change: CellChange) => void;
  readonly onQuote: () => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { comparison } = props;
  const result = comparison.state === "ready" ? comparison.result : null;
  const only = (kind: CellChange["kind"]) =>
    result?.changes.filter((change) => change.kind === kind) ?? [];
  const [calculated, moved] = [only("calculated"), only("moved")];
  const entered =
    result?.changes.filter((change) => change.kind !== "calculated" && change.kind !== "moved") ??
    [];
  const [names, movedNames] = [false, true].map((follows) =>
    (result?.names ?? [])
      .filter((name) => (name.moved ?? false) === follows)
      .map(({ name, before, after }) =>
        before === null
          ? gt`Name added: ${{ name }} is ${{ after }}`
          : after === null
            ? gt`Name removed: ${{ name }} was ${{ before }}`
            : follows
              ? gt`Name moved: ${{ name }} was ${{ before }}, is ${{ after }}`
              : gt`Name changed: ${{ name }} was ${{ before }}, is ${{ after }}`,
      ),
  );
  const rest = result
    ? [
        ...result.sheetsAdded.map((sheet) => gt`Sheet added: ${{ sheet }}`),
        ...result.sheetsRemoved.map((sheet) => gt`Sheet removed: ${{ sheet }}`),
        ...result.sheetsRenamed.map(
          (sheet) => gt`Sheet renamed: ${{ before: sheet.before }} to ${{ after: sheet.after }}`,
        ),
        ...names!,
      ]
    : [];
  const empty =
    result !== null && result.changes.length === 0 && rest.length === 0 && movedNames!.length === 0;
  return (
    <section
      aria-label={gt`Changes`}
      className="@container flex max-h-[45%] min-h-0 shrink-0 flex-col border-t border-border bg-background"
    >
      <header className="flex h-10 shrink-0 items-center gap-2 pl-3 pr-2">
        <h2 className="min-w-0 flex-1 truncate text-xs font-medium">
          {gt`Compared with ${{ name: comparison.name }}`}
        </h2>
        {result && !empty ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="shrink-0"
            onClick={props.onQuote}
          >
            <MessageSquarePlusIcon aria-hidden="true" />
            <span className="sr-only @lg:not-sr-only">{gt`Add changes to message`}</span>
          </Button>
        ) : null}
        <FileSurfaceAction label={gt`Stop comparing`} onPress={props.onClose}>
          <XIcon />
        </FileSurfaceAction>
      </header>
      {comparison.state === "working" ? (
        <div role="status" aria-label={gt`Comparing`} className="flex justify-center pb-4">
          <Spinner />
        </div>
      ) : comparison.state === "failed" ? (
        <p role="alert" className="px-3 pb-3 text-xs text-destructive">
          {gt`${{ name: comparison.name }} could not be compared.`}
        </p>
      ) : comparison.state === "partial" ? (
        <p role="alert" className="px-3 pb-3 text-xs text-destructive">
          {gt`T3 can read only part of ${{ name: comparison.name }}, so it was not compared.`}
        </p>
      ) : empty ? (
        <p className="px-3 pb-3 text-xs text-muted-foreground">{gt`No cells differ.`}</p>
      ) : (
        <div className="min-h-0 overflow-y-auto pb-2">
          <Lines texts={rest} />
          <Part title={gt`Entered`} line="entered" changes={entered} {...props} />
          <Part title={gt`Recalculated`} line="calculated" changes={calculated} {...props} />
          <Part title={gt`References moved`} changes={moved} names={movedNames!} {...props} />
        </div>
      )}
    </section>
  );
}

const Lines = (props: { readonly texts: readonly string[] }) =>
  props.texts.map((text) => (
    <p key={text} className="px-3 py-1 text-xs">
      {text}
    </p>
  ));

function Part(props: {
  readonly title: string;
  /** How the sheet marks these cells. Without marks the part starts closed. */
  readonly line?: keyof typeof MARK_LINES;
  readonly changes: readonly CellChange[];
  readonly names?: readonly string[];
  readonly selected: { readonly sheet: string; readonly row: number; readonly col: number } | null;
  readonly onOpen: (change: CellChange) => void;
}) {
  const gt = useGT();
  const [shown, setShown] = useState(SHOWN);
  const names = props.names ?? [];
  const count = props.changes.length + names.length;
  if (count === 0) return null;
  const rest = props.changes.length - shown;
  const mark = props.line && MARK_LINES[props.line];
  return (
    <details open={mark !== undefined} className="group/part">
      <summary className="sticky top-0 z-1 flex cursor-pointer list-none items-center gap-2 bg-background px-3 py-1 text-2xs text-muted-foreground">
        {mark ? (
          <span
            aria-hidden="true"
            className="h-2.5 w-4 border-[1.5px] bg-white"
            style={{
              borderColor: mark.colour,
              borderStyle: mark.dash.length > 0 ? "dashed" : "solid",
            }}
          />
        ) : null}
        <h3>
          {props.title} <span className="tabular-nums">{count}</span>
        </h3>
        <ChevronRightIcon aria-hidden="true" className="size-3 group-open/part:rotate-90" />
      </summary>
      <Lines texts={names} />
      <ul>
        {props.changes.slice(0, shown).map((change) => (
          <li key={`${change.kind}:${change.sheet}:${change.row}:${change.col}`}>
            <Row change={change} selected={props.selected} onOpen={props.onOpen} />
          </li>
        ))}
      </ul>
      {rest > 0 ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="mx-1 text-2xs text-muted-foreground"
          onClick={() => setShown(shown + SHOWN)}
        >
          {gt`${{ rest }} more`}
        </Button>
      ) : null}
    </details>
  );
}

function Row(props: {
  readonly change: CellChange;
  readonly selected: { readonly sheet: string; readonly row: number; readonly col: number } | null;
  readonly onOpen: (change: CellChange) => void;
}) {
  const gt = useGT();
  const { change, selected } = props;
  const text = changeText(change);
  const whole = change.kind.includes("-");
  const removed = change.kind.endsWith("-removed");
  const current =
    !removed &&
    selected?.sheet === change.sheet &&
    selected.row === change.row &&
    selected.col === change.col;
  return (
    <button
      type="button"
      aria-current={current || undefined}
      onClick={() => props.onOpen(change)}
      className="grid w-full grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)_minmax(0,1.4fr)] items-baseline gap-x-3 px-3 py-1 text-left text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none aria-current:bg-accent"
    >
      <span className="font-mono text-muted-foreground">
        {change.sheet}!{changePlace(change)}
      </span>
      <span className="truncate">{whole ? (removed ? gt`Removed` : gt`Added`) : change.label}</span>
      <span className="min-w-0 whitespace-pre-wrap break-words font-mono">
        {whole ? (
          <span className={removed ? "text-muted-foreground line-through" : undefined}>
            {text.before || text.after}
          </span>
        ) : (
          <>
            <span className="text-muted-foreground">{text.before}</span>
            <span aria-hidden="true" className="px-1.5 text-muted-foreground">
              →
            </span>
            <span className="sr-only">{gt`changed to`}</span>
            <span className="font-medium">{text.after}</span>
          </>
        )}
      </span>
    </button>
  );
}
