# Chirality App

Chirality App is a general-purpose scratchpad for developing instruments,
applications and the working environment itself. You can start with a
question, try a method and keep a tool someone else can use.

New work is directed toward a custom frontend for
[T3 Code](https://github.com/pingdotgg/t3code). The design distinguishes
**Skills**, readable methods that people can adapt, from **Workflows**,
executable programs run by a T3 server.

The [existing desktop](apps/desktop/README.md) remains available for
earlier conversations. It calls its readable methods workflows. The
[reference tree](https://github.com/sgttomas/chirality-app/tree/app-engine/reference-main)
preserves its development source at the transition. No automatic migration
to T3 Code is established.

The [product requirements](docs/PRD.md) describe that experience and the
broader aim of helping people discover and develop what they want to do,
on their own, with others and with agents.

## What this repository holds

- **The Engine-based desktop** at `apps/desktop`: the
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
| `sgttomas/chirality-engine` | Closed project. The existing desktop retains the published Engine 0.5.0 pairing |
| `sgttomas/chirality-library` | Reusable engineering methods, roles and tools |

## Acknowledgements and third-party notices

[T3 Code](https://github.com/pingdotgg/t3code) (MIT License, Copyright (c) 2026
T3 Tools Inc.) served as the design exemplar guiding Chirality App's agent
interface and application architecture. Chirality App is an independent,
unofficial project. T3 Tools Inc. has no affiliation with Chirality App and
does not endorse or maintain it. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full
license notice.
