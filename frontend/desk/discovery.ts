import { library, type Skill } from "./skills";
import type { DeskLanguage } from "./deskLanguage";

export const collection = library;
const byName = new Map(collection.map((s) => [s.method.name, s]));
export const pick = (id: string) => byName.get(id);

type Guides = DeskLanguage["guides"];
// Never bind an invitation, related entry or path to an opened namesake.
export function available(guides: Guides) {
  const starts = guides.starts.flatMap(([id, title, text], plate) => {
    const skill = pick(id);
    return skill ? [{ skill, title, text, plate }] : [];
  });
  const paths = guides.paths.flatMap(([title, hint, choices]) => {
    const options = choices.flatMap(([id, text]) => {
      const skill = pick(id);
      return skill ? [{ skill, text }] : [];
    });
    return options.length ? [{ title, hint, options }] : [];
  });
  const grouped: { heading: string; skills: Skill[] }[] = [];
  const subjects = new Map<Skill, { caption: string; keywords: string; everyday: string }>();
  for (const [group, name, caption, keywords = "", everyday = ""] of guides.subjects) {
    if (group) grouped.push({ heading: group, skills: [] });
    const s = pick(name);
    if (s) {
      grouped.at(-1)!.skills.push(s);
      subjects.set(s, { caption, keywords, everyday });
    }
  }
  return {
    starts,
    grouped: grouped.filter((g) => g.skills.length),
    other: collection.filter((s) => !subjects.has(s)),
    subjects,
    paths,
  };
}
export type Discovery = ReturnType<typeof available>;

export const nameOf = (n: string) =>
  (
    {
      "software-prd": "Software PRD",
      "prepare-sources-and-dbm": "Prepare sources and DBM",
      "software-decomp": "Software decomposition",
      "project-decomp": "Project decomposition",
      "data-app-spec": "Data app specification",
      "data-app-build": "Data app build",
      "construct-local-work-graph": "Construct a local work graph",
      "audit-scope-closure": "Audit scope closure",
    } as Record<string, string>
  )[n] ?? n[0]!.toUpperCase() + n.slice(1).replaceAll("-", " ");
export const label = (s: Skill) => (s.kind === "file" ? s.label : nameOf(s.method.name));

export const matrixPath = "resources/framework-matrix.md";
export function parseFramework(text?: string) {
  if (!text) return;
  const [guide, examples] = text.split(/^## Examples\s*$/m);
  const rows = guide!
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((row) =>
      row
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim()),
    );
  if (rows.length !== 6 || rows.some((r) => r.length !== 4)) return;
  const matrix = rows
    .slice(2)
    .map(([p, ...questions]) => [p!.replaceAll("**", ""), ...questions] as [string, ...string[]]);
  return { planes: rows[0]!.slice(1), matrix, examples: examples?.trim() };
}
export const matrixSource = pick("create-skill");
export const framework = parseFramework(matrixSource?.method.files[matrixPath]);

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const wordBreaks =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "word" })
    : null;

const exactStopWords = new Set(["a", "the", "and", "my", "i", "in", "to", "an", "is", "for"]);

const grammarStopWords = new Set([
  "a", "an", "the", "and", "or", "but", "nor", "not", "no", "of", "in", "on", "at", "to", "for",
  "with", "by", "from", "into", "onto", "out", "off", "up", "down", "over", "under", "about",
  "above", "below", "between", "through", "after", "before", "during", "without", "within",
  "against", "across", "around", "near", "as", "than", "like", "so", "if", "then", "else", "when",
  "where", "why", "how", "what", "which", "who", "whom", "whose", "that", "this", "these", "those",
  "it", "its", "i", "me", "my", "mine", "we", "us", "our", "ours", "you", "your", "yours", "he",
  "him", "his", "she", "her", "hers", "they", "them", "their", "theirs", "be", "am", "is", "are",
  "was", "were", "been", "being", "have", "has", "had", "having", "do", "does", "did", "doing",
  "done", "will", "would", "shall", "should", "can", "could", "may", "might", "must", "just",
  "only", "also", "very", "too", "still", "already", "now", "here", "there", "well", "really",
  "some", "any", "all", "each", "every", "one", "two", "more", "most", "less", "many", "much",
  "few", "several",
]);

