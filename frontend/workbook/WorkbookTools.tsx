import type { CellAddr, CellRange } from "@betteroffice/xlsx/headless";
import { useGT } from "gt-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FileSurfaceNotice } from "~/components/files/fileSurfaceChrome";
import type { SheetMethods, SheetTab } from "~/components/files/office/sheet-protocol";
import type { createWorkerClient } from "~/components/files/office/worker-rpc";
import { ChangeList } from "./ChangeList";
import { changeMarks, type Mark } from "./marks";
import { quoteCells, quoteChanges, quotedAddress, rangeAddress } from "./quote";
import { SheetBar } from "./SheetBar";
import { useSaveDate } from "./saveDate";
import { useComparison } from "./useComparison";
import { useWorkbookFile } from "./WorkbookFile";

export interface Picked {
  readonly sheet: number;
  readonly range: CellRange;
  readonly active: CellAddr;
}

/** What surrounds T3's sheet: the selected cell's contents above it, and its changes below. */
export function WorkbookTools(props: {
  readonly bytes: ArrayBuffer;
  /** Whether T3 left out some of the workbook to show it. */
  readonly partial: boolean;
  readonly engine: ReturnType<typeof createWorkerClient<SheetMethods>>;
  readonly picked: Picked | undefined;
  readonly activeSheet: SheetTab | undefined;
  readonly used: CellRange | undefined;
  readonly onMarks: (marks: readonly Mark[]) => void;
  /** Goes to a cell; false when its sheet is hidden. */
  readonly onOpen: (sheet: string, cell: CellAddr) => boolean;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const file = useWorkbookFile();
  const date = useSaveDate();
  const { engine, picked, activeSheet, used, onMarks } = props;
  const { previous, comparison, compareWith } = useComparison(file, props.bytes, props.partial);
  const [contents, setContents] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const compared =
    comparison.state === "off"
      ? ""
      : comparison.saved === null
        ? comparison.name
        : gt`${{ name: comparison.name }}, saved ${{ date: date.format(comparison.saved) }}`;
  const changes = comparison.state === "ready" ? comparison.result.changes : null;
  const sheet = activeSheet?.name ?? "";
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the selected cell from the workbook worker and drop a reply a newer selection overtook.
  useEffect(() => {
    if (!picked) return;
    const controller = new AbortController();
    void engine
      .call(
        "input",
        { sheet: picked.sheet, cell: picked.active },
        { key: "input", signal: controller.signal },
      )
      .then((text) => !controller.signal.aborted && setContents(text))
      .catch(() => undefined);
    return () => controller.abort();
  }, [engine, picked]);
  const onSheet = useMemo(
    () =>
      new Map(
        (changes ?? [])
          .filter(
            (change) =>
              change.sheet === sheet && (change.kind === "entered" || change.kind === "calculated"),
          )
          .map((change) => [
            `${rangeAddress({ top: change.row, bottom: change.row, left: change.col, right: change.col })}`,
            change,
          ]),
      ),
    [changes, sheet],
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hand the sheet's highlighted cells to the canvas that paints them.
  useEffect(() => {
    onMarks(changes ? changeMarks(changes, sheet) : []);
  }, [changes, sheet, onMarks]);

  const single = (cell: CellAddr) => ({
    top: cell.row,
    bottom: cell.row,
    left: cell.col,
    right: cell.col,
  });
  const here = picked && picked.sheet === activeSheet?.index ? picked : undefined;
  const quote = (label: string, text: string | null | undefined) => {
    setNotice(
      text
        ? null
        : text === ""
          ? gt`These cells are empty.`
          : gt`Select fewer cells to add them to the message.`,
    );
    if (text) file?.quote(label, text);
    return Boolean(text && file);
  };
  const quoteSelection = async () => {
    if (!here) return false;
    const range = {
      top: here.range.top,
      left: here.range.left,
      bottom: Math.min(here.range.bottom, Math.max(here.range.top, used?.bottom ?? 0)),
      right: Math.min(here.range.right, Math.max(here.range.left, used?.right ?? 0)),
    };
    return engine
      .call("filled", { sheet: here.sheet, range })
      .then((cells) =>
        quote(quotedAddress(sheet, here.range), cells && (cells.length ? quoteCells(cells) : "")),
      )
      .catch(() => {
        setNotice(gt`These cells could not be read.`);
        return false;
      });
  };
  const change = here ? onSheet.get(rangeAddress(single(here.active))) : undefined;
  const before = change ? (change.before?.formula ?? change.before?.text ?? "") : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SheetBar
        address={here ? rangeAddress(here.range) : ""}
        contents={
          props.partial
            ? gt`T3 can read only part of this workbook, so its cells can’t be quoted or compared.`
            : contents
        }
        before={change?.kind === "calculated" ? (change.before?.text ?? null) : before}
        file={props.partial ? null : file}
        previous={previous}
        onQuote={quoteSelection}
        onCompare={(baseline) => {
          setNotice(null);
          compareWith(baseline);
        }}
        onUnreadable={() => setNotice(gt`That workbook could not be read.`)}
      />
      {notice ? <FileSurfaceNotice>{notice}</FileSurfaceNotice> : null}
      {props.children}
      {comparison.state !== "off" ? (
        <ChangeList
          comparison={comparison}
          name={compared}
          selected={here ? { sheet, ...here.active } : null}
          onOpen={(item) => {
            const shown = props.onOpen(item.sheet, { row: item.row, col: item.col });
            setNotice(shown ? null : gt`${{ sheet: item.sheet }} is a hidden sheet.`);
          }}
          onQuote={async () =>
            comparison.state === "ready" &&
            quote(`changes since ${compared}`, quoteChanges(comparison.result))
          }
          onClose={() => compareWith(null)}
        />
      ) : null}
    </div>
  );
}
