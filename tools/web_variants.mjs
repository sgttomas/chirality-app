import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const desktop = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
const { parseSync, Visitor } = desktop("vite");

function variants(file) {
  const source = readFileSync(file, "utf8");
  const { program, errors } = parseSync(file, source);
  if (errors.length) throw Error(file + ": " + errors[0].message);
  const at = (index) => {
    const prefix = source.slice(0, index);
    return { line: prefix.split("\n").length, column: [...prefix.slice(prefix.lastIndexOf("\n") + 1)].length + 1 };
  };
  const changes = [];
  function add(node, replacement, name) {
    const span = { start: at(node.start), end: at(node.end) };
    changes.push({ file, span, replacement, name });
  }
  const flip = (node) => add(node.test, "!(" + source.slice(node.test.start, node.test.end) + ")", "invert condition");
  const visitor = new Visitor({
    ConditionalExpression: flip,
    IfStatement: flip,
    ArrayExpression(node) {
      if (node.elements.length > 0) add(node, "[]", "empty array");
    },
    UnaryExpression(node) {
      if (node.operator === "void" && node.argument.type === "CallExpression") {
        const callee = node.argument.callee;
        add(node.argument, source.slice(callee.start, callee.end), "omit call");
      }
    },
    Literal(node) {
      if (typeof node.value === "boolean") add(node, String(!node.value), "flip boolean");
    },
    LogicalExpression(node) {
      if (node.operator === "??") return;
      const left = source.slice(node.left.start, node.left.end);
      const right = source.slice(node.right.start, node.right.end);
      add(node, `((${left}) ${node.operator === "&&" ? "||" : "&&"} (${right}))`, "switch logical operator");
    },
  });
  visitor.visit(program);
  return changes;
}

console.log(JSON.stringify(process.argv.slice(2).flatMap(variants)));