const weakWords = new Set([
  "make", "change", "use", "get", "put", "set", "take", "give", "keep", "let", "go", "come", "see",
  "look", "find", "try", "show", "tell", "say", "ask", "help", "want", "need", "know", "think",
  "start", "stop", "run", "open", "close", "add", "remove", "delete", "create", "write", "read",
  "edit", "update", "fix", "check", "send", "move", "copy", "save", "pick", "choose", "turn",
  "bring", "leave", "hold", "call", "work", "build", "thing", "stuff", "way", "other", "another",
  "same", "different", "good", "better", "best", "bad", "worse", "new", "old", "first", "last",
  "next", "right", "wrong", "real", "actual", "own", "something", "someone", "anything",
  "everything", "nothing", "able", "sure", "clear", "part", "place", "time", "point", "item",
  "piece", "person", "people", "user", "human",
]);

const irregularStems: Record<string, string> = {
  analysis: "analy",
  analyses: "analy",
  analyze: "analy",
  analyse: "analy",
  analytical: "analy",
  analyzed: "analy",
  analyzing: "analy",
  analysed: "analy",
  analysing: "analy",
  decision: "decid",
  division: "divid",
  assumption: "assum",
  repetition: "repeat",
  criteria: "criteri",
  criterion: "criteri",
  formulae: "formula",
  indices: "index",
  matrices: "matrix",
  mistaken: "mistak",
  broken: "break",
  chosen: "choos",
  written: "writ",
  proven: "prov",
};

const derivationalSuffixes = [
  "ingly", "edly", "ably", "ibly", "ally", "ively", "fully", "lessly",
  "ability", "ibility", "ization", "isation", "ication", "iation",
  "ation", "ating", "ated", "ator", "atic", "ate",
  "ition", "ption", "ison", "tion", "sion", "ivity",
  "ment", "ness", "ity", "ency", "ancy", "ence", "ance", "ent", "ant",
  "able", "ible", "ative", "itive", "ive", "ical", "ual", "ial", "al",
  "er", "or", "ly",
];

function undouble(root: string) {
  return /([bdgmnprt])\1$/.test(root) ? root.slice(0, -1) : root;
}

function stem(raw: string): string {
  if (raw.length < 4) return raw;
  const direct = irregularStems[raw];
  if (direct) return direct;
  if (!/^[a-z]+$/.test(raw)) {
    return raw.length >= 5 &&
      /^[a-z\u00c0-\u024f]+$/.test(raw) &&
      raw.endsWith("s") &&
      !/(ss|us|is|os)$/.test(raw)
      ? raw.slice(0, -1)
      : raw;
  }
  let word = raw;
  if (word.endsWith("ies") && word.length >= 5) word = word.slice(0, -3) + "y";
  else if (word.endsWith("ied") && word.length >= 5) word = word.slice(0, -3) + "y";
  else if (/(sses|shes|ches|xes|zes)$/.test(word) && word.length >= 5) word = word.slice(0, -2);
  else if (word.endsWith("s") && !/(ss|us|is|os)$/.test(word)) word = word.slice(0, -1);

  const afterPlural = irregularStems[word];
  if (afterPlural) return afterPlural;

  if (word.endsWith("ing") && word.length >= 6) word = undouble(word.slice(0, -3));
  else if (word.endsWith("ed") && word.length >= 5) word = undouble(word.slice(0, -2));

  const afterInflect = irregularStems[word];
  if (afterInflect) return afterInflect;

  for (const suffix of derivationalSuffixes) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 4) {
      word = word.slice(0, -suffix.length);
      if (suffix === "er" || suffix === "or") word = undouble(word);
      break;
    }
  }
  if (word.endsWith("y") && word.length >= 5) word = word.slice(0, -1);
  if (word.endsWith("e") && !word.endsWith("ee") && word.length >= 5) word = word.slice(0, -1);
  return word;
}

