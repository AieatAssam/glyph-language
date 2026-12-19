// AST node types for the kernel (RFC 0109 Design; RFC 0104 grammar). Types and one const list
// only: no logic and no import. Every node has a span: byte offsets, start inclusive, end
// exclusive. Each node's `kind` is unique across the union, so a switch on `kind` covers it.
// The parser (parser/decl.ts, expr.ts, stmt.ts) builds these trees, so the checker passes read the same shapes.

export interface Span {
  start: number;
  end: number;
}

// A declared name or a type name (`Int`, `Bool`).
export interface Ident extends Span {
  kind: 'ident';
  text: string;
}

// The array type `[Int]` (RFC 0115 T1). text is always `[Int]`; the element is always Int.
export interface ArrayType extends Span {
  kind: 'array';
  text: string;
}

// A type in a parameter or result position (RFC 0116 L3; RFC 0115 T1): a name (`Int`, `Bool` or a
// declared name) or the array type `[Int]`.
export type TypeNode = Ident | ArrayType;

export interface Param extends Span {
  kind: 'param';
  name: Ident;
  type: TypeNode;
}

// params is null for a declaration with no parentheses (G9). result and io are null when absent.
// io is the span of the `io` keyword.
export interface Decl extends Span {
  kind: 'decl';
  name: Ident;
  params: Param[] | null;
  result: TypeNode | null;
  io: Span | null;
  body: Block;
  examples: Example[];
}

// `use NAME` at top level (RFC 0117 grammar). The span runs from the `use` keyword to the end of
// NAME. It is a program-level import, not a declaration, so it is not in Node.
export interface Use extends Span {
  kind: 'use';
  name: Ident;
}

// From the `example` keyword to the end of its expression (RFC 0113 W2).
export interface Example extends Span {
  kind: 'example';
  expr: Expr;
}

export interface Block extends Span {
  kind: 'block';
  stmts: Stmt[];
}

export interface LetStmt extends Span {
  kind: 'let';
  name: Ident;
  value: Expr;
}

export interface VarStmt extends Span {
  kind: 'var';
  name: Ident;
  value: Expr;
}

export interface AssignStmt extends Span {
  kind: 'assign';
  target: Ident;
  value: Expr;
}

// `NAME[expr] = expr` (RFC 0115 A5). It changes an element, not the name, so B2 does not apply.
export interface IndexAssignStmt extends Span {
  kind: 'index-assign';
  target: Ident;
  index: Expr;
  value: Expr;
}

// A call used as a statement (T5). The call is a CallExpr.
export interface CallStmt extends Span {
  kind: 'call-stmt';
  call: CallExpr;
}

export interface PutStmt extends Span {
  kind: 'print';
  value: Expr;
}

// elseBlock is null when there is no `else` part (C1).
export interface IfStmt extends Span {
  kind: 'if';
  cond: Expr;
  thenBlock: Block;
  elseBlock: Block | null;
}

export interface WhStmt extends Span {
  kind: 'while';
  cond: Expr;
  body: Block;
}

// value is null for a bare `return` (C2).
export interface RetStmt extends Span {
  kind: 'return';
  value: Expr | null;
}

// `match e{arm ...}` (RFC 0116 M1). close is the span of the closing brace, which E0205 is reported at (M3).
export interface MatchStmt extends Span {
  kind: 'match';
  scrutinee: Expr;
  arms: Arm[];
  close: Span;
}

// One arm (RFC 0116 M2, M4): a tag, its binder names (none for a bare tag), and the block it runs.
export interface Arm extends Span {
  kind: 'arm';
  tag: Ident;
  binders: Ident[];
  body: Block;
}

export type Stmt =
  | LetStmt | VarStmt | AssignStmt | IndexAssignStmt | CallStmt | PutStmt | IfStmt | WhStmt | RetStmt | MatchStmt;

export interface IntLit extends Span {
  kind: 'int';
  text: string;
}

export interface BoolLit extends Span {
  kind: 'bool';
  value: boolean;
}

// The decoded bytes of a text literal (T3).
export interface TextLit extends Span {
  kind: 'text';
  text: string;
}

export interface NameExpr extends Span {
  kind: 'name';
  text: string;
}

export interface CallExpr extends Span {
  kind: 'call';
  callee: Ident;
  args: Expr[];
}

export interface UnaryExpr extends Span {
  kind: 'unary';
  op: '-' | 'not';
  operand: Expr;
}

export type BinaryOp = 'or' | 'and' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '+' | '-' | '*' | '/' | '%';

export interface BinaryExpr extends Span {
  kind: 'binary';
  op: BinaryOp;
  left: Expr;
  right: Expr;
}

// `( expr )`. The span is the parentheses', so an error on the group points at them (RFC 0104 grouping).
export interface GroupExpr extends Span {
  kind: 'group';
  inner: Expr;
}

// `NAME[expr]`, an element read (RFC 0115 A4). The indexed item is always a name.
export interface IndexExpr extends Span {
  kind: 'index';
  array: Ident;
  index: Expr;
}

export type Expr = IntLit | BoolLit | TextLit | NameExpr | CallExpr | UnaryExpr | BinaryExpr | GroupExpr | IndexExpr;

// A declared type (RFC 0116 D1): `type NAME{alt|alt}`. Its span runs from `type` to the closing brace.
export interface TypeDecl extends Span {
  kind: 'tdecl';
  name: Ident;
  alts: Alt[];
}

// One alternative: a tag and its field types, each `Int` or `Bool`. A bare tag has no fields (D1).
export interface Alt extends Span {
  kind: 'alt';
  tag: Ident;
  fields: Ident[];
}

export type Node = Decl | TypeDecl | Alt | Arm | Param | Ident | ArrayType | Example | Block | Stmt | Expr;

export type NodeKind = Node['kind'];

// Every node kind, once each. ast.test.ts checks the list has no repeat and the count is twenty-eight.
export const NODE_KINDS = [
  'decl', 'tdecl', 'alt', 'param', 'ident', 'array', 'example', 'block',
  'let', 'var', 'assign', 'index-assign', 'call-stmt', 'print', 'if', 'while', 'return', 'match', 'arm',
  'int', 'bool', 'text', 'name', 'call', 'unary', 'binary', 'group', 'index',
] as const;

// Fails to type-check if a kind in NodeKind is missing from NODE_KINDS (run by tsc, not by node).
export const allKindsListed: [Exclude<NodeKind, (typeof NODE_KINDS)[number]>] extends [never] ? true : false = true;
