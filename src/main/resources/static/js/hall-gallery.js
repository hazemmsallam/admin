(() => {
    'use strict';
    const gallery = document.getElementById('hallGallery');
    if (!gallery) return;

    const get = selector => gallery.querySelector(selector);
    const list = get('.hg-images'), status = get('.hg-status'), cover = get('.hg-cover img');
    const picker = get('input[type=file]'), add = get('.hg-add');
    const save = get('.hg-save'), discard = get('.hg-discard'), preview = get('dialog');
    const limit = 10, allowed = /^\/uploads\/[0-9a-f]{32}\.(jpg|png|webp|gif)$/;
    let saved = Array.from(gallery.querySelectorAll('[data-path]'), el => el.dataset.path);
    let photos = saved.map(path => ({path})), busy = false;
    const changed = () => photos.length !== saved.length || photos.some((p, i) => p.path !== saved[i]);
    const source = photo => photo.local || gallery.dataset.preview + photo.path.slice('/uploads/'.length);
    const release = photo => { if (photo.local) URL.revokeObjectURL(photo.local); };

    function message(text, error = false) {
        status.textContent = text;
        status.classList.toggle('hg-error', error);
    }

    function controls() {
        gallery.setAttribute('aria-busy', String(busy));
        get('.hg-unsaved').hidden = !changed();
        add.disabled = picker.disabled = busy || photos.length >= limit;
        save.disabled = discard.disabled = busy || !changed();
        for (const button of list.querySelectorAll('button')) {
            button.disabled = busy || button.dataset.edge === 'true';
        }
    }

    function render() {
        get('.hg-count').textContent = photos.length + ' / ' + limit;
        cover.hidden = !photos.length;
        if (photos.length) cover.src = source(photos[0]);
        else cover.removeAttribute('src');
        list.replaceChildren();
        photos.forEach((photo, index) => {
            const item = document.createElement('li');
            const n = index + 1;
            item.innerHTML = '<button type="button" class="hg-thumb"><img alt="" loading="lazy"/><span></span></button>' +
                '<div class="hg-tools"><button type="button" data-action="earlier">←</button>' +
                '<button type="button" data-action="later">→</button>' +
                '<button type="button" data-action="remove">Remove</button></div>';
            const thumb = item.querySelector('.hg-thumb');
            thumb.setAttribute('aria-label', 'Preview photo ' + n);
            thumb.querySelector('span').textContent = index === 0 ? 'Cover' : n;
            const img = thumb.querySelector('img');
            img.onerror = () => {
                img.hidden = true;
                thumb.querySelector('span').textContent = 'Preview unavailable';
            };
            img.src = source(photo);
            thumb.onclick = () => {
                get('#galleryPreviewTitle').textContent = 'Photo ' + n + ' of ' + photos.length;
                get('dialog img').src = source(photo);
                preview.showModal();
            };
            for (const b of item.querySelectorAll('[data-action]')) {
                const action = b.dataset.action;
                const remove = action === 'remove';
                const to = remove ? index : index + (action === 'earlier' ? -1 : 1);
                b.dataset.edge = String(to < 0 || to >= photos.length);
                b.title = remove ? 'Remove photo ' + n : 'Move photo ' + n + ' ' + action;
                b.setAttribute('aria-label', b.title);
                b.onclick = () => {
                    if (remove) release(photos.splice(index, 1)[0]);
                    else [photos[index], photos[to]] = [photos[to], photos[index]];
                    render();
                    message(remove ? 'Photo removed from the draft.' : 'Photo moved to position ' + (to + 1) + '.');
                    const card = list.children[Math.min(to, photos.length - 1)];
                    const target = card?.querySelector('[data-action="' + action + '"]');
                    (target && !target.disabled ? target : card?.querySelector('.hg-thumb') || add).focus();
                };
            }
            list.append(item);
        });
        controls();
    }

    add.onclick = () => picker.click();
    picker.onchange = async () => {
        const files = Array.from(picker.files);
        picker.value = '';
        if (!files.length || busy) return;
        if (photos.length + files.length > limit) return message('Choose up to ' + (limit - photos.length) + ' more photos.', true);
        busy = true;
        controls();
        const batch = [];
        try {
            for (const file of files) {
                if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || !file.size)
                    throw Error('Choose a JPG, PNG, WebP or GIF image.');
                if (file.size > 10 * 1024 * 1024) throw Error(file.name + ' exceeds 10 MB.');
                if ([...photos, ...batch].some(p => p.file?.name === file.name && p.file.size === file.size &&
                    p.file.lastModified === file.lastModified)) throw Error('Already selected ' + file.name + '.');
                const local = URL.createObjectURL(file);
                batch.push({file, local});
                const image = new Image();
                image.src = local;
                try { await image.decode(); }
                catch { throw Error('Could not read ' + file.name + ' as a photo.'); }
            }
            photos.push(...batch);
            message('Review the order, then save photos.');
        } catch (error) {
            batch.forEach(release);
            message(error.message, true);
        } finally {
            busy = false;
            render();
        }
    };

    async function post(url, body) {
        const headers = {Accept: 'application/json'};
        const meta = name => document.querySelector('meta[name="' + name + '"]')?.content;
        if (meta('_csrf_header') && meta('_csrf')) headers[meta('_csrf_header')] = meta('_csrf');
        if (typeof body === 'string') headers['Content-Type'] = 'application/json';
        const response = await fetch(url, {method: 'POST', headers, body, credentials: 'same-origin'});
        if (response.redirected || response.status === 403) throw Error('Sign in again before saving photos.');
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) throw Error(data?.error || 'Unable to save photos. Please try again.');
        return data;
    }

    save.onclick = async () => {
        if (busy || !changed()) return;
        busy = true;
        controls();
        try {
            // Start uploads only after Save. Retain successful paths if a later
            // upload or the final association fails, so a retry can resume.
            const pending = photos.filter(p => !p.path);
            for (const [i, photo] of pending.entries()) {
                message('Uploading ' + (i + 1) + ' of ' + pending.length + '…');
                const form = new FormData();
                form.append('file', photo.file);
                const data = await post(gallery.dataset.upload, form);
                const path = data.filename ? '/uploads/' + data.filename : new URL(data.url, location.href).pathname;
                if (!allowed.test(path)) throw Error('The server returned an invalid image path.');
                photo.path = path;
            }
            const imageUrls = photos.map(p => p.path);
            if (new Set(imageUrls).size !== imageUrls.length) throw Error('Remove duplicate photos before saving.');
            message('Saving gallery…');
            const result = await post(gallery.dataset.save, JSON.stringify({imageUrls}));
            if (!Array.isArray(result.imageUrls) || result.imageUrls.length !== imageUrls.length ||
                result.imageUrls.some((path, i) => path !== imageUrls[i])) throw Error('Could not verify the saved order. Try again.');
            photos.forEach(release);
            saved = imageUrls;
            photos = saved.map(path => ({path}));
            message('Venue photos saved.');
        } catch (error) {
            message(error.message, true);
        } finally {
            busy = false;
            render();
        }
    };

    discard.onclick = () => {
        photos.forEach(release);
        photos = saved.map(path => ({path}));
        render();
        message('Restored saved photos.');
        add.focus();
    };

    get('dialog button').onclick = () => preview.close();
    preview.onclose = () => get('dialog img').removeAttribute('src');
    cover.onerror = () => { cover.hidden = true; };
    gallery.addEventListener('keydown', event => event.stopPropagation());
    if (saved.length > limit || saved.some(path => !allowed.test(path)) || new Set(saved).size !== saved.length) {
        add.disabled = true;
        message('Could not load the saved gallery. Refresh the page before editing.', true);
        return;
    }
    render();
})();
