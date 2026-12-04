// Source text to WebAssembly bytes for the walking-skeleton program: lex, parse, generate. Any
// failure comes back as a reason string. The CLI has no diagnostic records for these yet, so
// callers decide what to print (see main.ts).
import type { Buffer } from 'node:buffer';
import { generate, generateMain, isEmptyDecl } from './codegen.ts';
import { lex } from './lexer/index.ts';
import { parseLegacy } from './parser/parse.ts';
import { parse } from './parser/index.ts';

export type Compiled = { wasm: Uint8Array } | { reason: string };

// ponytail: when the RFC 0104 parser rejects the source, parseLegacy reads the RFC 0020 form
// `fn main() io { print(1) }`, so conformance kernel/print-one keeps passing. A source with loose gaps
// (`io {`) is lexed with canonicalGaps off for the same reason, lex/v4-lf-only. Ceiling: those two
// RFC 0020 shapes. Upgrade path: subtask 22 of rfcs/0109.plan.md retires both tests and this fallback.
export function compile(buf: Buffer): Compiled {
  try {
    const lexed = lex(buf);
    if (lexed.error !== null) {
      // The legacy lex reads the loose gaps, and parseLegacy accepts only the RFC 0020 shapes.
      const legacy = lex(buf, false);
      if (legacy.error === null) {
        const old = parseLegacy(legacy.tokens);
        if ('tree' in old) return { wasm: generate(old.tree) };
      }
      return { reason: `lexical error ${lexed.error.code} at byte ${lexed.error.start}` };
    }
    const parsed = parse(lexed.tokens);
    if ('error' in parsed) {
      // The same legacy fallback for a canonical-gap source the RFC 0104 parser rejects.
      const old = parseLegacy(lexed.tokens);
      if ('tree' in old) return { wasm: generate(old.tree) };
      return { reason: `${parsed.error.code} at byte ${parsed.error.start}` };
    }
    const decls = parsed.tree.decls;
    // The skeleton generates main. Another declaration is accepted only when it is empty (`f{}`), since
    // nothing can call it: a call is not generated. A second main, or one with a body, is refused.
    const main = decls.find((d) => d.name.text === 'main') ?? decls[0];
    if (main === undefined) return { reason: 'codegen: the walking skeleton needs a main declaration' };
    const mains = decls.filter((d) => d.name.text === 'main');
    if (mains.length > 1 || decls.some((d) => d !== main && !isEmptyDecl(lexed.tokens, d))) {
      return { reason: 'codegen: the walking skeleton takes exactly one declaration' };
    }
    return { wasm: generateMain(lexed.tokens, main) };
  } catch (e) {
    // The lexer throws for a text literal, which subtask 6 has not lexed yet, and generate throws
    // for a shape it does not handle. Both come back as a reason, not a crash.
    return { reason: e instanceof Error ? e.message : String(e) };
  }
}
