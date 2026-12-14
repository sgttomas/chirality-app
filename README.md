# Chirality App

The Chirality App is a general-purpose scratchpad. Its first instrument is
Workflow. On the desktop you can work with an agent, try a method from
the Chirality Library and develop your own as you go.

The [product requirements](docs/PRD.md) describe that experience and the
broader aim of helping people discover and develop what they want to do,
on their own, with others and with agents.

## What this repository holds

- **The Chirality App**, rebuilt on the engine, at `apps/desktop`: the
  standard layout built from Engine’s adapter and interface parts. On
  `main`, Engine v0.5.0 manages Codex, Claude Code and Antigravity.
  Install and update them from the App. Check [how earlier conversations
  are handled](apps/desktop/README.md#opening-earlier-work) before upgrading.
  See [its README](apps/desktop/README.md).
- **App v3.0.1**, the previous release, at the tag `v3.0.1`. Its design language
  (layout, type, colour, spacing, the feel of the navigator and conversation)
  carries forward.
- **An earlier, unreleased attempt at v4**, kept for reference at the
  `app-v4/*` tags (`app-v4/reference-main`, `app-v4/reference-interface`).
  What it learned about Codex is recorded in the engine's `docs/PRD.md`; most of
  the rest is what not to do. Its code and governance documents are no longer
  on `main`.

## Related repositories

| Repository | What it is |
| --- | --- |
| `sgttomas/chirality-engine` | Connects applications to agent harnesses and makes their operations available to agents |
| `sgttomas/chirality-library` | The workflows and roles the app offers |

## Acknowledgements and third-party notices

[T3 Code](https://github.com/pingdotgg/t3code) (MIT License, Copyright (c) 2026
T3 Tools Inc.) served as the design exemplar guiding Chirality App's agent
interface and application architecture. Chirality App is an independent,
unofficial project and is not affiliated with, endorsed by, or maintained by
T3 Tools, Inc. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full
license notice.
