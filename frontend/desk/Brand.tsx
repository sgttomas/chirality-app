// The offline renderer embeds the same asset in its icon link. T3 serves it at the web root.
export function Wordmark() {
  const icon = globalThis.document?.querySelector<HTMLLinkElement>("link#chirality-icon");
  return (
    <img
      src={icon?.href ?? "/chirality.svg"}
      style={{ alignSelf: "center", flexShrink: 0 }}
      width={24}
      height={24}
      alt=""
    />
  );
}
