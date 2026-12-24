import type { Translate } from "./deskLanguage";
type ProjectPath = [string, string, [string, string][]];
type Subject = [
  group: string,
  name: string,
  caption: string,
  keywords?: string | undefined,
  everyday?: string | undefined,
];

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
      undefined,
      gt`what if, sensitivity, tradeoffs, trade-offs, alternatives, options, test assumptions, scenarios, decision drivers, pros and cons, brainstorm, back of the envelope`,
    ],
    [
      "",
      "develop-a-method",
      gt`Invent or improve a way to do something. Put it to the test.`,
      undefined,
      gt`procedure, repeatable, process, standard practice, SOP, playbook, technique, approach, refine process, streamline, broken workflow, trial and error, best practice`,
    ],
    [
      "",
      "develop-an-instrument",
      gt`Build or change a tool, calculation, spreadsheet or view.`,
      gt`worksheet, formulas, reuse, handover, handoff, recalculate`,
      gt`calculator, sizing sheet, template, engineering tool, utility, lookup table, macro, spreadsheet model`,
    ],
    [
      "",
      "engineer-the-environment",
      gt`Decide what people, tools and agents should be able to do.`,
      gt`repeated corrections, instructions, prompts`,
      gt`guardrails, permissions, sandbox, agent setup, delegation, collaboration, workspace rules, team setup, tool integration`,
    ],
    [
      "",
      "create-skill",
      gt`Capture a reusable method for an agent.`,
      undefined,
      gt`reusable prompt, agent instructions, repeatable, custom skill, teach agent, slash command, playbook, template, codify method, generalize`,
    ],
    [
      "",
      "create-workflow",
      gt`Design a sequence of steps, handoffs and waits in T3 Code.`,
      gt`automation, approval, handover, pause, resume, replay, restart after interruption`,
      gt`automate, pipeline, multi-step, checklist, orchestration, guided steps, scheduled, batch job`,
    ],
    [
      gt`Examine a result`,
      "discover-what-you-decided-for-me",
      gt`Find a consequential choice hidden in a result or default.`,
      undefined,
      gt`hidden assumptions, silent defaults, implicit choices, magic numbers, unstated assumptions, black box, conventions, alternative interpretation, bias, rounding`,
    ],
    [
      "",
      "question-the-comparison",
      gt`Check whether two estimates or figures answer the same question.`,
      gt`prices, staffing, double counting, compare totals, match figures, costs`,
      gt`apples to apples, options, alternatives, vendor, quotes, bids, proposals, benchmark, confounding, fair comparison, unit cost`,
    ],
    [
      "",
      "exercise-the-system",
      gt`Try a real path through the system, including where it can fail.`,
      gt`stale reports, inputs, validation, discrepancy, restart, refreshed data, outdated, old numbers`,
      gt`end to end test, dry run, smoke test, QA, user testing, edge cases, live trial, failure modes, sanity check`,
    ],
    [
      "",
      "conduct-independent-review",
      gt`Independently examine someone else’s work against its governing requirements.`,
      undefined,
      gt`peer review, second opinion, code review, design review, report, mistakes, errors, double check, QA QC, technical review, pull request, sign off, fresh eyes, spot check, calculation review`,
    ],
    [
      "",
      "engineer-away-the-uncertainty",
      gt`Find a design that depends less on an unknown.`,
      undefined,
      gt`robust design, de-risk, risk mitigation, unknowns, missing data, safety margin, contingency, hedge, tolerance, sensitivity, insensitive design, uncertain forecast, fallback`,
    ],
    [
      "",
      "reflect-on-work",
      gt`Reconsider a purpose or practice in light of what happened.`,
      undefined,
      gt`retrospective, postmortem, lessons learned, debrief, step back, rethink, pivot, reassess, evaluate progress, course correct`,
    ],
    [
      gt`Plan a project`,
      "define-work",
      gt`Clarify the contribution needed and who will use it.`,
      undefined,
      gt`task brief, ticket, work order, clarify assignment, scope task, hand off work, acceptance criteria, clear brief, define deliverable`,
    ],
    [
      "",
      "prepare-sources-and-dbm",
      gt`Bring project evidence into a design basis memorandum.`,
      undefined,
      gt`design basis, DBM, basis of design, engineering criteria, project inputs, reference documents, codes and standards, site data, design assumptions, FEED, conceptual design`,
    ],
    [
      "",
      "project-decomp",
      gt`Divide project scope into work packages and deliverables.`,
      undefined,
      gt`WBS, work breakdown, split, break down, plan, project plan, deliverables list, work packages, engineering disciplines, milestones, scope breakdown`,
    ],
    [
      "",
      "software-prd",
      gt`Develop a product requirements document.`,
      undefined,
      gt`PRD, product requirements, feature spec, functional specification, user stories, software requirements, specification, product brief, feature design, requirements doc`,
    ],
    [
      "",
      "reverse-engineer-software",
      gt`Study an existing application to inform its successor.`,
      undefined,
      gt`legacy code, legacy app, rewrite, replace old system, codebase archaeology, undocumented software, extract requirements, migration, existing code, system inventory, successor app`,
    ],
    [
      "",
      "software-decomp",
      gt`Allocate software requirements to modules and interfaces.`,
      undefined,
      gt`software architecture, system design, module breakdown, API contracts, component boundaries, technical design, bounded contexts, split software, service boundaries, interface design`,
    ],
    [
      "",
      "project-setup",
      gt`Give accepted work a place, scope and declared dependencies.`,
      undefined,
      gt`scaffold project, project kickoff, initialize folders, repo structure, folder layout, spin up deliverables, workspace setup, bootstrap project`,
    ],
    [
      "",
      "software-activation",
      gt`Prepare and challenge the development environment and its checks.`,
      undefined,
      gt`dev environment, CI CD, build pipeline, test harness, linter, branch protection, verify tests, broken build, toolchain, developer onboarding, guardrails, pre-commit`,
    ],
    [
      gt`Coordinate work`,
      "scope-of-work",
      gt`Describe the outcome, conditions and evidence for a deliverable.`,
      undefined,
      gt`SOW, statement of work, deliverable spec, acceptance criteria, verification plan, objective, scope document, contract scope, sign-off criteria`,
    ],
    [
      "",
      "dependency-extract",
      gt`State what a deliverable needs from others.`,
      undefined,
      gt`prerequisites, upstream inputs, team dependencies, interface needs, required data, input list, handoff requirements, blockers, deliverable yaml`,
    ],
    [
      "",
      "construct-local-work-graph",
      gt`Find a route to a result through the relevant dependencies.`,
      undefined,
      gt`critical path, execution order, task sequence, dependency graph, roadmap, schedule, unblock, order of operations, work plan`,
    ],
    [
      "",
      "scope-change",
      gt`Review and apply an authorized change to accepted scope.`,
      undefined,
      gt`change request, change order, variation, scope creep, modify scope, add requirement, remove deliverable, formal amendment, impact assessment, re-baseline`,
    ],
    [
      "",
      "audit-scope-closure",
      gt`Independently trace an amendment into affected uses.`,
      undefined,
      gt`closeout audit, change verification, missed impacts, downstream effects, closure check, verify amendment, leftover references, post-change audit, sign-off check`,
    ],
    [
      "",
      "bounded-reconciliation",
      gt`Trace a particular change to its commitments and callers.`,
      undefined,
      gt`sync docs, doc drift, update specs, consistency check, pre-merge check, match code to spec, reconcile change, align contracts, broken assumptions`,
    ],
    [
      "",
      "reconciliation",
      gt`Compare the undertaking with its commitments in both directions.`,
      undefined,
      gt`traceability matrix, gap analysis, full project audit, compliance check, requirements coverage, project health check, commitments vs actuals, end to end audit, missing deliverables`,
    ],
    [
      "",
      "compare-library-derivations",
      gt`Compare local adaptations with the Library originals.`,
      undefined,
      gt`upstream diff, template drift, local customizations, compare upstream, sync template, fork differences, contribute upstream, modified boilerplate`,
    ],
    [
      gt`Build from data`,
      "domain-knowledge-intake",
      gt`Collect applicable methods, criteria and parameters.`,
      undefined,
      gt`SME, subject matter expert, engineering standards, handbooks, equations, parameter tables, physical constants, lookup tables, design codes, validity limits, domain rules, technical reference`,
    ],
    [
      "",
      "analysis-binding",
      gt`Tie a calculation to its method, inputs and implementation.`,
      gt`Excel workbook, formulas, estimates, assumptions, check, trace`,
      gt`double check, numbers, verify calculation, units, known answer test, numerical accuracy, math model, equation audit, computation`,
    ],
    [
      "",
      "data-app-spec",
      gt`Specify an interactive application from the intended use.`,
      undefined,
      gt`data app, dashboard spec, interactive tool, web calculator, UI spec, inputs and outputs, chart design, app specification, analytics tool, engineering app`,
    ],
    [
      "",
      "data-app-build",
      gt`Build and check a data application against an accepted specification.`,
      undefined,
      gt`build dashboard, implement data app, conformance test, acceptance test, interactive web app, spec driven build, engineering calculator app, verify app`,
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

  return { starts, subjects, paths, closestMatches: gt`Closest matches` };
}
