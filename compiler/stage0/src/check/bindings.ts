// Bindings (RFC 0109 B1 to B5; subtask 8). The scope model that the types pass (types.ts) uses as it
// walks each function. A scope is a stack of frames, one per block. The parameters of a function and
// the statements of its body share one frame, since B4 declares the parameters as `let` at the start
// of the body.
//
// ponytail: a call's callee is not resolved here, so an unknown function name is not reported, and a
// function name used as a value gives ?. Ceiling: calls are checked in subtask 9 (arity, argument
// types, and E0301 for a function used as a value). Upgrade path: subtask 9 resolves callees against
// the function names this scope already holds.
import type { Diagnostic } from '../diagnostic.ts';
import { lexErrorRecord } from '../lexer/records.ts';
import type { Ty } from './ops.ts';

// Names no binding or parameter may take (B5).
const RESERVED = new Set(['Int', 'Bool', 'Byte', 'byte', 'int']);

// A name with its span, as the parser gives an identifier.
export interface Named {
  text: string;
  start: number;
  end: number;
}

// One binding: its type, and whether an assignment may change it. Only var is mutable (B2).
interface Binding {
  ty: Ty;
  mutable: boolean;
}

// The type that a parameter's type name gives (T6, F1). Only Int and Bool are types; anything else is
// ? and has already been reported by the parser.
export function paramType(name: string): Ty {
  return name === 'Int' || name === 'Bool' ? name : '?';
}

export class Scope {
  private readonly frames: Map<string, Binding>[] = [];
  private readonly functions: ReadonlySet<string>;

  constructor(functions: ReadonlySet<string>) {
    this.functions = functions;
  }

  // Opens the frame of a block.
  push(): void {
    this.frames.push(new Map());
  }

  // Closes the innermost frame. A binding in it is no longer visible (B3).
  pop(): void {
    this.frames.pop();
  }

  // Declares a binding in the innermost frame (B1, B4). A reserved name (B5), a function name (B5), or
  // a name the frame already holds is E0300 at the new name, and the name is not declared. An inner
  // block may take a name that an outer block holds, since only the innermost frame is searched.
  declare(name: Named, ty: Ty, mutable: boolean, out: Diagnostic[]): void {
    const frame = this.frames[this.frames.length - 1];
    if (RESERVED.has(name.text) || this.functions.has(name.text) || frame.has(name.text)) {
      out.push(record('E0300', name.start, name.end));
      return;
    }
    frame.set(name.text, { ty, mutable });
  }

  // Resolves a name used as a value (B3, T6). A name with no binding in scope, which covers Int and
  // Bool and any name used before its declaration, is E0301 at the name. A function name gives ?.
  resolve(name: Named, out: Diagnostic[]): Ty {
    const b = this.lookup(name.text);
    if (b !== undefined) return b.ty;
    if (!this.functions.has(name.text)) out.push(record('E0301', name.start, name.end));
    return '?';
  }

  // Checks an assignment `target = value` (B2). The target must be a var in scope: a let or a
  // parameter is E0303 at the target, and an unknown name is E0301 at the target. A value of another
  // type is E0200 at the value. The value is typed by the caller, which reports its own errors.
  assign(target: Named, value: Ty, at: { start: number; end: number }, out: Diagnostic[]): void {
    const b = this.lookup(target.text);
    if (b === undefined) {
      out.push(record('E0301', target.start, target.end));
      return;
    }
    if (!b.mutable) {
      out.push(record('E0303', target.start, target.end));
      return;
    }
    if (b.ty !== '?' && value !== '?' && b.ty !== value) {
      out.push(record('E0200', at.start, at.end));
    }
  }

  // The innermost binding of text, searching from the innermost frame outward.
  private lookup(text: string): Binding | undefined {
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const b = this.frames[i].get(text);
      if (b !== undefined) return b;
    }
    return undefined;
  }
}

function record(code: string, start: number, end: number): Diagnostic {
  return lexErrorRecord({ code, start, end });
}
