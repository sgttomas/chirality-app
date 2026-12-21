// Run with T3's actual selection service and the assembled web directory.
// Settings live in the fixture. The window records reload requests.
it.effect(
  "Chirality can be declined, chosen and restored without changing installed settings",
  () =>
    Effect.gen(function* () {
      const directory = process.env.CHIRALITY_ASSETS!;
      const reloads = yield* Ref.make(0);
      const settings = DesktopAppSettings.layerTest();
      const layer = DesktopCustomFrontend.layer.pipe(
        Layer.provideMerge(settings),
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(ElectronDialog.ElectronDialog, {
              pickFolder: () => unused,
              pickFiles: () => unused,
              showMessageBox: () => unused,
              showMessageBoxSync: () => unused,
              showErrorBox: () => unused,
            }),
            Layer.succeed(DesktopWindow.DesktopWindow, {
              runMainContentsCommand: () => Ref.update(reloads, (n) => n + 1),
            } as unknown as DesktopWindow.DesktopWindow["Service"]),
          ),
        ),
      );
      const fs = yield* FileSystem.FileSystem;
      const actual = yield* fs.realPath(directory);
      yield* Effect.gen(function* () {
        const frontend = yield* DesktopCustomFrontend.DesktopCustomFrontend;
        const prefs = yield* DesktopAppSettings.DesktopAppSettings;
        assert.isUndefined(frontend.current());
        assert.isNull((yield* prefs.get).customFrontend);
        yield* frontend.choose({ directory }, () => Effect.succeed(false));
        assert.isNull((yield* prefs.get).customFrontend);
        assert.equal(yield* Ref.get(reloads), 0);
        assert.isUndefined(
          yield* frontend.choose({ directory }, (candidate) =>
            Effect.succeed("directory" in candidate && candidate.directory === actual),
          ),
        );
        assert.deepStrictEqual(frontend.current(), { assetDirectory: actual });
        assert.deepStrictEqual((yield* prefs.get).customFrontend, { directory: actual });
        assert.equal(yield* Ref.get(reloads), 1);
        yield* frontend.restore;
        assert.isUndefined(frontend.current());
        assert.isNull((yield* prefs.get).customFrontend);
        assert.equal(yield* Ref.get(reloads), 2);
      }).pipe(Effect.provide(layer));
    }).pipe(Effect.provide(NodeServices.layer), Effect.scoped),
);
