import { isTextElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

const MIN_PREFIX_LENGTH = 2;
const MIN_WORD_LENGTH = 4;
/** longer ones are URLs, hashes, or scripts that don't separate words */
const MAX_WORD_LENGTH = 40;
const MAX_SUGGESTIONS = 5;

const RE_WORD = /[\p{L}\p{N}_](?:[\p{L}\p{M}\p{N}_]|['’-](?=[\p{L}\p{N}_]))*/gu;
const RE_WORD_BEFORE_CARET =
  /[\p{L}\p{N}_](?:[\p{L}\p{M}\p{N}_]|['’-](?=[\p{L}\p{N}_]))*$/u;
const RE_STARTS_WITH_WORD_CHAR = /^[\p{L}\p{M}\p{N}_]/u;

/** words, as written, and how often each occurs */
export type WordCounts = ReadonlyMap<string, number>;

const countWords = (text: string, counts: Map<string, number>) => {
  for (const [word] of text.matchAll(RE_WORD)) {
    if (word.length >= MIN_WORD_LENGTH && word.length <= MAX_WORD_LENGTH) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
};

/** words of all texts on the canvas but the one being edited */
export const getCanvasWords = (
  elements: readonly ExcalidrawElement[],
  editedElementId: ExcalidrawElement["id"],
): WordCounts => {
  const counts = new Map<string, number>();
  for (const element of elements) {
    if (
      isTextElement(element) &&
      !element.isDeleted &&
      element.id !== editedElementId
    ) {
      countWords(element.originalText, counts);
    }
  }
  return counts;
};

/**
 * Completions of the word the caret is at the end of (null if there's none):
 * words on the canvas, or elsewhere in the text, that start with it.
 */
export const getTextSuggestions = (
  text: string,
  caret: number,
  canvasWords: WordCounts,
): { wordStart: number; suggestions: readonly string[] } | null => {
  const textAfter = text.slice(caret);
  if (RE_STARTS_WITH_WORD_CHAR.test(textAfter)) {
    return null;
  }
  const word = text.slice(0, caret).match(RE_WORD_BEFORE_CARET)?.[0];
  if (!word || word.length < MIN_PREFIX_LENGTH) {
    return null;
  }

  const wordStart = caret - word.length;
  const counts = new Map(canvasWords);
  countWords(text.slice(0, wordStart), counts);
  countWords(textAfter, counts);

  const prefix = word.toLowerCase();
  // one suggestion per word, in the casing it's most often written in
  const matches = new Map<
    string,
    { word: string; count: number; total: number }
  >();
  for (const [candidate, count] of counts) {
    const key = candidate.toLowerCase();
    if (key === prefix || !key.startsWith(prefix)) {
      continue;
    }
    const match = matches.get(key);
    if (!match) {
      matches.set(key, { word: candidate, count, total: count });
    } else {
      match.total += count;
      if (count > match.count) {
        match.word = candidate;
        match.count = count;
      }
    }
  }

  if (!matches.size) {
    return null;
  }

  return {
    wordStart,
    suggestions: [...matches.values()]
      .sort(
        (a, b) =>
          b.total - a.total ||
          a.word.length - b.word.length ||
          a.word.localeCompare(b.word),
      )
      .slice(0, MAX_SUGGESTIONS)
      .map((match) => match.word),
  };
};
