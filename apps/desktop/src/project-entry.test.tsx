import { act, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import page from "../index.html?raw";

it("opens the project selected by the scene even when another project comes first", async () => {
  const html = new DOMParser().parseFromString(page, "text/html");
  document.body.replaceChildren(...html.body.children);
  history.replaceState(null, "", "/?scene=empty&theme=dark");

  await act(async () => {
    await import("./main");
    await vi.dynamicImportSettled();
  });

  const projects = within(await screen.findByRole("navigation", { name: "Projects" }));
  expect(document.querySelector(".chirality")).toHaveAttribute("data-theme", "dark");
  expect(projects.getByRole("button", { name: "New thread in harbour-bridge" })).toBeInTheDocument();
  const conversation = within(screen.getByRole("main"));
  expect(conversation.getByRole("heading", { name: "clinic-fitout" })).toBeVisible();
});
