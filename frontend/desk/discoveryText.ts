import type { Translate } from "./deskLanguage";
type Problem = [string, string, [string, string][]];

// The titles and suggestions are App copy. Identifiers refer only to the verified collection.
export function discoveryText(gt: Translate) {
  const starts = [
    [
      "develop-my-thinking",
      gt`Develop my thinking`,
      gt`Explore a question by changing one premise at a time.`,
    ],
    [
      "develop-a-method",
      gt`Develop a method`,
      gt`Try a way of doing something and improve it as you work.`,
    ],
    [
      "engineer-the-environment",
      gt`Engineer the environment`,
      gt`Shape how people, agents and tools work together.`,
    ],
  ] as const;

  const subjects: [string, string, string][] = [
    [
      gt`Explore and make`,
      "develop-my-thinking",
      gt`Try a premise in a sketch, calculation or model.`,
    ],
    ["", "develop-a-method", gt`Invent or improve a way to do something. Put it to the test.`],
    ["", "develop-an-instrument", gt`Build or change a tool, calculation, spreadsheet or view.`],
    [
      "",
      "engineer-the-environment",
      gt`Decide what people, tools and agents should be able to do.`,
    ],
    ["", "create-skill", gt`Capture a reusable method for an agent.`],
    ["", "create-workflow", gt`Design a sequence of steps, handoffs and waits in T3 Code.`],
    [
      gt`Examine a result`,
      "discover-what-you-decided-for-me",
      gt`Find a consequential choice hidden in a result or default.`,
    ],
    ["", "question-the-comparison", gt`Check whether two figures answer the same question.`],
    [
      "",
      "exercise-the-system",
      gt`Try a real path through the system, including where it can fail.`,
    ],
    ["", "engineer-away-the-uncertainty", gt`Find a design that depends less on an unknown.`],
    ["", "reflect-on-work", gt`Reconsider a purpose or practice in light of what happened.`],
    [gt`Plan a project`, "define-work", gt`Clarify the contribution needed and who will use it.`],
    ["", "prepare-sources-and-dbm", gt`Bring project evidence into a design basis memorandum.`],
    ["", "project-decomp", gt`Divide project scope into work packages and deliverables.`],
    ["", "software-prd", gt`Develop a product requirements document.`],
    ["", "reverse-engineer-software", gt`Study an existing application to inform its successor.`],
    ["", "software-decomp", gt`Allocate software requirements to modules and interfaces.`],
    ["", "project-setup", gt`Give accepted work a place, scope and declared dependencies.`],
    [
      "",
      "software-activation",
      gt`Prepare and challenge the development environment and its checks.`,
    ],
    [
      gt`Coordinate work`,
      "scope-of-work",
      gt`Describe the outcome, conditions and evidence for a deliverable.`,
    ],
    ["", "dependency-extract", gt`State what a deliverable needs from others.`],
    [
      "",
      "construct-local-work-graph",
      gt`Find a route to a result through the relevant dependencies.`,
    ],
    ["", "scope-change", gt`Review and apply an authorized change to accepted scope.`],
    ["", "audit-scope-closure", gt`Independently trace an amendment into affected uses.`],
    ["", "bounded-reconciliation", gt`Trace a particular change to its commitments and callers.`],
    ["", "reconciliation", gt`Compare the undertaking with its commitments in both directions.`],
    ["", "compare-library-derivations", gt`Compare local adaptations with the Library originals.`],
    [
      gt`Build from data`,
      "domain-knowledge-intake",
      gt`Collect applicable methods, criteria and parameters.`,
    ],
    ["", "analysis-binding", gt`Tie a calculation to its method, inputs and implementation.`],
    ["", "data-app-spec", gt`Specify an interactive application from the intended use.`],
    [
      "",
      "data-app-build",
      gt`Build and check a data application against an accepted specification.`,
    ],
  ];
  const situations: Problem[] = [
    [
      gt`Two estimates agree, but count different work.`,
      "estimate price staffing totals double counting",
      [
        [
          "question-the-comparison",
          gt`Trace the hours included in each estimate before using the totals.`,
        ],
        ["analysis-binding", gt`Trace the calculation to its inputs and assumptions.`],
        ["define-work", gt`Check which contributions each estimate should cover.`],
        [
          "discover-what-you-decided-for-me",
          gt`Try another defensible way to count the same hours. Which choice was implicit?`,
        ],
      ],
    ],
    [
      gt`I keep correcting the same decision.`,
      "correction mistake repeat rules instruction prompt",
      [
        [
          "engineer-the-environment",
          gt`Change what the next agent can find before it makes the decision.`,
        ],
        ["develop-a-method", gt`Try a different way to make the decision on the next case.`],
        ["create-skill", gt`Capture a judgment you want someone to exercise on other jobs.`],
        [
          "reflect-on-work",
          gt`Reconsider whether the original instruction still serves its purpose.`,
        ],
      ],
    ],
    [
      gt`The checks passed. The result still looks wrong.`,
      "test validation stale report discrepancy",
      [
        [
          "exercise-the-system",
          gt`Follow one changed input all the way to the result the recipient sees.`,
        ],
        [
          "bounded-reconciliation",
          gt`Trace a particular change into the caller or document that still disagrees.`,
        ],
        ["reconciliation", gt`Check that the result still serves the intended use.`],
        ["software-activation", gt`Check whether the development tools ever exercised that path.`],
      ],
    ],
    [
      gt`My answer depends on a fact we can’t establish.`,
      "uncertain assumption unknown",
      [
        ["domain-knowledge-intake", gt`Find the source or limits of a proposed assumption.`],
        ["reflect-on-work", gt`Would changing the question remove the need for the assumption?`],
        [
          "engineer-away-the-uncertainty",
          gt`Can a different design serve under either assumption?`,
        ],
        [
          "develop-my-thinking",
          gt`Vary the unknown and see where the preferred alternative changes.`,
        ],
      ],
    ],
    [
      gt`I have one good spreadsheet. A colleague needs it next month.`,
      "excel worksheet workbook calculation reusable handover",
      [
        [
          "develop-an-instrument",
          gt`Make the inputs and limits clear enough for your colleague to try a new case.`,
        ],
        ["analysis-binding", gt`Show how the workbook turns inputs into the result.`],
        ["create-skill", gt`Keep the judgments that a colleague needs to make.`],
        [
          "create-workflow",
          gt`Coordinate recurring contributions if the calculation depends on a handoff or a wait.`,
        ],
      ],
    ],
    [
      gt`A change in scope might have affected other teams.`,
      "scope amendment downstream impact",
      [
        ["scope-change", gt`Describe and decide the amendment before applying it.`],
        ["dependency-extract", gt`Identify who needs what from the affected work.`],
        [
          "audit-scope-closure",
          gt`Ask an independent reviewer to check where an accepted change took effect.`,
        ],
      ],
    ],
    [
      gt`Two workbooks give different answers after a restart.`,
      "excel replay refreshed data runs",
      [
        [
          "exercise-the-system",
          gt`Compare an earlier reading with a fresh calculation and check what resumed.`,
        ],
        [
          "question-the-comparison",
          gt`Identify which revision and which counting rule each result used.`,
        ],
        ["analysis-binding", gt`Check which input set each workbook actually used.`],
        ["bounded-reconciliation", gt`Follow the changed value through the affected reports.`],
        ["create-workflow", gt`Specify which steps to replay and which inputs to read again.`],
      ],
    ],
    [
      gt`I want to know what the agent assumed on my behalf.`,
      "default assumptions decision explanation",
      [
        [
          "discover-what-you-decided-for-me",
          gt`Show two plausible answers to the same request and the choice between them.`,
        ],
        ["define-work", gt`Check where the request left room for a decision.`],
        ["reflect-on-work", gt`Use that difference to reconsider the original question.`],
      ],
    ],
    [
      gt`I need an agent to pick up a job after a pause.`,
      "automation approval workflow handoff repeat",
      [
        ["create-workflow", gt`Design the handoff, including what the next step can rely on.`],
        ["project-setup", gt`Make the scope and dependencies available when work resumes.`],
        ["create-skill", gt`Preserve how to make a judgment if a written method is enough.`],
      ],
    ],
  ];
  const sheet = gt`Make it in a spreadsheet`;
  const paths: Problem[] = [
    [
      gt`Start a software project`,
      gt`From an idea to a development environment you can exercise.`,
      [
        [
          "software-prd",
          gt`What should the product let someone do? Identify the revision the owner accepts.`,
        ],
        ["software-decomp", gt`Which parts, interfaces and checks does that revision require?`],
        ["project-setup", gt`Where will each team find its scope, dependencies and evidence?`],
        [
          "software-activation",
          gt`Can a contributor make a change and see the checks catch a real mistake?`,
        ],
        [
          "exercise-the-system",
          gt`Can an intended user get the promised result, even after an interruption?`,
        ],
      ],
    ],
    [
      gt`Start an engineering project`,
      gt`From source material to work that can be assigned.`,
      [
        ["prepare-sources-and-dbm", gt`Which sources and decisions establish the design basis?`],
        ["project-decomp", gt`What can be divided into independently useful contributions?`],
        ["project-setup", gt`Where will the accepted deliverables and their conditions live?`],
        ["scope-of-work", gt`What will count as an adequate result for one deliverable?`],
        ["dependency-extract", gt`Whose input does that result depend on?`],
      ],
    ],
    [
      sheet,
      gt`Start with a blank sheet or change a workbook you already use.`,
      [
        [
          "develop-an-instrument",
          gt`Build the first working formula and check it against an example.`,
        ],
        ["develop-a-method", gt`Try changing how you count the hours. What should stay the same?`],
        ["analysis-binding", gt`Which inputs and assumptions does the formula rely on?`],
        ["question-the-comparison", gt`Which comparison will answer the client’s question?`],
        ["develop-my-thinking", gt`What happens to the comparison when the hourly rate changes?`],

        [
          "engineer-the-environment",
          gt`Who can revise the rule, examine the change and issue the result?`,
        ],
        [
          "create-workflow",
          gt`If the work needs to resume later, which readings should carry over?`,
        ],
        [
          "exercise-the-system",
          gt`Can a colleague distinguish a changed rule from refreshed inputs?`,
        ],
      ],
    ],
    [
      gt`Build a data application`,
      gt`From a calculation to a working application.`,
      [
        ["domain-knowledge-intake", gt`What evidence and domain limits apply to the calculation?`],
        ["analysis-binding", gt`Which implementation and inputs actually realize the method?`],
        ["data-app-spec", gt`What controls, outputs and checks should the user have?`],
        ["data-app-build", gt`Does the application match the accepted specification?`],
      ],
    ],
  ];

  return { starts, subjects, situations, paths, sheet };
}
