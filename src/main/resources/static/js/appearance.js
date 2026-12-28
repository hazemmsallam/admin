export const presets = {
    original: {finish:'ORIGINAL', trim:'ORIGINAL', lighting:'ORIGINAL', intensity:100, upholstery:'SECTION', stage:'ORIGINAL'},
    gala: {finish:'GOLD', trim:'GOLD', lighting:'WARM', intensity:115, upholstery:'BURGUNDY', stage:'VELVET'},
    rose: {finish:'ROSE', trim:'GOLD', lighting:'COOL', intensity:105, upholstery:'EMERALD', stage:'IVORY'},
    concert: {finish:'NIGHT', trim:'SILVER', lighting:'CONCERT', intensity:120, upholstery:'NAVY', stage:'MIDNIGHT'}
};
const fields = Object.keys(presets.original);
export function effective(data, draft) {
    return draft ?? data.inherited ?? presets.original;
}
export function sameProfile(a,b) {
    return a == null || b == null ? a == b : fields.every(key => a[key] === b[key]);
}

// Mirror the mobile v1 bridge. Keep layout IDs and tier settings, omit commercial data.
export function venueLayout(hall, appearance) {
    const tiers = {}, members = new Map(), tables = [], standSeats = new Map();
    // A single GA section carries its own steps. Split zones share a stand.
    const admissionSurfaces = new Map();
    const sections = (hall.sections ?? []).filter(s=>s.bookingMode!=="EMPTY").map(s => {
        const clientKey = 'section:' + s.id;
        if (s.bookingMode === 'GENERAL_ADMISSION' && s.surfaceKey) {
            if (!admissionSurfaces.has(s.surfaceKey)) admissionSurfaces.set(s.surfaceKey, []);
            admissionSurfaces.get(s.surfaceKey).push(s.id);
        }
        const tier = s.tiering;
        if (tier && tier.mode !== 'AUTO' && (s.bookingMode === 'SEATED' || tier.mode === 'TERRACE')) {
            tiers[clientKey] = tier;
        }
        return {clientKey, name:(s.name ?? '').trim(), color:s.color ?? '#507bb8', points:s.points ?? []};
    });
    const seats = (hall.seats ?? []).map(s => {
        if (s.standKey && !hall.stands?.some(p=>p.key===s.standKey&&p.type==="FLAT")) {
            if (!standSeats.has(s.standKey)) standSeats.set(s.standKey, []);
            standSeats.get(s.standKey).push(s.id);
        }
        if (s.tableKey) {
            if (!members.has(s.tableKey)) members.set(s.tableKey, []);
            members.get(s.tableKey).push(s.id);
        }
        const label = s.label ?? '';
        return {
            seatId:s.id, label, rowLabel:s.rowLabel ?? label.replace(/-\d+$/, ''), seatNumber:s.seatNumber,
            sectionName:s.sectionName, sectionKey:s.sectionId == null ? null : 'section:' + s.sectionId,
            layoutX:s.layoutX ?? 0, layoutY:s.layoutY ?? 0, layoutWidth:s.layoutWidth ?? 42,
            layoutHeight:s.layoutHeight ?? 38, rotationDegrees:s.rotationDegrees ?? 0
        };
    });
    const layoutObjects = [];
    for (const item of hall.layoutObjects ?? []) {
        if (item.objectType === 'SEATING_TIERS') continue;
        const objectType = item.objectType ?? 'TABLE';
        if (objectType === 'TABLE' && item.sellingMode === 'WHOLE_TABLE') {
            tables.push({tableId:item.id, sectionId:item.sectionId, label:item.label,
                guestCapacity:item.guestCapacity, seatIds:members.get(item.tableKey) ?? []});
        }
        layoutObjects.push({
            id:item.id, objectType, shape:item.shape ?? 'SQUARE', label:item.label,
            layoutX:item.layoutX ?? 0, layoutY:item.layoutY ?? 0, layoutZ:item.layoutZ ?? 0,
            layoutWidth:item.layoutWidth ?? 90, layoutDepth:item.layoutDepth ?? 90,
            objectHeight:item.objectHeight ?? 40, rotationDegrees:item.rotationDegrees ?? 0
        });
    }
    const viewerData = {sections:tiers, appearance};
    const stands = (hall.stands ?? []).filter(s => s.tiering?.structure || (hall.hallDesign && s.key.startsWith('hall-')) ||
        admissionSurfaces.get(s.key)?.length !== 1 ||
        hall.sections.some(zone=>zone.surfaceKey===s.key&&JSON.stringify(zone.points)!==JSON.stringify(s.points)));
    if (stands.length) viewerData.stands = stands.map(stand => ({
        ...stand, seatIds:(standSeats.get(stand.key) ?? []).sort((a,b) => a-b),
        ...(stand.type==='FLAT' && stand.tiering?.base>0 ? {
            flatSectionIds:hall.sections.filter(s=>s.surfaceKey===stand.key).map(s=>s.id)
        } : {}),
        ...(admissionSurfaces.has(stand.key) ? {admissionSectionIds:admissionSurfaces.get(stand.key)} : {})
    }));
    // As on the phone, the adverts travel on the first stand that is still in the list,
    // and on the first section of a stadium that is general admission alone.
    const carrier = stands.length ? viewerData.stands[0] : sections[0];
    if (carrier && hall.stadiumMedia) carrier.stadiumMedia = hall.stadiumMedia;
    // Room walls also exist before a sellable section is created. Match the mobile transport.
    if (hall.hallDesign) viewerData.hallScene = hall.hallDesign.scene;
    // A stadium from the stadium builder is drawn from its choices. They travel with the first section.
    if (hall.stadiumDesign && sections.length) {
        sections[0].stadiumDesign = hall.stadiumDesign;
        if (hall.stadiumMedia) sections[0].stadiumMedia = hall.stadiumMedia;
    }
    layoutObjects.push({objectType:'SEATING_TIERS', layoutWidth:0, layoutDepth:0, viewerData});
    return {rendererKey:hall.rendererKey, rendererVersion:hall.rendererVersion, architectureTemplate:hall.architectureTemplate, venueStyle:hall.venueStyle ?? 'GOLD-GOLD', layoutWidth:hall.layoutWidth ?? 900,
        layoutHeight:hall.layoutHeight ?? 600, stagePoints:hall.stagePoints ?? [], sections, seats, tables, layoutObjects};
}

