import { useEffect, useRef, useState } from "react";
import { Archive, FileText, RotateCcw, X } from "lucide-react";
import { CopyText, OpenFile, SaveText, copyBytes, download } from "./Actions";
import { DraftAction } from "./DraftAction";
import { filename, textLimit } from "./encounter";
import {
  brief,
  fromMarkdown,
  restore,
  maxEntryLength,
  type Method,
  type Skill,
  type SkillWork,
  type Template,
} from "./skills";

export function TakePackage({ method }: { method: Method }) {
  const [busy, setBusy] = useState(false);
  const [failed, fail] = useState(false);
  async function take() {
    try {
      setBusy(true);
      fail(false);
      const { default: Zip } = await import("jszip");
      const kit = new Zip();
      for (const [file, content] of Object.entries(method.files)) {
        kit.file(method.name + "/" + file, content, {
          unixPermissions: method.executable?.includes(file) ? 0o100755 : 0o100644,
        });
      }
      const archive = await kit.generateAsync({
        type: "blob",
        platform: "UNIX",
        compression: "DEFLATE",
      });
      download(method.name + ".zip", archive);
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="ch-btn" disabled={busy} onClick={() => void take()}>
        <Archive aria-hidden /> {busy ? "Preparing…" : "Save package"}
      </button>
      {failed && <span role="alert">Could not prepare this package.</span>}
    </>
  );
}

export function FilePicker({ index, onOpen }: { index: number; onOpen: (skill: Skill) => void }) {
  const [error, fail] = useState("");
  const last = useRef(0);
  useEffect(
    () => () => {
      last.current++;
    },
    [],
  );
  async function read(file: File) {
    const attempt = ++last.current;
    try {
      if (!/\.md$/i.test(file.name)) throw Error();
      const body = await copyBytes(file, 4 * maxEntryLength);
      if (last.current !== attempt) return;
      const skill = fromMarkdown(file.name, body, index);
      fail("");
      onOpen(skill);
    } catch {
      if (last.current === attempt)
        fail("Choose a non-empty UTF-8 Markdown file up to 500,000 characters.");
    }
  }
  return (
    <div className="ch-file">
      <OpenFile
        label="Open skill file"
        name="Open a skill file"
        accept=".md"
        className="ch-link"
        open={(file) => void read(file)}
      />
      {error && (
        <div className="ch-error">
          <p role="alert" className="ch-hint">
            {error}
          </p>
          <button
            type="button"
            className="ch-link"
            aria-label="Dismiss file error"
            onClick={() => fail("")}
          >
            <X aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

export function PrepareBrief({
  skill,
  template,
  work,
  change,
}: {
  skill: Skill;
  template: Template;
  work: SkillWork;
  change: (next: SkillWork) => void;
}) {
  const message = brief(skill, template, work);
  const unavailable = work.choice === "variation" && !work.edit;
  const original =
    skill.kind === "library"
      ? skill.method.source
      : skill.kind === "file"
        ? "Opened file"
        : "Original draft";
  return (
    <div className="ch-brief">
      <label className="ch-prompt">
        <span>Your steering</span>
        <textarea
          aria-label="Your steering"
          rows={4}
          maxLength={textLimit}
          placeholder={
            skill.kind === "workshop"
              ? "Where did you have to step in? What should happen next time?"
              : "What should the agent do with this skill?"
          }
          value={work.steering}
          onChange={(e) => change({ ...work, steering: e.currentTarget.value })}
        />
      </label>
      <div className="ch-actions">
        <label className="ch-select">
          <FileText aria-hidden />
          <select
            aria-label="Skill to include"
            value={work.choice}
            onChange={(e) =>
              change({
                ...work,
                choice: e.currentTarget.value === "variation" ? "variation" : "original",
              })
            }
          >
            <option value="original">{original}</option>
            {(work.edit || unavailable) && (
              <option value="variation" disabled={unavailable}>
                {unavailable ? "Discarded copy" : "Edited copy"}
              </option>
            )}
          </select>
        </label>
        <div className="ch-tools">
          {message && (
            <SaveText
              name={filename(skill.method.name) + "-brief.txt"}
              body={message}
              label="Save brief"
            />
          )}
          <CopyText body={message} label="Copy brief" primary />
          <DraftAction text={message} />
        </div>
      </div>
      {unavailable && work.discarded && (
        <div className="ch-confirm">
          <p role="status">The selected copy was discarded.</p>
          <button type="button" className="ch-btn" onClick={() => change(restore(work))}>
            <RotateCcw aria-hidden /> Restore copy
          </button>
        </div>
      )}
      {work.choice === "variation" && work.edit && !message && !!work.steering.trim() && (
        <p role="status" className="ch-note">
          Complete the edited copy or choose the original.
        </p>
      )}
      {message && (
        <section className="ch-preview" aria-label="Full message">
          <div className="ch-between">
            <h2>Full message</h2>
            <span className="ch-hint">Instructions only · no attachments</span>
          </div>
          <pre className="ch-raw" tabIndex={0}>
            {message}
          </pre>
        </section>
      )}
    </div>
  );
}
