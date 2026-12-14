# First encounters and comparisons

For the person arranging a session. Start by deciding which question is
open. A first encounter and a repeat of a known task can both be useful.
They call for different material.

## When the person chooses what to pursue

Give them the [invitation](open/Invitation.md) on its own. Say who is
offering the time, where they can work privately and what is available.
Leave the examples, the rest of this guide and any desired outcome out.
Let the person use their own tools or bring other people. They can pass,
leave, change the question or finish elsewhere.

Treat watching, taking notes, keeping a copy and onward use as separate
choices. Establish purpose, audience, location, duration and disposal
before collecting anything. Stop when asked. Follow the agreement for
material already kept. Keep private material outside this repository.
No one owes a demonstration, explanation, deliverable or rating.

If someone elects to try the study, offer an empty session. Explain the
actual limits first. Closing the study clears its local work. The browser
Agent is scripted. A conversation with another service has its own storage
and sharing rules. Leave the person free to decline any tool.

Before interpreting a first encounter, give just the invitation to a
fresh reader. Ask what they think they have to do or permit and what they
can decline. If they find an expected answer, prescribed medium, required
agent, observation or reporting duty, correct the invitation and check it
with another fresh reader.

## When the question is already chosen

A controlled question about a synthetic outage is available separately.
It can show whether someone can act on the project records. It cannot
tell us whether they would have chosen this question for themselves.

From a clean checkout, prepare two new folders in a private temporary
directory. Give each person just one unused folder. Keep the examiner's
source, other versions, the worked workbook and the founding conversation
out of both folders.

The public repository includes the worked answer. Keep the exercise
separate from the checkout, including any context available to an agent.
If a person or their tools consult the worked answer, treat the remaining
activity as replay. A clean file comparison cannot establish what they saw.

```sh
place="$(mktemp -d)"
python3 tools/outage_packet.py --record "Standing" "$place/First"
python3 tools/outage_packet.py --record "Standing" "$place/Second"
python3 tools/outage_packet.py --record "Standing" "$place/First" --compare "$place/Second"
python3 tools/test_outage_packet.py
```

The [source records](../examples/maintenance-access/case.json) are the
reference. Each folder contains the question, drawing D-18, the equipment
and layout tables, the register, and one set of dated operating records.
For a different comparison use **One outage** or **Missing** on both
sides. Only the operating records should differ across versions.

Compare the unused files **before** anyone works on them. The command
checks both against the same reference and rejects linked copies, changed
evidence and extras. Never point it at someone's working directory.

### Check the actual opportunity

For a comparison, check each row on both sides with whoever can establish
it. Leave an unknown condition open. Equal filenames do not establish
equal access.

| Condition | What to establish before starting | If it differs |
| --- | --- | --- |
| Evidence | Both people can open the same six records. Neither has seen a proposed diagnosis. | Restore the files. After a clue or prior use, use a fresh person for discovery or call it a replay. |
| Time and help | Comparable time, prior briefing and access to collaborators. | Match the opportunity or describe the difference in burden. |
| Authority | Separate writable copies and the same permitted actions. Originals stay outside the exercise. | Compare only the actions both could take. |
| Familiar tools | Both can use the relevant ordinary programs, including a working spreadsheet where needed. | A static drawing cannot establish recalculation. Leave the live step open. |
| Software and agent | Both have the same practical opportunity to write and run software and to use a capable agent if desired. | A scripted response cannot stand in for a live option. Restore access or narrow the comparison. |
| Observation | Separate agreement for each observation and each later use. | Leave the unobserved question unanswered. Do not ask for a report in its place. |

### Rehearse the limits

Use synthetic copies. Try removing an input on one side, adding a
conclusion, then restoring the files. The file comparison must reject
both changes and accept the restoration. Separately take away the means to
run software on one side. The files still match, but a comparison of what
the two people could develop is no longer supported.

| Rehearsal | What can be observed | What is still open |
| --- | --- | --- |
| Direct | Type a passage, change it and leave without saving. The study holds the edit in memory. | Whether anyone wanted to preserve it, and the effort of reconstructing it elsewhere. |
| Interrupted | Use a recorded turn with a disposable file or a separately authorized live turn. Stop after an edit and compare the file with the returned history. The scripted browser alone cannot do this. | The program that owns the file can establish its current contents. A missing event leaves someone to check. |
| Handoff | Allow a copy, change recipient and revisit the earlier record. Compare the scripted receiving request with what the person chose. | The person does the copying and keeps any required records. A live recipient's use and later retention require separate evidence. |

Where the person agrees, revisit one moment through the other route.
Identify the act, what it changed, who benefited and who took on extra
work. Distinguish a choice to leave from being unable to continue.
Consider separately the value of the result, the way the work was
arranged and what the App contributed. An equally useful ordinary route
is a reason to keep using it. Repeating a possibility someone has seen
cannot establish independent discovery.
