(() => {
    const el = id => document.getElementById(id);
    const form = el('stadiumAds'), files = el('adFiles'), status = el('adStatus'), video = el('adVideo');
    const {images, youtubeId, mp4Url} = JSON.parse(el('stadiumData').textContent);
    if (youtubeId) video.value = 'https://youtu.be/' + youtubeId;
    const source = el('adSource'), upload = el('adUpload'), link = el('adLink');
    const stored = mp4Url?.startsWith('/uploads/');
    source.value = youtubeId ? 'youtube' : stored ? 'upload' : mp4Url ? 'link' : 'image';
    if (stored) el('adCurrent').textContent = 'يوجد فيديو محفوظ. اختر ملفًا لاستبداله.';
    else if (mp4Url) link.value = mp4Url;
    source.onchange = () => {
        for (const [kind,input] of [['upload',upload],['link',link],['youtube',video]]) {
            el(kind+'Row').hidden = input.disabled = source.value !== kind;
        }
        status.textContent = '';
    };
    source.onchange();
    function redraw() {
        el('adList').replaceChildren(...images.map((data, i) => {
            const card = document.createElement('div'), img = new Image(208, 96);
            img.src = 'data:image/jpeg;base64,' + data;
            img.alt = 'إعلان ' + (i+1);
            card.append(img, document.createElement('br'));
            function action(label, fn) {
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'btn small secondary'; b.textContent = label;
                b.onclick = () => { fn(); redraw(); };
                card.append(b);
            }
            if (i) action('اجعله الأول', () => images.unshift(images.splice(i,1)[0]));
            action('حذف', () => images.splice(i,1));
            return card;
        }));
        files.disabled = images.length >= 4;
    }
    redraw();
    async function encode(file) {
        if (file.size > 8*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error();
        const img = await createImageBitmap(file);
        const canvas = document.createElement('canvas');
        canvas.width = 768; canvas.height = 352;
        const k = Math.min(canvas.width/img.width, canvas.height/img.height);
        const w = img.width*k, h = img.height*k;
        canvas.getContext('2d').drawImage(img,(768-w)/2,(352-h)/2,w,h);
        img.close();
        for (const quality of [.85,.72,.56,.4,.25]) {
            const data = canvas.toDataURL('image/jpeg',quality).split(',')[1];
            if (data.length <= 85000) return data;
        }
        throw Error();
    }
    files.onchange = async () => {
        form.inert = true;
        try {
            if (files.files.length+images.length > 4) throw Error();
            const batch = [];
            for (const file of files.files) batch.push(await encode(file));
            images.push(...batch); redraw(); status.textContent = 'اضغط حفظ لتطبيق التغيير';
        } catch { status.textContent = 'اختر حتى ٤ صور مناسبة بحد ٨ ميغا لكل صورة'; }
        finally { files.value = ''; form.inert = false; }
    };
    function parse(url) {
        if (!url) return null;
        const u = new URL(url);
        if (u.protocol !== 'https:') return '';
        if (u.hostname === 'youtu.be') return u.pathname.slice(1);
        if (!['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)) return '';
        return u.pathname === '/watch' ? u.searchParams.get('v') || '' :
            u.pathname.match(/^[/](?:embed|shorts|live)[/]([a-zA-Z0-9_-]+)$/)?.[1] || '';
    }
    form.onsubmit = async e => {
        e.preventDefault();
        const kind = source.value, clip = upload.files[0];
        const meta = name => document.querySelector('meta[name="'+name+'"]').content;
        const headers = {[meta('_csrf_header')]:meta('_csrf')};
        let method = 'PUT', body;
        try {
            if (kind === 'upload' && clip) {
                if (!clip.size || clip.size > 30*1024*1024 || !clip.name.toLowerCase().endsWith('.mp4')) throw Error();
                method = 'POST';
                body = new FormData();
                body.append('file',clip);
                body.append('images',new Blob([JSON.stringify(images)],{type:'application/json'}));
            } else {
                const id = kind === 'youtube' ? parse(video.value.trim()) : null;
                if (kind === 'youtube' && !/^[a-zA-Z0-9_-]{11}$/.test(id || '')) throw Error();
                let url = null;
                if (kind === 'upload') {
                    if (!stored) throw Error();
                    url = mp4Url;
                } else if (kind === 'link') {
                    const u = new URL(link.value.trim());
                    if (u.protocol !== 'https:' || u.username || u.password || u.hash || !u.pathname.toLowerCase().endsWith('.mp4')) throw Error();
                    url = u.href;
                }
                headers['Content-Type'] = 'application/json';
                body = JSON.stringify({images,youtubeId:id,mp4Url:url});
            }
        } catch { status.textContent = 'تحقّق من رابط الفيديو أو اختر ملف MP4 صالحًا حتى 30 ميغا'; return; }
        form.inert = true;
        status.textContent = 'جارٍ الحفظ…';
        try {
            const response = await fetch(location.pathname+'/stadium-media',{method,headers,body});
            if (!response.ok || response.redirected || !(await response.json()).images) throw Error();
            location.reload();
        } catch { status.textContent = 'تعذر حفظ الوسائط. تحقق من الملف والاتصال.'; form.inert = false; }
    };
})();
