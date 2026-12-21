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

// Use only the bytes that passed the release check.
export function inventory(directory) {
  assert(
    directory && lstatSync(directory).isDirectory(),
    "Set LIBRARY_SOURCE to the pinned Library export",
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
      assert(info.isFile() && info.nlink === 1, `Unexpected link or special file: ${path}`);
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

// Match Library 5's digest of sorted (path, normalized mode, SHA-256)
// triples. The independently pinned tree above authenticates the reference.
function packageDigest(files, folder, paths) {
  const members = paths.map((path) => {
    const file = files.get(folder + path);
    const escaped = JSON.stringify(path).replace(
      /[^ -~]/g,
      (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"),
    );
    return (
      "[" +
      [escaped, file.executable ? 0o755 : 0o644, JSON.stringify(sha(file.bytes))].join(", ") +
      "]"
    );
  });
  return sha("[" + members.join(", ") + "]");
}

function loadSkill(files, method, reference) {
  const { name, path, sourceRootId, source, kind, resources, execution, packageSha256 } = method;
  assert(namePattern.test(name) && name.length <= 64, "Invalid skill name");
  const folder = "skills/" + name + "/";
  assert.equal(path, folder + "SKILL.md");
  assert.deepEqual([sourceRootId, source, kind], ["chirality-library", "bundled", "skill"]);
  const paths = [...files.keys()]
    .filter((p) => p.startsWith(folder))
    .map((p) => p.slice(folder.length))
    .sort();
  assert.deepEqual(paths, resources, "Unexpected package inventory for " + name);
  assert.equal(packageSha256, reference[name], "Unrecognized package digest for " + name);
  assert.equal(packageDigest(files, folder, paths), packageSha256, "Changed package " + name);
  const { fields } = header(read(files, path));
  assert.equal(fields.name, name);
  assert.equal(fields.description, method.description);
  assert.deepEqual(fields.metadata, method.metadata);
  assert.equal(fields.metadata.surface, "skill");
  const conditions = JSON.parse(read(files, folder + "execution.json"));
  assert.deepEqual(conditions, execution, "Changed execution conditions for " + name);
  assert(Array.isArray(conditions.compatible_roles), "Missing roles for " + name);
  assert.deepEqual(conditions.compatible_roles, method.executionRoleIds);

  // Preserve every package byte. Collect the external link destinations
  // separately so a downloaded copy can locate shared prerequisites.
  const links = new Set();
  const contents = {};
  const executable = [];
  for (const relative of paths) {
    const file = folder + relative;
    const text = read(files, file);
    contents[relative] = text;
    if (files.get(file).executable) executable.push(relative);
    if (!relative.endsWith(".md")) continue;
    for (const [, ref] of text.matchAll(/\]\(([^\s)]+)\)/g)) {
      if (/^(?:[a-z]+:|#)/i.test(ref)) continue;
      const [target, anchor] = ref.split("#");
      const location = posix.join(posix.dirname(file), decodeURIComponent(target));
      assert(files.has(location), "Missing link in " + file + ": " + ref);
      if (!location.startsWith(folder))
        links.add(
          upstream +
            location.split("/").map(encodeURIComponent).join("/") +
            (anchor ? "#" + anchor : ""),
        );
    }
  }
  const origin = {
    identity: [sourceRootId, source, kind, name].join(":"),
    release: pin.tag,
    commit: pin.commit,
    path,
    packageSha256,
    links: [...links].sort(),
  };
  // Only a new private variation gets a generated header. Its ancestry
  // describes the source package and does not assert a new bundled identity.
  const draftHeader = stringify(
    {
      description: fields.description,
      metadata: {
        ...fields.metadata,
        "chirality-status": "local-draft",
        "chirality-origin": origin.identity,
        "chirality-release": origin.release,
        "chirality-commit": origin.commit,
        "chirality-path": origin.path,
      },
    },
    { lineWidth: 0 },
  );
  return {
    name,
    source: label,
    description: fields.description,
    origin,
    draftHeader,
    executable,
    files: contents,
  };
}

export function catalogue(directory) {
  const files = inventory(directory);
  const index = JSON.parse(read(files, "skills/index.json"));
  const integrity = JSON.parse(read(files, "skills/integrity.json"));
  assert.equal(index.schema, "chirality-skill-index/v1");
  assert.deepEqual(index.library, { source: "bundled", sourceRootId: "chirality-library" });
  assert.equal(integrity.schema, "chirality-skill-integrity/v1");
  assert.deepEqual(index.methods.map((m) => m.name).sort(), Object.keys(integrity.packages).sort());
  const methods = index.methods.map((m) => loadSkill(files, m, integrity.packages));
  const notice = read(files, "LICENSE.md");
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
  assert.equal(new Set([...methods, draft].map((m) => m.name)).size, methods.length + 1);
  return { methods, draft, notice };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = catalogue(process.env.LIBRARY_SOURCE);
  const target = join(root, "frontend/desk/catalog.json");
  const temp = target + "." + process.pid;
  writeFileSync(temp, JSON.stringify(data) + "\n", { flag: "wx" });
  renameSync(temp, target);
  console.log(
    `${pin.tag} ${pin.commit} · ${pin.files} verified files · ${data.methods.length} native Skills and one App method`,
  );
}
