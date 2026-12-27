const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const script = readFileSync(require.resolve('../../main/resources/static/js/event-layout.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const original = { id: 8, hallId: 8, name: 'Original layout', capacity: 42 };
const dinner = { id: 9, hallId: 8, name: 'Dinner', capacity: 70, defaultLayout: true };
const response = (layouts = [original, dinner]) => ({ ok: true, json: async () => layouts });

function form(fetch, saved = '', data = {}) {
    const element = () => ({ addEventListener(name, listener) { this[name] = listener; } });
    const hall = Object.assign(element(), {
        value: '8', selectedOptions: [{ dataset: { layoutsUrl: '/halls/8/layouts' } }]
    });
    const select = { ...element(),
        dataset: { initial: saved }, form: element(),
        get selectedOptions() { return this.items.filter(o => o.value === this.value); },
        replaceChildren(...items) { this.items = items; this.value = items[0].value; }
    };
    const retry = element(), preview = element(), hint = {}, window = element(), confirmation = {};
    const picker = {
        dataset: { savedHall: '8', savedLayout: saved, base: '/halls/', ...data },
        querySelector(name) {
            return { '#layout-hint': hint, '[data-layout-retry]': retry, '[data-layout-link]': preview,
                '[name="layoutConfirmation"]': confirmation }[name];
        }
    };
    const document = {
        getElementById(name) { return { hallId: hall, layoutId: select, 'event-layout': picker }[name]; }
    };
    class Option {
        constructor(text, value) { this.text = text; this.value = value; }
    }
    runInNewContext(script, { document, window, fetch, Option });
    return { select, hall, retry, picker, hint, preview, window, confirmation };
}

test('a new event selects the default and exposes the matching layout editor', async () => {
    const { select, preview } = form(async () => response());
    await flush();
    assert.equal(select.value, '9');
    assert.equal(select.required, true);
    assert.match(select.items[1].text, /Dinner.*Default.*70/);
    assert.equal(preview.href, '/halls/9');
});

test('a draft keeps its own layout after a new default is set in another tab', async () => {
    let result = response();
    const { select, preview, window, hint } = form(async () => result, '8', {priceCount:'18'});
    await flush();
    assert.equal(select.value, '8');
    preview.click();
    result = response([original, { ...dinner, defaultLayout: false }, { ...dinner, id: 10, name: 'Copy' }]);
    await window.focus();
    assert.equal(select.items.length, 3);
    assert.equal(select.value, '8');
    select.value = '10';
    select.change();
    assert.equal(preview.href, '/halls/10');
    assert.match(hint.textContent, /clears 18 section prices/);
});

test('a draft switch needs explicit approval for the selected layout and the actual reset counts', async () => {
    const { select, window, confirmation } = form(async () => response(), '8',
        {savedName: 'Original', priceCount:'18', overrideCount:'1', imported:'true'});
    await flush();
    select.form.submit({}); // No confirmation for metadata edits.
    assert.equal(confirmation.value, '');
    select.value = '9';
    let cancelled = false;
    window.confirm = message => {
        assert.match(message, /Original.*Dinner/);
        assert.match(message, /18 section prices and 1 table override\./);
        assert.match(message, /Imported-ticket mode stays on/);
        return false;
    };
    select.form.submit({preventDefault() { cancelled = true; }});
    assert.equal(cancelled, true);
    assert.equal(confirmation.value, '');
    window.confirm = () => true;
    select.form.submit({});
    assert.equal(confirmation.value, '8:18:1:8:9');
    select.value = '8';
    select.form.submit({});
    assert.equal(confirmation.value, '');
});

test('switching to a capacity-only venue still confirms even with the picker hidden', async () => {
    const { select, hall, confirmation, window } = form(async () => response(), '8');
    await flush();
    hall.value = '12';
    hall.selectedOptions = [{ dataset: {}, text: 'Courtyard' }];
    await hall.change();
    window.confirm = message => { assert.match(message, /Courtyard/); return true; };
    select.form.submit({});
    assert.equal(confirmation.value, '8:0:0:12:');
});

test('switching to capacity only ignores stale layout results and omits layoutId', async () => {
    let complete;
    const { select, hall, picker } = form(() => new Promise(resolve => { complete = resolve; }));
    hall.value = '12';
    hall.selectedOptions = [{ dataset: {} }];
    await hall.change();
    complete(response());
    await flush();
    assert.equal(select.disabled, true);
    assert.equal(picker.hidden, true);
    assert.equal(select.value, '');
});

test('wrong hall or unavailable saved layout cannot silently switch a draft to the default', async () => {
    let result = response([{ ...dinner, hallId: 7 }]);
    const { select, retry, hint } = form(async () => result, '8');
    await flush();
    assert.equal(retry.hidden, false);
    result = response([dinner]);
    await retry.click();
    assert.equal(select.value, '');
    assert.equal(select.required, true);
    assert.match(hint.textContent, /unavailable/);
});
