// Produce one inert data file from a complete, verified Library export.
// No checkout writes, skill registration, execution or network access.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, writeFileSync, renameSync } from "node:fs";
import { join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";

import pin from "./library.json" with { type: "json" };

const root = fileURLToPath(new URL("../", import.meta.url));
const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const upstream = `https://github.com/sgttomas/chirality-library/blob/${pin.commit}/`;
const label = pin.tag.replace("library-v", "Library ");

// Read once. Adapt exactly the bytes that passed the release check.
export function inventory(directory) {
  assert(
    directory && lstatSync(directory).isDirectory(),
    "Set LIBRARY_SOURCE to an extracted Library 4.1.0 tree",
  );
  const lines = [];
  const files = new Map();
  function walk(parent) {
    const entries = readdirSync(join(directory, parent));
    assert(entries.length, `Empty directory: ${parent}`);
    for (const entry of entries) {
      const path = posix.join(parent, entry);
      const absolute = join(directory, path);
      const info = lstatSync(absolute);
      if (info.isDirectory()) {
        walk(path);
        continue;
      }
      assert(info.isFile(), `Unexpected link or special file: ${path}`);
      const executable = !!(info.mode & 0o100);
      const bytes = readFileSync(absolute);
      lines.push(`${sha(bytes)}  ${executable ? "x" : "-"}  ${path}\n`);
      files.set(path, { bytes, executable });
    }
  }
  walk("");
  assert.equal(files.size, pin.files, "Incomplete or extra Library files");
  assert.equal(sha(lines.sort().join("")), pin.digest, "Library content, paths or modes changed");
  return files;
}

function read(files, path) {
  const file = files.get(path);
  assert(file, `Missing Library resource: ${path}`);
  const text = file.bytes.toString("utf8");
  assert(!text.includes("\0") && Buffer.from(text).equals(file.bytes), `Invalid text: ${path}`);
  return text;
}

export function header(text) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]+)$/.exec(text);
  assert(match && match[2].trim(), "Missing header or method");
  const fields = parse(match[1], { maxAliasCount: 0 });
  assert(
    typeof fields.name === "string" && fields.name.length <= 64 && namePattern.test(fields.name),
  );
  assert(
    typeof fields.description === "string" &&
      fields.description.trim() &&
      fields.description.length <= 1024,
  );
  assert.deepEqual(Object.keys(fields).sort(), ["description", "metadata", "name"]);
  assert(Object.values(fields.metadata).every((value) => typeof value === "string"));
  return { fields, body: match[2] };
}

// The selected release uses inline Markdown references. Keep package-local
// links relative. Repoint shared files to the same immutable source.
function links(files, folder, file, text) {
  return text.replace(/\]\(([^\s)]+)\)/g, (all, ref) => {
    if (/^(?:[a-z]+:|#)/i.test(ref)) return all;
    const [target, anchor] = ref.split("#");
    const path = posix.join(posix.dirname(file), decodeURIComponent(target));
    assert(files.has(path), `Unknown link in ${file}: ${ref}`);
    if (path.startsWith(folder + "/")) return all;
    return `](${upstream}${path.split("/").map(encodeURIComponent).join("/")}${anchor ? "#" + anchor : ""})`;
  });
}

function adapt(files, method, notice) {
  const { name, source, sourceRootId, kind, resources, executionRoleIds } = method;
  const folder = `workflows/${name}`;
  const entry = folder + "/WORKFLOW.md";
  const { fields, body } = header(read(files, entry));
  assert.deepEqual([source, sourceRootId, kind], ["bundled", "chirality-root", "workflow"]);
  assert.equal(fields.name, name);
  assert.equal(fields.description, method.description);
  assert.deepEqual(fields.metadata, method.metadata);
  assert.deepEqual(
    [...files.keys()].filter((p) => p.startsWith(folder + "/")).sort(),
    resources.map((r) => folder + "/" + r).sort(),
    `Check companions of ${name}`,
  );
  const policy = resources.includes("execution.json");
  assert.equal(!!method.execution, policy, `Check execution conditions for ${name}`);
  if (policy) {
    const execution = JSON.parse(read(files, folder + "/execution.json"));
    assert.deepEqual(execution.compatible_roles, executionRoleIds);
  }
  const metadata = {
    ...fields.metadata,
    surface: "skill",
    "chirality-origin": [sourceRootId, source, kind, name].join(":"),
    "chirality-release": pin.tag,
    "chirality-commit": pin.commit,
    "chirality-path": entry,
  };
  const yaml = stringify({ ...fields, metadata }, { lineWidth: 0 });
  let guide = `Chirality ${label} · Adapted from [the original method](${upstream}${entry}).`;
  if (policy) guide += " Check [the execution conditions](execution.json) before use.";
  guide += ` Compatible Chirality roles are ${executionRoleIds.join(", ")}. Respect the active assignment and any narrower instructions. If a required file or role is missing, pause the affected step. This skill grants no permissions.`;
  guide +=
    "\n\nUse the matching Library root for shared tools. For offline links read the path after the pinned commit under that root. The workflows/ paths identify original sources.";
  if (name === "create-workflow")
    guide +=
      " This method authors the Library's WORKFLOW.md packages. Use the receiving host's instructions for Agent Skills.";
  const skill = `---\n${yaml}---\n\n${guide}\n\n${links(files, folder, entry, body.trimStart())}`;
  header(skill);
  const contents = { "SKILL.md": skill, "LICENSE.md": notice };
  const executable = [];
  for (const relative of resources) {
    if (relative === "WORKFLOW.md") continue;
    const file = folder + "/" + relative;
    const text = read(files, file);
    contents[relative] = relative.endsWith(".md") ? links(files, folder, file, text) : text;
    if (files.get(file).executable) executable.push(relative);
  }
  return { name, source: label, executable, description: fields.description, files: contents };
}

export function catalogue(directory) {
  const files = inventory(directory);
  const index = JSON.parse(read(files, "workflows/index.json"));
  assert.equal(index.schema, "chirality-method-index/v1");
  assert.equal(index.methods.length, 21);
  const notice = read(files, "LICENSE.md");
  const methods = index.methods.map((m) => adapt(files, m, notice));
  const skill = readFileSync(join(root, "methods/engineer-the-environment/SKILL.md"), "utf8");
  const { fields } = header(skill);
  assert.equal(fields.name, "engineer-the-environment");
  assert.equal(fields.metadata.surface, "skill");
  const draft = {
    name: fields.name,
    source: "Chirality",
    description: fields.description,
    files: { "SKILL.md": skill },
  };
  assert.equal(new Set([...methods, draft].map((m) => m.name)).size, 22);
  return { methods, draft, notice };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = catalogue(process.env.LIBRARY_SOURCE);
  const target = join(root, "frontend/desk/catalog.json");
  const temp = target + "." + process.pid;
  writeFileSync(temp, JSON.stringify(data) + "\n", { flag: "wx" });
  renameSync(temp, target);
  console.log(
    `${pin.tag} ${pin.commit} · ${pin.files} verified files · ${data.methods.length} adaptations and one App method`,
  );
}
