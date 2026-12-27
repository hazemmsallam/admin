(() => {
    const byId = id => document.getElementById(id);
    const address = byId('address'), pin = byId('googleMapsUrl'), name = byId('name');
    const warning = byId('badVenueLink'), preview = byId('previewVenue');
    function valid(value) {
        try {
            const url = new URL(value);
            if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
            const path = url.pathname;
            if (url.hostname === 'maps.app.goo.gl') return /^\/[\w-]+\/?$/.test(path);
            if (url.hostname === 'goo.gl') return /^\/maps\/[\w-]+\/?$/.test(path);
            if (!/^(www\.|maps\.)?google\.(com|jo)$/.test(url.hostname)) return false;
            return /^\/maps\/.+/.test(path) || !!url.search &&
                (/^\/maps\/?$/.test(path) || url.hostname.startsWith('maps.') && path === '/');
        } catch { return false; }
    }
    function update() {
        const query = address.value.trim() || name?.value.trim();
        byId('findVenue').href = query
            ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
            : 'https://www.google.com/maps/';
        const value = pin.value.trim(), ok = valid(value);
        address.required = !!value;
        warning.style.display = value && !ok ? '' : 'none';
        pin.setCustomValidity(value && !ok ? warning.textContent : '');
        preview.style.display = ok ? '' : 'none';
        if (ok) preview.href = value;
        else preview.removeAttribute('href');
    }
    for (const input of [address, pin, name]) input?.addEventListener('input', update);
    update();
})();
