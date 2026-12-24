import { ChevronDownIcon, GitCompareArrowsIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useLayoutEffect, useRef, useState } from "react";
import { FileSurfaceAction } from "~/components/files/fileSurfaceChrome";
import { Button } from "~/components/ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/menu";
import { cn } from "~/lib/utils";
import { AddToMessage } from "./AddToMessage";
import type { OtherWorkbook, WorkbookFile } from "./WorkbookFile";
import { useSaveDate } from "./saveDate";
import type { Baseline, PreviousSave } from "./versions";

/** The selected cells' address and contents, and what can be done with them. */
export function SheetBar(props: {
  readonly address: string;
  readonly contents: string;
  readonly before: string | null;
  readonly file: WorkbookFile | null;
  readonly previous: PreviousSave | null;
  readonly onQuote: () => Promise<boolean>;
  readonly onCompare: (baseline: Baseline) => void;
  readonly onUnreadable: () => void;
}) {
  const gt = useGT();
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);
  const text = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = text.current;
    if (!element || expanded) return;
    const measure = () => setClipped(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [props.contents, expanded]);
  return (
    <div data-sheet-bar="" className="@container shrink-0 border-b border-border/60 bg-background">
      <div className="flex min-h-10 flex-wrap items-start gap-x-2 px-3 py-1 @lg:flex-nowrap">
        <output
          aria-label={gt`Selected cells`}
          className="flex h-8 min-w-14 shrink-0 items-center font-mono text-xs font-medium text-foreground"
        >
          {props.address}
        </output>
        <div className="my-1.5 h-5 w-px shrink-0 bg-border" />
        <div
          ref={text}
          role="status"
          aria-label={gt`Cell contents`}
          className={cn(
            "min-w-0 flex-1 select-text py-2 font-mono text-xs leading-4 text-foreground",
            expanded
              ? "max-h-40 overflow-auto whitespace-pre-wrap break-words"
              : "overflow-hidden text-ellipsis whitespace-nowrap",
          )}
        >
          {props.contents}
          {props.before !== null ? (
            <span className="ml-3 text-muted-foreground">{gt`was ${{ before: props.before }}`}</span>
          ) : null}
        </div>
        {clipped || expanded ? (
          <FileSurfaceAction
            label={expanded ? gt`Show one line` : gt`Show all of it`}
            onPress={() => setExpanded((value) => !value)}
          >
            <ChevronDownIcon className={cn("transition-transform", expanded && "rotate-180")} />
          </FileSurfaceAction>
        ) : null}
        {props.file ? (
          <div className="-mx-2 flex w-[calc(100%+1rem)] flex-wrap @lg:mx-0 @lg:w-auto @lg:flex-nowrap @lg:gap-2">
            <AddToMessage key={props.address} label={gt`Add to message`} onAdd={props.onQuote} />
            <CompareMenu
              file={props.file}
              previous={props.previous}
              onCompare={props.onCompare}
              onUnreadable={props.onUnreadable}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CompareMenu(props: {
  readonly file: WorkbookFile;
  readonly previous: PreviousSave | null;
  readonly onCompare: (baseline: Baseline) => void;
  readonly onUnreadable: () => void;
}) {
  const gt = useGT();
  const date = useSaveDate();
  const { previous } = props;
  const [beside, setBeside] = useState<readonly OtherWorkbook[] | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const use = (name: string, read: () => Promise<ArrayBuffer>) =>
    void read()
      .then((bytes) => props.onCompare({ name, bytes, prepared: false, saved: null }))
      .catch(props.onUnreadable);
  return (
    <>
      <Menu
        onOpenChange={(open) => {
          if (open) void props.file.beside().then(setBeside, () => setBeside([]));
        }}
      >
        <MenuTrigger
          render={<Button type="button" size="sm" variant="ghost" className="shrink-0" />}
        >
          <GitCompareArrowsIcon aria-hidden="true" />
          {gt({ context: "verb, compares a workbook with another version" })`Compare`}
        </MenuTrigger>
        <MenuPopup align="end" className="min-w-56">
          {previous ? (
            <>
              <MenuItem
                onClick={() => {
                  const file = props.file.path.split("/").at(-1)!;
                  const name = previous.saved === null ? gt`an earlier save of ${{ file }}` : file;
                  props.onCompare({ ...previous, name, prepared: true });
                }}
              >
                {previous.saved === null
                  ? gt`Previous save`
                  : gt`Previous save, ${{ date: date.format(previous.saved) }}`}
              </MenuItem>
              <MenuSeparator />
            </>
          ) : null}
          {beside && beside.length > 0 ? (
            <>
              <MenuGroup>
                <MenuGroupLabel>{gt`In this folder`}</MenuGroupLabel>
                <div className="max-h-64 overflow-y-auto">
                  {beside.map((other) => (
                    <MenuItem
                      key={other.path}
                      onClick={() => use(other.name, () => props.file.read(other.path))}
                    >
                      {other.name}
                    </MenuItem>
                  ))}
                </div>
              </MenuGroup>
              <MenuSeparator />
            </>
          ) : null}
          <MenuItem onClick={() => picker.current?.click()}>{gt`Choose a file…`}</MenuItem>
        </MenuPopup>
      </Menu>
      <input
        ref={picker}
        type="file"
        accept=".xlsx"
        hidden
        aria-label={gt`Workbook to compare with`}
        onChange={(event) => {
          const chosen = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (chosen) use(chosen.name, () => chosen.arrayBuffer());
        }}
      />
    </>
  );
}
