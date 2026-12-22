import { useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, Download, FolderOpen, X } from "lucide-react";
import { useDeskText } from "./DeskText";

export function download(name: string, body: string | Blob) {
  const blob = body instanceof Blob ? body : new Blob([body], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.download = name;
  anchor.href = url;
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export function copyBytes(file: File, limit: number) {
  if (file.size > limit) throw Error("File is too large");
  return file
    .arrayBuffer()
    .then((bytes) => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
}

export function OpenFile({
  name,
  label,
  accept,
  open,
  className = "ch-btn",
}: {
  name: string;
  label: string;
  accept: string;
  open: (file: File) => void;
  className?: string;
}) {
  return (
    <label className={className + " ch-load"} title={label}>
      <FolderOpen aria-hidden /> {label}
      <input
        type="file"
        aria-label={name}
        accept={accept}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) open(file);
        }}
      />
    </label>
  );
}

export function CopyText({
  body,
  label,
  primary = false,
}: {
  body: string;
  label?: string;
  primary?: boolean;
}) {
  const t = useDeskText();
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const attempt = useRef(0);
  async function copy() {
    const request = ++attempt.current;
    try {
      await navigator.clipboard.writeText(body);
      if (request !== attempt.current) return;
      setManual("");
      setCopied(body);
      window.setTimeout(() => {
        if (request === attempt.current) setCopied("");
      }, 1800);
    } catch {
      if (request !== attempt.current) return;
      setCopied("");
      setManual(body);
    }
  }
  const done = !!copied && copied === body;
  return (
    <>
      <button
        ref={button}
        type="button"
        className={primary ? "ch-btn ch-primary" : "ch-btn"}
        disabled={!body.trim()}
        onClick={() => void copy()}
      >
        {done ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{done ? t.copied : (label ?? t.copy)}</span>
      </button>
      {manual && manual === body && (
        <div className="ch-manual">
          <label className="ch-prompt">
            <span>{t.manual}</span>
            <textarea
              aria-label={t.manual}
              readOnly
              value={manual}
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
          <button
            type="button"
            className="ch-link"
            onClick={() => {
              setManual("");
              button.current?.focus();
            }}
          >
            <X aria-hidden /> {t.close}
          </button>
        </div>
      )}
    </>
  );
}

export function SaveText({ name, body, label }: { name: string; body: string; label: string }) {
  return (
    <button
      type="button"
      className="ch-btn"
      disabled={!body.trim()}
      onClick={() => download(name, body)}
    >
      <Download aria-hidden /> {label}
    </button>
  );
}

export function ConfirmChange({
  question,
  accept,
  cancel,
  discard = false,
}: {
  question: string;
  accept: () => void;
  cancel: () => void;
  discard?: boolean;
}) {
  const t = useDeskText();
  const stop = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== stop.current) origin.current = active;
    stop.current?.focus();
  }, []);
  const decline = () => {
    cancel();
    if (!discard) origin.current?.focus({ preventScroll: true });
  };
  return (
    <div
      className="ch-confirm"
      role="alert"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          decline();
        }
      }}
    >
      <p>{question}</p>
      <button className="ch-btn" type="button" ref={stop} onClick={decline}>
        {t.cancel}
      </button>
      <button
        className={discard ? "ch-btn ch-danger" : "ch-btn ch-primary"}
        type="button"
        onClick={accept}
      >
        {discard ? t.discardChanges : t.replaceCase}
      </button>
    </div>
  );
}