const weakStems = new Set([...weakWords].map(stem));
const isWeak = (word: string) => weakWords.has(word) || weakStems.has(stem(word));

function isUnspacedPhrase(q: string) {
  return (
    !q.includes(" ") && (wordBreaks?.segment(q).containing(0)?.segment.length ?? q.length) < q.length
  );
}

function tokenizeClosest(q: string): string[] {
  if (isUnspacedPhrase(q) && wordBreaks) {
    const out: string[] = [];
    for (const part of wordBreaks.segment(q)) {
      if (!part.isWordLike) continue;
      const seg = part.segment;
      if (seg.length >= 2 || /\p{Script=Han}/u.test(seg)) out.push(seg);
    }
    return out;
  }
  return q.split(" ").filter((w) => w.length >= 2 || !/^[a-z0-9]$/.test(w));
}

export type SearchOutcome = {
  readonly kind: "exact" | "closest" | "none";
  readonly skills: Skill[];
};

export function searchSkills(
  query: string,
  items: readonly Skill[],
  { starts, paths, subjects }: Discovery,
): SearchOutcome {
  const q = normalize(query);
  if (!q) return { kind: "none", skills: [] };
  const words = q.split(" ").filter((w) => !exactStopWords.has(w));
  const unspacedPhrase = isUnspacedPhrase(q);
  // Bind guide phrases to the supplied step by identity. Allow a partial
  // title, but require more than one search term for a fragment of prose.
  const prompted = new Set<Skill>();
  const matches = (text: string) => {
    const prompt = normalize(text);
    if (prompt === q) return true;
    if (unspacedPhrase) return prompt.includes(q);
    return words.length >= 2 && ` ${prompt}`.includes(` ${q}`);
  };
  for (const { skill, title, text } of starts) {
    if (normalize(title).includes(q) || matches(text)) prompted.add(skill);
  }
  for (const { options } of paths) {
    for (const { skill, text } of options) if (matches(text)) prompted.add(skill);
  }
  const exact = items
    .map((s) => {
      const subject = subjects.get(s);
      const title = normalize(label(s)),
        id = normalize(s.method.name);
      const pathText =
        s.kind !== "file"
          ? paths
              .filter(({ options }) => options.some(({ skill }) => skill === s))
              .map(({ title, hint }) => title + " " + hint)
              .join(" ")
          : "";
      const summary = normalize([id, title, s.method.description, subject?.caption].join(" "));
      const all = summary + " " + normalize([subject?.keywords, pathText].join(" "));
      const score =
        title === q || id === q
          ? 1
          : title.includes(q) || id.includes(q)
            ? 2
            : summary.includes(q) || prompted.has(s)
              ? 3
              : words.length && words.every((w) => summary.includes(w))
                ? 4
                : words.length && words.every((w) => all.includes(w))
                  ? 5
                  : 0;
      return { s, score };
    })
    .filter((o) => o.score > 0)
    .sort((a, b) => a.score - b.score || label(a.s).localeCompare(label(b.s)))
    .map((o) => o.s);
  if (exact.length > 0) return { kind: "exact", skills: exact };

  const tokens = tokenizeClosest(q);
  const informativeMap = new Map<string, string>();
  const supportingMap = new Map<string, string>();
  for (const token of tokens) {
    if (grammarStopWords.has(token)) continue;
    const key = stem(token);
    if (isWeak(token)) {
      if (!supportingMap.has(key)) supportingMap.set(key, token);
    } else if (!informativeMap.has(key)) {
      informativeMap.set(key, token);
    }
  }
  if (informativeMap.size === 0) return { kind: "none", skills: [] };
  const informative = [...informativeMap.entries()].map(([key, token]) => ({ key, token }));
  const supporting = [...supportingMap.entries()].map(([key, token]) => ({ key, token }));

  const stemWords = (text: string) =>
    new Set(
      text
        .split(" ")
        .filter((w) => w && !grammarStopWords.has(w))
        .map(stem),
    );

  const indexed = items.map((s) => {
    const title = normalize(label(s));
    const id = normalize(s.method.name);
    const positiveDescription = s.method.description.replace(
      /(?:^|[.;])\s*(?:do not use for|not for)\b[^.]*/gi,
      " ",
    );
    if (s.kind === "file") {
      const highText = normalize([id, title].join(" "));
      const allText = normalize([id, title, positiveDescription].join(" "));
      return { s, highText, allText, highStems: stemWords(highText), allStems: stemWords(allText) };
    }
    const subject = subjects.get(s);
    const startItems = starts.filter(({ skill }) => skill === s);
    const pathItems = paths.filter(({ options }) => options.some(({ skill }) => skill === s));
    const pathOptionTexts = pathItems.flatMap(({ options }) =>
      options.filter(({ skill }) => skill === s).map(({ text }) => text),
    );
    const highText = normalize(
      [
        id,
        title,
        subject?.caption,
        subject?.keywords,
        subject?.everyday,
        ...startItems.map((x) => x.title),
      ].join(" "),
    );
    const allText = normalize(
      [
        highText,
        positiveDescription,
        ...pathItems.map((p) => p.title + " " + p.hint),
        ...startItems.map((x) => x.text),
        ...pathOptionTexts,
      ].join(" "),
    );
    return { s, highText, allText, highStems: stemWords(highText), allStems: stemWords(allText) };
  });

  const tokenMatches = (
    entry: (typeof indexed)[number],
    key: string,
    token: string,
    highOnly: boolean,
  ) => {
    if (unspacedPhrase) return (highOnly ? entry.highText : entry.allText).includes(token);
    return (highOnly ? entry.highStems : entry.allStems).has(key);
  };

  const docFreq = new Map<string, number>();
  for (const { key, token } of informative) {
    let count = 0;
    for (const entry of indexed) if (tokenMatches(entry, key, token, false)) count++;
    docFreq.set(key, Math.max(1, count));
  }

  const meetsThreshold = (hits: number, highHits: number) =>
    informative.length >= 4
      ? hits >= 2
      : informative.length === 3
        ? hits >= 2 || highHits >= 1
        : hits >= 1;

  const closest = indexed
    .map((entry) => {
      let hits = 0;
      let highHits = 0;
      let specificity = 0;
      for (const { key, token } of informative) {
        if (!tokenMatches(entry, key, token, false)) continue;
        hits++;
        const inHigh = tokenMatches(entry, key, token, true);
        if (inHigh) highHits++;
        specificity += (inHigh ? 1.5 : 1) / (docFreq.get(key) ?? 1);
      }
      if (!meetsThreshold(hits, highHits)) return { s: entry.s, hits: 0, specificity: 0, support: 0 };
      let support = 0;
      for (const { key, token } of supporting) {
        if (tokenMatches(entry, key, token, true)) support += 2;
        else if (tokenMatches(entry, key, token, false)) support += 1;
      }
      return { s: entry.s, hits, specificity, support };
    })
    .filter((o) => o.hits > 0)
    .sort(
      (a, b) =>
        b.hits - a.hits ||
        b.specificity - a.specificity ||
        b.support - a.support ||
        label(a.s).localeCompare(label(b.s)),
    )
    .slice(0, 5)
    .map((o) => o.s);

  return closest.length > 0 ? { kind: "closest", skills: closest } : { kind: "none", skills: [] };
}

export function find(query: string, items: readonly Skill[], guides: Discovery) {
  return searchSkills(query, items, guides).skills;
}
