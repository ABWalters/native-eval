// Tiny single-line tokenizer for TypeScript-ish code. Pure.
export type TokenKind = 'keyword' | 'string' | 'number' | 'comment' | 'plain';
export type Token = { text: string; kind: TokenKind };

const KEYWORDS = new Set([
  'import', 'export', 'from', 'as', 'function', 'const', 'let', 'var', 'return', 'for',
  'if', 'else', 'throw', 'new', 'await', 'async', 'while', 'of', 'default', 'class',
  'type', 'interface', 'try', 'catch', 'break', 'continue',
]);

const TOKEN = /\/\/.*$|"[^"]*"|'[^']*'|`[^`]*`|\b\d[\d_]*\b|\b[A-Za-z_$][\w$]*\b|\s+|[^\w\s]/g;

export function tokenize(code: string): Token[] {
  const out: Token[] = [];
  for (const m of code.matchAll(TOKEN)) {
    const text = m[0];
    let kind: TokenKind = 'plain';
    if (text.startsWith('//')) kind = 'comment';
    else if (/^["'`]/.test(text)) kind = 'string';
    else if (/^\d/.test(text)) kind = 'number';
    else if (KEYWORDS.has(text)) kind = 'keyword';
    out.push({ text, kind });
  }
  return out;
}
