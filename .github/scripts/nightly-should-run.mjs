// Decides whether nightly.yml should execute or skip.
// Manual dispatch (and any non-schedule event) never skips.
// Scheduled runs resolve the live `main` head SHA and skip ONLY when the most
// recently finished completed run of nightly.yml on `main` passed at that SHA.
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_PAGES = 20;

export function decideNightlyRun({ eventName, headSha, currentRunId, runs }) {
  if (eventName !== "schedule") {
    return { run: true, reason: `event '${eventName || "unknown"}' never skips` };
  }
  if (!headSha) {
    return { run: true, reason: "missing head SHA (fail-open to run)" };
  }

  const completed = (runs || []).filter(
    (r) =>
      r &&
      r.status === "completed" &&
      r.head_branch === "main" &&
      String(r.id) !== String(currentRunId ?? ""),
  );

  if (completed.length === 0) {
    return { run: true, reason: "no prior completed nightly runs on main" };
  }

  let latest = completed[0];
  let latestTime = Date.parse(latest.updated_at || latest.created_at || 0) || 0;
  let latestId = Number(latest.id || 0);

  for (let i = 1; i < completed.length; i += 1) {
    const candidate = completed[i];
    const candidateTime = Date.parse(candidate.updated_at || candidate.created_at || 0) || 0;
    const candidateId = Number(candidate.id || 0);
    if (candidateTime > latestTime || (candidateTime === latestTime && candidateId > latestId)) {
      latest = candidate;
      latestTime = candidateTime;
      latestId = candidateId;
    }
  }

  if (latest.head_sha === headSha && latest.conclusion === "success") {
    return {
      run: false,
      reason: `most recently finished nightly run (${latest.id}) passed at ${headSha}`,
    };
  }

  return {
    run: true,
    reason: `most recently finished nightly run (${latest.id}) concluded '${latest.conclusion}' at ${latest.head_sha} (head is ${headSha})`,
  };
}

export function nextLink(linkHeader) {
  if (!linkHeader) return null;
  const match = /<([^>]+)>;\s*rel="next"/.exec(linkHeader);
  return match ? match[1] : null;
}

function apiHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchMainHeadSha({ apiBase, repo, token }) {
  const url = `${apiBase.replace(/\/+$/, "")}/repos/${repo}/git/ref/heads/main`;
  const res = await fetch(url, { headers: apiHeaders(token) });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} ${res.statusText}`);
  }
  const data = await res.json();
  const sha = data?.object?.sha;
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/i.test(sha)) {
    throw new Error("unexpected refs/heads/main SHA");
  }
  return sha;
}

export async function fetchCompletedNightlyRuns({ apiBase, repo, token, workflowFile = "nightly.yml" }) {
  const headers = apiHeaders(token);
  const runs = [];
  let url = `${apiBase.replace(/\/+$/, "")}/repos/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?branch=main&status=completed&per_page=100`;

  for (let page = 0; page < MAX_PAGES && url; page += 1) {
    const res = await fetch(url, { headers });
    if (res.status === 404) {
      return [];
    }
    if (!res.ok) {
      throw new Error(`GitHub API ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    const batch = Array.isArray(data.workflow_runs) ? data.workflow_runs : [];
    runs.push(...batch);
    url = nextLink(res.headers.get("link"));
  }

  return runs;
}

async function main() {
  const eventName = process.env.GITHUB_EVENT_NAME || "";
  let headSha = process.env.GITHUB_SHA || "";
  const currentRunId = process.env.GITHUB_RUN_ID || "";
  const repo = process.env.GITHUB_REPOSITORY || "";
  const apiBase = process.env.GITHUB_API_URL || "https://api.github.com";
  const token = process.env.GITHUB_TOKEN || "";

  let decision;
  if (eventName !== "schedule") {
    decision = decideNightlyRun({ eventName, headSha, currentRunId, runs: [] });
  } else if (!repo) {
    decision = { run: true, reason: "missing GITHUB_REPOSITORY (fail-open to run)" };
  } else {
    try {
      headSha = await fetchMainHeadSha({ apiBase, repo, token });
      const runs = await fetchCompletedNightlyRuns({ apiBase, repo, token });
      decision = decideNightlyRun({ eventName, headSha, currentRunId, runs });
    } catch (err) {
      decision = {
        run: true,
        reason: `unable to query live main head or prior nightly runs (${err.message}); running nightly`,
      };
    }
  }

  console.log(`nightly-should-run: run=${decision.run} head_sha=${headSha} (${decision.reason})`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `run=${decision.run}\nhead_sha=${headSha}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
