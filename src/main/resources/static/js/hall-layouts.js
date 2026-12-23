(() => {
    const library = document.getElementById('hallLayouts');
    if (!library) return;

    const dialog = library.querySelector('dialog');
    const form = dialog.querySelector('form');
    const blankUrl = form.action;
    const name = form.elements.namedItem('name');
    function open(source) {
        form.reset();
        form.action = source ? source.dataset.cloneUrl : blankUrl;
        dialog.querySelector('h2').textContent = source ? 'Clone layout' : 'New layout';
        dialog.querySelector('p').textContent = source
            ? 'Copy the last saved version of “' + source.dataset.source + '”. Unsaved edits, event prices, tickets and bookings stay separate.'
            : 'Start with an empty floor plan for this hall.';
        dialog.querySelector('[type=submit]').textContent = source ? 'Clone layout' : 'Create layout';
        if (source) name.value = source.dataset.source.slice(0, 95) + ' copy';
        dialog.showModal();
        name.select();
    }
    library.querySelector('[data-new-layout]').addEventListener('click', () => open(null));
    for (const button of library.querySelectorAll('[data-clone-url]')) {
        button.addEventListener('click', () => open(button));
    }
    dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());

    // Navigating away from an active editor must never silently discard its draft.
    function checkDraft(event) {
        const warning = 'Leave this page? Any unsaved layout or media changes will be lost.';
        if ((document.querySelector('#seatCanvas.editing') || document.querySelector('.hg-unsaved:not([hidden])')) &&
            !window.confirm(window.AdminLanguage?.t(warning) ?? warning)) {
            event.preventDefault();
        }
    }
    library.addEventListener('submit', checkDraft);
    library.querySelectorAll('[data-open-layout]').forEach(link => link.addEventListener('click', checkDraft));
})();
