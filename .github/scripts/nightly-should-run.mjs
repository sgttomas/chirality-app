// Decides whether nightly.yml should execute or skip.
// Manual dispatch (and any non-schedule event) never skips.
// Scheduled runs resolve the live `main` head SHA and skip ONLY when the most
// recently finished completed run of nightly.yml on `main` succeeded AND
// recorded that exact live SHA as its tested/verified commit.
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_PAGES = 20;
const VERIFIED_STEP_RE = /^(?:Tested commit ([0-9a-f]{40})|Skipped \(verified ([0-9a-f]{40})\))$/i;

export function selectLatestCompletedRun({ currentRunId, runs }) {
  const completed = (runs || []).filter(
    (r) =>
      r &&
      r.status === "completed" &&
      r.head_branch === "main" &&
      String(r.id) !== String(currentRunId ?? ""),
  );

  if (completed.length === 0) return null;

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
  return latest;
}

export function extractVerifiedShaFromJobs(jobs) {
  const verified = new Set();
  for (const job of jobs || []) {
    if (job?.name !== "nightly" || job.conclusion !== "success") continue;
    for (const step of job?.steps || []) {
      if (step?.conclusion !== "success") continue;
      const m = VERIFIED_STEP_RE.exec(step?.name || "");
      if (m) verified.add(m[1] || m[2]);
    }
  }
  return verified.size === 1 ? [...verified][0] : null;
}

export function decideNightlyRun({ eventName, headSha, currentRunId, runs, testedSha }) {
  if (eventName !== "schedule") {
    return { run: true, reason: `event '${eventName || "unknown"}' never skips` };
  }
  if (!headSha) {
    return { run: true, reason: "missing head SHA (fail-open to run)" };
  }

  const latest = selectLatestCompletedRun({ currentRunId, runs });
  if (!latest) {
    return { run: true, reason: "no prior completed nightly runs on main" };
  }

  if (latest.conclusion !== "success") {
    return {
      run: true,
      reason: `most recently finished nightly run (${latest.id}) concluded '${latest.conclusion}' (head is ${headSha})`,
    };
  }

  const verifiedSha = testedSha;
  if (verifiedSha && verifiedSha === headSha) {
    return {
      run: false,
      reason: `most recently finished nightly run (${latest.id}) verified ${headSha}`,
    };
  }

  return {
    run: true,
    reason: `most recently finished nightly run (${latest.id}) verified ${verifiedSha || "none"} (head is ${headSha})`,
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

  if (url) throw new Error("Incomplete nightly history");
  return runs;
}

export async function fetchRunJobs({ apiBase, repo, token, runId }) {
  const headers = apiHeaders(token);
  const jobs = [];
  let url = `${apiBase.replace(/\/+$/, "")}/repos/${repo}/actions/runs/${encodeURIComponent(String(runId))}/jobs?per_page=100`;

  for (let page = 0; page < MAX_PAGES && url; page += 1) {
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`GitHub API ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    const batch = Array.isArray(data.jobs) ? data.jobs : [];
    jobs.push(...batch);
    url = nextLink(res.headers.get("link"));
  }

  if (url) throw new Error("Incomplete nightly steps");
  return jobs;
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
      const latest = selectLatestCompletedRun({ currentRunId, runs });
      let testedSha = null;
      if (latest && latest.conclusion === "success") {
        const jobs = await fetchRunJobs({ apiBase, repo, token, runId: latest.id });
        testedSha = extractVerifiedShaFromJobs(jobs);
      }
      decision = decideNightlyRun({ eventName, headSha, currentRunId, runs, testedSha });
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
