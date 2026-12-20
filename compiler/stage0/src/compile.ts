// Source text to WebAssembly bytes for the walking-skeleton program: lex, parse, generate. Any
// failure comes back as a reason string. The CLI has no diagnostic records for these yet, so
// callers decide what to print (see main.ts).
import type { Buffer } from 'node:buffer';
import { ExampleError, generateProgram } from './codegen.ts';
import { lex } from './lexer/index.ts';
import { parse } from './parser/index.ts';

// A reason is a message. An example that is false or traps (RFC 0109 EX3) also carries its code and
// span, so check.ts can write the E0202 record.
export type Compiled =
  | { wasm: Uint8Array }
  | { reason: string; code?: 'E0202'; span?: { start: number; end: number } };

// There is no fallback for the RFC 0020 spelling (`fn main() io { print(1) }`). Its conformance test
// kernel/print-one is not in the tree, so the RFC 0104 front end alone decides every source.
// With options.module (RFC 0117 MD7), buf is a module: it is generated without a main, for its examples.
export function compile(buf: Buffer, options: { module?: boolean } = {}): Compiled {
  try {
    const lexed = lex(buf);
    if (lexed.error !== null) {
      return { reason: `lexical error ${lexed.error.code} at byte ${lexed.error.start}` };
    }
    const parsed = parse(lexed.tokens);
    if ('error' in parsed) {
      return { reason: `${parsed.error.code} at byte ${parsed.error.start}` };
    }
    const decls = parsed.tree.decls;
    if (decls.length === 0) return { reason: 'codegen: the walking skeleton needs a main declaration' };
    return { wasm: generateProgram(lexed.tokens, decls, parsed.tree.types, options) };
  } catch (e) {
    // An example that is false or traps is E0202 with its span (RFC 0109 EX3).
    if (e instanceof ExampleError) return { reason: e.message, code: 'E0202', span: { start: e.start, end: e.end } };
    // The parser or codegen may throw for a shape it does not handle. That comes back as a reason,
    // not a crash.
    return { reason: e instanceof Error ? e.message : String(e) };
  }
}
