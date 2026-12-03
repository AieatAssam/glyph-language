// `glyphc explain CODE` (RFC 0112 D7): the catalogue entry for a code, as one line of compact JSON
// with the keys code, message and meaning, then retired when the entry has it. Pure: it takes the
// catalogue and the code, and reads no files. cli.ts supplies the built-in catalogue.

export interface Entry {
  code: string;
  message: string;
  meaning: string;
  retired?: boolean;
}

// Returns the line for code (without a line feed), or null when the catalogue has no entry for it.
export function explainLine(catalogue: readonly Entry[], code: string): string | null {
  const entry = catalogue.find((e) => e.code === code);
  if (entry === undefined) return null;
  const out: Record<string, unknown> = { code: entry.code, message: entry.message, meaning: entry.meaning };
  if (entry.retired === true) out.retired = true;
  return JSON.stringify(out);
}
