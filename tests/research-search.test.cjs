const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function catalogue(fetch) {
  const indexed = ['one', 'two'].map(slug => ({ row: { dataset: { result: slug } }, text: slug }));
  const refreshes = [];
  const page = {
    document: { currentScript: { dataset: { indexUrl: '/search.json?v=123' } } },
    performance, window: {}, setTimeout, fetch, indexed, normalize: text => text.toLowerCase(),
    search: { value: 'first' }, count: {}, empty: {},
    applyFilters(updateUrl) { refreshes.push([page.search.value, updateUrl]); },
    refreshes,
  };
  vm.runInNewContext(fs.readFileSync('site/research-search.js', 'utf8'), page);
  return page;
}

test('a single full-text request refilters the current query without changing history', async () => {
  const calls = [];
  const page = catalogue(async url => {
    calls.push(url);
    return { ok: true, json: async () => [{ slug: 'one', search: 'FIRST' }, { slug: 'two', search: 'SECOND' }] };
  });
  const loaded = page.ensureFullText();
  page.search.value = 'second';
  page.ensureFullText();
  assert.equal(page.empty.hidden, true);
  await loaded;
  page.ensureFullText();
  assert.deepEqual(calls, ['/search.json?v=123']);
  assert.deepEqual(page.refreshes, [['second', false]]);
  assert.deepEqual(page.indexed.map(entry => entry.text), ['first', 'second']);
});

test('an interrupted or mismatched search leaves the listings intact and allows a retry', async () => {
  const replies = [
    { ok: false },
    { ok: true, json: async () => [{ slug: 'one', search: 'FIRST' }, { slug: 'other', search: 'wrong' }] },
    { ok: true, json: async () => [{ slug: 'one', search: 'FIRST' }, { slug: 'two', search: 'SECOND' }] },
  ];
  const page = catalogue(async () => replies.shift());
  const loading = page.ensureFullText();
  page.indexed[1].row.hidden = true;
  await loading;
  assert.match(page.count.textContent, /1 match in the listed entries/);
  const retry = page.ensureFullText();
  page.search.value = '';
  page.count.textContent = '2 results';
  await retry;
  assert.equal(page.count.textContent, '2 results');
  assert.deepEqual(page.indexed.map(entry => entry.text), ['one', 'two']);
  assert.deepEqual(page.refreshes, []);
  page.search.value = 'first';
  await page.ensureFullText();
  assert.deepEqual(page.refreshes, [['first', false]]);
});
