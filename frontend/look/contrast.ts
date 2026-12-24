// Reads what the page has really drawn. Used by the look's own tests.

type Colour = readonly [red: number, green: number, blue: number, alpha: number];

const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext(
  "2d",
  { willReadFrequently: true },
)!;

/** Any colour a style can hold, as the pixels it makes. */
export function read(value: string): Colour {
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = "#000";
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
  return [red, green, blue, alpha / 255];
}

function over(top: Colour, under: Colour): Colour {
  const alpha = top[3] + under[3] * (1 - top[3]);
  const mix = (at: 0 | 1 | 2) =>
    alpha === 0 ? 0 : (top[at] * top[3] + under[at] * under[3] * (1 - top[3])) / alpha;
  return [mix(0), mix(1), mix(2), alpha];
}

function luminance(colour: Colour): number {
  const channel = (at: 0 | 1 | 2) => {
    const value = colour[at] / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** Every visible word below the ratio, with the ratio it has, but not controls that are off. */
export function faintWords(
  ratio: number,
  within: Element = document.body,
): { readonly words: number; readonly faint: string[] } {
  const page = read(getComputedStyle(document.documentElement).getPropertyValue("--background"));
  const nodes = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
  const faint: string[] = [];
  let words = 0;
  while (nodes.nextNode()) {
    const text = nodes.currentNode.textContent?.trim();
    const element = nodes.currentNode.parentElement;
    if (!text || !element?.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      continue;
    if (element.closest(".sr-only, [inert], :disabled, [aria-disabled='true']")) continue;
    const range = document.createRange();
    range.selectNodeContents(nodes.currentNode);
    if (range.getBoundingClientRect().width < 2) continue;
    let opacity = 1;
    let surface: Colour = [0, 0, 0, 0];
    for (let at: Element | null = element; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      opacity *= Number(style.opacity);
      surface = over(surface, read(style.backgroundColor));
    }
    surface = over(surface, page);
    const [red, green, blue, alpha] = read(getComputedStyle(element).color);
    // Words T3 paints with a moving gradient have no colour of their own.
    if (alpha === 0) continue;
    const ink = over([red, green, blue, alpha * opacity], surface);
    const [low, high] = [luminance(ink), luminance(surface)].toSorted((a, b) => a - b);
    const found = (high! + 0.05) / (low! + 0.05);
    words += 1;
    if (found < ratio) faint.push(`${text.slice(0, 40)}: ${found.toFixed(2)}`);
  }
  return { words, faint };
}
