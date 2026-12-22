(() => {
  const form = document.querySelector('.notes-tools');
  if (!form) return;
  const field = form.elements.q, newest = form.elements.newest, status = form.querySelector('output');
  const plain = text => text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const groups = [...document.querySelectorAll('.notes-section')].map(section => ({
    section, list: section.querySelector('ul'), count: section.querySelector('small'),
    link: document.querySelector('.notes-jump a[href="#' + section.id + '"]'),
    notes: [...section.querySelectorAll('li')].map(row => ({
      row, text: plain(row.textContent), date: row.querySelector('time')?.dateTime || '',
    })),
  }));
  const total = groups.reduce((sum, group) => sum + group.notes.length, 0);

  function filter() {
    const words = plain(field.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const { section, count, link, notes } of groups) {
      let matches = 0;
      for (const { row, text } of notes) {
        row.hidden = !words.every(word => text.includes(word));
        if (!row.hidden) matches++;
      }
      section.hidden = matches === 0;
      count.textContent = matches;
      if (link) {
        link.hidden = matches === 0;
        link.querySelector('small').textContent = matches;
      }
      shown += matches;
    }
    status.textContent = !words.length ? '' : shown ? shown + ' of ' + total + ' notes' : 'No notes match “' + field.value.trim() + '”.';
  }
  function order() {
    for (const { list, notes } of groups) {
      // Sorting is stable, so notes from one day stay in title order.
      const rows = newest.checked ? [...notes].sort((a, b) => b.date.localeCompare(a.date)) : notes;
      list.append(...rows.map(note => note.row));
    }
  }
  function remember() {
    const address = new URL(location.href), query = field.value.trim();
    if (query) address.searchParams.set('q', query); else address.searchParams.delete('q');
    if (newest.checked) address.searchParams.set('newest', ''); else address.searchParams.delete('newest');
    history.replaceState(history.state, '', address.href.replace('newest=', 'newest'));
  }
  function change() {
    filter();
    remember();
    // The bar follows the reader down the page. A new filter starts again from its first match.
    if (form.getBoundingClientRect().top <= 0) document.querySelector('.notes-sections').scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  const address = new URLSearchParams(location.search);
  if (!field.value) field.value = address.get('q') || '';
  newest.checked ||= address.has('newest');
  form.hidden = false;
  if (newest.checked) order();
  if (field.value) filter();
  field.addEventListener('input', change);
  newest.addEventListener('change', () => { order(); remember(); });
  form.addEventListener('submit', event => event.preventDefault());
  field.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !field.value) return;
    event.preventDefault();
    field.value = '';
    change();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, textarea, select')) return;
    event.preventDefault();
    field.focus();
    field.select();
  });
})();
