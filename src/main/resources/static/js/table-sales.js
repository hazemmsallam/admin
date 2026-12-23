(() => {
    const form = document.getElementById('table-sales');
    const save = form?.querySelector('button[type="submit"]');
    if (!save) return;
    const message = document.getElementById('table-message');
    const meta = name => document.querySelector('meta[name="'+name+'"]').content;
    const rows = Array.from(form.querySelectorAll('[data-table-id]'), row => {
        const override = row.querySelector('[data-override]');
        const selling = row.querySelector('[data-selling]');
        const ticket = row.querySelector('[data-ticket]');
        const price = row.querySelector('[data-price]');
        const seated = selling.options.length > 1;
        const originalOverride = override.checked;
        const hallSelling = selling.value, hallTicket = ticket.value;
        function sync() {
            const enabled = override.checked;
            if (!enabled && !originalOverride) {
                selling.value = hallSelling;
                ticket.value = hallTicket;
                price.value = '';
            }
            const whole = selling.value === 'WHOLE_TABLE';
            selling.disabled = !enabled || !seated;
            ticket.disabled = !enabled || !seated || !whole;
            if (!whole) ticket.value = 'PER_SEAT';
            price.disabled = !enabled || !whole;
            price.placeholder = whole ? price.dataset.default : '—';
            if (!whole) price.value = '';
            // Hall defaults for an existing override are resolved by the server on save.
            for (const field of [selling, ticket, price]) field.hidden = originalOverride && !enabled;
            if (!enabled && originalOverride) message.textContent = 'Save to restore the hall settings for unchecked tables.';
        }
        override.addEventListener('change', sync);
        selling.addEventListener('change', sync);
        sync();
        return () => override.checked ? [{
            tableId: row.dataset.tableId, sellingMode: selling.value, ticketMode: ticket.value,
            price: price.disabled || !price.value ? null : price.value
        }] : [];
    });
    save.disabled = false;
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (save.disabled) return;
        save.disabled = true;
        form.inert = true;
        message.textContent = 'Saving table settings…';
        try {
            const response = await fetch(form.action, {
                method: 'PUT',
                headers: {[meta('_csrf_header')]:meta('_csrf'), 'Content-Type':'application/json', Accept:'application/json'},
                body: JSON.stringify({tables:rows.flatMap(read => read())})
            });
            if (response.redirected || !(response.headers.get('Content-Type') || '').includes('application/json')) {
                throw Error('Reload the page and sign in again.');
            }
            const result = await response.json();
            if (!response.ok || !Array.isArray(result)) throw Error(result.message || 'The update could not be confirmed.');
            location.reload();
        } catch (error) {
            message.textContent = error.message || 'Could not save table settings. Reload to check the current settings.';
            save.disabled = false;
            form.inert = false;
        }
    });
})();
