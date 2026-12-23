(() => {
    const byId = id => document.getElementById(id);
    const root = byId('inventory');
    if (!root) return;

    const file = byId('workbook'), preview = byId('inspect'), review = byId('stock-review');
    const confirm = byId('stock-confirm'), checked = byId('stock-verified');
    const search = byId('row-search'), errors = byId('errors-only');
    const previous = byId('stock-first'), next = byId('stock-next');
    const limit = 50;
    let pending, rows = [], page = 0, busy = false;

    function message(text, state = '') {
        byId('stock-message').dataset.state = state;
        byId('stock-message').textContent = text;
    }
    function controls() {
        file.disabled = busy;
        preview.disabled = busy || !file.files.length;
        checked.disabled = busy;
        confirm.disabled = busy || !checked.checked || !pending || file.files[0] !== pending.file;
    }
    function clear() {
        pending = null;
        rows = [];
        checked.checked = false;
        review.hidden = true;
        byId('stock-rows').replaceChildren();
        search.value = '';
        errors.checked = false;
        page = 0;
        message('');
        controls();
    }
    function missing(prefix, labels) {
        byId(prefix+'-count').textContent = labels.length;
        const list = byId(prefix+'-list');
        list.translate = !labels.length;
        list.textContent = labels.join(' · ') || 'All labels have tickets.';
    }
    function showInventory(inventory) {
        byId('stock-mode').textContent = inventory.external ? 'Imported tickets' : 'System-generated tickets';
        for (const key of ['total','assigned','issued']) byId('stock-'+key).textContent = inventory[key];
        byId('stock-block').textContent = inventory.blockReason || '';
        byId('stock-block').hidden = !inventory.blockReason;
        missing('stock', inventory.missingLabels);
    }
    function renderRows() {
        const body = byId('stock-rows');
        const term = search.value.trim().toLowerCase();
        const matches = rows.filter(row =>
            (!errors.checked || row.error) && Object.values(row).join(' ').toLowerCase().includes(term));
        const start = page * limit;
        const end = Math.min(start + limit, matches.length);
        body.replaceChildren();
        for (const row of matches.slice(start, end)) {
            const tr = body.insertRow();
            if (row.error) tr.className = 'issue';
            const section = [row.sectionName, row.sectionId == null ? '' : '#'+row.sectionId].filter(Boolean).join(' ');
            for (const value of [row.rowNumber, row.seatLabel, section, row.ticketNumber]) {
                const cell = tr.insertCell();
                cell.translate = false;
                cell.textContent = value || '—';
            }
            tr.insertCell().textContent = row.error || 'Matched';
        }
        previous.disabled = start === 0;
        next.disabled = end === matches.length;
        byId('stock-position').textContent = matches.length ? (start+1)+'–'+end+' of '+matches.length : 'No matching rows';
        body.closest('.catalog').scrollTop = 0;
    }
    async function submit(action, workbook, receipt) {
        const body = new FormData();
        body.set('file', workbook);
        if (receipt) {
            body.set('receipt', receipt);
            body.set('verified', 'true');
        }
        const meta = name => document.querySelector('meta[name="'+name+'"]').content;
        const response = await fetch(root.dataset.route+'/'+action, {
            method:'POST', body, cache:'no-store', credentials:'same-origin',
            headers:{[meta('_csrf_header')]:meta('_csrf'), Accept:'application/json'}
        });
        if (response.redirected || !(response.headers.get('Content-Type') || '').includes('application/json')) {
            throw Error('Reload the page and sign in again to check the current inventory.');
        }
        const result = await response.json();
        if (!response.ok) throw Error(result.message || 'Request failed. Reload the page before trying again.');
        return result;
    }
    file.addEventListener('change', clear);
    checked.addEventListener('change', controls);
    search.addEventListener('input', () => { page = 0; renderRows(); });
    errors.addEventListener('change', () => { page = 0; renderRows(); });
    previous.addEventListener('click', () => { page--; renderRows(); });
    next.addEventListener('click', () => { page++; renderRows(); });
    window.addEventListener('pageshow', event => {
        if (event.persisted) { file.value = ''; clear(); }
    });
    preview.addEventListener('click', async () => {
        const workbook = file.files[0];
        if (!workbook || busy) return;
        clear();
        if (!/\.xlsx$/i.test(workbook.name) || !workbook.size || workbook.size > 3*1024*1024) {
            message('Choose a nonempty .xlsx file up to 3 MB.', 'error');
            return;
        }
        busy = true;
        controls();
        message('Checking ticket assignments…');
        try {
            const result = await submit('preview', workbook);
            if (file.files[0] !== workbook) return;
            showInventory(result.inventory);
            rows = result.rows;
            const invalid = rows.filter(row => row.error).length;
            const remaining = result.missingLabels.length;
            byId('stock-summary').textContent = result.matched+' matched · '+invalid+' errors · '+remaining+' missing';
            missing('missing', result.missingLabels);
            renderRows();
            const eligible = result.receipt && !invalid && result.matched > 0 && !result.inventory.blockReason;
            byId('stock-approval').hidden = !eligible;
            byId('stock-warning').hidden = !!eligible;
            if (eligible) {
                pending = {file:workbook, receipt:result.receipt};
                const active = result.inventory.external;
                byId('stock-terms').textContent = 'I verified the '+result.matched+' assignments. ' +
                    (remaining ? remaining+' labels will still need tickets.' : 'Every required ticket is assigned.');
                confirm.textContent = active ? 'Import tickets' : 'Activate imported tickets';
            } else {
                byId('stock-warning').textContent = result.inventory.blockReason ||
                    (invalid ? 'Correct the highlighted rows and preview again. No tickets have been imported.' :
                     'No import can be confirmed. Check the workbook and preview again.');
            }
            review.hidden = false;
            message('');
            review.scrollIntoView({block:'start'});
        } catch (error) { message(error.message, 'error'); }
        finally { busy = false; controls(); }
    });
    confirm.addEventListener('click', async () => {
        if (!pending || busy || !checked.checked || file.files[0] !== pending.file) return;
        const {file:workbook, receipt} = pending;
        busy = true;
        controls();
        clear();
        message('Importing verified tickets…');
        try {
            showInventory(await submit('confirm', workbook, receipt));
            file.value = '';
            message('Tickets imported. Inventory counts have been updated.', 'success');
        } catch (error) {
            message(error.message, 'error');
            byId('stock-message').append(' Check the inventory before submitting again.');
        } finally {
            busy = false;
            controls();
            byId('stock-message').scrollIntoView({block:'center'});
        }
    });
    clear();
})();
