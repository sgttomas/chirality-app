import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { ComposerPrimaryActions } from "~/components/chat/ComposerPrimaryActions";
import { ProjectMonogram } from "~/components/ProjectMonogram";
import { Button, type ButtonVariant } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";
import "~/index.css";
import { PROJECT_ICON_COLORS } from "~/projectIconColors";
import "./look.css";
import { render } from "../../test/render";
import { faintWords } from "./contrast";

// Every kind of button T3 has. One it adds has to be named here.
const VARIANTS = Object.keys({
  default: true,
  destructive: true,
  "destructive-outline": true,
  ghost: true,
  "ghost-destructive": true,
  "ghost-muted": true,
  "ghost-warning": true,
  glass: true,
  link: true,
  "media-action": true,
  "media-close": true,
  "media-navigation": true,
  outline: true,
  overlay: true,
  secondary: true,
  "warning-outline": true,
} satisfies Record<ButtonVariant, true>) as ButtonVariant[];
// These stand on a picture and hold an icon.
const ON_MEDIA = new Set<ButtonVariant>(["media-action", "media-close", "media-navigation"]);

const actions = {
  compact: true,
  canOperateThread: true,
  isRunning: false,
  canInterrupt: false,
  canResume: false,
  isSendBusy: false,
  sendDisabledReason: null,
  isEnvironmentUnavailable: false,
  isPreparingWorktree: false,
  hasSendableContent: false,
  onPreviousPendingQuestion: vi.fn(),
  onInterrupt: vi.fn(),
  onResume: vi.fn(),
  onSubmitMessage: vi.fn(),
  pendingAction: {
    questionIndex: 0,
    isLastQuestion: true,
    canAdvance: false,
    isResponding: false,
    isComplete: false,
  },
} satisfies ComponentProps<typeof ComposerPrimaryActions>;

afterEach(() => document.documentElement.classList.remove("dark"));

it.each(["light", "dark"] as const)("reads on and off, in %s", async (appearance) => {
  document.documentElement.classList.toggle("dark", appearance === "dark");
  await using screen = await render(
    <div className="bg-background">
      {VARIANTS.filter((variant) => !ON_MEDIA.has(variant)).map((variant) => (
        <p key={variant}>
          <Button variant={variant}>{`${variant} on`}</Button>
          <Button variant={variant} disabled>
            {`${variant} off`}
          </Button>
        </p>
      ))}
      <Input placeholder="empty" />
      <Input placeholder="empty and off" disabled />
      <Input defaultValue="written and off" disabled />
      <Textarea placeholder="empty, on lines" />
      <ComposerPrimaryActions {...actions} />
      <div className="opacity-50">
        <b className="text-foreground">Still to come</b> in a moment
      </div>
      <div className="[&_h3]:opacity-64 [&_p]:opacity-64">
        <h3>A setting that is off</h3>
        <p className="text-muted-foreground">What it would do</p>
      </div>
      {PROJECT_ICON_COLORS.map(({ value }) => (
        <ProjectMonogram key={value} text="WE" color={value} />
      ))}
      <p className="opacity-0">Not shown</p>
    </div>,
  );
  const submit = screen.getByRole("button", { name: "Submit" });
  await expect.element(submit).toBeDisabled();
  const { words, faint } = faintWords(4.5, screen.container);
  expect(faint).toEqual([]);
  expect(words).toBe(2 * (VARIANTS.length - ON_MEDIA.size) + PROJECT_ICON_COLORS.length + 9);

  // What is off is still seen to be off.
  const drawn = (state: string) => {
    const { color, backgroundColor } = getComputedStyle(
      screen.getByRole("button", { name: `outline ${state}` }).element(),
    );
    return { color, backgroundColor };
  };
  expect(drawn("off")).not.toEqual(drawn("on"));
});

it("sees through a group that is faded as a whole", async () => {
  const ink = "#000000";
  await using screen = await render(
    <div style={{ background: "#ffffff" }}>
      <div style={{ opacity: 0.5, background: ink }}>
        <span style={{ color: "#ffffff" }}>White on half of black</span>
      </div>
      <div style={{ color: ink }}>Black on white</div>
    </div>,
  );
  // Half of black over white is a middle grey, and the white words stay white.
  expect(faintWords(21.1, screen.container).faint).toEqual([
    expect.stringMatching(/^White on half of black: 3\.9\d$/),
    "Black on white: 21.00",
  ]);
});
