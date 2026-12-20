// Build and run of several files (RFC 0117 MD8, codegen). The entry and every module it reaches by
// `use` lines are compiled as one program. Their sources are joined in output order (order.ts), and the
// joined text goes through compile, as one file does.
// ponytail: codegen reads each function body from one token array, so the files cannot keep their own
// byte offsets. Spans in a codegen reason are offsets in the joined text, not in a file. Ceiling: a
// reason from codegen for a program of several files cites joined offsets. Upgrade path: per-file token
// arrays in codegen.ts, after which the sources need no joining.
import { Buffer } from 'node:buffer';
import { normalize } from 'node:path';
import { compile, type Compiled } from '../compile.ts';
import { lex } from '../lexer/index.ts';
import { parse } from '../parser/index.ts';
import type { Reader } from './gate.ts';
import { outputOrder } from './order.ts';

// The entry file: its path (the directory of its modules, MD2) and its source.
export interface Entry {
  path: string;
  source: Buffer;
}

const LF = 0x0a;

// The source without its final line feed. The canonical layout (E0002) has no gap between declarations,
// and a line feed is allowed only at the end of a file, so a joined file loses its own.
function withoutFinalLf(source: Buffer): Buffer {
  return source.length > 0 && source[source.length - 1] === LF ? source.subarray(0, -1) : source;
}

// Returns the compiled program of entry and of every module it reaches (MD8), or the reason it cannot
// be compiled. A module that is missing or does not parse contributes nothing, as in order.ts. The gate
// (MD6) is what reports such a module, so this does not run it.
export function compileProgram(entry: Entry, read: Reader): Compiled {
  const lexed = lex(entry.source);
  if (lexed.error !== null) return { reason: `lexical error ${lexed.error.code} at byte ${lexed.error.start}` };
  const parsed = parse(lexed.tokens);
  if (!('tree' in parsed)) return { reason: `${parsed.error.code} at byte ${parsed.error.start}` };
  const placed = outputOrder({ file: entry.path, tree: parsed.tree }, read);
  // Each file's source once: the entry first, then the other files in the order their declarations are placed.
  const seen = new Set([normalize(entry.path)]);
  const parts: Buffer[] = [withoutFinalLf(entry.source)];
  for (const { file } of placed) {
    if (seen.has(normalize(file))) continue;
    seen.add(normalize(file));
    const source = read(file);
    if (source === undefined) return { reason: `codegen: module ${file} cannot be read` };
    parts.push(withoutFinalLf(source));
  }
  return compile(Buffer.concat(parts));
}
