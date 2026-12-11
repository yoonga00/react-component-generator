export const MAX_PROMPT_LENGTH = 500;

const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });

export function isPromptLengthValid(prompt: string): boolean {
  const characters = segmenter.segment(prompt)[Symbol.iterator]();
  for (let count = 0; count <= MAX_PROMPT_LENGTH; count += 1) {
    if (characters.next().done) return true;
  }
  return false;
}
