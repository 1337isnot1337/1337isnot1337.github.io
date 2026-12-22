const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function bookCorners(book, side, placeBook) {
  const { x, y, rotZ } = placeBook(book, side);
  const c = Math.cos(rotZ), s = Math.sin(rotZ);
  const ht = book.t / 2, h = book.h;
  return [
    [-ht, 0], [ht, 0], [ht, h], [-ht, h],
  ].map(([lx, ly]) => [x + lx * c - ly * s, y + lx * s + ly * c]);
}

function makeSpecs(count, narrow) {
  const proofX = narrow ? -.60 : -1.12;
  const titles = ['War', 'Graph theory', 'Proofs', 'Sequences'];
  return Array.from({ length: count }, (_, i) => ({
    name: 'shelf-book-' + i,
    x: proofX - (narrow ? .84 : 1.08) - i * .27,
    y: 1.52,
    height: .94 + i * .064,
    thickness: .23,
    restTilt: i === 0 ? -.075 : 0,
    title: titles[i],
  }));
}

test('charm-shelf-books is registered lazily in desk-charms.js', () => {
  const charms = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charms, /import\(['"]\.\/charm-shelf-books\.js\?v=\d+['"]\)/);
});

test('a shelf book only takes a drag from the camera when it can lean', async () => {
  const { default: shelfBooks } = await import('../site/charm-shelf-books.js');
  const details = new Map(makeSpecs(2, true).map(book => [book.name, { userData: { book } }]));
  let reduced = true, redraws = 0;
  const books = shelfBooks({
    model: { details, lamp: { position: { x: 2 } } },
    reduced: () => reduced,
    redraw: () => redraws++,
  });
  assert.equal(books.drag('shelf-book-0', .12), false);
  assert.equal(redraws, 0);
  reduced = false;
  assert.equal(books.drag('shelf-book-0', .12), true);
  assert.equal(redraws, 1);
});

test('corner pivot keeps every companion grounded on the shelf at every angle', async () => {
  const { placeBook } = await import('../site/charm-shelf-books.js');
  const book = { x: -2.20, y: 1.52, t: .23, h: .94, a: 0, slide: 0 };
  for (const side of [-1, 1]) {
    for (let a = -.4; a <= Math.PI / 2; a += .07) {
      book.a = a;
      const ys = bookCorners(book, side, placeBook).map(p => p[1]);
      const minY = Math.min(...ys);
      assert.ok(Math.abs(minY - 1.52) < 1e-9, `side=${side} a=${a} minY=${minY}`);
    }
  }
});

test('pull-out cascade leans and settles without book overlap, shelf escape, or hitting War cards across all row sizes', async () => {
  const {
    placeBook, bookRect, boxesClearance, createShelfRow, stepShelfRow, stepWarCards,
  } = await import('../site/charm-shelf-books.js');

  const cases = [
    { label: 'wide full (4)', count: 4, narrow: false, cardsLeft: -.595, plantRight: -3.35 },
    { label: 'wide thinShelves (2)', count: 2, narrow: false, cardsLeft: -.595, plantRight: -3.35 },
    { label: 'narrow full (2)', count: 2, narrow: true, cardsLeft: -.429, plantRight: -1.92 },
    { label: 'narrow thinShelves (1)', count: 1, narrow: true, cardsLeft: -.429, plantRight: -1.92 },
  ];

  for (const cfg of cases) {
    const row = createShelfRow(makeSpecs(cfg.count, cfg.narrow), {
      side: -1,
      narrow: cfg.narrow,
      maxOutwardA: cfg.narrow ? -.09 : -.17,
      maxAgainstVolume: cfg.narrow ? .096 : .136,
      maxSlide0: cfg.narrow ? .095 : 0,
    });
    const cards = { angle: 0, vel: 0, wasMoving: false };
    row.pulledOut = true;

    let settledAt = -1;
    for (let step = 0; step < 180; step++) {
      const r = stepShelfRow(row, 1 / 60, false);
      const cr = stepWarCards(cards, true, row.returnProgress, 1 / 60, false);
      for (let i = 0; i < row.books.length; i++) {
        const corners = bookCorners(row.books[i], -1, placeBook);
        const minY = Math.min(...corners.map(p => p[1]));
        const maxX = Math.max(...corners.map(p => p[0]));
        const minX = Math.min(...corners.map(p => p[0]));
        assert.ok(minY >= 1.52 - 1e-6, `${cfg.label}: book ${i} dipped below shelf (${minY})`);
        assert.ok(maxX < cfg.cardsLeft - .03, `${cfg.label}: book ${i} reached ${maxX} near War cards (${cfg.cardsLeft})`);
        assert.ok(minX > cfg.plantRight, `${cfg.label}: book ${i} hit plant (${minX} <= ${cfg.plantRight})`);
        if (i + 1 < row.books.length) {
          const gap = boxesClearance(bookRect(row.books[i], -1), bookRect(row.books[i + 1], -1));
          assert.ok(gap >= -1e-4, `${cfg.label}: books ${i} & ${i + 1} overlapped (${gap})`);
        }
      }
      if (!r.moving && !cr.moving && settledAt < 0) settledAt = step / 60;
    }

    assert.ok(settledAt > 0 && settledAt < 1.8, `${cfg.label}: settled in ${settledAt}s`);
    assert.ok(Math.abs(row.books[0].a - Math.PI / 2) < .01, `${cfg.label}: War settled flat`);
    assert.ok(cards.angle < -1.35, `${cfg.label}: War cards laid flat on shelf (${cards.angle})`);

    // Return Solved Conjectures and confirm every book stands upright again and settles cleanly.
    row.pulledOut = false;
    row.returnProgress = 0;
    let returnedAt = -1;
    for (let step = 0; step < 180; step++) {
      const r = stepShelfRow(row, 1 / 60, false);
      const cr = stepWarCards(cards, false, row.returnProgress, 1 / 60, false);
      for (let i = 0; i + 1 < row.books.length; i++) {
        const gap = boxesClearance(bookRect(row.books[i], -1), bookRect(row.books[i + 1], -1));
        assert.ok(gap >= -1e-4, `${cfg.label} return: books ${i} & ${i + 1} overlapped (${gap})`);
      }
      if (!r.moving && !cr.moving && returnedAt < 0) returnedAt = step / 60;
    }
    assert.ok(returnedAt > 0 && returnedAt < 1.6, `${cfg.label}: returned in ${returnedAt}s`);
    for (let i = 0; i < row.books.length; i++) {
      assert.ok(Math.abs(row.books[i].a - row.books[i].restA) < 1e-4, `${cfg.label}: book ${i} upright again`);
      assert.equal(row.books[i].slide, 0, `${cfg.label}: book ${i} base slide reset`);
    }
    assert.equal(cards.angle, 0, `${cfg.label}: War cards back upright`);
  }
});

test('direct domino nudge ripples through companions without overlap and settles upright, while reduced motion snaps', async () => {
  const {
    bookRect, boxesClearance, createShelfRow, nudgeBook, stepShelfRow,
  } = await import('../site/charm-shelf-books.js');

  const row = createShelfRow(makeSpecs(4, false), {
    side: -1, narrow: false, maxOutwardA: -.17, maxAgainstVolume: .136,
  });
  nudgeBook(row, 0, -4.2);
  let maxGraphTilt = 0, moving = true;
  for (let step = 0; step < 180; step++) {
    const res = stepShelfRow(row, 1 / 60, false);
    moving = res.moving;
    maxGraphTilt = Math.max(maxGraphTilt, Math.abs(row.books[1].a));
    for (let i = 0; i + 1 < row.books.length; i++) {
      const gap = boxesClearance(bookRect(row.books[i], -1), bookRect(row.books[i + 1], -1));
      assert.ok(gap >= -1e-4, `domino step ${step}: books ${i} & ${i + 1} overlapped (${gap})`);
    }
  }
  assert.ok(maxGraphTilt > .01, `War nudge transferred momentum to Graph theory (${maxGraphTilt})`);
  assert.equal(moving, false, 'row settles to zero frames');
  for (const b of row.books) assert.ok(Math.abs(b.a - b.restA) < 1e-4);

  // Reduced motion snaps immediately on pull-out and return.
  row.pulledOut = true;
  const rOut = stepShelfRow(row, 1 / 60, true);
  assert.equal(rOut.moving, false);
  assert.ok(Math.abs(row.books[0].a - Math.PI / 2) < 1e-4);
  row.pulledOut = false;
  const rBack = stepShelfRow(row, 1 / 60, true);
  assert.equal(rBack.moving, false);
  for (const b of row.books) assert.ok(Math.abs(b.a - b.restA) < 1e-4);
});

test('right bay companions (Field notes & Mechanics) stay in their bay and return cleanly', async () => {
  const {
    placeBook, bookRect, boxesClearance, createShelfRow, stepShelfRow,
  } = await import('../site/charm-shelf-books.js');

  const row = createShelfRow([
    { name: 'shelf-right-0', x: 2.37, y: 1.52, height: 1.03, thickness: .26, restTilt: 0 },
    { name: 'shelf-right-1', x: 2.68, y: 1.52, height: .96, thickness: .25, restTilt: .045 },
  ], { side: 1, narrow: false, maxOutwardA: -.07, maxAgainstVolume: .09 });

  row.pulledOut = true;
  for (let step = 0; step < 150; step++) {
    stepShelfRow(row, 1 / 60, false);
    const gap = boxesClearance(bookRect(row.books[0], 1), bookRect(row.books[1], 1));
    assert.ok(gap >= -1e-4, `right bay overlap ${gap}`);
    const maxX = Math.max(...bookCorners(row.books[1], 1, placeBook).map(p => p[0]));
    assert.ok(maxX < 2.90, `Mechanics stayed in its bay (${maxX})`);
  }
  assert.ok(Math.abs(row.books[0].a - Math.PI / 2) < .01);
  assert.ok(row.books[1].a > .75, `Mechanics leaned onto Field notes (${row.books[1].a})`);

  row.pulledOut = false;
  row.returnProgress = 0;
  for (let step = 0; step < 150; step++) stepShelfRow(row, 1 / 60, false);
  assert.ok(Math.abs(row.books[0].a) < 1e-4);
  assert.ok(Math.abs(row.books[1].a - .045) < 1e-4);
});
