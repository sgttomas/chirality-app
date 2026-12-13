# Chirality App product requirements

## 1. What the App is for

The Chirality App is a general-purpose scratchpad for working with an agent.

A person can start with a question, a sketch, an example of good work or
something that went wrong. They can show the agent what they mean, try what
the agent makes and change their mind about what they need. Sometimes the
result is an answer. Sometimes they leave with a way of answering a whole
class of questions, perhaps in software they had no idea they needed.

Workflow is the first instrument in the scratchpad. A workflow is a method
the person can read, use with an agent and revise in the course of work.
A spreadsheet, a drawing, a 3D model and a working interface give the person
other ways to express and test an intention. A discovery in any one of them
can change what the others ought to say or do. The person can rearrange
a table without changing a calculation, or show by example that the
calculation itself needs to change.

The person decides what is worth keeping. A useful inquiry can end with
every experimental view discarded.

## 2. How something acquires an identity

Suppose a lead is trying to finish a job earlier. A workflow asks who is
available. The lead points at an empty afternoon in a workbook and rejects
the agent's proposed allocation. “She's the only one who can check the work
coming in from the other two projects.”

The agent shows the lead what would go unchecked under each alternative.
The lead corrects one interval. It was set aside for review, even though
nobody had booked it. Together they try a comparison that lets the lead
move work around and see which reviews would lose cover. They revise the
workflow to ask who could take those reviews.

Four questions bear on the same change.

| Perspective | What the lead and agent work out |
| --- | --- |
| Ontology | Time available to produce work and time reserved to examine it are different claims on the same hours. |
| Epistemology | An empty calendar entry alone cannot establish availability. Which commitments and qualifications support this allocation? |
| Praxeology | Try a reassignment and follow its effects through the work awaiting review. |
| Axiology | How much is an earlier finish worth if it puts the examination of other work at risk? |

The lead can teach this distinction by rejecting a single example. The App
must allow such knowledge to remain implicit. A gesture gives the agent
grounds to try an interpretation. It does not, by itself, establish a rule
for the next job. The lead might gladly move the same work tomorrow if
another qualified reviewer becomes available.

The example illustrates the product direction. The general App knows
nothing in advance about staffing, qualifications or engineering projects.

## 3. Who supplies what

- **The App** brings the person's projects, conversations, workflows and
  chosen instruments together. It determines what the person can point to,
  try, inspect and retain in this workspace.
- **The Engine** connects applications to agent harnesses. The App uses its
  API and composes its interface parts. The intended home for reusable
  scratchpad interactions and optional connections to other programs is the
  Engine. As harnesses acquire these abilities, the Engine can change how
  it supplies them. The App depends only on capabilities actually available.
- **The Library** supplies reusable methods. People can develop their own
  methods in a project without changing the bundled edition.
- **The program responsible for the work** controls its live state, edits,
  calculation and recovery. A domain application defines its own objects,
  permitted operations and what must remain true across changes of view.
  An EPC project structure, for example, belongs in an application or
  workflow that needs one.
- **Chirality Root** directs improvement of the program as a whole. A person
  can use the App for a single undertaking independently of that activity.

## 4. The working App

The desktop starts with projects and threads, a conversation and a side
panel for the workflow, changes and previews. These are requirements for
using that workspace, including where the implementation may fall short.
The [desktop guide](../apps/desktop/README.md) describes the build at this
revision. The requirements below do not certify that a build passes them.

**REQ-01 · Start work.** On a Mac with Apple silicon, a person starting
with a clean profile can get a supported harness running, sign in through
its supplier, choose a project folder and complete a first turn from the
App. Where installation is necessary the person can initiate it in the App.
They can cancel an unfinished sign-in and try again. If a session expires,
they can return to supplier sign-in from their project. Credentials stay with
the supplier. Exercise the packaged application from first launch through
the first reply, including cancellation, for each offered harness with the
others absent. Repeat from an open project after sign-in expires. A replay
can check the controls. The person must exercise the actual supplier handoff.

**REQ-02 · Direct the work.** The person can find the project and thread,
work in the conversation and inspect changes alongside it. Questions and
approval requests reach the person for an answer. They can stop a turn,
examine what took effect and resume supported work after relaunch. The App
uses the harness's access controls and history through the Engine. Try an
edit, decline another, interrupt a third and compare the actual files with
what the person can establish on return. Stopping a turn does not undo an
edit. Missing history must not be presented as evidence that nothing changed.

