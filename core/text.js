/** "1 segment", "2 segments" */
export const count = (n, word, plural = `${word}s`) => `${n} ${n === 1 ? word : plural}`;
