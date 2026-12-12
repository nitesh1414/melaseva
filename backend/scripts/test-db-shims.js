#!/usr/bin/env node
/**
 * Test-harness shims for @rckflr/easydb-server.
 *
 * The in-memory/sqlite adapters used for local + CI testing are not full
 * MongoDB implementations. These patches close the gaps that matter for this
 * app so tests exercise the same behaviour as production:
 *
 *  1. BSON normalisation — ObjectId/Date values are stored as hex/ISO strings
 *     (the adapters otherwise keep raw instances and mongoose fails to
 *     hydrate them: "Cannot read properties of undefined (reading 'options')").
 *  2. 2dsphere validation — geo collections reject an incomplete GeoJSON
 *     Point exactly like real MongoDB's "Can't extract geo keys".
 *  3. $setOnInsert / isInsert — upserts apply $setOnInsert only when creating
 *     the document, and report isInsert to the driver.
 *
 * Run after `npm install` (it is idempotent):
 *   node scripts/test-db-shims.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'node_modules', '@rckflr', 'easydb-server', 'src');
const DB = path.join(root, 'storage', 'database-manager.js');
const UP = path.join(root, 'query', 'updater.js');
const CR = path.join(root, 'commands', 'crud.js');
const MT = path.join(root, 'query', 'matcher.js');

for (const f of [DB, UP, CR, MT]) {
  if (!fs.existsSync(f)) {
    console.error(`✗ @rckflr/easydb-server not installed (missing ${f})`);
    process.exit(1);
  }
}

// ── shim 1 + 2 ──────────────────────────────────────────────────────────
let db = fs.readFileSync(DB, 'utf8');
if (!db.includes('normaliseIds')) {
  const anchor = 'class DatabaseManager {';
  const shim = `// ── SHIM 1+2 (test harness): BSON normalisation + 2dsphere validation
const GEO_COLLECTIONS = ['assets', 'complaints', 'facilities', 'qrcodes'];

function normaliseIds(value) {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(normaliseIds);
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString();
    if (value._bsontype === 'ObjectId' && value.id) return Buffer.from(value.id).toString('hex');
    const out = {};
    for (const k of Object.keys(value)) out[k] = normaliseIds(value[k]);
    return out;
  }
  return value;
}

function assertGeoKeys(collName, doc) {
  if (!GEO_COLLECTIONS.includes(String(collName).toLowerCase())) return;
  const loc = doc && doc.location;
  if (loc === undefined || loc === null) return;
  const c = loc.coordinates;
  const valid = loc.type === 'Point' && Array.isArray(c) && c.length === 2 &&
    typeof c[0] === 'number' && typeof c[1] === 'number' &&
    Number.isFinite(c[0]) && Number.isFinite(c[1]);
  if (!valid) {
    const err = new Error("Can't extract geo keys: unknown GeoJSON type: " + JSON.stringify(loc));
    err.code = 16755;
    throw err;
  }
}

class DatabaseManager {`;
  db = db.replace(anchor, shim);
  db = db.replace(
    '  async insert(dbName, collName, documents) {',
    `  async insert(dbName, collName, documents) {
    for (let i = 0; i < documents.length; i++) documents[i] = normaliseIds(documents[i]);
    for (const d of documents) assertGeoKeys(collName, d);`,
  );
  fs.writeFileSync(DB, db);
  console.log('✓ shim 1+2: BSON normalisation + 2dsphere validation');
} else {
  console.log('· shim 1+2 already applied');
}

// ── shim 3 ──────────────────────────────────────────────────────────────
let up = fs.readFileSync(UP, 'utf8');
if (!up.includes('$setOnInsert')) {
  up = up.replace(
    'export function compileUpdate(update) {',
    `export function compileUpdate(update, isInsert = false) {
  // ── SHIM 3: $setOnInsert applies only when creating the document
  if (update && update.$setOnInsert) {
    const { $setOnInsert, ...rest } = update;
    if (!isInsert) return compileUpdate(rest, false);
    const base = compileUpdate(rest, true);
    return (doc) => ({ ...base(doc), ...$setOnInsert });
  }
`,
  );
  fs.writeFileSync(UP, up);
  console.log('✓ shim 3: $setOnInsert');
} else {
  console.log('· shim 3 already applied');
}

// ── shim 4 ──────────────────────────────────────────────────────────────
let cr = fs.readFileSync(CR, 'utf8');
if (!cr.includes('isInsert: true')) {
  cr = cr.replace(
    '      const updateFn = compileUpdate(update);',
    '      const updateFn = compileUpdate(update, true); // SHIM 4: upsert creates the doc',
  );
  cr = cr.replace(
    "        lastErrorObject: { n: 1, updatedExisting: false, upserted: outputDoc._id },",
    "        lastErrorObject: { n: 1, updatedExisting: false, upserted: outputDoc._id, isInsert: true }, // SHIM 4",
  );
  fs.writeFileSync(CR, cr);
  console.log('✓ shim 4: upsert isInsert');
} else {
  console.log('· shim 4 already applied');
}

// ── shim 5 ──────────────────────────────────────────────────────────────
// Range comparisons against dates. Documents come back from the sqlite
// adapter with dates as ISO **strings**, so `createdAt: { $gte: new Date() }`
// compares string-to-Date and is silently always false — date-filtered
// queries (the dashboard range picker, report windows) returned zero rows.
// Coerce both sides to a timestamp whenever either is a Date or a date-looking
// ISO string.
let mt = fs.readFileSync(MT, 'utf8');
if (!mt.includes('SHIM 5')) {
  const anchor = `function normalizeCompare(val) {
  if (val instanceof ObjectId) return val.toHexString();
  return val;
}`;
  const replacement = `const ISO_DATE = /^\\d{4}-\\d{2}-\\d{2}([T ]\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}:?\\d{2})?)?$/;

/** Comparable form of a value: ObjectIds as hex, dates as epoch millis. */
function normalizeCompare(val) {
  if (val instanceof ObjectId) return val.toHexString();
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string' && ISO_DATE.test(val)) {
    const t = Date.parse(val);
    if (!Number.isNaN(t)) return t;
  }
  return val;
}