const byId = id => document.getElementById(id);
function preview(hall) {
    const host = byId('scene'), status = byId('viewerStatus');
    let scene, openVenue, timer, pending, rendered;
    const cameras = byId('cameraControls');
    cameras.addEventListener('click', () => {
        byId('cameraTip').textContent = byId('inside3').getAttribute('aria-pressed') === 'true'
            ? 'Drag to look around · Use + or − to walk' : 'Drag to rotate · Scroll to zoom';
    });
    document.querySelectorAll('[data-camera]').forEach(button => {
        button.onclick = () => scene?.camera(button.dataset.camera);
    });
    function release() {
        clearTimeout(timer);
        scene?.dispose();
        scene = rendered = null;
    }
    function failed() {
        release();
        status.textContent = '3D preview unavailable. Check WebGL and reload the page.';
        status.hidden = false;
    }
    function render() {
        if (!openVenue || !pending || sameProfile(rendered, pending)) return;
        const mode = cameras.querySelector('[aria-pressed=true]');
        release();
        try {
            const layout = venueLayout(hall, pending);
            // The preview never creates a selection or contacts a booking endpoint.
            scene = openVenue(host, layout, {
                failed, rendered() { status.hidden = true; },
                announce() {}, toggle() {}, toggleTable() {}, tableStatus:() => 'available'
            });
            // A Roman theatre uses the existing finish field for the sky and stone.
            // Preserve the stored values and the original palettes of indoor venues.
            if (host.classList.contains('theatre')) {
                byId('finishLabel').textContent = 'Time of day';
                const names = {ORIGINAL:'Day · Limestone', GOLD:'Day · Gold', ROSE:'Day · Rose', NIGHT:'Night · Amber'};
                for (const option of byId('finish').options) option.textContent = names[option.value];
            }
            scene.state({available:layout.seats.map(s => s.seatId), selected:[]});
            if (mode && mode.id !== 'fit3') mode.click();
            rendered = pending;
        } catch {
            failed();
        }
    }
    import(host.dataset.module).then(async module => {
        openVenue = module.prepareVenue ? await module.prepareVenue(venueLayout(hall, pending)) : module.openVenue;
        render();
    }).catch(failed);
    window.addEventListener('pagehide', release);
    window.addEventListener('pageshow', event => { if (event.persisted) render(); });
    return profile => {
        pending = profile;
        clearTimeout(timer);
        timer = setTimeout(render, 140);
    };
}

