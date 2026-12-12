const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function catalogue(fetch, wordsUrl, termsUrl) {
  const indexed = ['one', 'two'].map(slug => ({ row: { dataset: { result: slug } }, text: slug }));
  const refreshes = [];
  const page = {
    document: { currentScript: { dataset: { indexUrl: '/search.json?v=123', wordsUrl, termsUrl } } },
    performance, window: {}, setTimeout, fetch, indexed,
    normalize: text => text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase(),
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

test('terms keep substring matches but quoted phrases need the original order', async () => {
  const calls = [];
  const page = catalogue(async url => {
    calls.push(url);
    return { ok: true, json: async () => url === '/words.json'
      ? { words: ['graph', 'wrong', 'perfect'],
          rows: ['one', 'two'].map(slug => ({ slug, gaps: [0, 2], search: 'ΠΣ' })) }
      : [{ slug: 'one', search: 'a perfect graph ΠΣ' }, { slug: 'two', search: 'a graph is perfect ΠΣ' }] };
  }, '/words.json');
  page.search.value = 'perfe graph';
  await page.ensureFullText();
  await page.ensureFullText();
  assert.deepEqual(calls, ['/words.json']);
  assert.ok(page.indexed.every(item => page.matchToken(item, 'perfe')));
  assert.ok(page.indexed.every(item => !page.matchToken(item, 'wrong')));
  assert.ok(page.indexed.every(item => page.matchToken(item, 'πς')));
  assert.ok(page.indexed.every(item => !page.matchToken(item, 'graph perfect')));
  page.search.value = '"perfect graph"';
  await page.ensureFullText();
  assert.deepEqual(page.indexed.map(item => page.matchToken(item, 'perfect graph')), [true, false]);
  page.search.value = 'perfect';
  await page.ensureFullText();
  assert.deepEqual(calls, ['/words.json', '/search.json?v=123']);
});

test('names and numbers use the smallest index and a symbol upgrades it only once', async () => {
  const calls = [];
  const page = catalogue(async url => {
    calls.push(url);
    if (url.startsWith('/search.json')) return { ok: false };
    const words = url === '/terms.json' ? ["#17 3-sat d'arcy x2"] : ["#17 3-sat d'arcy (x2)"];
    return { ok: true, json: async () => ({ words, rows: [
      { slug: 'one', gaps: [0], search: 'Erdős' }, { slug: 'two', gaps: [], search: 'other' },
    ] }) };
  }, '/words.json', '/terms.json');
  for (const value of ["Erdős D'Arcy", '#17', '3-SAT', 'x^2']) {
    page.search.value = value;
    await page.ensureFullText();
    for (const token of page.normalize(value).split(' '))
      assert.deepEqual(page.indexed.map(item => page.matchToken(item, token)), [true, false]);
  }
  assert.deepEqual(calls, ['/terms.json']);
  page.search.value = '(x2)';
  await page.ensureFullText();
  assert.ok(page.matchToken(page.indexed[0], '(x2)'));
  page.search.value = '"missing phrase"';
  const request = page.ensureFullText();
  page.search.value = 'erdos';
  page.count.textContent = '1 of 2 results';
  await page.ensureFullText();
  await request;
  assert.deepEqual(calls, ['/terms.json', '/words.json', '/search.json?v=123']);
  assert.equal(page.count.textContent, '1 of 2 results');
});

test('a quoted query skips the word list and a missing list falls back to the checked index', async () => {
  for (const value of ['"one two"', '＂one two＂', 'one']) {
    const calls = [];
    const page = catalogue(async url => {
      calls.push(url);
      if (url === '/words.json') return { ok: false };
      return { ok: true, json: async () => [
        { slug: 'one', search: 'one two' }, { slug: 'two', search: 'two one' },
      ] };
    }, '/words.json');
    page.search.value = value;
    await page.ensureFullText();
    assert.deepEqual(calls, value === 'one' ? ['/words.json', '/search.json?v=123'] : ['/search.json?v=123']);
    assert.equal(page.matchToken(page.indexed[0], 'one two'), true);
    assert.equal(page.matchToken(page.indexed[1], 'one two'), false);
  }
});

test('clearing a failed word search avoids downloading the larger fallback', async () => {
  const calls = [];
  const page = catalogue(async url => { calls.push(url); return { ok: false }; }, '/words.json');
  const request = page.ensureFullText();
  page.search.value = '';
  page.count.textContent = '2 results';
  await request;
  assert.deepEqual(calls, ['/words.json']);
  assert.equal(page.count.textContent, '2 results');
});

test('invalid word references fall back without mixing entries', async () => {
  const calls = [];
  const page = catalogue(async url => {
    calls.push(url);
    return { ok: true, json: async () => url === '/words.json'
      ? { words: ['wrong'], rows: [
          { slug: 'one', gaps: [0], search: '' }, { slug: 'two', gaps: [1], search: '' },
        ] }
      : [{ slug: 'one', search: 'first' }, { slug: 'two', search: 'second' }] };
  }, '/words.json');
  await page.ensureFullText();
  assert.deepEqual(calls, ['/words.json', '/search.json?v=123']);
  assert.deepEqual(page.indexed.map(item => page.matchToken(item, 'first')), [true, false]);
  assert.ok(page.indexed.every(item => !page.matchToken(item, 'wrong')));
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
