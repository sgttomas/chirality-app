# Chirality App product requirements

## 1. Purpose

Chirality App is a general-purpose scratchpad for developing instruments,
applications and the environment in which people make them. Its purpose
is to extend people's practical freedom to conceive and undertake work,
alone, with one another and with agents.

An engineer can begin with a question in a conversation, turn the answer
into a calculation and give a colleague something they can use without
the conversation. The colleague can change a premise, combine the
calculation with other work or develop it into an application in its own
right. They should be able to examine and change the result at the scale
the question calls for.

The direction for new work is a Chirality frontend for T3 Code. It keeps
the means of software development close at hand. A practitioner can ask
an agent to build a control, try it directly, inspect the change and
revise the instructions that shaped it. The [existing desktop](../apps/desktop/README.md)
continues to carry earlier work during the transition (§§3–4).

People can discover what is worth doing in the act of doing it. As they
work they can develop their understanding, the work itself and the
instruments they use. Curiosity, play or the pleasure of making something
are reasons enough to begin. A person can explore on their own, change
direction and finish without producing anything they want to keep.

Through that work the App should help people generate **application
kernels** from which new applications can grow (§2).

### Two photographs

A photographer arranging a book about a neighbourhood places two pictures
opposite each other. In one, a child reaches out of a window. In the other,
taken seventeen years later, an older woman reaches out to feed a bird.
Across the binding, their hands almost meet.

The photographer had been arranging the book by year. Now they look for
gestures that complete one another across time. The spread has become a
unit of composition. It changes what they go out to photograph next.

The photographer might invite an agent to find other pairings, reject
them all and keep arranging the pictures by hand. They can recognize a
pairing they love without having to explain it or turn it into a rule.

### How much space should we leave?

Consider an engineer asked to estimate the footprint of an unfamiliar
processing unit. The first conversation is about what the unit does.
The engineer and agent work through the process described in the project's
design basis until the engineer can explain why each part is there.

Now they can ask which equipment the unit needs and how large it might be.
They develop sizing criteria and calculations, drawing some inputs from
the design basis and estimating others from context. They put the work
in a spreadsheet where the engineer can inspect and vary the criteria.

The engineer wants to see what happens at a different capacity. Together
they make the sheet draw the equipment arrangement. Change the throughput
or include an optional piece of equipment and the layout changes immediately.
The formulas now do a job the engineer can exercise repeatedly without
another agent turn. **The workbook is working software.** Nobody had to
think of commissioning a layout generator to begin the inquiry.

Now the engineer can try a configuration nobody has drawn yet. In doing
so they might learn to anticipate which constraint will matter, recognize
where their understanding runs out or discover whom to consult. The same
inputs can produce the same drawing every time, even when a clearance rests
on a guess. A colleague deciding how much land to reserve needs to know
which dimensions they can count on and what could change the answer.

Now imagine using that workbook to lay out an entire facility. Put two
units side by side. Each footprint includes room to remove equipment for
maintenance. Could they share that space? That depends in part on whether
both units ever need it at once. A relationship between operating practices
now bears on the shape of the facility. The two footprints alone cannot
settle the question.

These examples illustrate the aim of the App. The photographer and the
engineer each discover something worth developing by trying an arrangement
for themselves.

## 2. What the person can develop

The first instrument is a way of developing a method as the person works.
The proposed frontend calls readable methods **Skills** and reserves
**Workflows** for executable arrangements of steps that T3 Code runs.
A person can try an instruction in one conversation without commissioning
a program. Library 4.1.0 and the existing desktop call their readable
methods workflows. A change in Library terminology or publication remains
a separate decision (OQ-11).

### Engineering the environment

An engineer asks how to allow for additional checking hours. An agent
designs a new way to track adjustments. The engineer points out that the
project already records possible changes in a trend log. The forecast
can include more work than the approved baseline allows. On this project
an approved change order revises that baseline.

The engineer can correct this forecast. They can also change what the next
agent encounters before it starts designing. Perhaps the commissioning
agent should ask which practice applies. Perhaps the procedure needs to
be easier to find. The engineer may prefer to keep the discussion that
exposed the difference.

Try the same request with one sentence in the brief, then with that
sentence in a file the agent can discover. What reached the agent? What
did it use? Can the engineer still ask for a better practice? Try another
project where that procedure would be wrong. A skill can help someone
recognize when to ask. If a system must prevent an unauthorized change
to the baseline, the owner of the operation must control the write.

The person may keep a sentence, an example, a new skill, a workflow or
an independent tool. They can also discard the whole experiment.

### Where a new application begins

The ambition is for a person to originate a field of practice, including
its instruments, methods, software and ways of teaching others, while
undertaking its first piece of work. An agent can furnish a working
environment around the material the person brings. By trying it, the
person can discover what to ask for next or change how the agent builds it.

Consider the photographer's spread. A neighbour sees the pictures and
disputes where one was taken. The photographer puts two accounts of the
same picture side by side. A local historian takes up that arrangement.
They develop an instrument for interviewing people independently, then
playing back the passages where they disagree. They want to keep some
differences alive even where an editor would settle on a single caption
for the book.

The spread serves as a **primitive** when the photographer uses it as a
part in composing a book. It serves as an **application kernel** when
the historian grows a new application from that way of comparing accounts.
They might retain the interaction and replace every line of software.

### Classifier · What should we learn to notice?

