// Bindings (RFC 0109 B1 to B5; subtask 8). The scope model that the types pass (types.ts) uses as it
// walks each function. A scope is a stack of frames, one per block. The parameters of a function and
// the statements of its body share one frame, since B4 declares the parameters as `let` at the start
// of the body.
//
// A call's callee is resolved in calls.ts, against the function names; a function name used as a
// value is not a binding, so it is E0301 here (F6).
import type { Diagnostic } from '../diagnostic.ts';
import { checkError } from './record.ts';
import { declTy, type Ty } from './ops.ts';

// Names no binding, parameter or function may take (B5). input is the built-in of RFC 0114 (I1); arr, len
// and push are the array built-ins of RFC 0115 (A6); Text, line and at are the Text names of RFC 0128 (T1).
// program.ts uses this same set, so there is one copy.
export const RESERVED: ReadonlySet<string> = new Set([
  'Int', 'Bool', 'Byte', 'byte', 'int', 'input', 'more', 'arr', 'len', 'push', 'Text', 'line', 'at',
]);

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

// The type that a parameter's or result's type name gives (T6, F1, D4). Int and Bool are types, and so
// is each declared type name (RFC 0116 D4). Byte is a type too (RFC 0124 Y2). Anything else is ?, and
// types.ts reports it as E0301.
export function paramType(name: string, declared: ReadonlySet<string>): Ty {
  if (name === 'Int' || name === 'Bool' || name === 'Byte' || name === '[Int]' || name === 'Text') return name;
  return declared.has(name) ? declTy(name) : '?';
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

  // Resolves a name used as a value (B3, T6, F6). A name with no binding in scope is E0301 at the name.
  // That covers Int and Bool, a name used before its declaration, and a function name, which is not a
  // value.
  resolve(name: Named, out: Diagnostic[]): Ty {
    const b = this.lookup(name.text);
    if (b !== undefined) return b.ty;
    out.push(record('E0301', name.start, name.end));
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
  return checkError({ code, start, end });
}
