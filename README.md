# Chirality App

Chirality is a place to develop a way of working. Try an instruction,
change what an agent encounters, inspect the difference and keep a
method or a tool you can use outside the conversation.

The App is an independent, unofficial custom frontend for
[T3 Code](https://github.com/pingdotgg/t3code). T3 Tools, Inc. has no
affiliation with this project and does not endorse or maintain it.
Chirality also builds a single offline HTML file with the same direct
instrument. You can begin there without T3, an account or a network.

## Find a way to begin

Open **Skills** beside a conversation from the sidebar or by typing
`/skills`, or open the standalone file. The same workspace offers three
starting points.

- **Develop my thinking** opens the method for exploring a question by
  changing one premise at a time.
- **Develop a method** opens the method for trying a way of doing
  something and revising it through use.
- **Engineer the environment** opens the comparison workbench for
  testing what reaches an agent before a decision.

Follow a **Project path** in either direction, pick a **Framework**
question or open **All skills** by purpose or name. Press `/` to search.
Pins, recent choices and unsaved work stay in the current window until
reload. All 32 available Skills come directly from the selected Library
edition.

## Start with a correction

Open **Skills → Engineer the environment**. **Compare** starts blank.
Enter a request and one instruction to vary, then choose where the
instruction goes on each side—left out, in the opening brief, in a
separate file or after the first reply.

- **Add to message** puts a skill in the message you are writing, beside
  what you have already typed. While it is in the message, the button
  reads **Remove from message** so you can take it out again, and nothing
  sends by itself. If a skill is too long for a message, **Copy** still
  works.
- **Brief** combines your own steering with the method you choose. Read
  it through, then **Add brief to message** puts it in your message (or
  **To draft** from the standalone page asks before inserting it).
  **Copy** works without a conversation.
- **Observe** keeps observations with their inputs. **Save case**
  includes your private notes. Use **Open case** on Discover or Compare
  to return to it. Give a participant only the intended message and any
  chosen reference.
- **Edit a copy** leaves the original available. Save a file or a
  Library package before closing or reloading. **Save package** includes
  the Skill folder, source record and licence. Reopen a Markdown entry
  with **Open skill file**. A loose file brings no companions with it.

**Skills** are readable methods. The 32 supplied packages come directly
from [Library 5.4.0](https://github.com/sgttomas/chirality-library/tree/library-v5.4.0/skills).
**Workflows** are programs managed by a T3 server.
They can stay off. Reading, copying or saving a Skill never
registers one with an agent or enables a Workflow. A workflow definition
can run code even during validation. Use the host's controls only for
programs and environments you intend to authorize.

## Ask about a workbook

In T3 Code open an `.xlsx` file from a project’s files. T3 shows it and
Excel, or the program you use, still edits it. Select cells to see what
they hold. **Add to message** quotes them in the message you are writing.
**Compare** lists what changed since another workbook or the previous save,
with what someone entered kept apart from what recalculated and from
formulas that only follow moved cells. Save in Excel, return to T3 and
the comparison follows.

You see the results the workbook was saved with. T3 calculates only one
whose results were never saved, such as one a script wrote, or that asks
to be calculated. Versions go by the save date in the file. The previous
save is there once you have seen it, until the window reloads. A quote
records what T3 showed, without a revision. Formatting, charts and
comments are not compared. A workbook too large for T3 to show whole can
be neither quoted nor compared.

## Point to a passage

In T3 Code open a PDF or Word (`.docx`) file from a project’s files, a
sent message or an unsent draft attachment. Select text on one or more
pages and choose **Add to message** to add a removable quote with the
file or attachment name, every viewer page touched and the highlighted
text (invisible soft hyphens inside words are dropped; drawn line-end
hyphens stay). Nothing is sent or written to the file.

PDF quoting requires T3 Desktop’s viewer; in an ordinary browser T3
keeps the browser’s own PDF viewer. Presentations, `.odt`, `.odp` and
`.rtf` files are not supported. Pages with no text offer no action, and
passages that cannot be read or exceed T3’s limits are refused in plain
words without adding anything.

## Change how it looks

Chirality has its own look, in light and in dark. In T3 Code open
**Settings → Appearance** to pick another theme, your own fonts or what
each thread in the list shows. What you choose there replaces it.

## Build

On Apple silicon macOS use Git, Node 26, npm and an installed Chrome.
These commands fetch the pinned public source revisions into a new
temporary location and build the offline file.

```sh
npm ci --ignore-scripts --no-audit --no-fund
inputs="$(mktemp -d)/inputs"
npm run inputs -- "$inputs"
export LIBRARY_SOURCE="$inputs/library" T3_SOURCE="$inputs/t3.git"
npm run direct
open dist/Chirality.html
```

For the full frontend, build from a clean App commit to a **new**
directory. The installed desktop stays unchanged. Keep the printed
inventory digest separately.

```sh
npm run frontend -- "$HOME/Chirality-$(git rev-parse --short HEAD)" --full
```

Read the [verification and recovery guide](tools/README.md) before
selecting a build. A custom frontend receives the desktop's access to
connected machines, conversations and commands. Use a verified copy
only with its matching desktop. T3 remembers the selected path and can
reload it after a change. Save work first. **View → Restore Bundled
Frontend** restores the interface independently of the custom page.

## Development

- [Product requirements](docs/PRD.md) and [the current allocation](execution/_Decomposition/DECOMPOSITION.md)
  separate the first product from questions about its future.
- [The structure](execution/PRODUCT_STRUCTURE.md) locates the direct
  workspace, T3 integration, source selection and assembly.
- [Build and verification](tools/README.md) covers source pins,
  control tests, ordinary development and comparison with stock T3.
- [Notices](THIRD_PARTY_NOTICES.md) cover upstream software and supplied
  Library material.

The Engine-based App is retired. [Reference source](https://github.com/sgttomas/chirality-app/tree/app-engine/reference-main)
and prior release tags remain available. There is no migration or
continuity guarantee for its profiles. This build does not install a
desktop, transfer conversations or remove earlier software.
