#!/usr/bin/env node
/**
 * Static checks for the two React bugs that a bundler will happily compile
 * but that only fail at runtime, on a user's device.
 *
 * Both checks were written after a crash reached production-shaped code:
 *   "Property 'scanLine' doesn't exist" in ScanQRScreen
 * which a plain undefined-identifier check missed because a
 * `styles.scanLine` member access shadowed the same name.
 *
 *   1. hook order  — a hook called inside a conditional/loop, or after an
 *                    early return. React requires a stable call order, so
 *                    these throw once the branch flips.
 *   2. branch scope — a value used in a return statement but declared only
 *                    inside a branch, so the other path sees `undefined`.
 *
 * Usage: node scripts/check-hooks.js [dir]   (defaults to src)
 * Exits non-zero when problems are found, so it can gate CI.
 */
const path = require('path');
const fs = require('fs');

// @babel/parser and @babel/traverse arrive transitively with @babel/core,
// which is a declared devDependency. If someone trims that tree the checks
// cannot run — say so loudly rather than silently reporting "all clear".
function loadParser() {
  try {
    return {
      parser: require('@babel/parser'),
      traverse: require('@babel/traverse').default,
    };
  } catch (e) {
    console.error('check-hooks: cannot load @babel/parser or @babel/traverse.');
    console.error('Install the dev dependencies first:  npm install');
    console.error(`(${e.message.split('\n')[0]})`);
    process.exit(2);
  }
}

const { parser, traverse } = loadParser();
const HOOKS = /^use[A-Z]/;
const isComponent = (n) => !!n && /^[A-Z]/.test(n);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      walk(p, out);
    } else if (/\.jsx?$/.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

const problems = [];
const add = (file, line, msg) => problems.push(`${file}:${line}  ${msg}`);

function checkFile(file) {
  let ast;
  try {
    ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
  } catch (e) {
    add(file, 0, `does not parse — ${e.message.split('\n')[0]}`);
    return;
  }

  traverse(ast, {
    Function(p) {
      const name = p.node.id?.name
        || (p.parentPath?.isVariableDeclarator() ? p.parentPath.node.id.name : null);
      if (!isComponent(name) && !/^use[A-Z]/.test(name || '')) return;

      // --- 1. early-return tracking -------------------------------------
      let earlyReturnLine = null;
      p.traverse({
        ReturnStatement(r) {
          if (r.getFunctionParent() !== p) return;          // ignore nested fns
          if (!r.parentPath.isBlockStatement()) return;      // arrow body
          if (r.parentPath.parentPath === p) return;         // the final return
          if (!earlyReturnLine) earlyReturnLine = r.node.loc.start.line;
        },
      });

      // --- 2. hook placement --------------------------------------------
      p.traverse({
        CallExpression(c) {
          if (c.getFunctionParent() !== p) return;
          const callee = c.node.callee;
          const hook = callee?.name || callee?.property?.name;
          if (!HOOKS.test(hook || '')) return;

          let guard = null;
          for (let a = c.parentPath; a && a.node !== p.node; a = a.parentPath) {
            if (a.isIfStatement() || a.isConditionalExpression() || a.isLogicalExpression()
              || a.isSwitchStatement() || a.isForStatement()
              || a.isForOfStatement() || a.isWhileStatement()) {
              guard = a.type;
              break;
            }
          }
          if (guard) {
            add(file, c.node.loc.start.line,
              `${name}() calls ${hook} inside ${guard} — hook order changes between renders`);
          }
          if (earlyReturnLine && c.node.loc.start.line > earlyReturnLine) {
            add(file, c.node.loc.start.line,
              `${name}() calls ${hook} after an early return at line ${earlyReturnLine} — unreachable on some paths`);
          }
        },
      });

      // --- 3. values that escape their branch ---------------------------
      const branchLocal = new Map();
      p.traverse({
        VariableDeclarator(v) {
          if (v.getFunctionParent() !== p) return;
          const decl = v.parentPath;
          if (!decl.isVariableDeclaration()) return;
          if (decl.parentPath === p || decl.parentPath.parentPath === p) return;
          const id = v.node.id?.name;
          if (id) branchLocal.set(id, v.node.loc.start.line);
        },
      });
      if (!branchLocal.size) return;

      p.traverse({
        ReturnStatement(r) {
          if (r.getFunctionParent() !== p) return;
          r.traverse({
            ReferencedIdentifier(id) {
              const n = id.node.name;
              if (!branchLocal.has(n)) return;
              if (id.scope.hasBinding(n, true)) return;
              add(file, id.node.loc.start.line,
                `'${n}' used in a return but only declared inside a branch at line ${branchLocal.get(n)}`);
            },
          });
        },
      });
    },
  });
}

const target = process.argv[2] || 'src';
for (const f of walk(target)) checkFile(f);

if (!problems.length) {
  console.log(`✓ no hook-order or branch-scope problems in ${target}`);
  process.exit(0);
}
for (const p of [...new Set(problems)]) console.log('⚠ ' + p);
console.log(`\n${new Set(problems).size} problem(s) found`);
process.exit(1);
