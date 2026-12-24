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

/** Every visible word below the ratio, with the ratio it has, whatever is faded or switched off. */
export function faintWords(
  ratio: number,
  within: Element = document.body,
): { readonly words: number; readonly faint: string[] } {
  const page = read(getComputedStyle(document.documentElement).getPropertyValue("--background"));
  const faint: string[] = [];
  let words = 0;

  const measure = (text: string, element: Element, colour: string) => {
    let ink = read(colour);
    // Words T3 paints with a moving gradient have no colour of their own.
    if (ink[3] === 0) return;
    let surface: Colour = [0, 0, 0, 0];
    // An element fades its words and what they stand on together, over whatever is behind it.
    for (let at: Element | null = element; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      const behind = read(style.backgroundColor);
      const fade = ([red, green, blue, alpha]: Colour): Colour => [
        red,
        green,
        blue,
        alpha * Number(style.opacity),
      ];
      ink = fade(over(ink, behind));
      surface = fade(over(surface, behind));
    }
    const [low, high] = [luminance(over(ink, page)), luminance(over(surface, page))].toSorted(
      (a, b) => a - b,
    );
    const found = (high! + 0.05) / (low! + 0.05);
    words += 1;
    if (found < ratio) faint.push(`${text.slice(0, 40)}: ${found.toFixed(2)}`);
  };

  const seen = (element: Element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const nodes = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const text = nodes.currentNode.textContent?.trim();
    const element = nodes.currentNode.parentElement;
    if (!text || !element || !seen(element) || element.closest(".sr-only")) continue;
    const range = document.createRange();
    range.selectNodeContents(nodes.currentNode);
    if (range.getBoundingClientRect().width < 2) continue;
    const { color, fill } = getComputedStyle(element);
    measure(text, element, element instanceof SVGElement ? fill : color);
  }
  const fields = "input:not([type=checkbox], [type=radio], [type=range], [type=file]), textarea";
  for (const field of within.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(fields)) {
    const text = field.value || field.placeholder;
    if (!text || field.offsetWidth < 2 || !seen(field)) continue;
    const part = field.value ? null : "::placeholder";
    measure(text, field, getComputedStyle(field, part).color);
  }
  return { words, faint };
}
