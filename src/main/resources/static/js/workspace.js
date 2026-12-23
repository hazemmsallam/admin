(() => {
  const byId = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  for (const link of all('.topbar nav a')) {
    const path = new URL(link.href).pathname;
    if (location.pathname === path || location.pathname.startsWith(path+'/')) {
      link.setAttribute('aria-current','page');
    }
  }
  const sections = all('[data-section-caption]');
  const labels = HallSectionIdentity.captions(sections.map(el => ({
    id: el.dataset.sectionId, name: el.textContent
  })));
  sections.forEach((el,i) => el.textContent = labels[i]);

  const avatar = document.querySelector('.avatar');
  if (avatar) avatar.textContent = document.querySelector('.account strong').textContent.trim().slice(0,1).toUpperCase();

  const reveal = byId('reveal');
  reveal?.addEventListener('click', () => {
    const visible = byId('password').type === 'password';
    byId('password').type = visible ? 'text' : 'password';
    reveal.setAttribute('aria-pressed', String(visible));
    reveal.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  });

  let formatDate, formatTime;
  const when = (date, short=false) => formatDate.format(date) +
      (short ? '' : ' · ' + formatTime.format(date) + ' UTC');
  function formatDates() {
    const locale = document.documentElement.lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB';
    formatDate = new Intl.DateTimeFormat(locale, {
      day:'numeric', month:'short', year:'numeric', timeZone:'UTC'
    });
    formatTime = new Intl.DateTimeFormat(locale, {
      hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'UTC'
    });
    for (const time of all('.dashboard time[datetime], #event-cards time[datetime]')) {
      const date = Date.parse(time.dateTime);
      if (Number.isFinite(date)) time.textContent = when(date, !!time.closest('.event-row'));
    }
  }
  formatDates();
  document.addEventListener('adminlanguagechange', formatDates);
  const slides = all('.spot-item');
  let active = 0;
  all('.slide-switch button').forEach((button, index) => {
    button.addEventListener('click', () => {
      slides[active].hidden = true;
      active = (active + (index ? 1 : -1) + slides.length) % slides.length;
      slides[active].hidden = false;
      byId('spot-index').textContent = active+1;
    });
  });

  for (const img of all('.event-cover img, .thumbnail img')) {
    img.addEventListener('error', () => img.hidden = true);
    if (img.complete && !img.naturalWidth) img.hidden = true;
  }
  if (byId('preview-title')) {
    const input = id => byId(id).value.trim();
    const update = () => {
      const field = (id, value, fallback) => {
        byId(id).translate = !value;
        byId(id).textContent = value || fallback;
      };
      field('preview-title', input('name'), 'Event name');
      field('preview-category', input('category'), 'Category');
      byId('preview-cover').dataset.category = input('category');
      field('preview-tagline', input('tagline'), '');
      field('preview-hall', input('hallId') && byId('hallId').selectedOptions[0].textContent, 'Choose a hall');
      const date = Date.parse(input('startAt')+'Z');
      byId('preview-date').textContent = Number.isFinite(date) ? when(date) : 'Set a date';
    };
    const image = byId('live-poster');
    const syncImage = () => {
      image.hidden = true;
      const src = byId('posterPreview').getAttribute('src');
      if (src) image.src = src;
      else image.removeAttribute('src');
    };
    image.addEventListener('load', () => image.hidden = false);
    new MutationObserver(syncImage).observe(byId('posterPreview'), {attributes:true,attributeFilter:['src']});
    byId('name').form.addEventListener('input', update);
    document.addEventListener('adminlanguagechange', update);
    update();
    syncImage();
  }

  const cards = byId('event-cards') || document.querySelector('.hall-grid');
  if (cards) {
    const isEvents = !!byId('event-cards');
    const input = byId(isEvents ? 'event-search' : 'hall-search');
    const filter = byId(isEvents ? 'event-status' : 'hall-kind');
    const order = byId('event-order');
    const tiles = Array.from(cards.children);
    const status = tile => isEvents ? tile.dataset.status : tile.dataset.kind;
    if (isEvents) {
      for (const value of new Set(tiles.map(status))) filter.add(new Option(value.replaceAll('_',' '), value));
      const controls = all('.view-buttons button');
      controls.forEach((button,i) => button.addEventListener('click', () => {
        cards.classList.toggle('rows', i === 1);
        controls.forEach(item => item.setAttribute('aria-pressed',String(button===item)));
      }));
    }
    function update() {
      const term = input.value.trim().toLowerCase();
      let count = 0;
      for (const tile of tiles) {
        tile.hidden = Boolean((filter.value && status(tile)!==filter.value) ||
            !tile.textContent.toLowerCase().includes(term));
        if (!tile.hidden) count++;
      }
      byId('result-count').textContent = count+' of '+tiles.length;
      byId(isEvents ? 'no-events' : 'no-halls').hidden = count>0;
    }
    function sort() {
      tiles.sort((a,b) => order.value==='name' ?
          a.querySelector('h2').textContent.localeCompare(b.querySelector('h2').textContent) :
          ((Date.parse(a.dataset.date)||0)-(Date.parse(b.dataset.date)||0)) * (order.value==='late'?-1:1));
      cards.append(...tiles);
    }
    if (order) { sort(); order.addEventListener('change',sort); }
    input.addEventListener('input',update);
    filter.addEventListener('change',update);
    document.addEventListener('adminlanguagechange', () => queueMicrotask(update));
    update();
  }
  const table = document.querySelector('main.container > table');
  if (!table) return;
  const box = document.createElement('div');
  box.className = 'catalog';
  table.before(box);
  box.append(table);
  const rows = Array.from(table.tBodies[0]?.rows||[]);
  if (!rows.length || rows[0].cells.length<2) return;
  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'filter-input';
  search.placeholder = 'Search '+document.querySelector('h1').textContent.trim().toLowerCase();
  search.setAttribute('aria-label',search.placeholder);
  const empty = document.createElement('div');
  empty.setAttribute('role','status');
  box.before(search,empty);
  function filterRows() {
    const term = search.value.trim().toLowerCase();
    for (const row of rows) row.hidden = !row.textContent.toLowerCase().includes(term);
    empty.textContent = rows.every(row=>row.hidden) ? 'No matches. Try another search.' : '';
  }
  search.addEventListener('input', filterRows);
  document.addEventListener('adminlanguagechange', () => queueMicrotask(filterRows));
})();
