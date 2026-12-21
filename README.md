# Chirality App

Chirality App is a general-purpose scratchpad for developing instruments,
applications and the working environment itself. You can start with a
question, try a method and keep a tool someone else can use.

New work is directed toward a custom frontend for
[T3 Code](https://github.com/pingdotgg/t3code). This repository still
builds the Engine desktop. The proposed frontend distinguishes
**Skills**, readable methods that people can adapt, from **Workflows**,
executable programs run by a T3 server.

The [existing desktop](apps/desktop/README.md) remains available for
earlier conversations. It calls its readable methods workflows. The
[reference tree](https://github.com/sgttomas/chirality-app/tree/app-engine/reference-main)
preserves its development source at the transition. The host's optional
[conversation import](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/welcome-page.md#projects-and-conversation-import)
can omit history and share a supplier session. It has not been qualified
as an App upgrade.

The [product requirements](docs/PRD.md) describe that experience and the
broader aim of helping people discover and develop what they want to do,
on their own, with others and with agents.

## What this repository holds

- **The Engine-based desktop** in `apps/desktop` uses the
  standard layout built from Engine’s adapter and interface parts. On
  `main`, Engine v0.5.0 manages Codex, Claude Code and Antigravity.
  Install and update them from the App. Check [how earlier conversations
  are handled](apps/desktop/README.md#opening-earlier-work) before upgrading.
  See [its README](apps/desktop/README.md).
- **App v3.0.1**, an earlier release, at the tag `v3.0.1`. Its design language
  (layout, type, colour, spacing, the feel of the navigator and conversation)
  carries forward.
- **An earlier, unreleased attempt at v4**, kept for reference at the
  `app-v4/*` tags (`app-v4/reference-main`, `app-v4/reference-interface`).
  The pinned Engine's `docs/PRD.md` records lessons from that work.

## Related repositories

| Repository | What it is |
| --- | --- |
| `sgttomas/chirality-engine` | Closed project. The existing desktop retains the published Engine 0.5.0 pairing |
| `sgttomas/chirality-library` | Reusable engineering methods, roles and tools |

## Acknowledgements and third-party notices

[T3 Code](https://github.com/pingdotgg/t3code) (MIT License, Copyright (c) 2026
T3 Tools Inc.) served as the design exemplar guiding Chirality App's agent
interface and application architecture. Chirality App is an independent,
unofficial project and is not affiliated with, endorsed by, or maintained by
T3 Tools, Inc. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full
license notice.
