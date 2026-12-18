const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync('site/pgp/index.html', 'utf8');

test('the PGP download matches the published identity and primary fingerprint', t => {
  const { document } = new JSDOM(html).window;
  const file = path.join('site', document.querySelector('a[download]').getAttribute('href'));
  const armor = fs.readFileSync(file, 'utf8');
  assert.match(armor, /^-----BEGIN PGP PUBLIC KEY BLOCK-----/);
  assert.doesNotMatch(armor, /PRIVATE KEY/);

  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pgp-check-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const result = spawnSync('gpg', ['--no-options', '--homedir', home, '--batch', '--no-autostart',
    '--with-colons', '--show-keys', file], { encoding: 'utf8' });
  if (result.error?.code === 'ENOENT') return t.skip('GnuPG is not installed');
  assert.equal(result.status, 0, result.stderr);
  const records = result.stdout.trim().split('\n').map(line => line.split(':'));
  assert.equal(records.filter(r => r[0] === 'pub').length, 1);
  const fingerprint = records.find(r => r[0] === 'fpr')[9];
  assert.equal(document.querySelector('#fingerprint').textContent.replace(/\s/g, ''), fingerprint);
  const email = document.querySelector('a[href^="mailto:"]').textContent;
  assert.deepEqual(records.filter(r => r[0] === 'uid').map(r => r[9]), [`Cinna Davis <${email}>`]);
});

test('copying the fingerprint works with or without clipboard permission', async t => {
  let copied;
  const { window } = new JSDOM(html, { runScripts: 'outside-only' });
  t.after(() => window.close());
  const button = window.document.querySelector('#copy');
  assert.ok(button.hidden);
  window.navigator.clipboard = { writeText: async value => { copied = value; } };
  window.eval(window.document.querySelector('script:not([type])').textContent);
  assert.ok(!button.hidden);
  button.click();
  await new Promise(setImmediate);
  assert.equal(copied, window.document.querySelector('#fingerprint').textContent.replace(/ /g, ''));
  const status = window.document.querySelector('output');
  assert.equal(status.textContent, 'Copied');
  window.navigator.clipboard.writeText = async () => { throw new Error('Permission denied'); };
  button.click();
  await new Promise(setImmediate);
  assert.match(status.textContent, /manually/);
});
