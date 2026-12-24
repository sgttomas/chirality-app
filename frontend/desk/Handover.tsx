import { useEffect, useRef, useState } from "react";
import { Archive, FileText, RotateCcw, X } from "lucide-react";
import { useDeskText } from "./DeskText";
import { CopyText, OpenFile, SaveText, copyBytes, download } from "./Actions";
import { DraftAction } from "./DraftAction";
import { filename, textLimit } from "./encounter";
import {
  brief,
  fromMarkdown,
  restore,
  maxEntryLength,
  notice,
  type Method,
  type Skill,
  type SkillWork,
  type Template,
} from "./skills";

export function TakePackage({ method }: { method: Method }) {
  const t = useDeskText();
  const [busy, setBusy] = useState(false);
  const [failed, fail] = useState(false);
  async function take() {
    try {
      setBusy(true);
      fail(false);
      const { default: Zip } = await import("jszip");
      const kit = new Zip();
      if (!method.origin) throw Error("Missing package source");
      // Leave attribution outside the package so the Library's own digest
      // still verifies an unedited export.
      kit.file("LICENSE.md", notice);
      kit.file(
        "SOURCE.json",
        JSON.stringify(
          {
            source: method.origin,
            entry: "skills/" + method.name + "/SKILL.md",
            edited: method.origin.path !== "skills/" + method.name + "/SKILL.md",
          },
          null,
          2,
        ) + "\n",
      );
      for (const [file, content] of Object.entries(method.files)) {
        kit.file("skills/" + method.name + "/" + file, content, {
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
        <Archive aria-hidden /> {busy ? t.preparing : t.savePackage}
      </button>
      {failed && <span role="alert">{t.packageError}</span>}
    </>
  );
}

export function FilePicker({
  index,
  onOpen,
  panel = false,
}: {
  index: number;
  onOpen: (skill: Skill) => void;
  panel?: boolean;
}) {
  const t = useDeskText();
  const [error, fail] = useState(false);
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
      fail(false);
      onOpen(skill);
    } catch {
      if (last.current === attempt) fail(true);
    }
  }
  return (
    <div className="ch-file">
      <OpenFile
        label={t.openSkill}
        name={t.openSkillInput}
        accept=".md"
        className="ch-link"
        open={(file) => void read(file)}
      />
      {error && (
        <div className="ch-error">
          <p role="alert" className="ch-hint">
            {t.fileError}
          </p>
          <button
            type="button"
            className="ch-link"
            aria-label={t.dismissError}
            onClick={() => fail(false)}
          >
            <X aria-hidden />
            {panel ? t.close : null}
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
  panel = false,
}: {
  skill: Skill;
  template: Template;
  work: SkillWork;
  change: (next: SkillWork) => void;
  panel?: boolean;
}) {
  const t = useDeskText();
  const message = brief(skill, template, work);
  const unavailable = work.choice === "variation" && !work.edit;
  const original = skill.kind === "library" ? skill.method.source : t.openedFile;
  return (
    <div className="ch-brief">
      <label className="ch-prompt">
        <span>{t.steering}</span>
        <textarea
          aria-label={t.steering}
          data-desk-field="steering"
          rows={4}
          maxLength={textLimit}
          placeholder={
            skill.kind !== "file" && skill.method.name === "engineer-the-environment"
              ? t.workshopHint
              : t.skillHint
          }
          value={work.steering}
          onChange={(e) => change({ ...work, steering: e.currentTarget.value })}
        />
      </label>
      <div className="ch-actions">
        <label className="ch-select">
          <FileText aria-hidden />
          <select
            aria-label={t.include}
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
                {unavailable ? t.discarded : t.edited}
              </option>
            )}
          </select>
        </label>
        <div className="ch-tools">
          {message && (
            <SaveText
              name={filename(skill.method.name) + "-brief.txt"}
              body={message}
              label={t.saveBrief}
            />
          )}
          <CopyText body={message} label={t.copyBrief} primary={!panel} />
          <DraftAction text={message} brief />
        </div>
      </div>
      {unavailable && work.discarded && (
        <div className="ch-confirm">
          <p role="status">{t.copyGone}</p>
          <button type="button" className="ch-btn" onClick={() => change(restore(work))}>
            <RotateCcw aria-hidden /> {t.restore}
          </button>
        </div>
      )}
      {work.choice === "variation" && work.edit && !message && !!work.steering.trim() && (
        <p role="status" className="ch-note">
          {t.completeCopy}
        </p>
      )}
      {message && (
        <section className="ch-preview" aria-label={t.full}>
          <div className="ch-between">
            <h2>{t.full}</h2>
            <span className="ch-hint">{t.noAttachments}</span>
          </div>
          <pre className="ch-raw" tabIndex={0}>
            {message}
          </pre>
        </section>
      )}
    </div>
  );
}
