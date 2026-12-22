const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const script = fs.readFileSync('site/research-notes/notes.js', 'utf8');
const note = (title, date) => `<li><a href="/x/">${title}</a><span class="note-details">docs/${title.toLowerCase().replaceAll(' ', '-')}.md <time datetime="${date}">${date}</time></span></li>`;
const section = (id, notes) => `<section class="notes-section" id="${id}"><h2>${id} <small>${notes.length}</small></h2><ul>${notes.join('')}</ul></section>`;

function open(t, query = '') {
  const dom = new JSDOM(`<nav class="notes-jump"><a href="#one">One <small>3</small></a><a href="#two">Two <small>1</small></a></nav>
    <form class="notes-tools" hidden><input type="search" name="q"><input type="checkbox" name="newest"><output></output></form>
    <div class="notes-sections">${section('one', [note('Alpha bound', '2026-11-19'), note('Erdős gap', '2026-12-20'), note('Gap check', '2026-12-01')])}
    ${section('two', [note('Lean receipt', '2026-12-05')])}</div>`,
  { url: 'https://itsdavis.com/research-notes/' + query, runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  dom.window.eval(script);
  const { document: d } = dom.window, form = d.querySelector('form');
  return { window: dom.window, d, form,
    type(value) { form.elements.q.value = value; form.elements.q.dispatchEvent(new dom.window.Event('input', { bubbles: true })); },
    titles: () => [...d.querySelectorAll('li:not([hidden]) a')].filter(a => !a.closest('section').hidden).map(a => a.textContent) };
}

test('every word narrows the notes, accents do not matter, and empty groups step aside', t => {
  const { window, d, form, type, titles } = open(t);
  assert.equal(form.hidden, false);
  type('erdos gap');
  assert.deepEqual(titles(), ['Erdős gap']);
  assert.equal(d.querySelector('#two').hidden, true);
  assert.equal(d.querySelector('.notes-jump a[href="#two"]').hidden, true);
  assert.equal(d.querySelector('#one small').textContent, '1');
  assert.equal(d.querySelector('output').textContent, '1 of 4 notes');
  assert.equal(window.location.search, '?q=erdos+gap');
  type('nothing like this');
  assert.equal(d.querySelector('output').textContent, 'No notes match “nothing like this”.');
  form.elements.q.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(titles().length, 4);
  assert.equal(d.querySelector('output').textContent, '');
  assert.equal(window.location.search, '');
  assert.equal(d.querySelector('#one small').textContent, '3');
});

test('newest first can be undone, and an address restores the filter and order', t => {
  const { window, form, titles } = open(t);
  const before = titles();
  form.elements.newest.click();
  assert.deepEqual(titles(), ['Erdős gap', 'Gap check', 'Alpha bound', 'Lean receipt']);
  assert.equal(window.location.search, '?newest');
  form.elements.newest.click();
  assert.deepEqual(titles(), before);
  assert.deepEqual(open(t, '?q=gap&newest').titles(), ['Erdős gap', 'Gap check']);
});

test('slash reaches the field from the page but still types inside it', t => {
  const { window, d, form } = open(t);
  const press = target => { const event = new window.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }); target.dispatchEvent(event); return event.defaultPrevented; };
  assert.equal(press(d.body), true);
  assert.equal(d.activeElement, form.elements.q);
  assert.equal(press(form.elements.q), false);
});
