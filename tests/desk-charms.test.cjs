const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('each desk detail is listed once', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'site', 'desk-charms.js'), 'utf8');
  const modules = [...source.matchAll(/import\('\.\/(charm-[a-z0-9-]+\.js)\?v=\d+'\)/g)].map(match => match[1]);
  assert.ok(modules.length > 10, 'the details list was found');
  assert.deepEqual(modules.filter((name, index) => modules.indexOf(name) !== index), [], 'a detail listed twice is built twice on the desk');
});
