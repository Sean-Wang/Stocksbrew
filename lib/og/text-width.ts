/**
 * Text width for the share cards, from the advance widths of the face they draw with (assets/og/geist-400.ttf,
 * read from its hmtx table; 1 = one em). Satori does not tell us where it wraps, so a card that must not cut a line
 * measures it here first. Kerning is not counted, so callers keep a small margin; a character outside the table counts
 * as the widest glyph, so an unknown character can only make a line look longer than it is.
 */

/** Advance width in ems, Geist 400. */
const GEIST_400: Record<string, number> = { " ": 0.25, "!": 0.213, "\"": 0.346, "#": 0.478, "$": 0.629, "%": 0.802, "&": 0.62, "'": 0.178, "(": 0.274, ")": 0.274, "*": 0.43, "+": 0.558, ",": 0.201, "-": 0.419, ".": 0.201, "/": 0.48, "0": 0.663, "1": 0.384, "2": 0.619, "3": 0.613, "4": 0.615, "5": 0.626, "6": 0.593, "7": 0.524, "8": 0.604, "9": 0.593, ":": 0.297, ";": 0.297, "<": 0.544, "=": 0.54, ">": 0.544, "?": 0.559, "@": 0.906, "A": 0.668, "B": 0.68, "C": 0.703, "D": 0.694, "E": 0.603, "F": 0.59, "G": 0.7, "H": 0.713, "I": 0.27, "J": 0.597, "K": 0.64, "L": 0.58, "M": 0.877, "N": 0.743, "O": 0.739, "P": 0.65, "Q": 0.733, "R": 0.672, "S": 0.64, "T": 0.552, "U": 0.689, "V": 0.667, "W": 0.945, "X": 0.606, "Y": 0.576, "Z": 0.544, "[": 0.347, "\\": 0.455, "]": 0.347, "^": 0.426, "_": 0.557, "`": 0.248, "a": 0.551, "b": 0.595, "c": 0.546, "d": 0.595, "e": 0.561, "f": 0.395, "g": 0.594, "h": 0.581, "i": 0.244, "j": 0.26, "k": 0.59, "l": 0.267, "m": 0.877, "n": 0.581, "o": 0.573, "p": 0.595, "q": 0.595, "r": 0.379, "s": 0.52, "t": 0.392, "u": 0.575, "v": 0.536, "w": 0.819, "x": 0.585, "y": 0.537, "z": 0.537, "{": 0.389, "|": 0.264, "}": 0.389, "~": 0.523, "’": 0.203, "‘": 0.203, "“": 0.368, "”": 0.368, "—": 0.907, "–": 0.591, "…": 0.571, "€": 0.727, "£": 0.611, "·": 0.201, "•": 0.312, "é": 0.561, "−": 0.52, "×": 0.502 };

const WIDEST = Math.max(...Object.values(GEIST_400));

/** Width of `text` in pixels at `fontSize`, in Geist 400. */
export function textWidth(text: string, fontSize: number): number {
  let ems = 0;
  for (const char of text) ems += GEIST_400[char] ?? WIDEST;
  return ems * fontSize;
}

/**
 * Whether `text` wraps into at most `lines` lines of `width` pixels, breaking only at spaces as a greedy wrap does.
 * Satori can also break after a hyphen, which only makes lines shorter, so this never says yes when it would not fit.
 * A single word wider than a line never fits (it would be cut mid-word).
 */
export function fitsLines(text: string, options: { fontSize: number; width: number; lines: number }): boolean {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0) return false;
  const space = textWidth(" ", options.fontSize);
  let used = 1;
  let line = 0;
  for (const word of words) {
    const width = textWidth(word, options.fontSize);
    if (width > options.width) return false;
    if (line === 0) line = width;
    else if (line + space + width <= options.width) line += space + width;
    else {
      used += 1;
      line = width;
      if (used > options.lines) return false;
    }
  }
  return true;
}
