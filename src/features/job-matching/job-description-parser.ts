export type JobSentence = { text: string; start: number; end: number };

export function parseJobDescription(text: string): JobSentence[] {
  const sentences: JobSentence[] = [];
  // Split on new lines and sentence punctuation followed by whitespace and a
  // capital letter. This keeps tokens such as Node.js and Next.js intact.
  const chunks = text.split(/\r?\n+|(?<=[!?])\s+|(?<=\.)\s+(?=[A-ZÀ-Þ])/u);
  let cursor = 0;
  for (const chunk of chunks) {
    const start = text.indexOf(chunk, cursor);
    cursor = start + chunk.length;
    const value = chunk.trim();
    if (value) sentences.push({ text: value, start, end: start + value.length });
  }
  return sentences;
}
