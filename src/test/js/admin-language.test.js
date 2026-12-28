const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');

const source = name => readFileSync(require.resolve('../../main/resources/static/js/' + name + '.js'), 'utf8');

function page(storage = new Map(), catalog = 'common') {
    const events = {};
    function element(text = '', attributes = {}) {
        const node = {
            nodeType: 1, isConnected: true,
            matches: selector => selector.includes('[translate="no"]') && attributes.translate === 'no',
            closest: selector => node.matches(selector) ? node : null,
            getAttribute: attr => attributes[attr],
            hasAttribute: attr => attr in attributes,
            setAttribute: (attr, value) => { attributes[attr] = value; },
            addEventListener(name, handler) { events[name] = handler; }
        };
        node.childNodes = [{data: text, nodeType: 3, parentElement: node}];
        return node;
    }
    const root = element(), body = element(), toggle = element('', {translate:'no'});
    const title = element('Events · Ticketing Admin');
    const label = element('  Events\n', {'aria-label':'Show password'});
    const userData = element('Events', {translate:'no'});
    body.childNodes.push(label, userData);
    toggle.querySelector = () => ({});
    const window = {addEventListener:root.addEventListener};
    const context = {
        window, Node: {ELEMENT_NODE:1, TEXT_NODE:3},
        localStorage: {getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value)},
        CustomEvent: class {},
        MutationObserver: class {
            constructor(handler) { events.mutate = handler; }
            observe() {}
            disconnect() {}
        },
        document: {
            documentElement:root, body, addEventListener:root.addEventListener, dispatchEvent() {},
            querySelectorAll: () => [toggle], querySelector: () => title
        }
    };
    runInNewContext(source('admin-language'), context);
    for (const name of new Set(['common', catalog])) runInNewContext(source('i18n/' + name + '-ar'), context);
    events.DOMContentLoaded();
    return {events, root, title, label, userData, t:window.AdminLanguage.t};
}

test('English default, persisted choice, tab sync, protected data and exact restoration', () => {
    const storage = new Map();
    const {events, root, title, label, userData} = page(storage);
    assert.equal(root.lang, 'en');
    events.click();
    assert.equal(root.dir, 'rtl');
    assert.equal(title.childNodes[0].data, 'الفعاليات · إدارة التذاكر');
    assert.equal(label.childNodes[0].data, '  الفعاليات\n');
    assert.equal(userData.childNodes[0].data, 'Events');
    const other = page(storage);
    assert.equal(other.root.lang, 'ar');
    other.events.click();
    events.storage({key:'ticketing.admin.language'});
    assert.equal(root.dir, 'ltr');
    assert.equal(label.childNodes[0].data, '  Events\n');
    assert.equal(title.childNodes[0].data, 'Events · Ticketing Admin');
});

test('live labels keep the most recent source when the language changes', () => {
    const {events, label} = page();
    events.click();
    assert.equal(label.getAttribute('aria-label'), 'إظهار كلمة المرور');
    label.setAttribute('aria-label','Hide password');
    events.mutate([{type:'attributes',target:label,attributeName:'aria-label'}]);
    assert.equal(label.getAttribute('aria-label'), 'إخفاء كلمة المرور');
    events.click();
    assert.equal(label.getAttribute('aria-label'), 'Hide password');
});

test('blocked storage does not prevent in-page switching', () => {
    const unavailable = () => { throw new Error('Storage unavailable'); };
    const {events, root} = page({get:unavailable, set:unavailable});
    events.click();
    assert.equal(root.lang, 'ar');
    events.click();
    assert.equal(root.lang, 'en');
});

test('appearance error pages translate with only the shared catalog loaded', () => {
    const {events, t} = page();
    const message = 'The appearance service is unavailable. Reload to check the saved settings.';
    events.click();
    assert.equal(t('Could not load appearance'), 'تعذّر تحميل إعدادات المظهر');
    assert.equal(t(message), 'خدمة المظهر غير متاحة حاليًا. أعد تحميل الصفحة للتحقّق من الإعدادات المحفوظة.');
    events.click();
    assert.equal(t(message), message);
});

test('studio distinguishes seat assignment from event pricing in Arabic', () => {
    const {events, t} = page(new Map(), 'studio');
    events.click();
    assert.equal(t('Assign seats'), 'توزيع الكراسي');
    assert.equal(t('Assign seats to sections'), 'توزيع الكراسي على الأقسام');
    assert.equal(t('+ New section'), '+ قسم جديد');
    assert.equal(t('Edit section name and colour'), 'تعديل اسم القسم ولونه');
    assert.match(t('Different service fees · choose one per ticket'), /رسوم خدمة/);
});

test('scheduling conflict keeps the other event ID in both languages', () => {
    const {events, t} = page(new Map(), 'events');
    const message = 'This hall is already scheduled for event #311 at this time. Choose another time or hall.';
    assert.equal(t(message), message);
    events.click();
    assert.equal(t(message), 'يتعارض الموعد مع الفعالية رقم 311 في هذه القاعة. اختر موعدًا آخر أو قاعة أخرى.');
});

test('screen catalogs handle dynamic messages without changing a seat identifier', () => {
    for (const [catalog, text] of [
        ['studio','48 seats'], ['halls','Generated 32 seats.'], ['events','Section price · 45'],
        ['bookings','Booking #128']
    ]) {
        const {events, t} = page(new Map(), catalog);
        events.click();
        assert.match(t(text), /[\u0600-\u06ff]/);
        assert.equal(t(text).match(/\d+/)[0], text.match(/\d+/)[0]);
        assert.equal(t('B9-12'), 'B9-12');
        events.click();
        assert.equal(t(text), text);
    }
});
