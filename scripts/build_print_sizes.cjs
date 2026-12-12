// Offline only. Keep the original prints and the existing 420 and 640 px editions.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const assets = path.join(__dirname, '../site/assets');
function resize(source, originalWidth, widths, folder = '') {
  for (const width of widths) {
    const output = path.join(path.dirname(source), folder, width + '-' + path.basename(source));
    // Always resize from the full decode to preserve the fine threads and print grain.
    execFileSync('vips', ['resize', source,
      output + '[Q=90,effort=6,smart-subsample=true,strip]', String(width / originalWidth), '--kernel', 'lanczos3']);
  }
}

for (const file of fs.globSync('prints/*.webp', { cwd: assets })) {
  resize(path.join(assets, file), 840, [280, 320, 448, 504, 560, 736, 800], 'shelf');
}
resize(path.join(assets, 'studio/reefscape.webp'), 1440, [448, 560, 672, 768, 960, 1152]);
resize(path.join(assets, 'studio/night-mail.webp'), 1200, [432, 720, 936]);
