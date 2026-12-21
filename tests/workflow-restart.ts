// Append only to the pinned server's disposable Workflows.test.ts harness.
// The receiver and changing source are test-local. There is no live operator.
it.effect("Chirality distinguishes an earlier step, a fresh reading and an admitted effect", () =>
  Effect.gen(function* () {
    const { boot } = yield* harness();
    let input = 32;
    const reads: number[] = [];
    const accepted: string[] = [];
    const read = Effect.sync(() => {
      reads.push(input);
      return input;
    });
    const test = workflow(
      "hours-comparison",
      { version: 1, payload: Schema.Struct({}), returns: Schema.String },
      Effect.fn(function* () {
        const before = yield* step("forecast", { returns: Schema.Number, ...once }, read);
        const question = yield* ask("check", { title: "Read again?", choices: ["Read", "Leave"] });
        if (Option.isNone(question) || question.value.choice !== "Read") return "left";
        const current = yield* step("refresh", { returns: Schema.Number, ...once }, read);
        return yield* step(
          "record",
          { returns: Schema.String, ...once },
          Effect.sync(() => {
            const result = before + " / " + current;
            accepted.push(result);
            return result;
          }),
        );
      }),
    );
    const key = { idempotencyKey: "forecast-1" };
    const runId = yield* boot(
      Effect.gen(function* () {
        const service = yield* Workflows.Workflows;
        const run = yield* service.start("hours-comparison", {}, key);
        yield* service.waitFor(run.runId, (r) => r.status === "waiting" && r.detail === "check");
        assert.deepStrictEqual(reads, [32]);
        assert.deepStrictEqual(accepted, []);
        return run.runId;
      }),
      [test],
    );
    input = 48;
    yield* boot(
      Effect.gen(function* () {
        const service = yield* Workflows.Workflows;
        assert.deepStrictEqual(
          (yield* service.questions).map((q) => [q.runId, q.name]),
          [[runId, "check"]],
        );
        yield* service.answer(runId, "check", { choice: "Read" });
        yield* service.answer(runId, "check", { choice: "Read" });
        const done = yield* service.waitFor(runId, status("completed"));
        assert.equal(done.result, "32 / 48");
        assert.equal((yield* service.start("hours-comparison", {}, key)).runId, runId);
        assert.deepStrictEqual(yield* service.questions, []);
        assert.deepStrictEqual(reads, [32, 48]);
        assert.deepStrictEqual(accepted, ["32 / 48"]);
      }),
      [test],
    );
  }).pipe(Effect.provide(NodeServices.layer), Effect.scoped),
);