/** SHIM 5: coerce both sides so a Date never meets a stored ISO string. */
function comparable(val) {
  const n = normalizeCompare(val);
  return n;
}`;
  if (mt.includes(anchor)) {
    mt = mt.replace(anchor, replacement);
    // route every range operator through comparable() on both sides
    mt = mt.replace(/val > normalizeCompare\(operand\)/g, 'comparable(val) > comparable(operand)');
    mt = mt.replace(/val >= normalizeCompare\(operand\)/g, 'comparable(val) >= comparable(operand)');
    mt = mt.replace(/val < normalizeCompare\(operand\)/g, 'comparable(val) < comparable(operand)');
    mt = mt.replace(/val <= normalizeCompare\(operand\)/g, 'comparable(val) <= comparable(operand)');
    mt = mt.replace('module.exports = {', 'module.exports = { comparable,');
    fs.writeFileSync(MT, mt);
    console.log('✓ shim 5: date-range comparison');
  } else {
    console.log('! shim 5 anchor not found — inspect ' + MT);
  }
} else {
  console.log('· shim 5 already applied');
}


// ── shim 6 ──────────────────────────────────────────────────────────────
// $regex ignores a sibling $options, so a case-insensitive search such as
// { $regex: 'water', $options: 'i' } is evaluated case-SENSITIVELY. A search
// then returns rows from find() while countDocuments() reports 0, and the list
// shows "0-0 of 0" next to a visible row.
//
// compileFieldCondition() iterates the operator keys in order, so the $regex
// branch can read $options from the enclosing field spec if we make it visible.
mt = fs.readFileSync(MT, 'utf8');
if (!mt.includes('SHIM 6')) {
  const pairs = [
    [
      "    case '$regex': {\n      const flags = operand instanceof RegExp ? operand.flags : '';",
      "    case '$regex': { // SHIM 6\n      const flags = operand instanceof RegExp ? operand.flags : currentOptions;",
    ],
    [
      'function compileOperator(field, op, operand) {',
      "let currentOptions = ''; // SHIM 6\n\nfunction compileOperator(field, op, operand) {",
    ],
    [
      '  const ops = [];\n  for (const [op, operand] of Object.entries(condition)) {',
      "  currentOptions = typeof condition.$options === 'string' ? condition.$options : ''; // SHIM 6\n  const ops = [];\n  for (const [op, operand] of Object.entries(condition)) {",
    ],
  ];
  let ok = true;
  for (const [a, b] of pairs) {
    if (!mt.includes(a)) {
      ok = false;
      console.log('! shim 6 anchor missing: ' + a.split('\n')[0]);
      break;
    }
    mt = mt.replace(a, b);
  }
  if (ok) {
    fs.writeFileSync(MT, mt);
    console.log('✓ shim 6: $regex honours $options');
  }
} else {
  console.log('· shim 6 already applied');
}

console.log('\nTest DB shims ready.');
