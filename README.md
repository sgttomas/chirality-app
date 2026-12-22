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

Open **Skills** in T3 Code or open the standalone file. The same
workspace offers three starting points.

- **Develop my thinking** lets you change the number of meetings and see
  when a different staffing plan takes fewer hours.
- **Develop a method** starts with something you want to do. Write a
  request in your own words or try changing what two estimators see
  before they count. **Make it in a spreadsheet** lets you vary hours
  and rates and inspect two ways of explaining the same fee change.
- **Engineer the environment** lets you compare what reaches an agent
  before a decision.

Explore **Situations**, follow a **Project path** in either direction or
open **All skills** by purpose or name. Press `/` to search. Pins, recent
choices and unsaved work stay in the current window until reload. The
available Skills come from the selected edition and the App draft.
The Framework view requires a Library edition with the matrix in
`create-skill`. Library 5.0.0 lacks that resource.

## Start with a correction

Open **Skills → Engineer the environment**. The first case asks how to
treat additional checking hours in a forecast. On one side the agent
sees the request alone. On the other it also sees a suggestion to find
the project's current practice. Change the request or move the suggestion
into a separate file or a later reply.

- **Brief** combines your own steering with the method you
  choose. Review the full text. **To draft** returns to an eligible
  empty T3 composer. Check its destination and choose **Insert in draft**
  or **Cancel**. Sending remains a separate action. **Copy** works even
  when there is no eligible destination.
- **Compare** keeps observations with their inputs. **Save case**
  includes your private notes. **Open case** brings it back. Give a
  participant only the intended message and any chosen reference.
- **Edit a copy** leaves the original available. Save a file or a
  Library package before closing or reloading. **Save package** includes
  the Skill folder, source record and licence. Reopen a Markdown entry
  with **Open skill file**. A loose file brings no companions with it.

**Skills** are readable methods. The 21 supplied packages come directly
from [Library 5.0.0](https://github.com/sgttomas/chirality-library/tree/library-v5.0.0/skills).
**Engineer the environment** is App’s own draft.
**Workflows** are programs managed by a T3 server.
They can stay off. Reading, copying or saving a Skill never
registers one with an agent or enables a Workflow. A workflow definition
can run code even during validation. Use the host's controls only for
programs and environments you intend to authorize.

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
