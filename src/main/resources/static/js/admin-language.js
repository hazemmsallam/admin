// UI only. English is the source language in templates and generated controls.
// Keep user data in translate="no" elements. Never rewrite values, HTML or map geometry.
(() => {
    'use strict';
    const key = 'ticketing.admin.language';
    const root = document.documentElement;
    const dictionary = new Map();
    const patterns = [];
    const originals = new WeakMap();
    const attributes = ['aria-label', 'title', 'placeholder', 'alt', 'label', 'data-label'];
    const excluded = 'script,style,noscript,template,code,pre,textarea,[contenteditable],'
        + '[translate="no"],[data-section-caption],option:not([value]),#seatCanvas,svg,canvas';
    let language = 'en';

    function readPreference() {
        try { return localStorage.getItem(key) === 'ar' ? 'ar' : 'en'; }
        catch { return language; } // Private browsing may disable storage.
    }

    function direction(next) {
        language = next;
        root.lang = next;
        root.dir = next === 'ar' ? 'rtl' : 'ltr';
    }
    direction(readPreference());

    function translate(source) {
        if (language !== 'ar' || !source) return source;
        const text = source.trim().replace(/\s+/g, ' ');
        if (!/[A-Za-z]/.test(text)) return source;
        let result = dictionary.get(text);
        if (!result) {
            for (const [pattern, replacement] of patterns) {
                if (!pattern.test(text)) continue;
                result = text.replace(pattern, replacement);
                break;
            }
        }
        return result ? source.replace(/\S[\s\S]*\S|\S/, () => result) : source;
    }
    window.AdminLanguage = {
        add(catalog) {
            for (const [source, value] of Object.entries(catalog)) dictionary.set(source, value);
        },
        pattern(regex, replacement) { patterns.push([regex, replacement]); },
        t: translate,
        get language() { return language; }
    };

    // A script may replace an already translated label (e.g. Show/Hide password).
    // Only restore the previous source if the current value is still our translation.
    function update(node, attribute = '') {
        const value = attribute ? node.getAttribute(attribute) : node.data;
        const saved = originals.get(node);
        const last = saved?.get(attribute);
        const source = last && value === last.rendered ? last.source : value;
        const rendered = translate(source);
        if (source === rendered) saved?.delete(attribute);
        else if (!last || last.source !== source) {
            if (!saved) originals.set(node, new Map());
            originals.get(node).set(attribute, {source, rendered});
        }
        if (rendered === value) return;
        if (attribute) node.setAttribute(attribute, rendered);
        else node.data = rendered;
    }

    function allowed(el, attr) {
        if (attr === 'label') return el.tagName === 'OPTGROUP';
        if (attr === 'data-label') return el.tagName === 'TD';
        return attr !== 'aria-label' || !el.hasAttribute('data-i18n-skip-label');
    }

    function visit(node) {
        if (!node) return;
        if (node.nodeType === Node.TEXT_NODE) {
            update(node);
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        // Translate accessible canvas labels, never walk the individual paths/seats.
        if (node.matches('svg,canvas')) {
            if (!node.matches('[translate="no"]') && node.hasAttribute('aria-label')) update(node, 'aria-label');
            return;
        }
        if (node.matches(excluded)) return;
        for (const attr of attributes) {
            if (node.hasAttribute(attr) && allowed(node, attr)) update(node, attr);
        }
        for (const child of node.childNodes) visit(child);
    }

    // Observe only in Arabic. Most editor changes happen inside the excluded map.
    const observer = new MutationObserver(records => {
        for (const record of records) {
            const target = record.target;
            const el = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
            if (!el?.isConnected || el.closest(excluded)) continue;
            if (record.type === 'attributes') {
                if (allowed(el, record.attributeName)) update(el, record.attributeName);
            } else if (record.type === 'characterData') update(target);
            else for (const child of record.addedNodes) {
                if (child.parentNode === el) visit(child);
            }
        }
    });

    function render(next) {
        observer.disconnect();
        const previous = language;
        direction(next);
        for (const button of document.querySelectorAll('[data-language-switch]')) {
            const toArabic = next !== 'ar';
            button.lang = toArabic ? 'ar' : 'en';
            button.dir = toArabic ? 'rtl' : 'ltr';
            button.setAttribute('aria-label', toArabic ? 'التبديل إلى العربية' : 'Switch to English');
            button.querySelector('span').textContent = toArabic ? 'العربية' : 'English';
        }
        document.dispatchEvent(new CustomEvent('adminlanguagechange', {detail: next}));
        if (next === 'ar' || previous === 'ar') {
            visit(document.querySelector('title'));
            visit(document.body);
        }
        if (next === 'ar') {
            observer.observe(root, {childList: true, characterData: true, subtree: true, attributeFilter: attributes});
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        for (const button of document.querySelectorAll('[data-language-switch]')) {
            button.addEventListener('click', () => {
                const next = language === 'en' ? 'ar' : 'en';
                try { localStorage.setItem(key, next); } catch { /* In-page switching still works. */ }
                render(next);
            });
        }
        render(readPreference());
        window.addEventListener('storage', event => {
            if (event.key === key || event.key === null) render(readPreference());
        });
        window.addEventListener('pageshow', () => {
            const saved = readPreference();
            if (saved !== language) render(saved);
        });
    }, {once: true});
})();
