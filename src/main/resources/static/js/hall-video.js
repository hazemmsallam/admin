(() => {
    'use strict';
    const panel = document.getElementById('hallVideo');
    if (!panel) return;
    const get = selector => panel.querySelector(selector);
    const link = get('input[type=url]'), picker = get('input[type=file]'), preview = get('video');
    const status = get('.hg-status'), badge = get('.hg-count'), retry = get('.hv-retry');
    const discard = get('.hv-discard'), save = get('.hv-save'), watch = get('.hv-watch');
    const selected = () => get('input[type=radio]:checked')?.value;
    const savedLink = () => saved?.type === 'YOUTUBE' ? 'https://www.youtube.com/watch?v=' + saved.videoId : '';
    const meta = name => document.querySelector('meta[name="' + name + '"]')?.content;
    let saved, busy = false, localPreview;

    function message(text, error = false) {
        status.textContent = text;
        status.classList.toggle('hg-error', error);
    }

    function controls() {
        panel.setAttribute('aria-busy', String(busy));
        get('fieldset').disabled = busy || saved === undefined;
        retry.hidden = busy || saved !== undefined;
        const source = selected(), url = link.value.trim();
        get('.hv-link').hidden = source !== 'YOUTUBE';
        get('.hv-upload').hidden = source !== 'SERVICE';
        if (source !== 'SERVICE') preview.pause();
        const changed = source && (source !== (saved?.type || 'NONE')
            || (source === 'YOUTUBE' && url !== savedLink()) || (source === 'SERVICE' && localPreview));
        const ready = source === 'YOUTUBE' ? url && link.validity.valid : source === 'SERVICE' ? localPreview : saved;
        get('.hg-unsaved').hidden = !changed;
        discard.disabled = busy || !changed;
        save.disabled = busy || !changed || !ready;
        save.textContent = source === 'NONE' && saved ? 'Remove video' : saved ? 'Replace video' : 'Save video';
    }

    function releasePreview() {
        if (!localPreview) return;
        preview.pause();
        preview.hidden = true;
        preview.removeAttribute('src');
        preview.load();
        URL.revokeObjectURL(localPreview);
        localPreview = null;
    }

    function restore() {
        releasePreview();
        picker.value = '';
        link.value = savedLink();
        get('input[value="' + (saved?.type || 'NONE') + '"]').checked = true;
        badge.textContent = saved?.type === 'YOUTUBE' ? 'YouTube' : saved ? 'Uploaded MP4' : 'No video';
        watch.hidden = !savedLink();
        if (savedLink()) watch.href = savedLink();
        else watch.removeAttribute('href');
        get('.hv-filename').textContent = 'MP4 · Up to 30 MiB';
        message('');
        controls();
    }

    function explain(code, method) {
        if (code === 401 || code === 403) return 'Your session expired. Reload and sign in again.';
        if (code === 413) return 'Choose a video up to 30 MiB.';
        if (code === 404) return 'Hall or video service not found. Reload this page.';
        if (code === 503) return 'Video management is unavailable. Check the admin connection.';
        if ([400, 415, 422].includes(code)) {
            if (method === 'POST') return 'Choose a valid MP4 video.';
            if (method === 'PUT') return 'Enter a valid YouTube video link.';
        }
        return method === 'GET' ? 'Unable to load the saved video.' : 'Could not confirm the update. Reload to check the saved video.';
    }

    async function request(method, body) {
        if (busy) return;
        busy = true;
        controls();
        message(method === 'GET' ? 'Loading saved video…' : method === 'POST' ? 'Uploading video…' : 'Saving…');
        const headers = {Accept: 'application/json'};
        if (typeof body === 'string') headers['Content-Type'] = 'application/json';
        if (method !== 'GET' && meta('_csrf_header') && meta('_csrf')) headers[meta('_csrf_header')] = meta('_csrf');
        try {
            const response = await fetch(panel.dataset.api, {method, headers, body, credentials: 'same-origin', cache: 'no-store'});
            if (!response.ok || response.redirected) throw {status: response.redirected ? 401 : response.status};
            const state = await response.json();
            if (state.video !== null && !['SERVICE', 'YOUTUBE'].includes(state.video?.type)) throw new Error();
            saved = state.video;
            restore();
            if (method !== 'GET') message(saved ? 'Video saved.' : 'Video removed. Venue photos are unchanged.');
        } catch (error) {
            if (saved === undefined) badge.textContent = 'Unavailable';
            message(explain(error.status, method), true);
        } finally {
            busy = false;
            controls();
        }
    }

    for (const radio of panel.querySelectorAll('input[type=radio]')) {
        radio.onchange = () => {
            message(selected() === 'NONE' && saved ? 'Removing this video affects every event in this hall.' : '');
            controls();
        };
    }
    link.oninput = () => { message(''); controls(); };
    get('.hv-picker').onclick = () => picker.click();
    picker.onchange = () => {
        releasePreview();
        const file = picker.files[0];
        const valid = file && /\.mp4$/i.test(file.name) && file.size > 0 && file.size <= 30 * 1024 * 1024;
        if (valid) {
            localPreview = URL.createObjectURL(file);
            preview.src = localPreview;
            preview.hidden = false;
            get('.hv-filename').textContent = file.name + ' · ' + (file.size / 1048576).toFixed(1) + ' MiB';
            message('');
        } else {
            picker.value = '';
            get('.hv-filename').textContent = 'MP4 · Up to 30 MiB';
            message(file ? 'Choose a nonempty MP4 up to 30 MiB.' : '', !!file);
        }
        controls();
    };
    panel.addEventListener('toggle', () => { if (!panel.open) preview.pause(); });
    retry.onclick = () => request('GET');
    discard.onclick = restore;
    save.onclick = () => {
        if (selected() === 'NONE') return request('DELETE');
        if (selected() === 'YOUTUBE') return request('PUT', JSON.stringify({youtubeUrl: link.value.trim()}));
        const form = new FormData();
        form.append('file', picker.files[0]);
        return request('POST', form);
    };
    if (location.hash === '#hallVideo') panel.open = true;
    request('GET');
})();
