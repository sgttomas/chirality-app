import { useEffect, useRef, useState } from "react";
import { Columns2, FilePenLine, FileText, RotateCcw, Trash2 } from "lucide-react";
import { useDeskText } from "./DeskText";
import { headingSlug, MethodText } from "./MethodText";
import { ConfirmChange, CopyText, SaveText } from "./Actions";
import { DraftAction, type DraftSkillInfo } from "./DraftAction";
import { label } from "./discovery";
import { filename } from "./encounter";
import { TakePackage } from "./Handover";
import {
  assemble,
  canUse,
  discard,
  entry,
  maxEntryLength,
  packageFor,
  restore,
  revise,
  validName,
  type Skill,
  type SkillWork,
  type Template,
} from "./skills";

type Props = {
  skill: Skill;
  template: Template;
  work: SkillWork;
  change: (work: SkillWork) => void;
  panel?: boolean;
};

function Transfer({
  skill,
  template,
  work,
  editing,
  panel = false,
}: Props & { editing: boolean }) {
  const t = useDeskText();
  const file = editing ? entry : work.file;
  const edit = editing ? (work.edit ?? template.initial) : null;
  const available = !edit || canUse(template, edit);
  const contents = edit ? assemble(template, edit) : (skill.method.files[file] ?? "");
  const kit = packageFor(skill, template, edit);
  const name = edit?.name || filename(skill.method.name) + (editing ? "-copy" : "");
  const offerSkill: DraftSkillInfo = {
    name: edit?.name || skill.method.name,
    label: label(skill),
    source: editing ? t.edited : skill.kind === "library" ? skill.method.source : t.localFile,
    path:
      skill.kind === "library"
        ? "skills/" + skill.method.name + "/" + file
        : skill.method.description,
    edited: editing,
    ...(skill.kind === "library"
      ? {
          edition: skill.method.source,
          ...(skill.method.origin?.commit ? { commit: skill.method.origin.commit } : {}),
          libraryName: skill.method.name,
        }
      : {}),
    ...(!editing && file === entry && skill.kind === "library"
      ? { files: skill.method.files }
      : {}),
  };
  return (
    <div className="ch-tools">
      {available && <DraftAction text={contents} skill={offerSkill} />}
      {available && (
        <CopyText
          body={contents}
          primary={!panel}
          label={file !== entry ? t.copyFile : editing ? t.copyDraft : t.copySkill}
        />
      )}
      {kit && <TakePackage method={kit} />}
      {available && (
        <SaveText
          name={file === entry ? name + ".md" : file.split("/").at(-1) || "resource.txt"}
          body={contents}
          label={t.saveFile}
        />
      )}
    </div>
  );
}

