// Token kinds, keyword and punctuation spellings, and the token record (RFC 0014 rules 7, 10, 12).
// Erasable TypeScript only (Node 24 type stripping), so the kinds are a const object, not an enum.
// Kind values are plain numbers, each used once; token.test.ts checks that they stay unique.

// The eighteen keywords: the fifteen of RFC 0113 W1, then `type` and `match` (RFC 0116 L1), then `use` (RFC 0117).
// Keywords are lowercase only.
export const KEYWORDS = [
  'let', 'var', 'if', 'else', 'while', 'return', 'true', 'false', 'and', 'or', 'not', 'example', 'io',
  'print', 'fail', 'type', 'match', 'use',
] as const;

export type Keyword = (typeof KEYWORDS)[number];

// The twenty punctuation and operator tokens: the seventeen of RFC 0104 rule 10, then `|` (RFC 0116 L2),
// then `[` and `]` (RFC 0115 T1). There is no `:` or `;`.
export const PUNCTUATION = [
  '(', ')', '{', '}', ',', '=', '==', '!=', '<', '<=', '>', '>=', '+', '-', '*', '/', '%', '|', '[', ']',
] as const;

export type Punctuation = (typeof PUNCTUATION)[number];

// Every token kind (RFC 0104 rule 12). Each keyword and each punctuation token has its own kind.
// IDENT, INT, TEXT, NEWLINE and EOF are the other five. Values are unique: KW_PRINT, KW_WHILE,
// KW_RETURN and KW_EXAMPLE keep the values of the words they replace (RFC 0113 W1), KW_FAIL takes
// the next free value, PIPE takes the free value 19, and KW_TYPE and KW_MATCH take the next two (RFC 0116).
// KW_USE takes the free value 42, since 40 and 41 are LBRACKET and RBRACKET (RFC 0115 T1).
export const Kind = {
  KW_PRINT: 0,
  KW_LET: 1,
  KW_VAR: 2,
  KW_IF: 3,
  KW_ELSE: 4,
  KW_WHILE: 5,
  KW_RETURN: 6,
  KW_TRUE: 7,
  KW_FALSE: 8,
  KW_AND: 9,
  KW_OR: 10,
  KW_NOT: 11,
  KW_EXAMPLE: 12,
  KW_IO: 13,
  KW_FAIL: 37,
  KW_TYPE: 38,
  KW_MATCH: 39,
  KW_USE: 42,
  LPAREN: 14,
  RPAREN: 15,
  LBRACE: 16,
  RBRACE: 17,
  COMMA: 18,
  PIPE: 19,
  ASSIGN: 20,
  EQ: 21,
  NE: 22,
  LT: 23,
  LE: 24,
  GT: 25,
  GE: 26,
  PLUS: 27,
  MINUS: 28,
  STAR: 29,
  SLASH: 30,
  PERCENT: 31,
  IDENT: 32,
  INT: 33,
  TEXT: 34,
  NEWLINE: 35,
  EOF: 36,
  LBRACKET: 40,
  RBRACKET: 41,
} as const;

export type Kind = (typeof Kind)[keyof typeof Kind];

// Keyword spelling to kind. The key order matches KEYWORDS.
export const KEYWORD_KIND: Readonly<Record<Keyword, Kind>> = {
  let: Kind.KW_LET,
  var: Kind.KW_VAR,
  if: Kind.KW_IF,
  else: Kind.KW_ELSE,
  while: Kind.KW_WHILE,
  return: Kind.KW_RETURN,
  true: Kind.KW_TRUE,
  false: Kind.KW_FALSE,
  and: Kind.KW_AND,
  or: Kind.KW_OR,
  not: Kind.KW_NOT,
  example: Kind.KW_EXAMPLE,
  io: Kind.KW_IO,
  print: Kind.KW_PRINT,
  fail: Kind.KW_FAIL,
  type: Kind.KW_TYPE,
  match: Kind.KW_MATCH,
  use: Kind.KW_USE,
};

// Punctuation spelling to kind. The key order matches PUNCTUATION.
export const PUNCTUATION_KIND: Readonly<Record<Punctuation, Kind>> = {
  '(': Kind.LPAREN,
  ')': Kind.RPAREN,
  '{': Kind.LBRACE,
  '}': Kind.RBRACE,
  ',': Kind.COMMA,
  '=': Kind.ASSIGN,
  '==': Kind.EQ,
  '!=': Kind.NE,
  '<': Kind.LT,
  '<=': Kind.LE,
  '>': Kind.GT,
  '>=': Kind.GE,
  '+': Kind.PLUS,
  '-': Kind.MINUS,
  '*': Kind.STAR,
  '/': Kind.SLASH,
  '%': Kind.PERCENT,
  '|': Kind.PIPE,
  '[': Kind.LBRACKET,
  ']': Kind.RBRACKET,
};

// One token. start and end are byte offsets, end exclusive. text is set only where the lexer keeps it.
export interface Token {
  kind: Kind;
  start: number;
  end: number;
  text?: string;
}

// The kind of a keyword spelling, or null when the word is not one of the eighteen keywords.
// Only lowercase spellings match (rule 7).
export function keywordKind(word: string): Kind | null {
  return Object.hasOwn(KEYWORD_KIND, word) ? KEYWORD_KIND[word as Keyword] : null;
}
