import { describe, expect, it } from "vite-plus/test";
import {
  assemblePassage,
  formatPageRange,
  joinPageSlices,
  recordAppendedReviewCommentBoundary,
  removeReviewCommentFromPrompt,
  stripInvisibleSoftHyphens,
  wordPageText,
} from "./documentPassage";

describe("documentPassage helpers", () => {
  it("drops invisible soft hyphens inside words while keeping drawn line-end hyphens and breaks", () => {
    expect(stripInvisibleSoftHyphens("tem\u00ADperature distri\u00ADbution")).toBe(
      "temperature distribution",
    );
    expect(stripInvisibleSoftHyphens("tem-\nperature pressure-relief")).toBe(
      "tem-\nperature pressure-relief",
    );
    expect(stripInvisibleSoftHyphens("line\u00AD\nbreak")).toBe("line\u00AD\nbreak");
  });

  it("formats 1-based single and multi-page labels", () => {
    expect(formatPageRange(0, 0)).toBe("p. 1");
    expect(formatPageRange(2, 5)).toBe("pp. 3–6");
  });

  it("serializes Word spans with line breaks and tabs matching WordTextLayer", () => {
    expect(
      wordPageText([
        {
          text: "Item",
          left: 0,
          top: 0,
          size: 0.02,
          transform: "",
          dir: "ltr",
          link: undefined,
          title: undefined,
          after: "tab",
        },
        {
          text: "100",
          left: 0,
          top: 0,
          size: 0.02,
          transform: "",
          dir: "ltr",
          link: undefined,
          title: undefined,
          after: "br",
        },
        {
          text: "Next",
          left: 0,
          top: 0,
          size: 0.02,
          transform: "",
          dir: "ltr",
          link: undefined,
          title: undefined,
          after: undefined,
        },
      ]),
    ).toBe("Item\t100\nNext");
  });

  it("joins page slices without doubling boundary newlines", () => {
    expect(joinPageSlices(["First\n", "Second", "Third"])).toBe("First\nSecond\nThird");
    expect(joinPageSlices(["First", "", "\nSecond"])).toBe("First\nSecond");
  });

  it("assembles single, forward, backward and trimmed multi-page passages from mounted and engine pages", async () => {
    const enginePages = new Map([
      [1, "Second page body"],
      [2, "Third page body\n"],
      [3, "Fourth page start and rest"],
    ]);
    const mounted = new Map([
      [0, "Intro tem\u00ADperature"],
      [3, "Fourth page start and rest"],
    ]);
    const readPage = async (page: number) => {
      const value = enginePages.get(page);
      if (value === undefined) throw new Error(`missing page ${page}`);
      return value;
    };

    const forward = await assemblePassage({
      start: { page: 0, offset: 6 },
      end: { page: 3, offset: 17 },
      mountedPages: mounted,
      readPage,
      signal: new AbortController().signal,
    });
    expect(forward).toEqual({
      ok: true,
      startPage: 0,
      endPage: 3,
      rangeLabel: "pp. 1–4",
      text: "temperature\nSecond page body\nThird page body\nFourth page start",
    });

    const backward = await assemblePassage({
      start: { page: 3, offset: 17 },
      end: { page: 0, offset: 6 },
      mountedPages: mounted,
      readPage,
      signal: new AbortController().signal,
    });
    expect(backward).toEqual(forward);

    const trimmedEnd = await assemblePassage({
      start: { page: 0, offset: 0 },
      end: { page: 1, offset: 0 },
      mountedPages: mounted,
      readPage,
      signal: new AbortController().signal,
    });
    expect(trimmedEnd).toEqual({
      ok: true,
      startPage: 0,
      endPage: 0,
      rangeLabel: "p. 1",
      text: "Intro temperature",
    });
  });

  it("refuses empty selections and engine read failures without returning partial text", async () => {
    const empty = await assemblePassage({
      start: { page: 0, offset: 0 },
      end: { page: 0, offset: 3 },
      mountedPages: new Map([[0, "   \n"]]),
      readPage: async () => "",
      signal: new AbortController().signal,
    });
    expect(empty).toEqual({ ok: false, reason: "empty" });

    const failed = await assemblePassage({
      start: { page: 0, offset: 0 },
      end: { page: 2, offset: 5 },
      mountedPages: new Map([[0, "Page 1"]]),
      readPage: async () => {
        throw new Error("worker failed");
      },
      signal: new AbortController().signal,
    });
    expect(failed).toEqual({ ok: false, reason: "read-failed" });
  });

  it("preserves trailing blank lines and indentation when removing appended review comments", () => {
    const ref1 = "[a.pdf p. 1](t3-context://v1/review-comment/review-comment_1)";
    const ref2 = "[b.pdf p. 2](t3-context://v1/review-comment/review-comment_2)";

    const indented = "Check conditions\n\n    ";
    const withIndented = `${indented}${ref1} `;
    recordAppendedReviewCommentBoundary("review-comment_1", indented, withIndented, ref1);
    expect(removeReviewCommentFromPrompt(withIndented, "review-comment_1")).toBe(indented);

    const ordinary = "look";
    const withOrdinary = `${ordinary} ${ref1} `;
    recordAppendedReviewCommentBoundary("review-comment_1", ordinary, withOrdinary, ref1);
    expect(removeReviewCommentFromPrompt(withOrdinary, "review-comment_1")).toBe(ordinary);

    const fenced = "```ts\nconst x = 1;\n```";
    const withFenced = `${fenced}\n${ref1} `;
    recordAppendedReviewCommentBoundary("review-comment_1", fenced, withFenced, ref1);
    expect(removeReviewCommentFromPrompt(withFenced, "review-comment_1")).toBe(fenced);

    const withTwo = `${ordinary} ${ref1} ${ref2} `;
    recordAppendedReviewCommentBoundary("review-comment_1", ordinary, `${ordinary} ${ref1} `, ref1);
    recordAppendedReviewCommentBoundary("review-comment_2", `${ordinary} ${ref1} `, withTwo, ref2);
    const afterFirst = removeReviewCommentFromPrompt(withTwo, "review-comment_1");
    expect(afterFirst).toBe(`${ordinary} ${ref2} `);
    expect(removeReviewCommentFromPrompt(afterFirst!, "review-comment_2")).toBe(ordinary);

    const withTrailing = `${ordinary} ${ref1} more`;
    recordAppendedReviewCommentBoundary("review-comment_1", ordinary, `${ordinary} ${ref1} `, ref1);
    expect(removeReviewCommentFromPrompt(withTrailing, "review-comment_1")).toBe("look more");

    expect(removeReviewCommentFromPrompt(withOrdinary, "review-comment_unknown")).toBeNull();
  });
});
