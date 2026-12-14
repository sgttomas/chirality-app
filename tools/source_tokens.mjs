import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const rules = JSON.parse(readFileSync(new URL("./review-markers.json", import.meta.url), "utf8"));
const desktop = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
const { parseSync, Visitor } = desktop("vite");
const { parser } = desktop("@lezer/rust");

function comments(file, text) {
  const tokens = [];
  const number = (offset) => text.slice(0, offset).split("\n").length;
  const add = (kind, start, end, value = "") =>
    tokens.push({ kind, line: number(start), end: number(end), value });

  if (file.endsWith(".rs")) {
    const tree = parser.parse(text);
    const value = (node) => text.slice(node.from, node.to);
    function siblings(parent) {
      const nodes = [];
      for (let child = parent.firstChild; child; child = child.nextSibling) {
        if (!child.name.endsWith("Comment")) nodes.push(child);
      }
      return nodes;
    }
    function attributes(parent) {
      const parts = siblings(parent);
      for (const [index, element] of parts.entries()) {
        if (element.name !== "Identifier") continue;
        const directive = value(element);
        const args = parts[index + 1];
        if (directive === "ignore") add("test-skip", element.from, element.to);
        if (directive === "cfg_attr" && args?.name === "ParenthesizedTokens") attributes(args);
        if (!rules.rustLints.includes(directive) || args?.name !== "ParenthesizedTokens") continue;
        const items = siblings(args);
        let reason = "";
        for (const [i, token] of items.entries()) {
          const string = items[i + 2];
          if (value(token) === "reason" && items[i + 1]?.name === "=" && ["RawString", "String"].includes(string?.name)) {
            const quoted = value(string);
            reason = quoted.slice(quoted.indexOf('"') + 1, quoted.lastIndexOf('"'));
          }
        }
        add("suppression", element.from, args.to, reason);
      }
    }
    tree.iterate({
      enter(node) {
        if (node.type.isError) throw new Error(`${file}:${number(node.from)}: unsupported Rust syntax`);
        if (node.name === "LineComment" || node.name === "BlockComment") {
          const raw = value(node);
          add("comment", node.from, node.to, raw.slice(2, raw.startsWith("/*") ? -2 : undefined));
          return false;
        }
        if (node.name === "MetaItem") attributes(node.node);
      },
    });
  } else {
    const parsed = parseSync(file, text);
    if (parsed.errors.length) throw new Error(`${file}: ${parsed.errors[0].message}`);
    for (const comment of parsed.comments) add("comment", comment.start, comment.end, comment.value);
    new Visitor({
      MemberExpression(node) {
        const key = node.computed ? node.property.value : node.property.name;
        if (rules.jsMembers.includes(key)) add("test-skip", node.start, node.end);
      },
      CallExpression(node) {
        if (rules.jsCalls.includes(node.callee.name)) {
          add("test-skip", node.start, node.callee.end);
        }
        const name = node.callee.name ?? node.callee.property?.name;
        if (["test", "it", "describe", "suite"].includes(name)) {
          for (const arg of node.arguments) {
            if (arg.type !== "ObjectExpression") continue;
            for (const prop of arg.properties) {
              if (rules.jsOptions.includes(prop.key?.name ?? prop.key?.value)
                  && !(prop.value?.type === "Literal" && prop.value.value === false)) {
                add("test-skip", prop.start, prop.end);
              }
            }
          }
        }
      },
    }).visit(parsed.program);
  }
  return tokens;
}

try {
  let input = "";
  for await (const part of process.stdin.setEncoding("utf8")) input += part;
  const sources = JSON.parse(input);
  console.log(JSON.stringify(sources.map(({ file, text }) => comments(file, text))));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
