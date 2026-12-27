import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import {
  FILE_COMMENT_SECTION_TITLE,
  resolveReviewCommentSectionTitle,
} from "@t3tools/shared/reviewCommentFormat";
import { officePreviewKind } from "@t3tools/shared/filePreview";
import { createContext, use, useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { assetEnvironment } from "~/state/assets";
import { projectEnvironment } from "~/state/projects";
import { useAtomQueryRunner } from "~/state/use-atom-query-runner";
import { resolveAssetUrl } from "~/assets/assetUrls";
import { useEnvironmentHttpBaseUrl } from "~/state/environments";
import { useComposerDraftStore, type ComposerThreadTarget } from "~/composerDraftStore";
import { readBoundedDocument } from "~/components/files/readBoundedDocument";
import { officePreviewDownloadLimit } from "~/components/files/officePreviewProtocol";
import { fingerprint } from "./versions";

export interface OtherWorkbook {
  readonly path: string;
  readonly name: string;
}
/** The workbook on show, when it is a file of the project a message can quote. */
export interface WorkbookFile {
  readonly key: string;
  readonly path: string;
  readonly quote: (rangeLabel: string, contents: string) => void;
  /** The other workbooks beside this one. */
  readonly beside: () => Promise<readonly OtherWorkbook[]>;
  readonly read: (path: string) => Promise<ArrayBuffer>;
}

const WorkbookFileContext = createContext<WorkbookFile | null>(null);
export const useWorkbookFile = () => use(WorkbookFileContext);
export const WorkbookFileProvider = WorkbookFileContext;

export function ProjectWorkbook(props: {
  readonly environmentId: EnvironmentId;
  readonly threadRef: ScopedThreadRef;
  readonly draft: boolean;
  readonly cwd: string;
  readonly path: string;
  readonly target: ComposerThreadTarget;
  readonly mutationId: string | null;
  /** Shows the file as of `mutationId`, which also moves on when the person comes back to the window. */
  readonly children: (mutationId: string | null) => ReactNode;
}) {
  const { environmentId, cwd, path, target } = props;
  const listEntries = useAtomQueryRunner(projectEnvironment.listEntries, {
    reportFailure: false,
    refresh: true,
  });
  const createUrl = useAtomQueryRunner(assetEnvironment.createUrl, {
    reportFailure: false,
    refresh: true,
  });
  const baseUrl = useEnvironmentHttpBaseUrl(environmentId);
  const addReviewComment = useComposerDraftStore((store) => store.addReviewComment);
  const [returns, setReturns] = useState(0);
  const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  const value: WorkbookFile = {
    key: `${environmentId}:${cwd}:${path}`,
    path,
    quote: (rangeLabel, contents) => {
      const sectionId = `file:${path}`;
      addReviewComment(target, {
        id: crypto.randomUUID(),
        sectionId,
        sectionTitle: resolveReviewCommentSectionTitle({
          sectionId,
          sectionTitle: FILE_COMMENT_SECTION_TITLE,
          text: "",
        }),
        filePath: path,
        startIndex: 0,
        endIndex: 0,
        rangeLabel,
        text: "",
        diff: contents,
        fenceLanguage: "text",
      });
    },
    beside: async () => {
      const result = await listEntries({ environmentId, input: { cwd, directoryPath: folder } });
      if (result._tag === "Failure") return [];
      return result.value.entries
        .filter((entry) => entry.kind === "file" && entry.path !== path && isWorkbook(entry.path))
        .filter((entry) => entry.path.slice(0, Math.max(0, entry.path.lastIndexOf("/"))) === folder)
        .map((entry) => ({
          path: entry.path,
          name: entry.path.slice(entry.path.lastIndexOf("/") + 1),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    },
    read: async (other) => {
      const absolute = `${cwd.replace(/[\\/]$/, "")}/${other}`;
      const result = await createUrl({
        environmentId,
        input: {
          resource: props.draft
            ? { _tag: "draft-workspace-file", cwd, path: absolute }
            : { _tag: "media-file", threadId: props.threadRef.threadId, path: absolute },
        },
      });
      const url =
        result._tag === "Success" && baseUrl
          ? resolveAssetUrl(baseUrl, result.value.relativeUrl)
          : null;
      if (!url) throw new Error("unavailable");
      return readBoundedDocument(
        url,
        new AbortController().signal,
        officePreviewDownloadLimit("xlsx"),
        {},
      );
    },
  };
  const watches = isWorkbook(path);
  const { draft } = props;
  const contents = useEffectEvent(() => value.read(path).then(fingerprint, () => null));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Excel saves outside T3's sight; look at the file again when the window regains focus.
  useEffect(() => {
    if (!watches) return;
    let ended = false;
    let asking = false;
    // T3 gives a thread's file a revision and reloads only a new one. It gives a draft's file
    // none, so what the file holds has to say whether somebody saved it.
    let shown = draft ? contents() : undefined;
    const back = async () => {
      if (!shown) return setReturns((count) => count + 1);
      if (asking) return;
      asking = true;
      const [before, now] = await Promise.all([shown, contents()]);
      asking = false;
      if (ended || now === null || now === before) return;
      shown = Promise.resolve(now);
      setReturns((count) => count + 1);
    };
    const onFocus = () => void back();
    window.addEventListener("focus", onFocus);
    return () => {
      ended = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [watches, draft, path, props.mutationId]);
  return (
    <WorkbookFileContext value={value}>
      {props.children(
        returns === 0 ? props.mutationId : `${props.mutationId ?? ""}:returned:${returns}`,
      )}
    </WorkbookFileContext>
  );
}

export const isWorkbook = (name: string) =>
  !/(^|[\\/])~\$/.test(name) && officePreviewKind({ name }) === "xlsx";