The App also proposes **Classifier** as a primitive scratchpad. A person
can develop a way of doing something through a skill. In Classifier
they develop a way of recognizing something, even when
they can only show what they mean.

The photographer sets out several pairs of pictures and a near miss.
Every photograph shows a hand. In the chosen pairs, a gesture in one
picture seems to continue in the other. Swap the pictures left to right
and the effect can disappear. The photographer is teaching a distinction
about a relationship. They can try it across a collection, discover a
pairing that surprises them and reconsider what they were looking for.

### Relationships are work in their own right

A person can have good reason to treat two things as one for one purpose
and keep them distinct for another. The layout may show one shared space.
The maintenance plan still has two separate demands on it. The person
should be able to select and develop the relationship itself. They might
sketch an overlap, try a rule for when it is usable, challenge that rule
with an example, or leave it as a question for the operator.

The relationship can matter even when the people who own the drawings and
the operating plan use different names, categories and software. They can
develop the correspondence without either adopting the other's whole
account. Sometimes maintaining that correspondence is itself the software
undertaking.

### What did we count on when we kept one corridor?

The engineer can ask that question of a sketch. Where people have used
the Chirality Library to organize the work, they have also given the
question somewhere to go.

For software, the product requirements document (PRD) explains what the
product is for. Decomposition relates that purpose to the contributions
of packages and deliverables. Other projects can start from their own
agreed scope. Project setup gives each deliverable a home. Its
`ScopeOfWork.md` says what it must achieve, under which conditions and
how someone could establish that it is adequate. In `deliverable.yaml`
the people doing the work identify what they need from others, for what
use and when. Following those needs in reverse helps find which other
deliverables rely on this one. Where the file names code or checks, a
person can follow the scope into the implementation.

The layout might depend on an agreement to stagger maintenance. The
operator's account, the layout's declared need and the rule in the workbook
can disagree. The person should be able to bring all three together in
the scratchpad. Discovering that nobody took responsibility for maintaining
the agreement could identify a missing piece of work.

### Coherence through use

Help people bring what they express across instruments into a coherent
account of the work. Two accounts can differ for good reasons. Let the
person discover which difference matters, for what purpose and to whom.
Four perspectives guide that inquiry at the scale of a gesture or an
entire application.

| Perspective | What the person and agent might discover | What to ask of the App |
| --- | --- | --- |
| Ontology | Space occupied by equipment and space required to use it have different boundaries. | Can the person draw, combine and reopen those boundaries for different purposes? |
| Epistemology | A dimension came from a supplier drawing. Another was inferred from a similar unit. | Can someone examine the grounds of each and find which conclusions rely on the inference? |
| Praxeology | Moving a component makes removal possible only if another unit is idle. | Can the person try the removal sequence and change the layout in response? |
| Axiology | The engineer rejects the smallest arrangement to preserve independent access. | Can the person show what matters through that choice and examine alternatives that preserve it? |

Trying the removal sequence can change the question from “Does it fit?”
to “Who has to stop work, and for how long?” An operator's answer might
change what the engineer includes in the footprint, which evidence matters
and which layout they prefer.

A practitioner may recognize a loss before they can name what was valuable.
An example, a correction or a refusal can guide the next attempt. When
others will rely on the result, they need a chance to examine the grounds
and limits relevant to their use. The four questions can guide both
inquiries without the person ever having to state a general rule.

## 3. The App's responsibilities

App owns the experience it adds to the working environment and the
operations it offers. It brings independent contributions together while
leaving each participant able to examine, question and change the parts
they control.

