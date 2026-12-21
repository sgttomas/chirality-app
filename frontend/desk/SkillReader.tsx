import { useRef, useState } from "react";
import { Columns2, FilePenLine, FileText, RotateCcw, Trash2 } from "lucide-react";
import { MethodText } from "./MethodText";
import { ConfirmChange, CopyText, SaveText } from "./Actions";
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
};

function Transfer({ skill, template, work, editing }: Props & { editing: boolean }) {
  const file = editing ? entry : work.file;
  const edit = editing ? (work.edit ?? template.initial) : null;
  const available = !edit || canUse(template, edit);
  const contents = edit ? assemble(template, edit) : (skill.method.files[file] ?? "");
  const kit = packageFor(skill, template, edit);
  const name = edit?.name || filename(skill.method.name) + (editing ? "-copy" : "");
  return (
    <div className="ch-tools">
      {kit && <TakePackage method={kit} />}
      {available && (
        <>
          <SaveText
            name={file === entry ? name + ".md" : file.split("/").at(-1) || "resource.txt"}
            body={contents}
            label="Save file"
          />
          <CopyText
            body={contents}
            primary
            label={file !== entry ? "Copy file" : editing ? "Copy draft" : "Copy skill"}
          />
        </>
      )}
    </div>
  );
}

export function SkillReader(props: Props) {
  const { skill, work, change } = props;
  const method = skill.method;
  const files = Object.keys(method.files);
  const body = method.files[work.file] ?? "";
  const heading = body.search(/^# /m);
  const canRead = work.file === entry && skill.kind !== "file" && heading >= 0;
  const reading = canRead && !work.source;
  const article = body.slice(heading).replace(/^# [^\n]+\n/, "");
  function open(path: string) {
    change({ ...work, file: path });
  }
  return (
    <div className="ch-reader">
      <div className="ch-actions">
        <div className="ch-tools">
          {files.length > 1 ? (
            <label className="ch-select">
              <FileText aria-hidden />
              <select
                aria-label="Read a resource"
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
              Single local file
            </span>
          ) : null}
          {canRead && (
            <button
              className="ch-link"
              type="button"
              onClick={() => change({ ...work, source: !work.source })}
            >
              {work.source ? "Read" : "Show source"}
            </button>
          )}
          {work.file !== entry && (
            <button type="button" className="ch-link" onClick={() => open(entry)}>
              Back to skill
            </button>
          )}
        </div>
        <Transfer {...props} editing={false} />
      </div>
      {skill.kind === "library" && reading && (
        <details className="ch-basis">
          <summary>Source and conditions</summary>
          <pre className="ch-raw">{body.slice(0, heading)}</pre>
          {Object.hasOwn(method.files, "execution.json") && (
            <button type="button" className="ch-link" onClick={() => open("execution.json")}>
              Read execution.json
            </button>
          )}
          <p className="ch-hint">
            The package includes the skill and its companion files. Shared tools and linked sources
            stay separate.
          </p>
        </details>
      )}
      {reading ? (
        <MethodText raw={article} files={method.files} open={open} />
      ) : (
        <pre key={work.file} className="ch-raw" tabIndex={0}>
          {body}
        </pre>
      )}
    </div>
  );
}

export function SkillEditor(props: Props) {
  const { skill, template, work, change } = props;
  const [ask, setAsk] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  if (template.blocked)
    return (
      <p role="alert" className="ch-note">
        This skill’s source header is incomplete. Read the original to inspect it.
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
          {work.beside ? "Hide original" : "Show original"}
        </button>
        <Transfer {...props} editing />
      </div>
      {fixed && (
        <div className="ch-identity">
          <label className="ch-prompt">
            <span>Local skill name</span>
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
            <summary>Source and conditions</summary>
            <pre className="ch-raw">{assemble(template, { ...edit, body: "" })}</pre>
          </details>
        </div>
      )}
      {fixed && !validName(edit.name) && (
        <p role="alert" className="ch-note">
          Use a different name with lowercase letters, numbers and single hyphens.
        </p>
      )}
      {ask && work.edit && (
        <ConfirmChange
          discard
          question="Discard this edited copy?"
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
              {fixed ? "Instructions" : "Editable copy"}
            </span>
            {work.edit && !ask && (
              <button type="button" className="ch-link" onClick={() => setAsk(true)}>
                <Trash2 aria-hidden /> Discard copy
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
                <RotateCcw aria-hidden /> Restore copy
              </button>
            )}
          </div>
          <textarea
            ref={editor}
            className="ch-raw ch-edit"
            spellCheck={false}
            aria-label="Editable skill copy"
            maxLength={limit}
            value={edit.body}
            onChange={(e) => update({ ...edit, body: e.currentTarget.value })}
          />
        </section>
        {work.beside && (
          <section aria-label="Original skill">
            <div className="ch-between">
              <span className="ch-tag">Original · {skill.method.source}</span>
            </div>
            <pre tabIndex={0} className="ch-raw">
              {fixed ? template.initial.body : original}
            </pre>
          </section>
        )}
      </div>
      {!allowed && (!fixed || validName(edit.name)) && (
        <p role="status" className="ch-note">
          Enter instructions to copy or save. The file can hold up to 500,000 characters.
        </p>
      )}
      {fixed && (
        <p className="ch-hint">
          {skill.kind === "library"
            ? "The source and conditions stay with this copy. Save package keeps the original companions."
            : "This file has no attached companions."}
        </p>
      )}
    </div>
  );
}
