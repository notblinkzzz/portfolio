const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** A small count as a word ("eight"), or digits past twelve. */
export function countWord(count: number) {
  return NUMBER_WORDS[count] ?? String(count);
}