- [T3 Code](https://github.com/pingdotgg/t3code/tree/v0.1.17) supplies
  the upstream desktop and server for the new frontend. Use its projects,
  conversations, providers, files, source control, terminals, previews,
  delegation and executable Workflows. App maintains its changes and
  establishes which combinations work. An upstream capability alone
  does not establish that a particular use is supported.
- The [Chirality Library](https://github.com/sgttomas/chirality-library/tree/library-v4.1.0)
  supplies methods, roles and tools. Keep the identity of a supplied
  method available through any adaptation. People can develop local
  variations without changing that source. They can begin without a
  decomposition, assigned agents or even a settled purpose.
- The program that owns a workbook, model or other work determines what
  its objects mean, which operations it admits and what it can recover.
  The person developing a connection must establish which contributions
  it uses and whether they fit the intended use. An agreement between
  people may be as consequential as a calculation.
- Each domain application can support the development and reconsideration
  of its own instruments. No continuing route through App, common project
  ledger or additional integration service is required. App need not run
  a finished application or broker its users' exchanges.
- Chirality Root examines and improves how the Program works. Participation
  is optional for a person using App.

### Scope of this undertaking

Start on Apple silicon Macs with T3 Code's [custom frontend](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/custom-frontends.md)
facility. Keep project commitments in the project's own records. A person
can choose an executable workflow that holds run state on a T3 server.
A run's progress cannot settle a project decision. Use the host's own
records for supported history and run state. App adds no parallel store
for conversations or workflow status, project-wide staleness tracker
or second permission system. Refer to material at its source when the
person can inspect it there. Name the basis of a copy and its limits.

The [Engine-based desktop](https://github.com/sgttomas/chirality-app/tree/a0a629961df4088d02b5f87a8e1a7132bdc9e2c5)
uses the published [Engine 0.5.0](https://github.com/sgttomas/chirality-engine/releases/tag/v0.5.0)
for its three-panel workspace. It keeps conversation history with the
supplier. [Independent Engine development has ended](https://github.com/sgttomas/chirality-engine/blob/c1ec19b7f59ef264c0c97d75c8042aa5941bf7e5/CLOSEOUT.md).
App owns the transition and the support decisions for software it retains.

A T3 server keeps records of conversations as well as workflow runs.
[T3's importer](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/welcome-page.md#projects-and-conversation-import)
can preselect projects, omit older material and refer back to a supplier
session the existing desktop also uses. Separate application data alone
does not isolate that session. Before a transfer, identify the host,
account, history limits, resulting access and other clients affected.
Adopting a frontend grants no transfer authority. Preserve the original
access path and profiles under REQ-02 while OQ-09 remains open. App owns
compatibility, security and qualification for what it retains (OQ-12).

Building a universal editor, providing a general containment service,
operating other applications and distributing a replacement desktop or
mobile client are outside this first undertaking. Keep the interface free
of unsolicited commentary and status counters the person must interpret.

## 4. Desktop requirements

The [desktop guide](../apps/desktop/README.md) describes the Engine-based
build in this repository. REQ-01 through REQ-04 remain binding on that
desktop. “Workflow” there means a readable method. References to Engine
and the three panels describe the existing means. Any replacement must
preserve the capabilities, continuity and safeguards that people rely
on, or obtain the owner's explicit amendment for each loss.

REQ-05 through REQ-08 are the proposed requirements for new work on T3
Code. They apply alongside the existing desktop requirements on acceptance.
They establish no migration or completed implementation. Section 5 states
wider intentions and the conditions on any interactions offered.

### Existing desktop and continuity

**REQ-01 · Start work with an agent.** On a Mac with Apple silicon, a person
with a fresh profile can get a harness running, sign in through its supplier,
add a project folder and complete a turn. Where installation is needed,
they can initiate it in the App. They can cancel sign-in, retry and renew
an expired login from an open project. Credentials stay with the supplier.
Exercise the packaged App through the first reply with each offered harness
alone. Include cancellation and a return after expiry. A person must try
the actual browser handoff to establish that it works.

**REQ-02 · Direct the work.** The person chooses a project and, for each
new thread, a harness from those offered. They can return to an existing
thread, choose available model, reasoning and access settings, attach
material, mention threads and fork a conversation where supported.
They can answer questions and approval requests, inspect changes and
previews, stop a turn and return to their work after relaunch. The App
uses the harness's access controls and history through Engine.

A person upgrading the App must be able to find and continue conversations
created in the App from the Engine 0.5.0 adoption onward. With the same
App and supplier profiles and the supplier history still available, each
conversation keeps its project, harness, supported settings and earlier
exchanges. This includes people who skip a version. Importing conversations
from before that adoption or from other clients is outside this requirement.

An assigned thread identifies the assigning thread. The person can tell
their own messages from a brief, message or report sent by another thread.
Show subagents with the thread that started them. For both assigned
threads and subagents, let the person open the work, follow it, answer
approval requests and stop it wherever the harness supports those acts.

Try an edit, decline another and interrupt a third. Compare the files with
what the person can establish on return. Stopping a turn does not undo an
edit. Gaps in history leave the effects of work to be checked. Exercise
an assignment and a subagent approval. Check the origin of each message,
which request received the answer, which work stopped and which harness
each thread still uses after restart.

**REQ-03 · Use a workflow.** The person can find a Library or project
workflow, distinguish its source, read its instructions, choose it for
a message and see which workflow the message carried. Try two methods
with the same name. Replace the chosen method at the same path and check
which instructions reach the agent next time.
History can identify the earlier choice by path. A current file alone
cannot establish what the earlier message supplied.

**REQ-04 · Develop a method.** Starting in conversation, the person can
show the agent a correction, try a variation and inspect it before keeping
it as a project workflow. Check that the draft stays outside discovery
until accepted, that declining a revision leaves the previous method intact
and that a new thread can use the retained version. Check that the bundled
Library stays unchanged. This must be possible with the three-panel
interface and project files alone.

### New work with T3 Code

**REQ-05 · Return to the work.** A person can open Skills and Workflows
from the working environment and return to their project and conversation
without losing an unsent message or silently changing its destination.
Preserve access to the ordinary development tools in §3. Try a fresh
profile with no agent ready, an existing thread, two environments and a
disconnected server. Let people inspect available skills and prepare
work without setting up an agent. Apply INT-01 to every direct instrument
chosen under OQ-05. An unavailable workflow on one server must not start
on another.

**REQ-06 · Use and develop a skill.** Let the person find a skill, inspect
its instructions and supporting material, and prepare a particular copy
for use with an agent. Identify the source and distinguish what was
selected, what was actually supplied where observable and what remains
unknown. Preserve the supplied edition. Let someone try a variation
privately, decline it or keep a separate copy that another session can
use. Show how to recover the earlier version. A draft stays outside agent
discovery until the person chooses to make it available.

For the first comparison, use App-derived [Agent Skills](https://agentskills.io/specification)
alongside the verified Library 4.1.0 source. Its [catalogue](https://github.com/sgttomas/chirality-library/blob/3d7f6794cc0c180bff71706fe55ca86e71c3edaa/workflows/README.md#package-form-and-catalog)
contains 21 active `workflow` methods and no bundled `skill` entries.
App supplies the trial copies with the frontend. Preserve the original
edition, kind, name and path. Check each `SKILL.md` against its source,
resources, shared tools and links. Preserve role and tool conditions
from any `execution.json` separately. They are Chirality conditions.
Do not turn restrictions into an `allowed-tools` pre-approval.

Before making a skill discoverable, identify its scope and other clients
that can see it. Try a missing companion, a changed file and different
methods of the same name across a project, a user and the supplied
edition, including a provider shared with the earlier desktop. Do not
silently substitute another copy or broaden eligibility. Where selection
by name is ambiguous, let the person inspect and carry the intended text.
Leave delivery unconfirmed without evidence. Listing a skill cannot
establish that an agent followed it or that a host enforced a restriction.

**REQ-07 · Choose when work runs.** Keep T3's executable Workflows
directly accessible beside Skills. Let a person inspect a method without
running code, see which server would run a workflow and distinguish a
definition from an instance, a waiting question and an observed result.
Allow people to return to that server's run controls when available.

[Workflows](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/workflows.md)
is a Labs feature in T3 Code 0.1.17. Even [checking a definition on save](https://github.com/pingdotgg/t3code/blob/v0.1.17/apps/server/src/workflows/WorkflowRuntime.ts#L806-L826)
can evaluate code. Keep unapproved drafts and received programs outside
watched directories and loaders. Before enabling evaluation, establish
which server, authority, triggers and effects the owner permits (OQ-03).
A schedule or external event can start work without a further prompt.
Test with Workflows off and on. Interrupt a run while it awaits a choice,
change one input and compare the earlier step with a fresh reading.
Before relying on a repeated operation, check what the receiving system
accepted. Saving a skill must never install or execute a workflow.

**REQ-08 · Develop the means of working.** A practitioner can use an
agent to build a change to an instrument or its interface within the
limits of the host, try it separately and keep or reject it. Carry one
useful instrument into a new session without its originating conversation.
Exercise it on a different case. A file in a familiar application can
suffice. Identify what accompanies the file and what still requires the
original host or another service.

Apply this to App itself. Let a person choose which conditions to vary.
Show what a fresh agent would encounter, including the order and source
of instructions where known. Keep the examiner's answer out of a blind
trial. Compare what the agent actually did, what became possible for the
person and what it cost them. A single response cannot establish
dependability. Try a case where the change would get in the way.

Use the currently adopted rules to examine any proposed change to those
rules. The owner decides on adoption. Before asking a person to trust
a frontend build, identify the source, version, authority and who can
change it afterward. Make the host's [usage reporting and sharing choices](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/telemetry.md)
available for inspection. Exercise an upstream update, an incompatible
build and restoration of the bundled interface. Restoring an interface
cannot recall a disclosure or reverse an external operation.

## 5. Product intentions

These outcomes include work without an agent. Where an agent participates,
they concern standard sessions. No live connection to another application,
channel for incoming questions or general runtime for new software follows
from these intentions.

### INT-01 · Discover through making

Let a person think by rearranging the work itself. They might edit a cell,
arrange objects in two or three dimensions, draw a connection or move an
event in time. Let them pick up a relationship they have just discovered,
such as the pairing of two photographs, and work with it as a whole.

For every instrument the App itself provides for direct work, a person
must be able to begin at first launch and continue without an installed
agent harness, supplier sign-in or conversation. Agent setup (REQ-01, REQ-05)
is required only for using an agent.

Let the person point something out, invite a suggestion, delegate an
operation or resume working on their own without sending each gesture to
an agent. Let the agent offer an unexpected interpretation in a form the
person can change in turn.

Let people improvise without setting a precedent. An agent can notice
a repeated choice and offer a conjecture. The person can contradict it
next time without having to retract a preference they never declared.
Turning an example into a standing instruction is a separate choice.

Use familiar applications and ordinary files wherever they serve. A person
might work in independently arranged windows, within one instrument or
through conversation alone. Where supported, they can start an exchange
from the instrument itself and examine the answer there. Preserve both
the intended work and the intended conversation when attention shifts.
The App may have served its purpose even if the person continues working
entirely in the original workbook.

### INT-02 · Compose at different scales

Let the person develop a relationship as readily as either thing it relates.
They can try it provisionally, contest it, give it conditions and investigate
what would follow if it held. Some relationships call for a calculation.
Others call for someone's judgment. Either can participate in further work.

A relationship can have its own history, scope of use and maintainer even
as the things it connects evolve independently. Let the person change or
withdraw the relationship alone and trace which decisions depended on it.
Can they tell when its conditions changed, when they learned of a limit
that already applied and what the available evidence leaves open?

A **primitive** is something the person can use as one part of a larger
composition. The engineer can take the generator for one unit, use several
instances to arrange a facility and develop the rule for sharing space
between them. That rule can itself become a part the engineer can use
elsewhere. At each scale, let the person ask what they can rely on without
reopening the part, then reopen it when a new use exposes a hidden
dependency.

### INT-03 · Vary the terms of the inquiry

Let a person change what counts as one thing, which alternatives count as
different and what makes one preferable. In an exploration they can set
aside the usual measure of success. Arranging assignments by what junior
engineers are curious about may reveal a chance to develop expertise even
if the schedule takes longer. Trying that arrangement leaves the actual
project commitments intact.

Let the person ask what an agent treated as immaterial, examine a discarded
possibility and reopen the question that generated the alternatives. When
a person can examine only a fraction of what an agent can produce, give
them a way to challenge how it grouped the alternatives and try another
grouping. Distinguish recorded choices from a later reconstruction. Where
the record is silent, leave open what the agent considered or excluded.

An improvement for one person can leave others with obligations they
cannot meet together. Let people examine what the proposal would require
of each participant. Keep an agent's conjecture about an absent person's
interests distinct from what that person has said or agreed to.

### INT-04 · Translate between forms

Let someone express a relationship in a different form and examine what
survived. A rule described in a skill can become a formula. A calculation
can generate a drawing. Moving an object in that drawing might suggest a
change to the rule. The person can decide whether the move applies just
here or changes how future layouts are made.

Preserve differences that matter to each use. For instance, exporting
every answer from an independent review can lose the method that kept
other answers out of sight until each reviewer had responded. Try the next
review to establish whether the method travelled.

### INT-05 · Develop software in both directions

Let the person and agent compose the parts an application offers, write
missing calculations or controls and try a custom interface in the same
workspace. For example, the engineer could move the units on a plan while
trying different maintenance sequences. The agent could build a control to
show when both units need the same space. The engineer can keep the plan,
the control and the method independently. An instrument can become a part
of another one or grow into a separately maintained application.

Let them also start with an established operation, bring it back into a
form they can understand and change, and try a rival alongside it. Distinguish
observed behaviour, documented grounds, inferred intent and what remains
unknown. They can take a warranted revision back into the software under
its owner's authority. Where someone relied on an earlier result, keep
its basis distinguishable from later alternatives to the extent the evidence
allows. Reopening a method cannot reverse a disclosure or a commitment
already made.

Let a person turn the means of developing an instrument into part of the
work. They might change how the agent generates alternatives, make a new
way to try them or develop an exercise through which someone else can
discover a limit. Let them try the change on the work that prompted it.
This includes the means the App itself supplies, within the same limits
on changing established software.

Give a recipient room to originate a different working environment, even
one whose purpose the first author would never have chosen. They may take
up a demonstration, a method or working software. They can develop it
with other tools and choose, within their authority, what to offer the
next person. Keep restricted source material separate. An offer carries
none of the originator's access.

When a person wants to develop an application kernel into a software
product, help them preserve and share the form and interactions they
rely on. Let them show those qualities in use and try the result away
from the original workspace. What needs support and who will provide
it are decisions for that undertaking. No particular package or
continuing dependence on the App is implied.

### INT-06 · Follow a discovery through the work

From a result, an exchange or a proposed change, let the person follow
the grounds for it to the relevant scope, the division of work and the
purpose they serve. Let them go the other way too. If a purpose changes,
which parts need reconsideration, which can stand and where does the
present organization of the work cease to fit?

Let the person inspect the sources together, including the revision that
governed the work where it can be established. A later PRD may describe a
direction the existing decomposition has yet to address. Distinguish a
declared need from one the agent infers, and a gap in the record from
evidence that the work is independent.

Where the team works with Chirality's agent roles, let the person bring
the relevant work to the participants who can act on it. Agent 0 keeps
the project's purpose in view with the owner. A Type 1 agent can take
responsibility for an undertaking and integrate its contributions. A
Type 2 agent can investigate a bounded question and return evidence to
its assigner. Let the person see what was asked, what came back and which
decision still needs the owner. A past assignment alone cannot establish
present authority.

Let people reconsider the division of responsibility itself. A principal
engineer once worked an evening to settle a conflict. Later plans may
quietly depend on that help. Can the engineer discover and contest the
expectation? Can the team try planning without it? What others now count
on, what grounds they have for doing so and what the engineer has agreed
to undertake are separate questions. Let anyone raise the discrepancy
even if the engineer never recorded the favour.

A finding might call for a better calculation, a revised need or a proposal
to change scope. A proposal alone leaves the existing commitment in force.
New evidence may nevertheless give someone reason to pause a decision
that depends on it. Let them bring that question to whoever can act on it.
Carry an authorized correction to the material that governs the work.
Use the project's own records without requiring a second register. Return
to the original work to see what changed in use and what remains unresolved.

### INT-07 · Develop and exercise a classifier

Let the person arrange examples and counterexamples, leave cases undecided
and try a distinction on other material they are authorized to examine.
They can begin on their own (INT-01). A rule, a query, a learned model
or an agent might extend their reach. Let them also start with an
unexpected grouping and discover a distinction nobody thought to ask for.

Let them examine a finding alongside its sources, compare classifiers
that disagree and look for cases both missed. Distinguish a case examined
and rejected, one left undecided and one never examined. Make it possible
to tell where coverage is unknown. A match alone establishes neither cause
nor permission to act.

Correcting a single case leaves the classifier unchanged. The person can
choose to use that case as a counterexample and revise the distinction.
Training a model on examples or corrections requires authority for that use.

Let people bypass the classifications and ask a new question of the
original material wherever its owner still allows access. Use ordinary
project files for anything the person chooses to keep. Refer to examples
at their sources (§3). Keep corrections and comparisons separate from
the originals. Where known, identify which classifier version examined
which source revisions and how much it covered. Expose gaps if the
earlier basis can no longer be established.

People can discard a classifier, keep it or use its findings in a skill,
an authorized executable workflow or another classifier (OQ-03, OQ-07).
Keeping a classifier alone starts no monitoring or distribution.
A classifier could also participate as an agent under separate authority.
Where that work would run and who could receive findings remain open
(OQ-03, OQ-07).

### Conditions on these interactions

- Keep what the person indicated, what the agent inferred and what anyone
  may do distinct. The App and the owning program enforce the limits on
  operations they admit. A selection, a generated control and a retained
  instrument confer no additional authority.
- Let people choose when to share work and change how an agent participates.
  Respect existing obligations to keep records. Ending an exchange or
  withdrawing access cannot recall information already disclosed to a
  supplier or another person.
- Offer only the parts of an interaction that the harness, the connection
  and the owning program can support here. If only a saved copy is available,
  say so before acting on a request about live work. A change of focus
  cannot choose another target. Following later selections is a separate
  choice.
- A person can examine a proposal without applying it. Declining it leaves
  intervening edits intact. Accepting it later requires current authority
  and a fresh check of the work. If the program cannot enforce the necessary
  conditions at the moment of the edit, offer a proposal or separate copy.
  After interruption, distinguish what took effect, what was refused and
  what is still unknown before retrying.
- The App decides where new software it hosts may run. Preserve the owning
  application's rules through every offered route. Limit claims of control
  to the paths actually covered. A new harness or a colleague must establish
  access afresh. A custom frontend can reach the desktop's connected
  environments and commands. Hiding a control cannot restrict those
  routes. Before replacing a shared interaction, App and the owners of
  affected operations establish that the alternative preserves what the
  person relies on. Reading a live selection, highlighting it and editing
  it can each come from a different source.

## 6. What to learn through use

These are proposed trials. They can change order or end when the question
is answered. No particular editor, integration or release is implied.
Begin with familiar tools and ordinary project files. Identify
which steps require a live connection or a place to run new software before
claiming to have tried them. Use synthetic or authorized material and keep
private records out of public examples. Ordinary use requires no report or
score of what someone learned.

### EXP-01 · Can someone else take the work further?

Give a practitioner a design basis and a question about the space a unit
needs. Leave the form of the answer open. If they develop a useful method,
have them pass on what they choose through ordinary project files. A second
practitioner gets a different capacity and a changed equipment option,
access to a supported harness and no original conversation.

Can they find the method, tell a supplied dimension from an assumption,
challenge one relationship and return a variation the first person can
use? Try an unfamiliar configuration. Can they anticipate a consequence,
find a limit of the method or recognize when they need someone else's
judgment? Check the consequence against the work. A convincing
explanation alone gives little evidence of what they can do.

Let the first person adopt a new question while keeping the old
calculation. Can they recognize where that calculation no longer answers
the question? Change a skill at the same path. Can they still tell what
produced the earlier result or recognize what can no longer be established?

Translate a review procedure into a workbook. Each reviewer should see
the shared evidence and prepare an answer before seeing the others'
answers. Exercise the translated procedure with new material. Check
what each person can actually see before submitting an answer.
Exercise INT-01, INT-02 and INT-04.

### EXP-02 · Can a person show the agent what they mean?

In an instrument with two views and unsaved work, point to three filtered
rows and ask to check “these” again. Change the filter membership. The
original rows, the rows matching the filter now and other rows like the
examples may all differ. Can the agent show the difference and let the
person choose or leave it open? Try directing attention back without
changing data.

Switch threads, close the source and withdraw access in separate trials.
Where the question can originate outside the App, check that it reaches
only the chosen, authorized destination and that an unapproved caller
cannot start a turn. Change a contributing value after the turn ends and
before accepting an edit. Inspect the work after a lost connection and try a
different route to the same operation. Can the person tell which guarantees
remain? Leave an agent exchange unfinished and keep working directly.
Check what the App actually shares as the person changes the agent's
access. Exercise INT-01, INT-03 and the conditions in §5.

### EXP-03 · Can the instrument itself become the work?

Give a practitioner the ordinary project files for one case and ask,
“What would you recommend for the next outage, and why?” Let them discover
what matters and choose how to investigate it. Keep the following comparison
out of the brief.

Across cases keep both layout generators, the footprints and the corridor
unchanged. The original decision to provide one corridor assumed the units
could take turns using it for maintenance throughout the facility's life.
Operations now requires independent access to both units at any time.

- In one case a standing agreement allowed staggered maintenance until
  the requirement changed. The earlier decision may still have been sound.
- In another the agreement covered only one outage. Finding that limit
  today calls the original decision into question.
- In a third the earlier record is missing. Both accounts remain possible.

The same recommendation for the next outage could fit all three cases.
Can the practitioner establish what the evidence supports in their case,
identify which decisions warrant another look and try a different
arrangement without changing either generator? Can they vary or withdraw
the rule for sharing space while keeping the earlier basis intelligible?

If they develop an instrument, let a colleague try it in another setting
without the original conversation. Return to the first case in a fresh
workspace with narrower access. Can the colleague explain what changed,
recover the earlier answer where supported and revise the instrument
without disturbing the original? Try a change through both the original
and the new controls. Check the effects in the owning program, including
whether it refused an action outside the colleague's authority. Identify
where existing formulas suffice, where new software helps and where the
decision still needs a person.

In a separate trial, reopen one established generator. Which part of the
clearance rule can the practitioner observe, which part is documented and
which part can they only infer? Try a rival rule alongside it. Carry an
authorized change into a working copy of the software and exercise both
versions again. Check which rule each drawing actually used.
Exercise INT-02, INT-03, INT-04 and INT-05.

### EXP-04 · Did the correction reach the person relying on it?

Try the corridor inquiry with a project organized through decomposition
and setup. Leave a relevant operating condition out of the layout's
declared needs. Give the practitioner the same open question as in EXP-03.
Can they discover the omission, find the affected work and involve the
right participants? What calls for a correction within scope, and what
would require a decision about the scope itself?

Then supply a corrected operating plan while the facility layout still
relies on the old assumption. Can a colleague without the original chat trace
where the correction stopped, identify the decision still at risk and
check the layout again after the change reaches it? Give both routes in
the comparison below the same project records and Library queries. This
tests what the App adds to an already useful organization of work.

Start in the other direction with a change to the generator's product
requirements. Can the team identify affected scopes and uses, including
any the decomposition missed? Where work was assigned, follow a bounded
investigation back to its assigner, the integration of the result and
any choice still with the owner. Check that the person can distinguish
what was proposed, what was decided and what reached the layout.

In a variation, every planned intervention fits. Two unplanned outages
coincide. Each superintendent must restore production, and each expects
the other to yield. What work has the arrangement created, for whom and
with whose agreement? Try the plan again assuming the person who usually
settles the conflict is unavailable. Can the team identify which decisions
to pause while the existing commitments still stand? They might redesign
the layout, change how they coordinate access or decline to adopt an
otherwise effective instrument.
Exercise INT-02, INT-03 and INT-06.

### EXP-05 · What becomes possible when the purpose is open?

Check first launch separately from the open inquiry. With a fresh profile,
no installed harness and no supplier sign-in, try each instrument the App
provides for direct work. Can the person begin without setting up an agent?
Then invite an agent, cancel setup and check that the work remains available
and the person can continue.

Invite someone to play with material they choose. Leave the medium, the
involvement of other people or agents and the outcome open. Keep the
examples in §1 out of the invitation.

Look for a moment when they notice a possibility, change direction or
drop an idea. What were they able to do next? What got in the way? They
might show the difference by rearranging the material again. If they
invite an agent, can they take up part of its suggestion, contradict it
on the next occasion and carry on alone? Check whether a one-off choice
has silently become an App setting or standing instruction. A supplier's
private memory may be unobservable. Can they end the inquiry without
having to save a product or adopt a method? Exercise INT-01 and INT-03.

### EXP-06 · What can a classifier help someone notice?

Start without an agent as in EXP-05. Let the photographer group pairs by
example, reverse one pair and try an unfamiliar pair without stating a
rule. Can they change their mind about one pair without changing the
distinction for all the others? Identify what further assistance, if any,
they need to extend the search.

Give a practitioner examples of work set aside while a team waited for
information. A new method now lets the team explore layouts using
preliminary dimensions. Can the practitioner develop a classifier that
finds earlier decisions this might change, even where people used
different terms?

Try unseen cases. One team lacked a calculation method. Another had
the method but needed the client's permission. A third gave no reason.
Make a fourth record unreadable. Can they tell a near miss from insufficient
evidence and from a failed read? Try a second classifier. What would
settle a disagreement? Revise the distinction and change one source.
Can someone still tell what the earlier comparison actually examined?
Pass a finding into a skill or an authorized workflow (OQ-03, OQ-07).
Can its user question the result and explore a different grouping
directly from the permitted sources?

Give a fresh practitioner the same material, an ad hoc query and the same
opportunity to use an agent. Sample cases neither route selected. Compare
useful discoveries, missed cases and time spent investigating false leads.
This comparison concerns a fixed collection.

For a separate trial, keep a classifier and correct a case. Check that
these acts alone start no training, monitoring or sharing. On authorized
test material, simulate new arrivals and a recipient with narrower access.
Can the recipient challenge a finding and obtain a correction? Check that
neither the finding nor a shared classifier exposes restricted examples.
Stop the classifier and check that it skips the next arrival. A simulation
can expose a failure. Ongoing use needs evidence under the actual
conditions of use (OQ-07). Exercise INT-01, INT-03 and INT-07.

### EXP-07 · Can a recipient originate another instrument?

Begin with work someone cares about. If they invite an agent, let it
build an environment they can use directly. Can they change the way
it was made and try the change while the first job is still in hand?
Compare the two ways on the same material. Let them choose what, if
anything, to offer another practitioner.

If someone takes up the offer, try it without the first conversation.
Leave the recipient's purpose, tools and grounds for judging the result to
them. Keep the examples in this document out of the invitation. Can they
pursue something the original environment made hard to express? Find out
where they could choose to leave it behind and where they were forced to.
Ask what they drew on from elsewhere and what the offer contributed.

If the recipient develops a way to teach or challenge what they made,
invite a third person to try it on unfamiliar material. Can that person
recognize a limit, invent a different exercise or change how the instrument
is developed? Look for a consequence in their own work. Where a discovery
returns to the first practitioner, try it against the original purpose too.
An unexpected benefit can deserve pursuit even when the original attempt
failed. Examine each on its own terms.

Try the following cases separately from that open inquiry. In each,
compare with ordinary tools and the same opportunity to use an agent.

- Try a case where preserving a difference matters to the recipient and
  resolving it matters to the first practitioner. Can each still do their
  work without silently changing the other's?
- Where the aim is to preserve an interaction in a product, have the
  author demonstrate it. In a fresh workspace without the original
  conversation or agent, can someone recognize the arrangement and
  perform the same action on new material? Check what changes, what
  stays fixed and what still depends on a particular program or service
  (OQ-01). A matching picture can hide a control that no longer works.
- Give the recipient and then a learner narrower access. Use synthetic
  material with a part withheld from each. Inspect what each receives
  and can reach through both the environment and a derived exercise.
  Check that neither reveals the withheld material nor acts with the
  sender's access.
- Keep a method's text fixed and change an operation it calls. Include
  a replacement that gives the same answers but ignores later edits to
  the method. Let the recipient devise a change that should make a
  difference. Can they tell what they can still develop? Withdraw access
  to the original operation. What can they establish about earlier use?
- Try an alternative to a tool the App supplies for developing instruments.
  Decline a proposed change after editing the work. Separately, try a
  faulty alternative in a copy and abandon it. Resume the job with the
  original tool. Check the intervening edits, the original method and
  the unchanged supplied Library (REQ-04, REQ-06). Identify who could
  repair the alternative.

Exercise INT-01, INT-02, INT-03, INT-04 and INT-05 under the conditions
in §5.

### Would the App change what someone can undertake?

Ask three questions separately. What did the person or group find
worthwhile? What did a particular arrangement of the work contribute?
What did the App make easier or possible? Consider who gained freedom to
act, who took on additional work and what each can now do or reconsider.
The benefit may be tacit, shared or entirely outside the software.

Compare with familiar tools, the same information and authority, and the
same opportunity to use a capable agent or write software. Revisit a
moment from the inquiry through the other route. Compare interruptions,
the effort of reconstructing context and the person's ability to express,
challenge or develop the idea. Once someone has seen a possibility,
repeating the exercise cannot tell us whether they would have discovered
it by the other route. Give a fresh participant a comparable opportunity
and leave room for a different discovery.

Where the claim concerns a change to the work, inspect the effects in the
program that owns it. Where it concerns an agent's choice, check what the
record supports. If the ordinary route serves as well, keep it and
reconsider what the App needs to supply.

## 7. Open decisions

The choices below concern what people can rely on. The App owner decides
what App will offer, with the owners of affected operations where needed.

| Ref | What would settle it | Decision and timing |
| --- | --- | --- |
| OQ-01 | What must accompany a result so another person can use it and recognize its limits? In EXP-01, reopen the files in the originating program, change the method and check for lost formulas, qualifications and history. | App owner with the receiving practitioner before promising a repeatable handoff or format support. |
| OQ-02 | Which live operations and incoming requests can the App offer responsibly? In EXP-02 test source, destination, revocation, late acceptance, competing edits and recovery against the guarantees each route actually provides. | App and the affected application owners before enabling the corresponding interaction. |
| OQ-03 | Where can a new instrument run and what can it reach? In EXP-03 examine its dependencies, all access paths and what happens when the original environment is gone. | App owner for execution in the App, with the owner of any connected program for operations there, before permitting execution against live work. |
| OQ-04 | Which forms of expression and rules of composition have lasting value across undertakings? Try a relationship in a second setting where a previously adequate simplification fails. Examine what each person must be able to reopen. | App owner with participating practitioners before fixing a catalog of primitives or selecting a shared implementation. |
| OQ-05 | Which forms of direct work should the App provide itself? In EXP-05 examine what people can pursue alone, where a familiar instrument suffices and what changes if they invite an agent. INT-01 applies to every direct instrument chosen. | App owner with participants before committing to a new editing surface. |
| OQ-06 | What, if anything, should the App add to project files, Library queries and conversations? In EXP-04 compare how people follow a finding across scopes, assignments and returns. For a relationship spanning projects, establish who maintains it and where its history belongs. | App owner with the participating projects before committing to dedicated navigation, storage or controls for project work. |
| OQ-07 | What would warrant ongoing classification or sharing findings? Extend EXP-06 to new material over time. Examine missed cases, the burden on recipients and who can authorize, contest, correct and stop the work. Execution remains subject to OQ-03. | App, source owners and recipients decide what belongs in each product and whether a separate project is needed before offering either capability. |
| OQ-08 | Which means of developing instruments should people be able to change from within the App? In EXP-07 identify what people needed to remake, what had to stay dependable and who would look after it. Preserve direct entry (INT-01) and the supplied Library (REQ-04, REQ-06). Execution remains subject to OQ-03. | App owner with participating practitioners before extending the editable surface beyond REQ-08. Include affected application owners before replacing a shared interaction (§5). |
| OQ-09 | What can safely move from an existing App profile? For each offered harness compare project, original provider session, settings, access, attachments and conversation history through a real continuation, including a skipped version. Use isolated profiles. Test an older thread, partial import, a provider switch and a return to the earlier client. Check for overlapping writers before continuation and simulate a concurrent attempt. Distinguish a new session with copied context from continuing the old one. | App owner before offering migration, claiming replacement or retiring the earlier route. Keep REQ-02 in force until demonstrated or explicitly amended. |
| OQ-10 | Which parts of the frontend justify ongoing maintenance? Compare a recurring task in stock T3 with ordinary files and skills against the same task in Chirality. Include a colleague's next use and the cost of an upstream change. | App owner with practitioners before committing to separate distribution or taking responsibility for additional upstream components. |
| OQ-11 | Which methods should App present as Skills, and how should a person obtain a complete compatible package? Compare an App adaptation with the original, including conflicting names, linked resources, roles and a changed release. | App owner before distributing skill packages. Library's owner decides separately on any shared rename, conversion or change to its resolver and catalogue. |
| OQ-12 | What can App support on the existing desktop as suppliers change? Check installation, recovery, security maintenance and continuation with the particular supplier versions people depend on. | App owner before recommending updates, offering continued support or discontinuing a route. Keep any unresolved continuity loss under OQ-09. |
