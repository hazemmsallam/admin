(() => {
    'use strict';
    const t = text => globalThis.AdminLanguage?.t(text) ?? text;
    const stockNames = {blocked: 'Closed', booked: 'Sold', reserved: 'On hold', missing: 'Missing ticket', available: 'Available'};
    const stock = seat => seat.blocked ? 'blocked' : seat.ticketMissing ? 'missing' : seat.status.toLowerCase();
    const isGA = section => section.bookingMode === 'GENERAL_ADMISSION';
    const seatText = s => [s.sectionName, s.rowLabel && t('Row') + ' ' + s.rowLabel, s.label || t('Seat') + ' ' + s.seatNumber]
        .filter(Boolean).join(' · ');
    const placed = s => Number.isFinite(s.layoutX) && Number.isFinite(s.layoutY);
    const number = n => n == null ? '—' : n.toLocaleString('en-US');
    const tableText = table => [table.sectionName, t('Table') + ' ' + (table.label || table.tableId),
        table.guestCapacity + ' ' + t(table.guestCapacity === 1 ? 'guest' : 'guests')].filter(Boolean).join(' · ');
    const wholeTables = map => (map.tables || []).filter(t => t.sellingMode === 'WHOLE_TABLE');
    const stockFields = {booked:'sold', reserved:'reserved', available:'available', missing:'missingTicketCount'};

    function inventory(map, bookings, capacity) {
        // Count a bundle once, including a table with no physical chair geometry.
        const counts = {capacity: map.totalSeats, sold: map.bookedCount, held: map.reservedCount,
            free: map.availableCount, missing: map.missingTicketCount};
        const tables = wholeTables(map);
        if (tables.length) {
            const bundled = new Set(tables.flatMap(t => t.seatIds));
            Object.assign(counts, {capacity:0, sold:0, held:0, free:0, missing:0});
            const fields = {blocked:'blocked', booked:'sold', reserved:'held', available:'free', missing:'missing'};
            function add(item, guests) {
                counts.capacity += guests;
                const field = fields[stock(item)];
                counts[field] = (counts[field] || 0) + guests;
            }
            for (const seat of map.seats) if (!bundled.has(seat.seatId)) add(seat, 1);
            for (const table of tables) add(table, table.guestCapacity);
        }
        for (const area of map.sections.filter(isGA)) {
            counts.capacity += area.capacity;
            counts.sold += area.sold;
            counts.held += area.reserved;
            counts.free += area.available;
            counts.missing += area.missingTicketCount;
        }
        if (!map.seated && !map.sections.length && !map.totalSeats) {
            counts.capacity = capacity;
            for (const b of bookings) {
                if (b.bookingStatus === 'CONFIRMED') counts.sold += b.quantity;
                else if (b.bookingStatus === 'PENDING_PAYMENT') counts.held += b.quantity;
            }
            counts.free = capacity == null ? null : Math.max(0, capacity - counts.sold - counts.held);
        }
        return counts;
    }

    function indexSnapshot({map, bookings}) {
        const seats = new Map(map.seats.map(s => [s.seatId, s]));
        const areas = new Map(map.sections.map(a => [a.id, {...a}]));
        const tables = new Map(wholeTables(map).map(t => [t.tableId, t]));
        // Section inventory covers independent seats only. Whole tables supply
        // their own occupancy and override compatibility flags on linked chairs.
        for (const table of tables.values()) {
            const area = areas.get(table.sectionId);
            if (area) {
                const field = stockFields[stock(table)];
                area.hasTables = true;
                area.capacity += table.guestCapacity;
                area[field] = (area[field] || 0) + table.guestCapacity;
            }
            for (const id of table.seatIds) {
                const seat = seats.get(id);
                if (seat) seats.set(id, {...seat, bundle:table, status:table.status, ticketMissing:table.ticketMissing, blocked:false});
            }
        }
        const owners = new Map(), tableOwners = new Map();
        const orders = bookings.map(b => {
            const locations = [], tableSections = [];
            for (const id of b.tableIds || []) {
                const table = tables.get(id);
                tableOwners.set(id, b.bookingId);
                locations.push(table ? tableText(table) : t('Unmapped table') + ' #' + id);
                if (table) tableSections.push(table.sectionId);
            }
            for (const id of b.seatIds || []) {
                owners.set(id, b.bookingId);
                const seat = seats.get(id);
                if (!seat?.bundle || !b.tableIds?.includes(seat.bundle.tableId)) {
                    locations.push(seat ? seatText(seat) : t('Unmapped seat'));
                }
            }
            for (const a of b.generalAdmission || []) {
                locations.push((areas.get(a.sectionId)?.name || t('General admission')) + ' × ' + a.quantity);
            }
            if (!locations.length) locations.push(t('General admission') + ' × ' + b.quantity);
            return {...b, locations, tableSections};
        });
        return {seats, areas, orders, owners, tables, tableOwners};
    }

    function matches(b, query, status, areaId, seats) {
        return (!status || b.bookingStatus === status)
            && (areaId == null || b.seatIds?.some(id => seats.get(id)?.sectionId === areaId)
                || b.tableSections?.includes(areaId) || b.generalAdmission?.some(a => a.sectionId === areaId))
            && (!query || (query.startsWith('#') ? '#' + b.bookingId === query :
                String(b.bookingId).includes(query) || b.locations.some(loc => loc.toLowerCase().includes(query))
                || b.seatIds?.some(id => seats.has(id) && seatText(seats.get(id)).toLowerCase().includes(query))));
    }

    // The API also reports closed seats as RESERVED for older clients.
    function editable(seat, owners) {
        return !!seat && !seat.bundle && !owners.has(seat.seatId) && seat.status !== 'BOOKED'
            && (seat.status === 'AVAILABLE' || seat.blocked === true || seat.ticketMissing === true);
    }
    function groupFor(candidates, mode, seat, sectionId) {
        if (mode === 'seat') return seat ? [seat] : [];
        const id = seat ? seat.sectionId : sectionId;
        if (id == null || (mode === 'row' && !seat?.rowLabel)) return [];
        return candidates.filter(s => s.sectionId === id && (mode === 'section' || s.rowLabel === seat.rowLabel));
    }
    function reconcile(chosen, data) {
        for (const [id, blocked] of chosen) {
            const s = data.seats.get(id);
            if (!editable(s, data.owners) || !!s.blocked !== blocked) chosen.delete(id);
        }
    }
    function changes(chosen) {
        const close = [], reopen = [];
        for (const [id, blocked] of chosen) (blocked ? reopen : close).push(id);
        return {close, reopen};
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {stock, inventory, indexSnapshot, matches, placed, editable, groupFor, reconcile, changes};
        return;
    }

    const $ = id => document.getElementById(id);
    const root = $('live-bookings');
    const api = root.dataset.api;
    const params = new URLSearchParams(location.search);
    const positiveId = key => {
        const value = Number(params.get(key));
        return Number.isSafeInteger(value) && value > 0 ? value : null;
    };
    let eventId = positiveId('eventId');
    let bookingId = positiveId('bookingId');
    let areaId = null, seatId = null, tableId = null, status = '', data, timer, loading, zoom = 1;
    const frame = $('hall-frame'), svg = $('hall-occupancy');
    const search = $('live-search');
    const stamp = time => time ? new Date(time).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC'
    }) + ' UTC' : '—';

    function append(parent, tag, content) {
        const el = document.createElement(tag);
        if (content != null) el.textContent = content;
        parent.append(el);
        return el;
    }
    function button(parent, label, action) {
        const el = append(parent, 'button', label);
        el.type = 'button';
        el.onclick = action;
        return el;
    }
    const tools = $('seat-tools');
    let managing = params.get('mode') === 'manage' && !!eventId;
    let pick = 'seat', candidates = [], results = [], limit = 60, stale = true;
    // Remember which operation each seat qualified for when the operator selected it.
    const chosen = new Map();
    const sectionFilter = $('seat-section'), rowFilter = $('seat-row'), seatQuery = $('seat-query');
    const eligible = seat => editable(seat, data.owners);

    function discardSelection() {
        return !chosen.size || confirm(t('Discard the selected seats?'));
    }
    function setMode(next) {
        if (next === managing || !discardSelection()) return;
        managing = next;
        chosen.clear();
        reset();
        updateUrl();
        showMode(true);
        if (!managing) focusSelection();
    }
    $('monitor-mode').onclick = () => setMode(false);
    $('manage-mode').onclick = () => setMode(true);
    for (const button of tools.querySelectorAll('[data-pick]')) {
        button.onclick = () => {
            pick = button.dataset.pick;
            for (const el of tools.querySelectorAll('[data-pick]')) {
                el.setAttribute('aria-pressed', String(el === button));
            }
            selectionSummary();
        };
    }

    function choices(control, all, values, reset) {
        const previous = reset ? '' : control.value;
        const fragment = document.createDocumentFragment();
        fragment.append(new Option(t(all), ''));
        for (const [id, label] of values) {
            const option = new Option(label, id);
            option.translate = false;
            fragment.append(option);
        }
        control.replaceChildren(fragment);
        if (values.has(previous)) control.value = previous;
    }
    function filterRows(clear) {
        const rows = new Map();
        for (const seat of candidates) {
            if (sectionFilter.value && sectionFilter.value !== String(seat.sectionId)) continue;
            if (seat.rowLabel) rows.set(seat.rowLabel, seat.rowLabel);
        }
        choices(rowFilter, 'All rows', rows, clear);
    }
    function showMode(clear = false) {
        root.classList.toggle('managing', managing);
        $('monitor-mode').setAttribute('aria-pressed', String(!managing));
        $('manage-mode').setAttribute('aria-pressed', String(managing));
        tools.hidden = !managing;
        root.querySelector('.live-list').hidden = managing;
        if (clear) {
            svg.classList.remove('filtering');
            for (const el of svg.querySelectorAll('.picked,.hit')) el.classList.remove('picked', 'hit');
            if (managing) seatQuery.value = '';
        }
        if (!managing) {
            tools.querySelector('#seat-results').replaceChildren();
            candidates = results = [];
            return;
        }
        candidates = [...data.seats.values()].filter(eligible);
        const groups = new Map();
        for (const seat of candidates) groups.set(String(seat.sectionId), seat.sectionName || '—');
        choices(sectionFilter, 'All sections', groups, clear);
        filterRows(clear);
        const previous = chosen.size;
        reconcile(chosen, data);
        for (const el of svg.querySelectorAll('[data-seat]')) {
            const id = Number(el.dataset.seat);
            el.classList.toggle('locked', !eligible(data.seats.get(id)));
            el.classList.toggle('picked', chosen.has(id));
        }
        filterSeats(clear);
        if (previous !== chosen.size) $('live-focus').textContent = t('Availability changed. Review the remaining selection.');
    }
    function selectionSummary() {
        const {close, reopen} = changes(chosen);
        $('seat-total').textContent = number(chosen.size);
        $('seat-count-info').textContent = chosen.size ? t('All filters combined') : '';
        $('clear-seats').disabled = !chosen.size;
        for (const [id, ids] of [['close-count', close], ['open-count', reopen]]) {
            $(id).textContent = number(ids.length);
            $(id).closest('button').disabled = !ids.length || stale;
        }
        $('live-focus').textContent = !candidates.length ? t('No individual seats can be changed for this event.')
            : t({seat:'Select seats on the map or in the list.', row:'Select a seat to toggle its row in this section.',
                section:'Select a seat or a section outline to toggle the whole section.'}[pick]);
        for (const el of $('seat-results').querySelectorAll('input')) el.checked = chosen.has(+el.value);
    }
    function toggleGroup(seats, force = false) {
        const add = force || seats.some(s => !chosen.has(s.seatId));
        for (const seat of seats) {
            if (add) chosen.set(seat.seatId, !!seat.blocked);
            else chosen.delete(seat.seatId);
        }
        for (const el of svg.querySelectorAll('[data-seat]')) {
            el.classList.toggle('picked', chosen.has(+el.dataset.seat));
        }
        selectionSummary();
    }
    function pickGroup(seat, sectionId) {
        if (seat && !eligible(seat)) {
            $('live-focus').textContent = describe(seat);
            return;
        }
        if (!seat && (pick !== 'section' || sectionId == null)) return;
        const group = groupFor(candidates, pick, seat, sectionId);
        if (!group.length) {
            $('live-focus').textContent = t('No selectable seats here.');
            return;
        }
        toggleGroup(group);
        $('live-focus').textContent = (seat ? describe(seat) : data.areas.get(sectionId)?.name || '') +
            ' · ' + t('Selected') + ' ' + number(chosen.size);
    }
    function filterSeats(resetLimit = true) {
        const query = seatQuery.value.trim().toLowerCase();
        results = candidates.filter(seat =>
            (!sectionFilter.value || String(seat.sectionId) === sectionFilter.value) &&
            (!rowFilter.value || seat.rowLabel === rowFilter.value) &&
            (!query || (seat.label || '').toLowerCase().includes(query)));
        const filtered = !!(sectionFilter.value || rowFilter.value || query);
        svg.classList.toggle('filtering', filtered);
        if (filtered) {
            const ids = new Set(results.map(s => s.seatId));
            for (const el of svg.querySelectorAll('[data-seat]')) {
                el.classList.toggle('hit', ids.has(+el.dataset.seat));
            }
        } else {
            for (const el of svg.querySelectorAll('.hit')) el.classList.remove('hit');
        }
        if (resetLimit) limit = 60;
        $('seat-matches').textContent = number(results.length);
        $('select-matches').disabled = !results.length;
        const list = $('seat-results'), top = resetLimit ? 0 : list.scrollTop;
        const fragment = document.createDocumentFragment();
        if (!results.length) append(fragment, 'p', 'No selectable seats here.');
        for (const seat of results.slice(0, limit)) {
            const line = append(fragment, 'label');
            const box = append(line, 'input');
            box.type = 'checkbox';
            box.value = seat.seatId;
            box.onchange = () => toggleGroup([seat]);
            append(line, 'span', seatText(seat)).translate = false;
            const state = append(line, 'small', stockNames[stock(seat)]);
            state.dataset.stock = stock(seat);
        }
        if (results.length > limit) button(fragment, 'Show more', () => { limit += 60; filterSeats(false); });
        list.replaceChildren(fragment);
        list.scrollTop = top;
        selectionSummary();
    }
    sectionFilter.onchange = () => { filterRows(true); filterSeats(); };
    rowFilter.onchange = seatQuery.oninput = () => filterSeats();
    $('select-matches').onclick = () => toggleGroup(results, true);
    $('clear-seats').onclick = () => {
        chosen.clear();
        for (const el of svg.querySelectorAll('.picked')) el.classList.remove('picked');
        selectionSummary();
    };
    // Enter in the search field must never submit a bulk close.
    seatQuery.onkeydown = event => {
        if (event.key === 'Enter') event.preventDefault();
    };
    tools.onsubmit = event => {
        if (!managing || stale || data?.eventId !== eventId || event.submitter?.name !== 'blocked') {
            event.preventDefault();
            return;
        }
        const closing = event.submitter.value === 'true';
        const ids = changes(chosen)[closing ? 'close' : 'reopen'];
        const title = data.snapshot.map.hallName || $('hall-name').textContent;
        const sections = new Set(ids.map(id => data.seats.get(id).sectionName || '—'));
        const summary = [...sections].slice(0, 4).join(', ') + (sections.size > 4 ? ' …' : '');
        const eventName = $('current-events').querySelector('[aria-pressed=true] strong')?.textContent;
        if (!ids.length || !confirm(t(closing ? 'Close seats' : 'Reopen seats') + ' (' + number(ids.length)
            + ')?\n' + (eventName || title) + ' · #' + eventId + '\n' + summary)) {
            event.preventDefault();
            return;
        }
        tools.action = tools.dataset.events + '/' + eventId + '/seat-blocks';
        $('seat-ids').value = ids.join(',');
        clearTimeout(timer);
        loading?.abort();
    };


    function reset() {
        bookingId = seatId = tableId = areaId = null;
        search.value = status = '';
    }
    function updateUrl() {
        const url = new URL(location.href);
        for (const [key, value] of Object.entries({eventId, bookingId})) {
            if (value) url.searchParams.set(key, value);
            else url.searchParams.delete(key);
        }
        if (managing) url.searchParams.set('mode', 'manage');
        else url.searchParams.delete('mode');
        history.replaceState(null, '', url);
    }

    function showEvents(events) {
        const bar = $('current-events');
        $('event-count').textContent = events.length;
        const left = bar.scrollLeft;
        const fragment = document.createDocumentFragment();
        for (const event of events) {
            const card = button(fragment, '', () => {
                if (eventId === event.id || !discardSelection()) return;
                chosen.clear();
                managing = false;
                eventId = event.id;
                reset();
                setZoom(1);
                bar.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
                card.setAttribute('aria-pressed', 'true');
                updateUrl();
                refresh();
            });
            card.setAttribute('aria-pressed', String(event.id === eventId));
            append(card, 'small', event.status.replaceAll('_', ' ') + ' · ' + stamp(event.startAt));
            append(card, 'strong', event.name).translate = false;
            append(card, 'span', event.hall?.name || 'Hall not specified').translate = !event.hall?.name;
        }
        bar.replaceChildren(fragment);
        bar.scrollLeft = left;
        const active = bar.querySelector('[aria-pressed=true]');
        if (active) {
            const bounds = bar.getBoundingClientRect(), tile = active.getBoundingClientRect();
            if (tile.left < bounds.left) bar.scrollLeft += tile.left - bounds.left;
            else if (tile.right > bounds.right) bar.scrollLeft += tile.right - bounds.right;
        }
    }

    function draw(map) {
        const fragment = document.createDocumentFragment();
        let width = map.layoutWidth || 1, height = map.layoutHeight || 1;
        function shape(type, attrs, parent = fragment, label) {
            const item = document.createElementNS('http://www.w3.org/2000/svg', type);
            for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value);
            if (label != null) item.textContent = label;
            parent.append(item);
            return item;
        }
        function boundary(points, cls) {
            for (const p of points) {
                width = Math.max(width, p.x);
                height = Math.max(height, p.y);
            }
            return shape('polygon', {class: cls, points: points.map(p => p.x + ',' + p.y).join(' ')});
        }
        function caption(points, text, parent) {
            const xs = points.map(p => p.x), ys = points.map(p => p.y);
            const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
            shape('text', {x: Math.min(...xs) + w / 2, y: Math.min(...ys) + h / 2,
                'font-size': Math.min(60, h * .42, w * 1.4 / text.length)}, parent, text);
        }
        for (const area of map.sections) {
            if (!(area.points?.length >= 3)) continue;
            const group = shape('g', {'data-area': area.id});
            const polygon = boundary(area.points, isGA(area) ? 'ga' : 'section');
            group.append(polygon);
            shape('title', {}, group, describeArea(area));
            if (isGA(area)) caption(area.points, describeArea(area), group);
        }
        if (map.stagePoints?.length >= 3) {
            boundary(map.stagePoints, 'stage');
            caption(map.stagePoints, t('STAGE'), fragment);
        }
        function box(obj, w, h, attrs) {
            const x = obj.layoutX, y = obj.layoutY;
            width = Math.max(width, x + w);
            height = Math.max(height, y + h);
            const rx = obj.shape === 'CIRCLE' ? '50%' : Math.min(w, h) * .24;
            const group = shape('g', {...attrs, transform: 'translate(' + x + ' ' + y + ') rotate('
                + (obj.rotationDegrees || 0) + ' ' + (w/2) + ' ' + (h/2) + ')'});
            shape('rect', {width: w, height: h, rx}, group);
            return group;
        }
        let mappedTables = 0;
        for (const obj of map.layoutObjects || []) {
            if (!placed(obj) || !obj.layoutWidth || !obj.layoutDepth) continue;
            const table = data.tables.get(obj.id);
            const group = box(obj, obj.layoutWidth, obj.layoutDepth, table
                ? {'data-table':table.tableId, 'data-stock':stock(table)} : {class: 'fixture'});
            if (table) {
                mappedTables++;
                shape('title', {}, group, describeTable(table));
            }
            if (obj.label) caption([{x: 0, y: 0}, {x: obj.layoutWidth, y: obj.layoutDepth}], obj.label, group);
        }
        const seats = map.seats.filter(placed);
        for (const seat of seats) {
            const group = box(seat, seat.layoutWidth || 42, seat.layoutHeight || 38,
                {'data-seat': seat.seatId, 'data-stock': stock(seat)});
            shape('title', {}, group, describe(seat));
        }
        const ga = map.sections.filter(isGA);
        const empty = !seats.length && !mappedTables && !ga.some(a => a.points?.length >= 3);
        $('no-geometry').hidden = !empty;
        $('no-geometry').textContent = map.totalSeats ? 'Seat positions have not been set for this hall.'
            : 'General admission is sold by quantity. There are no assigned seats.';
        root.querySelector('.live-zoom').hidden = empty;
        svg.style.display = empty ? 'none' : 'block';
        const pad = Math.max(width, height) * .025;
        svg.setAttribute('viewBox', [-pad, -pad, width + 2 * pad, height + 2 * pad].join(' '));
        svg.replaceChildren(fragment);
        $('map-caption').textContent = number(seats.length) + ' mapped seats · ' +
            (mappedTables ? mappedTables + ' whole tables · ' : '') + ga.length + ' general admission area' + (ga.length === 1 ? '' : 's')
            + (map.totalSeats > seats.length ? ' · ' + (map.totalSeats - seats.length) + ' unplaced seats' : '');
    }

    function describeArea(area) {
        return area.name + ' · ' + area.sold + ' ' + t('sold') + ' · ' + area.reserved + ' ' + t('on hold');
    }
    function describe(seat) {
        if (seat.bundle) return describeTable(seat.bundle) + ' · ' + seat.label;
        const id = data.owners.get(seat.seatId);
        return seatText(seat) + ' · ' + t(stockNames[stock(seat)]) + (id ? ' · ' + t('Booking #' + id) : '');
    }
    function describeTable(table) {
        const id = data.tableOwners.get(table.tableId);
        return tableText(table) + ' · ' + t(stockNames[stock(table)]) + (id ? ' · ' + t('Booking #' + id) : '');
    }
    function selectArea(id) {
        if (managing) {
            if (![...sectionFilter.options].some(o => o.value === String(id))) {
                $('live-focus').textContent = t('No selectable seats here.');
                return;
            }
            sectionFilter.value = String(id);
            filterRows(true);
            seatQuery.value = '';
            filterSeats();
            return;
        }
        const previous = areaId;
        reset();
        areaId = previous === id ? null : id;
        focusSelection();
    }
    function renderRows(areas) {
        root.querySelector('.live-breakdown').hidden = !areas.length;
        const body = $('live-sections');
        body.replaceChildren();
        for (const area of areas) {
            const row = append(body, 'tr');
            const control = button(append(row, 'td'), area.name, () => selectArea(area.id));
            control.translate = false;
            control.dataset.section = area.id;
            append(row, 'td', isGA(area) ? 'General admission' : area.hasTables ? 'Includes tables' : 'Seated');
            for (const n of [area.capacity, area.sold, area.reserved, area.available, area.blockedCount || 0, area.missingTicketCount]) {
                append(row, 'td', number(n));
            }
        }
    }

    function focusSelection() {
        updateUrl();
        const query = search.value.trim().toLowerCase();
        const result = data.orders.filter(b => matches(b, query, status, areaId, data.seats));
        const selected = result.find(b => b.bookingId === bookingId);
        const seat = data.seats.get(seatId);
        const table = data.tables.get(tableId);
        const area = data.areas.get(areaId);
        const list = $('active-bookings');
        const top = list.scrollTop;
        $('booking-count').textContent = result.length;
        const fragment = document.createDocumentFragment();
        if (!result.length) append(fragment, 'p', query || status || areaId
            ? 'No active bookings match this filter.' : 'No active bookings for this event.');
        for (const b of result) {
            const item = append(fragment, 'article');
            const control = button(item, '', () => {
                seatId = tableId = null;
                bookingId = bookingId === b.bookingId ? null : b.bookingId;
                focusSelection();
                locateBooking();
            });
            control.setAttribute('aria-pressed', String(selected === b));
            append(control, 'strong', '#' + b.bookingId + ' · ' + b.quantity + (b.quantity === 1 ? ' guest' : ' guests'));
            const held = b.bookingStatus === 'PENDING_PAYMENT';
            append(control, 'small', held ? 'On hold' : 'Confirmed').dataset.stock = held ? 'reserved' : 'booked';
            append(control, 'span', b.locations.join(' / ')).translate = false;
            append(control, 'span', 'Payment · ' + (b.paymentStatus || 'Unknown').replaceAll('_', ' ')
                + (b.totalAmount == null ? '' : ' · JOD ' + Number(b.totalAmount).toFixed(2)));
            if (held && b.expiresAt) append(control, 'span', 'Expires ' + stamp(b.expiresAt));
            append(item, 'a', 'Booking report ↗').href = root.dataset.report + '?bookingId=' + encodeURIComponent(b.bookingId);
        }
        list.replaceChildren(fragment);
        const chosen = list.querySelector('[aria-pressed=true]');
        list.scrollTop = chosen ? chosen.offsetTop : top;
        for (const el of root.querySelectorAll('[data-filter]')) el.setAttribute('aria-pressed', String(el.dataset.filter === status));
        for (const el of root.querySelectorAll('[data-section]')) el.setAttribute('aria-pressed', String(+el.dataset.section === areaId));
        const ids = new Set(result.map(b => b.bookingId));
        const areas = new Set((selected ? [selected] : result).flatMap(b => (b.generalAdmission || []).map(a => a.sectionId)));
        const active = !!(selected || seat || table || query || status || area);
        svg.classList.toggle('filtering', active);
        for (const el of svg.querySelectorAll('[data-area]')) {
            const id = +el.dataset.area;
            el.classList.toggle('hit', active && !seat && (selected ? areas.has(id) : area ? id === areaId :
                areas.has(id) || !!query && data.areas.get(id).name.toLowerCase().includes(query)));
        }
        let hits = 0;
        for (const el of svg.querySelectorAll('[data-seat]')) {
            const id = +el.dataset.seat, s = data.seats.get(id), owner = data.owners.get(id);
            const hit = selected ? owner === bookingId : table ? s.bundle?.tableId === tableId :
                seat ? seatId === id : area ? s.sectionId === areaId && (!status || ids.has(owner)) :
                status ? ids.has(owner) : !!query && (ids.has(owner) || seatText(s).toLowerCase().includes(query));
            if (hit) hits++;
            el.classList.toggle('hit', hit);
        }
        for (const el of svg.querySelectorAll('[data-table]')) {
            const id = +el.dataset.table, t = data.tables.get(id), owner = data.tableOwners.get(id);
            const hit = selected ? owner === bookingId : table ? tableId === id :
                area ? t.sectionId === areaId && (!status || ids.has(owner)) :
                status ? ids.has(owner) : !!query && (ids.has(owner) || tableText(t).toLowerCase().includes(query));
            if (hit) hits++;
            el.classList.toggle('hit', hit);
        }
        $('live-focus').translate = !(table || seat || selected || area);
        $('live-focus').textContent = table ? describeTable(table) : seat ? describe(seat) : selected ? t('Booking #' + bookingId) + ' · ' + selected.locations.join(' / ')
            : bookingId ? 'Booking #' + bookingId + ' is no longer active for this event.'
            : area ? describeArea(area) + ' · ' + area.available + ' ' + t('available')
            : query ? hits + ' matching map items · ' + result.length + ' bookings'
            : 'Select a seat, table, section or booking to locate it in the hall.';
    }

    function setZoom(value) {
        const x = (frame.scrollLeft + frame.clientWidth/2) / zoom;
        const y = (frame.scrollTop + frame.clientHeight/2) / zoom;
        zoom = Math.min(12, Math.max(1, value));
        svg.style.width = svg.style.height = zoom * 100 + '%';
        frame.scrollLeft = x * zoom - frame.clientWidth/2;
        frame.scrollTop = y * zoom - frame.clientHeight/2;
    }
    // Reframe only on a deliberate selection or report link. The poll must
    // preserve the operator's zoom and scroll position.
    function locateBooking() {
        setZoom(1);
        if (!bookingId) return;
        const hits = [...svg.querySelectorAll('.hit')];
        if (!hits.length) return;
        const bounds = hits.map(el => el.getBoundingClientRect());
        const width = Math.max(...bounds.map(b => b.right)) - Math.min(...bounds.map(b => b.left));
        const height = Math.max(...bounds.map(b => b.bottom)) - Math.min(...bounds.map(b => b.top));
        setZoom(Math.min(6, frame.clientWidth * .7 / width, frame.clientHeight * .7 / height));
        const enlarged = hits.map(el => el.getBoundingClientRect());
        const center = (start, end) => (Math.min(...enlarged.map(b => b[start]))
            + Math.max(...enlarged.map(b => b[end]))) / 2;
        const viewport = frame.getBoundingClientRect();
        frame.scrollLeft += center('left', 'right') - viewport.left - frame.clientWidth / 2;
        frame.scrollTop += center('top', 'bottom') - viewport.top - frame.clientHeight / 2;
    }
    root.querySelectorAll('[data-scale]').forEach(el => el.onclick = () => setZoom(zoom * +el.dataset.scale));
    root.querySelectorAll('[data-filter]').forEach(el => el.onclick = () => {
        bookingId = seatId = tableId = null;
        status = el.dataset.filter;
        focusSelection();
    });
    search.oninput = () => {
        bookingId = seatId = tableId = areaId = null;
        focusSelection();
    };
    $('clear-focus').onclick = () => { reset(); focusSelection(); setZoom(1); };
    svg.onclick = e => {
        const chair = e.target.closest('[data-seat]'), section = e.target.closest('[data-area]');
        if (managing) {
            pickGroup(chair ? data.seats.get(+chair.dataset.seat) : null, section ? +section.dataset.area : null);
            return;
        }
        const bundle = chair ? data.seats.get(+chair.dataset.seat)?.bundle
            : data.tables.get(+e.target.closest('[data-table]')?.dataset.table);
        if (bundle) {
            reset();
            tableId = bundle.tableId;
            bookingId = data.tableOwners.get(tableId) || null;
            focusSelection();
        } else if (chair) {
            reset();
            seatId = +chair.dataset.seat;
            bookingId = data.owners.get(seatId) || null;
            focusSelection();
        } else if (section) selectArea(+section.dataset.area);
    };

    async function fetchJson(url, signal) {
        const response = await fetch(url, {headers: {Accept: 'application/json'}, cache: 'no-store', signal});
        if (response.redirected || response.status === 401 || response.status === 403) throw new Error('session');
        if (!response.ok) throw new Error('unavailable');
        return response.json();
    }
    function message(text) {
        $('live-message').textContent = text;
        $('live-message').hidden = !text;
    }
    async function refresh() {
        clearTimeout(timer);
        loading?.abort();
        const request = loading = new AbortController();
        const timeout = setTimeout(() => request.abort(), 15000);
        if (data?.eventId !== eventId) {
            data = null;
            $('live-report').href = root.dataset.report;
            $('live-content').hidden = true;
            $('live-updated').textContent = '';
            message('Loading availability…');
        }
        $('live-refresh').disabled = true;
        try {
            const events = await fetchJson(api, request.signal);
            if (loading !== request) return;
            if (!Array.isArray(events)) throw new Error('invalid');
            eventId ??= events[0]?.id;
            const event = events.find(e => e.id === eventId);
            showEvents(events);
            // The report can link to a past event. Keep it out of the current
            // count, but still locate its confirmed bookings in the saved hall.
            if (!eventId) {
                data = null;
                $('live-report').href = root.dataset.report;
                $('live-content').hidden = true;
                $('live-updated').textContent = '';
                message('There are no current events.');
                return;
            }
            $('live-report').href = root.dataset.report + '?eventId=' + eventId;
            const snapshot = await fetchJson(api + '/' + eventId, request.signal);
            if (loading !== request) return;
            const {map, bookings, asOf} = snapshot;
            if (map.eventId !== eventId) throw new Error('invalid');
            const locate = !data && bookingId;
            const changedEvent = !data;
            if (managing) bookingId = null;
            data = {...indexSnapshot(snapshot), eventId, snapshot};
            stale = false;
            $('live-blocked').textContent = number(map.seats.filter(s => s.blocked).length);
            for (const [key, n] of Object.entries(inventory(map, bookings, event?.maxCapacity))) {
                $('live-' + key).textContent = number(n);
            }
            $('hall-name').textContent = map.hallName || event?.hall?.name || event?.name || 'Event #' + eventId;
            $('live-content').hidden = false;
            const sections = [...data.areas.values()];
            draw({...map, sections, seats:[...data.seats.values()]});
            renderRows(sections);
            showMode(changedEvent);
            if (!managing) {
                focusSelection();
                if (locate) locateBooking();
            } else updateUrl();
            $('live-updated').textContent = 'Updated ' + stamp(asOf) + ' · Every 20s';
            message(event ? '' : 'Event #' + eventId + ' is outside the current schedule. Showing its saved bookings and current hall layout.');
        } catch (error) {
            if (loading !== request) return;
            stale = true;
            if (managing && data) selectionSummary();
            if (error.message === 'session') {
                chosen.clear();
                $('live-content').hidden = true;
                $('current-events').replaceChildren();
                $('event-count').textContent = $('live-updated').textContent = '';
                data = null;
                message('Session expired. Sign in again to see bookings.');
            } else message(data ? 'Refresh failed. Showing the last successful snapshot.' : 'Unable to load availability. Try Refresh.');
        } finally {
            clearTimeout(timeout);
            if (loading === request) {
                $('live-refresh').disabled = false;
                timer = setTimeout(() => { if (!document.hidden) refresh(); }, 20000);
            }
        }
    }
    document.addEventListener('adminlanguagechange', () => {
        if (!data) return;
        // Reuse the current snapshot. No network call, reset or zoom change.
        Object.assign(data, indexSnapshot(data.snapshot));
        draw({...data.snapshot.map, sections:[...data.areas.values()], seats:[...data.seats.values()]});
        if (managing) showMode();
        else focusSelection();
    });
    $('live-refresh').onclick = refresh;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    refresh();
})();