**REQ-03 · Use a workflow.** The person can find a Library or project
workflow, distinguish its source, read its instructions and choose it for
a message. They can see which workflow the message carried. Try two methods
with the same name from different sources, change the project method and
check the next selection and the instructions that reach the agent.

**REQ-04 · Develop a method.** Through conversation and ordinary project
files the person can try a variation, inspect it before making it reusable
and keep the chosen version as a project workflow. Check that an unaccepted
draft stays out of discovery, that an existing method survives a declined
revision and that the person can use the retained method in a new thread.
These activities must work with the three-panel interface alone.

## 5. Directions to examine through use

These proposals describe what would count as a useful extension. They
carry no release assignment or promise of support for a particular editor,
format or future harness. Try them in order where practical.

### EXP-01 · Develop the work and the method together

Start with ordinary files. Let the lead use a workflow to produce a workbook
comparison, correct it in the sheet, revise the method and use that revision
to change the calculation. Keep the original result available. On a day
with no review commitments, unbooked hours and hours available for
production might coincide. Add a review commitment. Can the lead still
answer both questions after rearranging the sheet?

Give a colleague the chosen workbook revisions and workflow, without the
original chat. On a different job, preferably with another harness, can they
explain the comparison, find the substitute reviewer exception and return a
change the lead can examine? A handoff carries the work the person chose to
share. It confers no access, account or live session on the recipient.

### EXP-02 · Work together in an open instrument

Let the person arrange familiar, independently usable windows apart from the
conversation, including across displays. Prefer an existing program when it
can do the work. The person and agent should both be able to inspect, point,
edit and see the effect through the operations the program permits.

Open two views of one workbook with unsaved changes. Select a range in one,
refer to it in a message and switch focus. The agent must still refer to the
original range in the intended view. Following later selections requires
the person's choice.
Focus grants no permission. The person controls which work to share with
the agent. Test a second workbook outside that grant and verify that the
connection refuses it. The agent can direct attention back to the
affected cells without changing their values.

Change a contributing cell while a proposal is open. On detecting a change
to its basis, recalculate or set the proposal aside. If the view disappears,
never substitute a saved file or another window silently. If the program
cannot protect the relevant inputs through the write, offer a proposal or
separate copy where a protected edit is needed. Rejecting a proposal must
preserve intervening manual work. Interrupt an operation and check the
affected document before retrying an uncertain change.

### EXP-03 · Invent an instrument during the work

Give the lead a case that the available operations cannot answer. The agent
can compose existing parts and develop the missing calculation and control.
The lead can try it immediately in the same workspace, change the treatment
of overlapping reviews and see which decisions change. The new software
gets no additional authority by virtue of having been generated. Exposing
a control cannot bypass the owning program's rules for changing its work.
Test a previous case, the new case and one with missing qualifications. A credible
result exposes what cannot be decided from the available evidence.

Check whether the lead can keep, reopen, modify or discard the instrument
independently of adopting its recommendation. Keeping it for personal use
settles neither its suitability for a firm nor whether to rely on the result
for a particular decision.

### What would justify further development?

Compare these trials with the person's usual tools and agent conversation.
Look for a consequential question they could now investigate, an assumption
they caught or a better alternative they could act on. Account for effort
spent correcting the agent or reconstructing the basis of a result. If the
existing tools serve the purpose as well, retain that route.

## 6. Decisions still open

| Ref | Decision and evidence needed | Who decides and when |
| --- | --- | --- |
| OQ-01 | Which file operations preserve the user's formulas, formatting and other material content? Reopen representative copies in the originating program and examine losses. | App owner before claiming format support in EXP-01. |
| OQ-02 | Which program can expose the intended live view, selection, calculation state and change guarantees? Test one connection with the two-window case, including failure and recovery. | App owner selects the first integration with the Engine team before committing to live edits in EXP-02. |
| OQ-03 | Where can newly written software run, what can it reach and what must travel with it to remain usable? Examine actual access paths and reopen it in a fresh workspace. | App owner with the Engine team before running generated instruments against live work in EXP-03. |
