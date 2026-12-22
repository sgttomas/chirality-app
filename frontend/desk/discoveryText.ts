import type { Translate } from "./deskLanguage";
type ProjectPath = [string, string, [string, string][]];
type Subject = [group: string, name: string, caption: string, keywords?: string];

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

  const subjects: Subject[] = [
    [
      gt`Explore and make`,
      "develop-my-thinking",
      gt`Try a premise in a sketch, calculation or model.`,
    ],
    ["", "develop-a-method", gt`Invent or improve a way to do something. Put it to the test.`],
    [
      "",
      "develop-an-instrument",
      gt`Build or change a tool, calculation, spreadsheet or view.`,
      gt`worksheet, formulas, reuse, handover, handoff, recalculate`,
    ],
    [
      "",
      "engineer-the-environment",
      gt`Decide what people, tools and agents should be able to do.`,
      gt`repeated corrections, instructions, prompts`,
    ],
    ["", "create-skill", gt`Capture a reusable method for an agent.`],
    [
      "",
      "create-workflow",
      gt`Design a sequence of steps, handoffs and waits in T3 Code.`,
      gt`automation, approval, handover, pause, resume, replay, restart after interruption`,
    ],
    [
      gt`Examine a result`,
      "discover-what-you-decided-for-me",
      gt`Find a consequential choice hidden in a result or default.`,
    ],
    [
      "",
      "question-the-comparison",
      gt`Check whether two estimates or figures answer the same question.`,
      gt`prices, staffing, double counting, compare totals, match figures, costs`,
    ],
    [
      "",
      "exercise-the-system",
      gt`Try a real path through the system, including where it can fail.`,
      gt`stale reports, inputs, validation, discrepancy, restart, refreshed data, outdated, old numbers`,
    ],
    [
      "",
      "conduct-independent-review",
      gt`Independently examine someone else’s work against its governing requirements.`,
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
    [
      "",
      "analysis-binding",
      gt`Tie a calculation to its method, inputs and implementation.`,
      gt`Excel workbook, formulas, estimates, assumptions, check, trace`,
    ],
    ["", "data-app-spec", gt`Specify an interactive application from the intended use.`],
    [
      "",
      "data-app-build",
      gt`Build and check a data application against an accepted specification.`,
    ],
  ];
  const paths: ProjectPath[] = [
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
      gt`Make it in a spreadsheet`,
      gt`Start with a blank sheet or change a workbook you already use.`,
      [
        [
          "develop-an-instrument",
          gt`Build the first working formula and check it against an example.`,
        ],
        ["develop-a-method", gt`Try changing a rule in the calculation. What should stay the same?`],
        ["analysis-binding", gt`Which inputs and assumptions does the formula rely on?`],
        ["question-the-comparison", gt`Which comparison will answer the client’s question?`],
        ["develop-my-thinking", gt`Vary one premise and see where the preferred choice changes.`],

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

  return { starts, subjects, paths };
}
