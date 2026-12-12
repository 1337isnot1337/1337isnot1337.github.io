// Offline only. Keep the original prints and the existing 420 and 640 px editions.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const prints = path.join(__dirname, '../site/assets/prints');
for (const file of fs.globSync('*.webp', { cwd: prints })) {
  for (const width of [280, 448, 560]) {
    const output = path.join(prints, 'shelf', width + '-' + file);
    // Resize from the full 840 px decode to preserve the fine threads and print grain.
    execFileSync('vips', ['resize', path.join(prints, file),
      output + '[Q=90,effort=6,smart-subsample=true,strip]', String(width / 840), '--kernel', 'lanczos3']);
  }
}
