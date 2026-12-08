const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

test('winter window frost only loads in northern-winter months (Dec–Feb)', async () => {
  const charms = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  const line = charms.split('\n').find(row => row.includes('charm-winter-window.js'));
  assert.ok(line, 'desk-charms.js lists charm-winter-window.js');
  const expr = line.trim().replace(/,$/, '');
  const fetched = [];
  const check = new Function('importFn', `return ${expr.replace('import(', 'importFn(')};`);
  const loader = check(spec => { fetched.push(spec); return { default() {} }; });

  const realGetMonth = Date.prototype.getMonth;
  try {
    for (let month = 0; month < 12; month++) {
      fetched.length = 0;
      Date.prototype.getMonth = () => month;
      const result = loader();
      const winter = month === 11 || month === 0 || month === 1;
      assert.equal(fetched.length, winter ? 1 : 0, `month ${month} fetch`);
      assert.equal(typeof result.default, 'function', `month ${month} returns a module shape`);
    }
    const { default: mount } = await import('../site/charm-winter-window.js');
    for (const month of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      Date.prototype.getMonth = () => month;
      assert.equal(mount({}), undefined, `month ${month} adds nothing`);
    }
  } finally {
    Date.prototype.getMonth = realGetMonth;
  }
});
