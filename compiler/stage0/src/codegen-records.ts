// Value layout of declared types (RFC 0116 V1, V2, V5; Decision 2). A value of a declared type is its
// flattened slots: one i32 tag, the tag's index in declaration order from 0, then one slot per field
// position, up to the largest field count among the type's tags. A slot holds an Int (i64) or a Bool
// (i32, 0 or 1). A position that holds an Int in one tag and a Bool in another is an i64 slot for every tag,
// and a Bool there is widened to i64. Unused slots hold zero. Nothing is allocated.
//
// This file lowers the layout and emits construction. codegen.ts reads a declared type's tags through
// recTypes, and calls constructValue for A(...) and for a bare tag. Parameters, let and var copies,
// assignment, argument passing and return are in codegen.ts; match is a later part of subtask 13.
import type { Op } from '../../../toolkit/wasm-encoder.ts';

// The wasm type of one slot.
export type Slot = 'i32' | 'i64';

// One tag of a declared type: the type of each of its fields, in order. A bare tag has no fields.
export interface TagLayout { fields: Array<'Int' | 'Bool'> }

// The slots of a declared type with these tags, the tag slot first (Decision 2).
export function slotsOf(tags: readonly TagLayout[]): Slot[] {
  const width = Math.max(0, ...tags.map((t) => t.fields.length));
  const out: Slot[] = ['i32'];
  for (let i = 0; i < width; i++) {
    const hasInt = tags.some((t) => t.fields[i] === 'Int');
    out.push(hasInt ? 'i64' : 'i32');
  }
  return out;
}

// Pushes the slots of a value built with tag `tag` (RFC 0116 V1, V2, V5): the tag index, then each field
// by pushField(i), then zero for every slot the tag does not use. pushField leaves the field's value on
// the stack, as an i64 for an Int and an i32 for a Bool; a Bool in an i64 slot is widened here.
export function constructValue(
  code: Op,
  tags: readonly TagLayout[],
  slots: readonly Slot[],
  tag: number,
  pushField: (i: number) => void,
): void {
  const layout = tags[tag];
  if (layout === undefined) throw new Error(`codegen: no tag ${tag} in this type`);
  code.i32Const(tag);
  layout.fields.forEach((ty, i) => {
    pushField(i);
    // i64.extend_i32_u: a Bool in a position that is an i64 slot for some other tag.
    if (ty === 'Bool' && slots[i + 1] === 'i64') code.emit(0xad);
  });
  for (let i = layout.fields.length; i < slots.length - 1; i++) {
    if (slots[i + 1] === 'i64') code.i64Const(0);
    else code.i32Const(0);
  }
}

// A declared type as codegen reads it: its name, its tags in declaration order, and its slots.
export interface RecType { name: string; tags: TagInfo[]; slots: Slot[] }
// A tag: its name, its index in its type (the value of the tag slot), its layout and its type.
export interface TagInfo { name: string; index: number; layout: TagLayout; type: RecType }

// The shape of a type declaration that recTypes reads (parser/ast.ts TypeDecl).
export interface TypeDeclLike { name: { text: string }; alts: Array<{ tag: { text: string }; fields: Array<{ text: string }> }> }

// The declared types of a program by name, and its tags by name. A tag name is unique across the program
// (RFC 0116 D3, refused by the checker), so the first entry of a name is the only one.
export function recTypes(types: readonly TypeDeclLike[]): { types: Map<string, RecType>; tags: Map<string, TagInfo> } {
  const typeMap = new Map<string, RecType>();
  const tagMap = new Map<string, TagInfo>();
  for (const td of types) {
    const rt: RecType = { name: td.name.text, tags: [], slots: [] };
    typeMap.set(rt.name, rt);
    td.alts.forEach((alt, index) => {
      const layout: TagLayout = { fields: alt.fields.map((f) => (f.text === 'Int' ? 'Int' : 'Bool')) };
      const tag: TagInfo = { name: alt.tag.text, index, layout, type: rt };
      rt.tags.push(tag);
      if (!tagMap.has(tag.name)) tagMap.set(tag.name, tag);
    });
    rt.slots = slotsOf(rt.tags.map((t) => t.layout));
  }
  return { types: typeMap, tags: tagMap };
}
