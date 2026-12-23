// Classic script, loaded after auditorium-builder.js in Venue Studio.
function openAuditoriumDialog({initial, previous, occupied, previewGroups, rotate, onApply}) {
    const dialog = document.createElement('dialog');
    dialog.id = 'auditoriumDialog';
    dialog.setAttribute('aria-labelledby', 'audHeading');
    const defaults = AuditoriumBuilder.defaults();
    const number = (name, label, min, max) =>
        `<label>${label}<input type="number" name="${name}" min="${min}" max="${max}" required></label>`;
    dialog.innerHTML = `
        <form novalidate autocomplete="off">
            <div class="aud-head">
                <h2 id="audHeading" autofocus tabindex="-1">Auditorium Builder</h2>
                <button type="button" class="aud-reset" title="Restore the Culture Palace preset">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3v5h5M3 8a7 7 0 1 1 .5 5"/></svg>
                    Culture Palace<span> preset</span>
                </button>
                <button type="button" class="aud-close" aria-label="Close builder">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>
                </button>
            </div>
            <div class="aud-body">
                <div class="aud-preview">
                    <div class="aud-summary" role="status" aria-atomic="true">
                        <div>Total capacity<b></b></div>
                        <div>Numbered seats<b></b></div>
                        <div>Standing<b></b></div>
                    </div>
                    <div class="aud-view">
                        <div class="aud-tabs">
                            <button type="button" class="aud-tab-plan" aria-pressed="false">Plan</button>
                            <button type="button" class="aud-tab-live" aria-pressed="true">Live 3D</button>
                            <div class="aud-camera">
                                <select data-cam="focus3" aria-label="Focus preview on"></select>
                                <button type="button" data-cam="out3" aria-label="Zoom out">−</button>
                                <button type="button" data-cam="in3" aria-label="Zoom in">+</button>
                                <button type="button" data-cam="fit3">Fit</button>
                                <button type="button" data-cam="top3">Top</button>
                                <button type="button" data-cam="inside3">Inside</button>
                            </div>
                        </div>
                        <div class="aud-plan" hidden></div>
                        <div class="aud-scene">Preparing 3D…</div>
                        <p class="aud-tips" data-cam="help3"></p>
                    </div>
                    <div class="aud-counts"></div>
                </div>
                <div class="aud-settings">
                    <div class="aud-modes">
                        <button type="button" data-layout="fixed">By section</button>
                        <button type="button" data-layout="custom">Custom shape</button>
                    </div>
                    <div class="aud-fixed">
                        <p>Culture Palace keeps the same stage, tiers and aisles. Choose what each section sells or leave it empty.</p>
                        <div class="aud-banks"></div>
                    </div>
                    <div class="aud-custom">
                    <fieldset>
                        <legend>Main floor</legend>
                        <div class="aud-fields">
                            ${number('seats', 'Total numbered seats', 60, 5000)}
                            <label>Floor blocks<select name="floorBlocks"><option>3</option><option>5</option></select></label>
                            ${number('aisle', 'Aisle width (px)', 20, 60)}
                        </div>
                        <p>Seats left after the box, wings and rear stands go to the main floor.</p>
                    </fieldset>
                    <fieldset>
                        <legend>Side balconies</legend>
                        <div class="aud-fields">
                            <label>Wings<select name="wingCount">
                                <option value="2">Both sides</option><option value="1">Left only</option>
                                <option value="3">Right only</option><option value="0">None</option>
                            </select></label>
                            ${number('wingShare', 'Wing share (%)', 10, 45)}
                            ${number('wingBend', 'Bend (°)', 0, 65)}
                        </div>
                        <label class="aud-bend">Straight<input type="range" aria-label="Adjust wing bend in degrees" min="0" max="65">Curved</label>
                        <p>Wing and rear shares use the numbered seats outside the centre box.</p>
                    </fieldset>
                    <fieldset>
                        <legend>Rear stands &amp; centre box</legend>
                        <div class="aud-fields">
                            ${number('rearShare', 'Rear share (%)', 0, 45)}
                            ${number('boxSeats', 'Centre box seats', 0, 16)}
                        </div>
                        <p>Use 10–45% for the stands. Set either value to 0 to remove that area.</p>
                    </fieldset>
                    <fieldset>
                        <legend>Standing terrace</legend>
                        <div class="aud-fields">
                            ${number('terraceCapacity', 'Standing tickets', 0, 10000)}
                            ${number('terraceSteps', 'Steps', 1, 24)}
                        </div>
                        <p>General admission adds to the seated capacity. Use 0 tickets for no terrace.</p>
                    </fieldset>
                    </div>
                </div>
            </div>
            <div class="aud-foot">
                <div class="aud-error" role="alert" hidden></div>
                <div>
                    <label class="aud-replace"><input type="checkbox" name="replace">Replace this draft, including manual edits</label>
                    <p>Changes stay in the draft until you save the hall. Removing sections can remove their prices.</p>
                </div>
                <div class="aud-actions">
                    <button type="button" class="aud-cancel">Cancel</button>
                    <button type="submit" id="previewAuditorium3D" class="border" title="Apply to draft and open the 3D editor">Edit in 3D</button>
                    <button type="submit" id="buildAuditorium" class="primary">${occupied ? 'Replace draft' : 'Use layout'}</button>
                </div>
            </div>
        </form>`;
    const get = selector => dialog.querySelector(selector);
    const form = get('form'), fields = form.elements;
    const submit = get('#buildAuditorium'), preview3D = get('#previewAuditorium3D');
    const error = get('.aud-error'), bend = get('.aud-bend input');
    const format = n => n.toLocaleString('en');
    let frame, draft, config;
    get('.aud-replace').hidden = !occupied;

    const host = get('.aud-scene'), plan = get('.aud-plan');
    const controls = id => id === 'finishStyle3' ? {value:'auditorium'} : get('[data-cam="'+id+'"]');
    const banks = new Map();
    const sectionFocus = new Map();
    let fixed = true;
    function focus(key) {
        const index = sectionFocus.get(key);
        if (!live || index == null) return;
        const selector = controls('focus3');
        selector.value = String(index);
        selector.dispatchEvent(new Event('change'));
    }
    function populateBanks(source) {
        banks.clear();
        const list = get('.aud-banks');
        list.replaceChildren();
        const guides = new Map(AuditoriumBuilder.palaceBanks().map(g => [g.key, g]));
        for (const [area, keys] of [
            ['Main floor', 'P1 P2 P3 P4 P5'], ['Rear stands & centre box', 'RL RC RR BOX'],
            ['Left wing', 'L1F L1B L2F L2B'], ['Right wing', 'R1F R1B R2F R2B'], ['Upper terrace', 'GA']
        ]) {
            const group = document.createElement('fieldset');
            const title = document.createElement('legend');
            title.textContent = area;
            group.append(title);
            for (const key of keys.split(' ')) {
                const g = guides.get(key), saved = source?.[key] || g;
                const row = document.createElement('div');
                row.className = 'aud-bank';
                row.dataset.bank = key;
                row.innerHTML = `<button type="button"></button>
                    <select><option value="SEATED">Numbered seats</option>
                        <option value="GENERAL_ADMISSION">General admission</option>
                        <option value="EMPTY">Empty</option></select>
                    <input type="number" required min="1" step="1" inputmode="numeric">`;
                const name = row.querySelector('button'), mode = row.querySelector('select'), count = row.querySelector('input');
                name.textContent = g.name;
                name.onclick = () => focus(key);
                name.title = 'Focus preview on';
                mode.setAttribute('aria-label',g.name+' · Section type');
                count.setAttribute('aria-label',g.name+' · Quantity');
                const last = {SEATED:Math.min(g.count,g.max), GENERAL_ADMISSION:g.count, EMPTY:0};
                last[saved.mode] = saved.count;
                mode.value = saved.mode;
                function switchMode() {
                    const empty = mode.value === 'EMPTY', ga = mode.value === 'GENERAL_ADMISSION';
                    row.style.setProperty('--bank-color',empty?'#a7a9b4':ga?'#16816e':g.color);
                    count.max = ga ? 10000 : g.max;
                    count.disabled = empty;
                    count.value = last[mode.value];
                }
                mode.oninput = switchMode;
                count.oninput = () => { if (count.validity.valid) last[mode.value] = count.valueAsNumber; };
                switchMode();
                banks.set(key,{row,mode,count,dx:saved.dx,dy:saved.dy});
                group.append(row);
            }
            list.append(group);
        }
    }
    function switchLayout(useFixed) {
        fixed = useFixed;
        get('.aud-fixed').hidden = !fixed;
        get('.aud-custom').hidden = fixed;
        get('[data-layout="fixed"]').setAttribute('aria-pressed',String(fixed));
        get('[data-layout="custom"]').setAttribute('aria-pressed',String(!fixed));
        fields.replace.checked = false;
        update();
    }
    get('[data-layout="fixed"]').onclick = () => switchLayout(true);
    get('[data-layout="custom"]').onclick = () => switchLayout(false);
    let live = true, scene, refreshTimer, revision = 0;
    function queueScene() {
        clearTimeout(refreshTimer);
        const request = ++revision;
        if (!live || !draft) return;
        // Update the counts immediately while coalescing slider motion into a
        // single Three.js rebuild. A closed dialog never owns a WebGL context.
        refreshTimer = setTimeout(async () => {
            try {
                const {openVenue} = await import('./studio-camera.js?v=stands6');
                if (request !== revision || !dialog.open || !draft) return;
                const groups = previewGroups(draft);
                sectionFocus.clear();
                groups.forEach(({o},i)=>sectionFocus.set(o.source?.clientKey,i));
                const {layoutWidth:w, layoutHeight:h} = draft;
                if (scene) scene.sync(w,h,groups);
                else scene = openVenue(host,w,h,groups,rotate,controls);
            } catch {
                if (!dialog.open) return;
                setView(false);
                get('.aud-tab-live').textContent = 'Retry 3D';
                get('.aud-tab-live').title = '3D unavailable. The plan is still editable.';
            }
        }, scene ? 170 : 0);
    }
    function setView(use3D) {
        live = use3D;
        get('.aud-tab-plan').setAttribute('aria-pressed',String(!live));
        get('.aud-tab-live').setAttribute('aria-pressed',String(live));
        if(live) get('.aud-tab-live').textContent = 'Live 3D';
        plan.hidden = live;
        host.hidden = get('.aud-camera').hidden = get('.aud-tips').hidden = !live;
        queueScene();
    }
    get('.aud-tab-plan').onclick = () => setView(false);
    get('.aud-tab-live').onclick = () => setView(true);

    function read() {
        if (fixed) {
            const values = {};
            for (const [key,{mode,count,dx,dy}] of banks) {
                values[key] = {mode:mode.value, count:count.valueAsNumber, dx, dy};
            }
            return {...defaults,banks:values};
        }
        const values = {};
        for (const key of Object.keys(defaults)) {
            const input = fields[key];
            if (!input.disabled && !input.validity.valid) {
                throw Error(`${input.labels[0].textContent} needs a whole number from ${input.min} to ${input.max}.`);
            }
            values[key] = input.disabled ? defaults[key] : Number(input.value);
        }
        if (values.rearShare && values.rearShare < 10) throw Error('Set the rear share to 0 or a value from 10 to 45%.');
        return values;
    }

    function renderPlan({layoutWidth, layoutHeight, seats, stagePoints, sections}) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', `0 0 ${layoutWidth} ${layoutHeight}`);
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', `Overhead plan of ${sections.length} sections facing the stage`);
        function draw(tag, attrs, parent = svg) {
            const element = document.createElementNS(ns, tag);
            for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
            parent.append(element);
            return element;
        }
        const path = points => points.map(p => p.x + ',' + p.y).join(' ');
        const bounds = points => {
            const xs = points.map(p => p.x), ys = points.map(p => p.y);
            const x = Math.min(...xs), y = Math.min(...ys);
            return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y};
        };
        const caption = (points, text, fill) => {
            const {x, y, w, h} = bounds(points);
            const size = Math.min(Math.max(layoutWidth, layoutHeight) * .026, h * .63, w / text.length);
            draw('text', {x: x + w / 2, y: y + h / 2, fill, 'font-size': size}).textContent = text;
        };
        draw('polygon', {points: path(stagePoints), fill: '#302840'});
        caption(stagePoints, 'Stage', '#fff');

        // Build one path per section, even for a large auditorium. Keep the actual seat rotations.
        const groups = new Map(sections.map(s => [s.clientKey, []]));
        for (const seat of seats) {
            const {layoutX: x, layoutY: y, layoutWidth: w, layoutHeight: h, rotationDegrees = 0} = seat;
            const a = rotationDegrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
            const u = w * .43, v = h * .4;
            const points = [[-u,-v], [u,-v], [u,v], [-u,v]].map(([dx, dy], i) =>
                (i ? 'L' : 'M') + Math.round(x + w/2 + c*dx - s*dy) + ' ' + Math.round(y + h/2 + s*dx + c*dy));
            groups.get(seat.sectionKey).push(points.join('') + 'Z');
        }
        const counts = {'Main floor': 0, 'Left wing': 0, 'Right wing': 0, 'Rear stands': 0, 'Centre box': 0};
        let standing = 0;
        for (const {clientKey: key, name, color, points, bookingMode, capacity, tiering} of sections) {
            const group = draw('g', {});
            if(fixed)group.onclick=()=>banks.get(key)?.mode.focus();
            const chairs = groups.get(key);
            const ga = bookingMode === 'GENERAL_ADMISSION';
            draw('title', {}, group).textContent = name + ' · ' + (ga ? capacity + ' standing' : chairs.length + ' seats');
            const ink=ga?'#16816e':chairs.length?color:'#a7a9b4';
            draw('polygon', {points: path(points), fill: ink, 'fill-opacity': .09, stroke: ink, 'stroke-opacity': .55}, group);
            if (ga) {
                standing += capacity;
                const steps = Object.keys(tiering.heights).length;
                for (let j = 1; j < steps; j++) {
                    const edge=points.slice(0,points.length/2).map((a,i)=>{
                        const b=points.at(-1-i);
                        return {x:a.x+(b.x-a.x)*j/steps,y:a.y+(b.y-a.y)*j/steps};
                    });
                    draw('polyline', {points:path(edge),fill:'none', stroke:ink, 'stroke-opacity': .32, 'stroke-width': 2}, group);
                }
                caption(points, 'GA '+capacity, '#165d5a');
            } else if(!chairs.length) {
                caption(points,'Empty','#666c79');
            } else {
                draw('path', {d: chairs.join(''), fill: color}, group);
                const area = key === 'BOX' ? 'Centre box' : key.startsWith('P') ? 'Main floor' :
                    key.startsWith('L') ? 'Left wing' : /^R\d/.test(key) ? 'Right wing' : 'Rear stands';
                counts[area] += chairs.length;
            }
        }
        get('.aud-plan').replaceChildren(svg);
        const values = [standing + seats.length, seats.length, standing];
        get('.aud-summary').querySelectorAll('b').forEach((label, i) => label.textContent = format(values[i]));
        const legend = get('.aud-counts');
        legend.replaceChildren();
        for (const [name, count] of Object.entries(counts)) {
            if (!count) continue;
            const item = document.createElement('div');
            const value = document.createElement('b');
            value.textContent = format(count);
            item.append(name, value);
            legend.append(item);
        }
    }
    function enable() {
        submit.disabled = preview3D.disabled = !draft || (occupied && !fields.replace.checked);
    }
    function showError(problem) {
        error.textContent = problem.message || String(problem);
        error.hidden = false;
    }
    function update() {
        cancelAnimationFrame(frame);
        try {
            fields.wingShare.disabled = fields.wingBend.disabled = bend.disabled = fields.wingCount.value === '0';
            fields.terraceSteps.disabled = fields.terraceCapacity.value === '0';
            if (fields.wingBend.value) bend.value = fields.wingBend.value;
            config = read();
            draft = AuditoriumBuilder.build(config,previous);
            renderPlan(draft);
            error.hidden = true;
        } catch (problem) {
            draft = null;
            showError(problem);
        }
        get('.aud-preview').classList.toggle('aud-stale', !draft);
        queueScene();
        enable();
    }
    function populate(values) {
        for (const key of Object.keys(defaults)) fields[key].value = values[key] ?? defaults[key];
        populateBanks(values.banks);
        switchLayout(!!values.banks || Object.keys(defaults).every(key=>values[key]===defaults[key]));
    }
    get('.aud-reset').onclick = () => populate(defaults);
    get('.aud-close').onclick = get('.aud-cancel').onclick = () => dialog.close();
    form.oninput = event => {
        if (event.target.closest('.aud-camera')) return;
        if (event.target === fields.replace) return enable();
        if (event.target === bend) fields.wingBend.value = bend.value;
        draft = null;
        enable();
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(update);
    };
    form.onsubmit = event => {
        event.preventDefault();
        update();
        if (submit.disabled) return;
        try {
            onApply(draft, config, event.submitter === preview3D);
            dialog.close();
        } catch (problem) {
            showError(problem);
        }
    };
    // Shield the underlying 2D/3D editor from Delete, Escape and undo shortcuts.
    dialog.onkeydown = dialog.onkeyup = event => event.stopPropagation();
    dialog.onclose = () => {
        cancelAnimationFrame(frame);
        clearTimeout(refreshTimer);
        scene?.dispose();
        dialog.remove();
    };
    document.body.append(dialog);
    populate(initial || defaults);
    dialog.showModal();
}
