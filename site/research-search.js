// The website build inserts this beside the catalogue's own filter. Its
// visible titles and summaries can be searched while the full text arrives.
const indexUrl = document.currentScript.dataset.indexUrl;
let loading = false, complete = false;

async function loadFullText() {
  const response = await fetch(indexUrl);
  if (!response.ok) throw new Error('Search index unavailable');
  const entries = await response.json();
  if (entries.length !== indexed.length) throw new Error('Catalogue changed');
  let start = performance.now();
  for (const [i, entry] of entries.entries()) {
    if (entry.slug !== indexed[i].row.dataset.result || typeof entry.search !== 'string')
      throw new Error('Catalogue changed');
    entry.search = normalize(entry.search);
    if (performance.now() - start > 6) {
      if (window.scheduler?.yield) await window.scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  // Only expose a complete, matching index, even if a newer edition was
  // published between opening the page and entering a search.
  entries.forEach((entry, i) => { indexed[i].text = entry.search; });
}

function ensureFullText() {
  if (complete) return;
  if (count) count.textContent = 'Searching full text…';
  if (empty) empty.hidden = true;
  if (loading) return;
  loading = true;
  return loadFullText().then(() => {
    complete = true;
    applyFilters(false);
  }, () => {
    loading = false;
    if (search.value.trim() && count) {
      const visible = indexed.filter(item => !item.row.hidden).length;
      count.textContent = 'Full text unavailable. ' + visible +
        (visible === 1 ? ' match' : ' matches') + ' in the listed entries.';
    }
  });
}
