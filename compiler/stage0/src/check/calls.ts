// Calls (RFC 0109 E6, T5; subtask 9). A call names a function, and the signature (parameter types and
// result) comes from the declarations of the file. The rules are: the argument count and each
// argument's type must match the parameters (E6, E0200); a call of a function with no result is a
// statement only (T5, E0200 at the call); a callee that is not a function is unknown (E0301).
// A function name used as a value is F6, and bindings.ts gives it.
import type { Diagnostic } from '../diagnostic.ts';
import { checkError } from './record.ts';
import type { Decl, Expr } from '../parser/ast.ts';
import { paramType } from './bindings.ts';
import type { Ty } from './ops.ts';
import type { Tag } from './declared.ts';

// A function's signature: its parameter types, and its result type, or null when it has no result
// clause (F1).
export interface Sig {
  params: Ty[];
  result: Ty | null;
}

export type Sigs = ReadonlyMap<string, Sig>;

// The built-ins: input() (RFC 0114 I1, I4), line() (RFC 0128 T8), at (RFC 0128 T7), and arr, len and push (RFC 0115
// A1 to A3). None is a declaration, and each name is reserved (B5, A6), so no declaration can shadow one. push has no
// result, so a use of it as a value is E0200 at the call (T5, A3). The io effects of input and line are checked in
// effects.ts (I2, T8). len's argument may be an array or a Text (T6); its entry gives the arity, and callType types it.
// byte and int are pure (RFC 0124 Y4): neither has io, and each takes exactly its one argument type (E6).
const BUILTINS: ReadonlyMap<string, Sig> = new Map<string, Sig>([
  ['input', { params: [], result: 'Int' }],
  ['more', { params: [], result: 'Bool' }],
  ['line', { params: [], result: 'Text' }],
  ['at', { params: ['Text', 'Int'], result: 'Int' }],
  ['arr', { params: [], result: '[Int]' }],
  ['len', { params: ['[Int]'], result: 'Int' }],
  ['push', { params: ['[Int]', 'Int'], result: null }],
  ['byte', { params: ['Int'], result: 'Byte' }],
  ['int', { params: ['Byte'], result: 'Int' }],
]);
const LEN = 'len';

export type CallExpr = Extract<Expr, { kind: 'call' }>;

// The signatures of a file's functions. A name declared twice keeps its first signature; the second
// declaration is E0300 in the program pass (F6).
export function signatures(decls: readonly Decl[], declared: ReadonlySet<string>): Sigs {
  const out = new Map<string, Sig>();
  for (const d of decls) {
    if (out.has(d.name.text)) continue;
    out.set(d.name.text, {
      params: (d.params ?? []).map((p) => paramType(p.type.text, declared)),
      result: d.result === null ? null : paramType(d.result.text, declared),
    });
  }
  return out;
}

// The type of a call. value is true when the call is an expression, and false for a call statement,
// whose result is dropped. Every argument is typed first, in order (E7), so an error inside an
// argument is reported even when the call itself is wrong.
export function callType(
  e: CallExpr,
  sigs: Sigs,
  argType: (x: Expr) => Ty,
  value: boolean,
  out: Diagnostic[],
): Ty {
  const argTys = e.args.map(argType);
  const callee = { start: e.callee.start, end: e.callee.end };
  const sig = BUILTINS.get(e.callee.text) ?? sigs.get(e.callee.text);
  if (sig === undefined) {
    out.push(record('E0301', callee.start, callee.end));
    return '?';
  }
  if (e.callee.text === LEN && e.args.length === 1) {
    // T6: the argument's type picks the rule. An array is RFC 0115's len and a Text is its byte count, both Int.
    // Any other type is E0200 at the argument. An unknown type has reported its own error already.
    const got = argTys[0];
    if (got !== '[Int]' && got !== 'Text' && got !== '?') out.push(record('E0200', e.args[0].start, e.args[0].end));
    return value ? 'Int' : '?';
  }
  if (sig.params.length !== e.args.length) {
    // A count error is at the callee name, and the arguments are not compared (E6, E8).
    out.push(record('E0200', callee.start, callee.end));
  } else {
    e.args.forEach((arg, i) => {
      const want = sig.params[i];
      const got = argTys[i];
      if (want !== '?' && got !== '?' && want !== got) out.push(record('E0200', arg.start, arg.end));
    });
  }
  if (!value) return '?';
  // T5: a function with no result has no value.
  if (sig.result === null) {
    out.push(record('E0200', e.start, e.end));
    return '?';
  }
  return sig.result;
}

// V1, V2: a tag applied to arguments builds a value of its declared type. A bare tag given arguments,
// or written A() (V2), and a count error are E0200 at the tag, and the arguments are not compared
// (E6). Each argument's type is then compared as a function's is (E6, E0200 at the argument). The
// arguments are typed first, in order (E7), so their own errors come first.
export function tagCallType(e: CallExpr, tag: Tag, argType: (x: Expr) => Ty, out: Diagnostic[]): Ty {
  const argTys = e.args.map(argType);
  if (tag.fields.length === 0 || e.args.length !== tag.fields.length) {
    out.push(record('E0200', e.callee.start, e.callee.end));
    return '?';
  }
  e.args.forEach((arg, i) => {
    const want = tag.fields[i];
    const got = argTys[i];
    if (got !== '?' && want !== got) out.push(record('E0200', arg.start, arg.end));
  });
  return tag.ty;
}

function record(code: string, start: number, end: number): Diagnostic {
  return checkError({ code, start, end });
}
