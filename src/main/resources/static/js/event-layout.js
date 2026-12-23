(() => {
    const picker = document.getElementById('event-layout');
    const select = document.getElementById('layoutId');
    if (!picker || !select) return;
    const hall = document.getElementById('hallId');
    const hint = picker.querySelector('#layout-hint');
    const retry = picker.querySelector('[data-layout-retry]');
    const preview = picker.querySelector('[data-layout-link]');
    const saved = picker.dataset.savedLayout;
    const confirmation = picker.querySelector('[name="layoutConfirmation"]');
    const prices = Number(picker.dataset.priceCount || 0);
    const overrides = Number(picker.dataset.overrideCount || 0);
    const preferred = new Map();
    const t = text => window.AdminLanguage?.t(text) || text;
    if (saved) preferred.set(picker.dataset.savedHall, saved);
    if (select.dataset.initial) preferred.set(hall.value, select.dataset.initial);
    let request = 0;

    function effects() {
        const counts = [];
        if (prices) counts.push(prices + ' section price' + (prices === 1 ? '' : 's'));
        if (overrides) counts.push(overrides + ' table override' + (overrides === 1 ? '' : 's'));
        const reset = counts.length
            ? 'This clears ' + counts.join(' and ') + '.'
            : 'Prices and table overrides do not carry over.';
        return reset + ' Review pricing before publishing.' + (picker.dataset.imported === 'true'
            ? ' Imported-ticket mode stays on. Assign tickets for the new layout before selling seats or tables.' : '');
    }

    if (saved && confirmation) {
        select.form.addEventListener('submit', event => {
            confirmation.value = '';
            const target = select.disabled ? '' : select.value;
            if (hall.value === picker.dataset.savedHall && (!target || target === saved)) return;
            const name = target ? select.selectedOptions[0].text : hall.selectedOptions[0].text;
            const heading = t('Switch from “{from}” to “{to}”?').replace(/\{(from|to)\}/g, (_, key) =>
                key === 'from' ? picker.dataset.savedName || t('Current layout') : name);
            if (!window.confirm(heading + '\n\n' + t(effects()))) {
                event.preventDefault();
                return;
            }
            confirmation.value = [saved, prices, overrides, hall.value, target].join(':');
        });
    }

    function describe() {
        preview.hidden = !select.value;
        if (select.value) preview.href = picker.dataset.base + select.value;
        if (!select.value) {
            hint.textContent = 'The selected layout is unavailable. Choose a layout before saving.';
        } else if (saved && saved !== select.value) {
            hint.textContent = effects();
        } else {
            hint.textContent = 'This event keeps its selected layout even if the hall default changes.';
        }
    }

    const layoutsByOption = new WeakMap();
    function labelLayout(option) {
        const layout = layoutsByOption.get(option);
        if (!layout) return;
        const {name, defaultLayout, capacity} = layout;
        option.text = name + (defaultLayout ? ' · ' + t('Default') : '')
            + ' · ' + t('{capacity} capacity').replace('{capacity}', capacity);
    }
    if (window.AdminLanguage) document.addEventListener('adminlanguagechange', () => {
        for (const option of select.options) labelLayout(option);
    });

    async function load() {
        const current = ++request;
        const hallId = hall.value;
        const url = hall.selectedOptions[0]?.dataset.layoutsUrl;
        picker.hidden = !url;
        select.disabled = !url;
        select.required = !!url;
        retry.hidden = true;
        preview.hidden = true;
        select.replaceChildren(new Option('Loading layouts…', ''));
        hint.textContent = '';
        if (!url) return;
        try {
            const response = await fetch(url, {cache: 'no-store'});
            if (!response.ok) throw new Error();
            const layouts = await response.json();
            if (current !== request) return;
            if (!Array.isArray(layouts) || !layouts.length ||
                layouts.some(x => String(x.hallId) !== hallId || !Number.isSafeInteger(x.id))) throw new Error();
            const selected = preferred.get(hallId) || String(layouts.find(x => x.defaultLayout)?.id);
            const choices = layouts.map(x => {
                const option = new Option('', String(x.id));
                option.translate = false;
                layoutsByOption.set(option, x);
                labelLayout(option);
                return option;
            });
            if (!choices.some(option => option.value === selected)) choices.unshift(new Option('Choose a layout', ''));
            select.replaceChildren(...choices);
            select.value = choices.some(option => option.value === selected) ? selected : '';
            describe();
        } catch {
            if (current !== request) return;
            select.replaceChildren(new Option('Layouts unavailable', ''));
            hint.textContent = 'Could not load the layouts for this hall.';
            retry.hidden = false;
        }
    }

    select.addEventListener('change', () => {
        preferred.set(hall.value, select.value);
        describe();
    });
    hall.addEventListener('change', load);
    retry.addEventListener('click', load);
    // Clones made in the layout tab should appear when the user comes back.
    preview.addEventListener('click', () => window.addEventListener('focus', load, {once: true}));
    load();
})();
