import { act, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import page from "../index.html?raw";

it("opens the scripted first-use view through the desktop entry", async ({ task }) => {
  const html = new DOMParser().parseFromString(page, "text/html");
  const entry = html.querySelector('script[type="module"]')?.getAttribute("src");
  expect(entry).toBe("/src/main.tsx");
  document.body.replaceChildren(...html.body.children);
  history.replaceState(null, "", "/?scene=firstUse");

  await act(async () => {
    await import("./main");
    await vi.dynamicImportSettled();
  });

  const control = await screen.findByRole("button", { name: "Sign in" });
  expect(control).toBeVisible();
  expect(control).toBeEnabled();
  Object.assign(task.meta, { observation: { entry, scene: "firstUse", control: control.textContent } });
});
