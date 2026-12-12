// The website build inserts this beside the catalogue's own filter. Its
// visible titles and summaries can be searched while the full text arrives.
const { indexUrl, wordsUrl } = document.currentScript.dataset;
let loading = false, loaded = null;

function matchToken(item, token) {
  // A phrase must never match just because two words sort next to each other.
  const text = item.words && !token.includes(' ') ? item.words : item.text;
  return text.includes(token);
}

async function loadIndex(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Search index unavailable');
  const data = await response.json();
  const entries = url === wordsUrl ? data.rows : data;
  if (entries.length !== indexed.length) throw new Error('Catalogue changed');
  let start = performance.now();
  for (const [i, entry] of entries.entries()) {
    if (entry.slug !== indexed[i].row.dataset.result || typeof entry.search !== 'string')
      throw new Error('Catalogue changed');
    entry.search = normalize(entry.search);
    if (url === wordsUrl) {
      let id = 0;
      const words = entry.gaps.map(gap => {
        id += gap;
        if (!Number.isInteger(gap) || gap < 0 || typeof data.words[id] !== 'string')
          throw new Error('Catalogue changed');
        return data.words[id];
      });
      entry.search = words.join(' ') + ' ' + entry.search;
    }
    if (performance.now() - start > 6) {
      if (window.scheduler?.yield) await window.scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  // Only expose a complete, matching index, even if a newer edition was
  // published between opening the page and entering a search.
  entries.forEach((entry, i) => {
    if (url === wordsUrl) indexed[i].words = entry.search;
    else {
      indexed[i].text = entry.search;
      indexed[i].words = null;
    }
  });
  loaded = url;
}

// Start the ordered index on the opening quote, including a half-typed phrase.
const requestedIndex = () => wordsUrl && !normalize(search.value).includes('"') ? wordsUrl : indexUrl;
function ensureFullText() {
  const url = requestedIndex();
  if (loaded === indexUrl || loaded === url) return;
  if (count) count.textContent = 'Searching full text…';
  if (empty) empty.hidden = true;
  if (loading) return;
  loading = true;
  // A cached page can outlive its versioned word list.
  let request = loadIndex(url);
  if (url === wordsUrl) request = request.catch(error => {
    if (!search.value.trim()) throw error;
    return loadIndex(indexUrl);
  });
  return request.then(() => {
    loading = false;
    applyFilters(false);
  }, () => {
    loading = false;
    if (search.value.trim() && count && loaded !== requestedIndex()) {
      const visible = indexed.filter(item => !item.row.hidden).length;
      count.textContent = 'Full text unavailable. ' + visible +
        (visible === 1 ? ' match' : ' matches') + ' in the listed entries.';
    }
  });
}
