// Same save contract for Studio, V2 and the canvas. No editor state or DOM dependencies.
(function (root) {
    'use strict';
    const legacyPrefix = 'Confirm table changes:';
    const confirmationCode = 'TABLE_CHANGE_CONFIRMATION_REQUIRED';

    function warningFor(reason) {
        const translate = text => root.AdminLanguage?.t(text) ?? text;
        const details = reason.startsWith(legacyPrefix) ? reason.slice(legacyPrefix.length).trim() : reason;
        return translate('Save table changes to this shared layout?') + '\n\n' + details
            + '\n\n' + translate('These changes affect the listed events. Cancel to keep your draft without saving.');
    }

    async function saveHallLayout(url, payload, headers, confirmChanges, send = fetch, messages = {}) {
        const snapshot = JSON.stringify({...payload, confirmTableChanges: undefined});
        const post = body => send(url, {method: 'POST', credentials: 'same-origin', headers, body});
        let response = await post(snapshot);
        for (let attempt = 0; ; attempt++) {
            const type = response.headers?.get('content-type');
            if (response.redirected || (response.ok && response.headers && !type?.includes('json'))) {
                throw new Error(messages.expired || 'Session expired. Sign in and retry.');
            }
            if (response.ok) return response.json();

            const reason = await response.text();
            const code = response.headers?.get('X-Ticketing-Error-Code');
            const mayConfirm = code
                ? code === confirmationCode && [400, 409, 422].includes(response.status)
                : [400, 422].includes(response.status) && reason.startsWith(legacyPrefix);
            if (attempt !== 0 || !mayConfirm) {
                const error = new Error(reason || 'HTTP ' + response.status);
                error.status = response.status;
                error.code = code;
                throw error;
            }
            if (confirmChanges((messages.warning || warningFor)(reason)) !== true) return null;
            // Retry only the bytes represented by the reviewed snapshot, even if the UI moved on.
            response = await post(JSON.stringify({...JSON.parse(snapshot), confirmTableChanges: true}));
        }
    }

    const api = Object.freeze({saveHallLayout});
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.HallLayoutSave = api;
})(globalThis);
