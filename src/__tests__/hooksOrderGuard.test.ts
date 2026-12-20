import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import ts from 'typescript';

const SRC = path.resolve(__dirname, '..');
function files(): string[] {
  const out: string[] = [path.join(SRC, 'App.tsx')];
  const dir = path.join(SRC, 'components');
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.tsx')) out.push(path.join(dir, f));
  return out;
}
const isHook = (n: ts.Node) =>
  ts.isCallExpression(n) && /^use[A-Z]/.test(n.expression.getText().replace(/^React\./, ''));

function containsHook(n: ts.Node): boolean {
  let found = false;
  const v = (x: ts.Node): void => {
    if (found) return;
    if (ts.isFunctionLike(x) && x !== n) return;
    if (isHook(x)) { found = true; return; }
    ts.forEachChild(x, v);
  };
  v(n);
  return found;
}
function containsReturn(n: ts.Node): boolean {
  let found = false;
  const v = (x: ts.Node): void => {
    if (found || ts.isFunctionLike(x)) return;
    if (ts.isReturnStatement(x)) { found = true; return; }
    ts.forEachChild(x, v);
  };
  ts.forEachChild(n, v);
  return ts.isReturnStatement(n) || found;
}

export function findViolations(file: string): string[] {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const bad: string[] = [];
  const checkBody = (name: string, body: ts.Block) => {
    let returned = false;
    for (const st of body.statements) {
      const line = sf.getLineAndCharacterOfPosition(st.getStart()).line + 1;
      if (containsHook(st)) {
        if (returned) bad.push(`${path.basename(file)}:${line} ${name}: hook after early return`);
        if (ts.isIfStatement(st) || ts.isForStatement(st) || ts.isWhileStatement(st) || ts.isSwitchStatement(st))
          bad.push(`${path.basename(file)}:${line} ${name}: conditional hook`);
      }
      if (containsReturn(st)) returned = true;
    }
  };
  const visit = (n: ts.Node) => {
    let name: string | undefined; let body: ts.Node | undefined;
    if (ts.isFunctionDeclaration(n) && n.name) { name = n.name.text; body = n.body; }
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))) { name = n.name.text; body = n.initializer.body; }
    if (name && /^(use)?[A-Z]/.test(name) && body && ts.isBlock(body)) checkBody(name, body);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return bad;
}

describe('React hooks order guard (prevents React error #310)', () => {
  it('no component calls a hook after an early return or conditionally', () => {
    const all = files().flatMap(findViolations);
    expect(all).toEqual([]);
  });
});