// Keep the companion as literal text, including the heading and its markup.
// Fragments in this edition are plain Markdown heading slugs.
function LinkedText({ text, fragment }: { text: string; fragment: string | null }) {
  const target = useRef<HTMLElement>(null);
  const heading =
    fragment &&
    Array.from(text.matchAll(/^#{1,6} (.+)$/gm)).find((line) => headingSlug(line[1]!) === fragment);
  useEffect(() => {
    target.current?.scrollIntoView({ block: "center" });
  }, [fragment]);
  if (!heading) return text;
  return (
    <>
      {text.slice(0, heading.index)}
      <mark ref={target}>{heading[0]}</mark>
      {text.slice(heading.index + heading[0].length)}
    </>
  );
}

export function SkillReader(
  props: Props & { follow: (target: string, fragment?: string) => void },
) {
  const t = useDeskText();
  const { skill, work, change } = props;
  const method = skill.method;
  const files = Object.keys(method.files);
  const body = method.files[work.file] ?? "";
  const heading = body.search(/^# /m);
  const canRead = work.file === entry && skill.kind !== "file" && heading >= 0;
  const reading = canRead && !work.source;
  const article = body.slice(heading).replace(/^# [^\n]+\n/, "");
  function open(path: string, fragment: string | null = null) {
    change({ ...work, file: path, fragment });
  }
  return (
    <div className="ch-reader">
      <div className="ch-actions">
        <div className="ch-tools">
          {files.length > 1 ? (
            <label className="ch-select">
              <FileText aria-hidden />
              <select
                aria-label={t.resource}
                value={work.file}
                onChange={(e) => open(e.currentTarget.value)}
              >
                {files.map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </select>
            </label>
          ) : skill.kind === "file" ? (
            <span className="ch-tag">
              <FileText aria-hidden />
              {t.single}
            </span>
          ) : null}
          {canRead && (
            <button
              className="ch-link"
              type="button"
              onClick={() => change({ ...work, source: !work.source })}
            >
              {work.source ? t.formatted : t.showSource}
            </button>
          )}
          {work.file !== entry && (
            <button type="button" className="ch-link" onClick={() => open(entry)}>
              {t.back}
            </button>
          )}
        </div>
        <Transfer {...props} editing={false} />
      </div>
      {skill.kind === "library" && reading && (
        <details className="ch-basis">
          <summary>{t.conditions}</summary>
          {method.origin && (
            <pre className="ch-raw">
              {[
                method.origin.identity,
                method.origin.release,
                method.origin.commit,
                method.origin.path,
                method.origin.packageSha256,
                ...method.origin.links,
              ].join("\n")}
            </pre>
          )}
          <pre className="ch-raw">{body.slice(0, heading)}</pre>
          {Object.hasOwn(method.files, "execution.json") && (
            <button type="button" className="ch-link" onClick={() => open("execution.json")}>
              {t.readConditions("execution.json")}
            </button>
          )}
          <p className="ch-hint">{t.packageContents}</p>
        </details>
      )}
      {reading ? (
        <MethodText
          raw={article}
          files={method.files}
          open={open}
          follow={props.follow}
          fragment={work.fragment}
        />
      ) : (
        <pre key={work.file} className="ch-raw" tabIndex={0}>
          <LinkedText text={body} fragment={work.fragment} />
        </pre>
      )}
    </div>
  );
}

export function SkillEditor(props: Props) {
  const t = useDeskText();
  const { skill, template, work, change } = props;
  const [ask, setAsk] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  if (template.blocked)
    return (
      <p role="alert" className="ch-note">
        {t.incomplete}
      </p>
    );
  const edit = work.edit ?? template.initial;
  const original = skill.method.files[entry] ?? "";
  const update = (value: typeof edit) => {
    setAsk(false);
    change(revise(work, value));
  };
  const allowed = canUse(template, edit);
  const fixed = !!template.prefix;
  const limit = maxEntryLength - (fixed ? assemble(template, { ...edit, body: "" }).length : 0);
  return (
    <div className="ch-reader">
      <div className="ch-actions">
        <button
          type="button"
          className="ch-link"
          aria-pressed={work.beside}
          onClick={() => change({ ...work, beside: !work.beside })}
        >
          <Columns2 aria-hidden />
          {work.beside ? t.hideOriginal : t.showOriginal}
        </button>
        <Transfer {...props} editing />
      </div>
      {fixed && (
        <div className="ch-identity">
          <label className="ch-prompt">
            <span>{t.localName}</span>
            <input
              type="text"
              value={edit.name}
              aria-invalid={!validName(edit.name)}
              maxLength={64}
              spellCheck={false}
              onChange={(e) => update({ ...edit, name: e.currentTarget.value })}
            />
          </label>
          <details>
            <summary>{t.conditions}</summary>
            <pre className="ch-raw">{assemble(template, { ...edit, body: "" })}</pre>
          </details>
        </div>
      )}
      {fixed && !validName(edit.name) && (
        <p role="alert" className="ch-note">
          {t.invalidName}
        </p>
      )}
      {ask && work.edit && (
        <ConfirmChange
          discard
          question={t.confirmDiscard}
          cancel={() => {
            setAsk(false);
            editor.current?.focus();
          }}
          accept={() => {
            setAsk(false);
            change(discard(work));
            editor.current?.focus();
          }}
        />
      )}
      <div className={work.beside ? "ch-side-by-side" : "ch-single"}>
        <section>
          <div className="ch-between">
            <span className="ch-tag">
              <FilePenLine aria-hidden />
              {fixed ? t.instructions : t.editable}
            </span>
            {work.edit && !ask && (
              <button type="button" className="ch-link" onClick={() => setAsk(true)}>
                <Trash2 aria-hidden /> {t.discard}
              </button>
            )}
            {work.discarded && (
              <button
                type="button"
                className="ch-link"
                onClick={() => {
                  change(restore(work));
                  editor.current?.focus();
                }}
              >
                <RotateCcw aria-hidden /> {t.restore}
              </button>
            )}
          </div>
          <textarea
            ref={editor}
            className="ch-raw ch-edit"
            spellCheck={false}
            aria-label={t.editor}
            data-desk-field="entry"
            maxLength={limit}
            value={edit.body}
            onChange={(e) => update({ ...edit, body: e.currentTarget.value })}
          />
        </section>
        {work.beside && (
          <section aria-label={t.originalSkill}>
            <div className="ch-between">
              <span className="ch-tag">
                {t.original(skill.kind === "file" ? t.localFile : skill.method.source)}
              </span>
            </div>
            <pre tabIndex={0} className="ch-raw">
              {fixed ? template.initial.body : original}
            </pre>
          </section>
        )}
      </div>
      {!allowed && (!fixed || validName(edit.name)) && (
        <p role="status" className="ch-note">
          {t.enterText}
        </p>
      )}
      {fixed && (
        <p className="ch-hint">{skill.kind === "library" ? t.keepsSource : t.noCompanions}</p>
      )}
    </div>
  );
}
