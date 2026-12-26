(() => {
    const bar = document.querySelector('#bulk-pricing');
    if (!bar) return;
    const ar = document.documentElement.lang === 'ar' || localStorage.getItem('ticketing.admin.language') === 'ar';
    const rows = [...bar.closest('form').querySelectorAll('[data-row]')];
    const search = bar.querySelector('[data-search]'), all = bar.querySelector('[data-all]');
    const price = bar.querySelector('[data-price]'), button = bar.querySelector('button');
    if (ar) {
        bar.querySelector('legend').textContent = 'تسعير جماعي';
        search.before('اسم القسم ');
        search.parentElement.firstChild.remove();
        all.nextSibling.textContent = ' تحديد الظاهر';
        price.parentElement.firstChild.textContent = 'السعر ';
        button.textContent = 'تطبيق على المحدد';
    }
    function update() {
        const filter = search.value.trim().toLowerCase();
        let count = 0, selected = 0;
        for (const box of rows) {
            const row = box.closest('tr');
            row.hidden = !box.getAttribute('aria-label').toLowerCase().includes(filter);
            if (row.hidden) box.checked = false;
            else count++;
            if (box.checked) selected++;
        }
        all.checked = count > 0 && count === selected;
        all.indeterminate = selected > 0 && selected < count;
        button.disabled = !selected || !price.value || !price.validity.valid;
        bar.querySelector('output').textContent = (ar ? 'المحدد ' : 'Selected ') + selected + ' / ' + count;
    }
    all.onchange = () => {
        for (const box of rows) box.checked = all.checked && !box.closest('tr').hidden;
        update();
    };
    for (const box of rows) box.onchange = update;
    search.oninput = price.oninput = update;
    button.onclick = () => {
        for (const box of rows) if (box.checked) {
            const input = box.closest('tr').querySelector('input[type=number]');
            input.value = price.value;
            input.dispatchEvent(new Event('input', {bubbles:true}));
            box.checked = false;
        }
        price.value = '';
        update();
        bar.querySelector('output').textContent = ar ? 'احفظ الأسعار لتأكيد التغيير' : 'Save pricing to confirm';
    };
    bar.closest('form').addEventListener('submit', () => { price.disabled = true; });
    update();
})();
