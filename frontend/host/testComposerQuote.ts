import type { TiptapEditorHTMLElement } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import { expect, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { isMacPlatform } from "~/lib/utils";

export async function backspaceFinalQuote() {
  const composer = page.getByTestId("composer-editor");
  const element = composer.element() as TiptapEditorHTMLElement;
  const { editor } = element;
  if (!editor) throw new Error("Composer did not mount");
  element.focus();
  await expect.element(composer).toHaveFocus();

  const toEnd = isMacPlatform(navigator.platform)
    ? "{Meta>}{ArrowDown}{/Meta}"
    : "{Control>}{End}{/Control}";
  // ProseMirror can restore its old selection just after focus. Only repeat
  // navigation, and press Backspace once the editor is past the final chip.
  await vi.waitFor(async () => {
    await userEvent.keyboard(toEnd);
    const { selection, doc } = editor.state;
    expect(selection.eq(Selection.atEnd(doc))).toBe(true);
    expect(selection.$from.nodeBefore?.attrs.kind).toBe("review-comment");
  });
  await userEvent.keyboard("{Backspace}");
}