function start(form) {
    let data = JSON.parse(byId('appearanceData').textContent);
    const hall = JSON.parse(byId('hallData').textContent);
    if (byId('stadiumData')) {
        hall.stadiumMedia = JSON.parse(byId('stadiumData').textContent);
        const url = hall.stadiumMedia.mp4Url;
        if (url?.startsWith('/uploads/stadium-')) hall.stadiumMedia.mp4Url = location.pathname + '/stadium-media/' + url.split('/').pop();
    }
    const updatePreview = preview(hall);
    const eventScope = form.dataset.event === 'true';
    const save = byId('saveAppearance'), reset = byId('resetAppearance'), undo = byId('undoAppearance');
    const status = byId('appearanceStatus');
    const buttons = form.querySelectorAll('[data-preset]');
    let draft = data.settings, saving = false;

    function message(text, type = '') {
        status.dataset.type = type;
        status.textContent = text;
    }
    function refresh() {
        const dirty = !sameProfile(draft, data.settings);
        const profile = effective(data, draft);
        for (const key of fields) byId(key).value = profile[key];
        byId('intensityValue').textContent = profile.intensity + '%';
        byId('styleSource').textContent = eventScope
            ? (draft ? 'Event override' : 'Using layout') : (draft ? 'Layout default' : 'Original style');
        for (const button of buttons) {
            button.setAttribute('aria-pressed', String(sameProfile(profile, presets[button.dataset.preset])));
        }
        reset.disabled = draft == null;
        save.disabled = !dirty;
        undo.hidden = !dirty;
        message(!dirty ? 'No unsaved changes' : draft ? 'Unsaved changes'
            : eventScope ? 'Save to remove this event override.' : 'Save to restore the original style.');
        updatePreview(profile);
    }
    for (const button of buttons) {
        button.onclick = () => {
            draft = presets[button.dataset.preset];
            refresh();
        };
    }
    for (const key of fields) {
        byId(key).addEventListener('input', event => {
            const value = key === 'intensity' ? event.target.valueAsNumber : event.target.value;
            draft = {...effective(data, draft), [key]:value};
            refresh();
        });
    }
    reset.onclick = () => { draft = null; refresh(); };
    undo.onclick = () => { draft = data.settings; refresh(); };
    window.addEventListener('beforeunload', event => {
        if (!sameProfile(draft, data.settings)) event.preventDefault();
    });
    const meta = name => document.querySelector('meta[name="' + name + '"]').content;
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (saving || save.disabled) return;
        form.inert = saving = true;
        message('Saving…');
        try {
            const headers = {[meta('_csrf_header')]:meta('_csrf'), Accept:'application/json'};
            if (draft) headers['Content-Type'] = 'application/json';
            const response = await fetch(location.pathname, {
                method:draft ? 'PUT' : 'DELETE', headers, body:draft ? JSON.stringify(draft) : undefined
            });
            if (response.redirected || response.status === 403) throw Error('Reload and sign in again.');
            const result = await response.json();
            if (!response.ok || !result.layoutId) throw Error(result.message || 'Could not save the appearance.');
            if (result.layoutId !== data.layoutId) {
                window.location.reload();
                return;
            }
            data = result;
            draft = data.settings;
            refresh();
            message('Appearance saved', 'saved');
        } catch (error) {
            message(error instanceof TypeError || error instanceof SyntaxError
                ? 'Could not confirm the save. Reload to check the current settings.' : error.message, 'error');
        } finally {
            form.inert = saving = false;
        }
    });
    refresh();
}

if (typeof document !== 'undefined') start(byId('appearanceForm'));
