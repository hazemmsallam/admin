const { test } = require('node:test');
const assert = require('node:assert/strict');
const { savedIds } = require('../../main/resources/static/js/section-identity.js');
const { showLayoutSaveError, saveHallLayout, needsLayoutReload, fillSingleStandOutlines, planSectionMove,
    validSeatPlacement, clearsSeatedSurfaces, confirmSurfaceRemovals } =
    require('../../main/resources/static/js/seat-layout.js');

const url = '/halls/9/seats';
const headers = { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': 'test' };
const warning = 'Confirm table changes: Table 4 affects Recital. Check ticket settings.';
function error(reason, status = 400) {
    return { ok: false, status, text: async () => reason };
}

test('a V2 preview cannot erase floor seats or seats on a retained surface', () => {
    const saved = [{key: 'left'}, {key: 'right'}];
    const seats = [{standKey: 'left'}, {standKey: 'right'}];
    assert.equal(clearsSeatedSurfaces(seats, saved, [saved[1]], true), false);
    assert.equal(clearsSeatedSurfaces([...seats, {standKey: ''}], saved, [], true), false);
    assert.equal(clearsSeatedSurfaces([{standKey: '@floor'}], [{key: '@floor'}], [], true), false);
    assert.equal(clearsSeatedSurfaces(seats, saved, [{key: 'right', empty: true}], true), false);
    assert.equal(clearsSeatedSurfaces(seats, saved, saved.map(s => ({...s, empty: true})), false), true);
});

test('only absent saved keys are confirmed and preserved through a table retry', async () => {
    const saved = [{name: 'Front', key: 's1'}, {name: 'Rear', key: 's2'}, {name: 'Upper', key: 's3'}];
    const payload = {stands: [{key: 's2', name: 'Renamed'}, {key: 'new'}], confirmedRemovedSurfaceKeys: ['s2']};
    assert.equal(confirmSurfaceRemovals(saved, payload, message => {
        assert.match(message, /Front \[s1\]/);
        assert.match(message, /Upper \[s3\]/);
        assert.match(message, /Linked events/);
        assert.doesNotMatch(message, /Rear|s2|Renamed/);
        return true;
    }), true);
    const requests = [];
    await saveHallLayout(url, payload, headers, () => true, async (_, request) => {
        requests.push(JSON.parse(request.body));
        return requests.length === 1 ? error(warning) : Response.json({id: 9});
    });
    assert.deepEqual(requests.map(body => body.confirmedRemovedSurfaceKeys), [['s1', 's3'], ['s1', 's3']]);
    for (const stands of [undefined, null, payload.stands]) {
        const unchanged = {stands, confirmedRemovedSurfaceKeys: ['s2']};
        assert.equal(confirmSurfaceRemovals(payload.stands, unchanged, assert.fail), true);
        assert.equal(unchanged.confirmedRemovedSurfaceKeys, undefined);
    }
});

test('a normal save has no confirmation flag, including imported or previously confirmed drafts', async () => {
    const payload = { layoutWidth: 900, confirmTableChanges: true };
    const result = await saveHallLayout(url, payload, headers, assert.fail, async (_, req) => {
        assert.deepEqual(JSON.parse(req.body), { layoutWidth: 900 });
        return { ok: true, json: async () => ({ id: 9 }) };
    });
    assert.equal(result.id, 9);
});

test('declining the warning keeps the V2 draft without sending a second request', async () => {
    const payload = { layoutObjects: [{ id: 4, sellingMode: 'WHOLE_TABLE' }] };
    const before = structuredClone(payload);
    let sent = 0;
    const result = await saveHallLayout(url, payload, headers, text => {
        assert.match(text, /Table 4 affects Recital.*ticket settings/);
        assert.match(text, /Cancel to keep your draft/);
        return false;
    }, async () => { sent++; return error(warning); });
    assert.equal(sent, 1);
    assert.equal(result, null);
    assert.deepEqual(payload, before);
});

test('accepting retries once with the same reviewed snapshot and CSRF headers', async () => {
    const payload = { layoutObjects: [{ label: '4', id: 4 }], seats: [{ id: 22 }], sections: [] };
    const requests = [];
    const result = await saveHallLayout(url, payload, headers, () => {
        payload.layoutObjects[0].label = 'later edit';
        return true;
    }, async (path, req) => {
        assert.equal(path, url);
        assert.equal(req.method, 'POST');
        assert.deepEqual(req.headers, headers);
        requests.push(JSON.parse(req.body));
        return requests.length === 1 ? error(warning) : { ok: true, json: async () => ({ id: 9 }) };
    });
    assert.equal(result.id, 9);
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1], { ...requests[0], confirmTableChanges: true });
    assert.equal(requests[1].layoutObjects[0].label, '4');
    assert.equal(payload.confirmTableChanges, undefined);
});

test('unrelated errors never prompt and a rejected confirmation never loops', async () => {
    for (const response of [error('Table 4 is booked.'), error('Problem. ' + warning), error(warning, 500)]) {
        await assert.rejects(saveHallLayout(url, {}, headers, assert.fail, async () => response),
            { message: await response.text() });
    }
    let prompts = 0;
    await assert.rejects(saveHallLayout(url, {}, headers, () => {
        prompts++;
        return true;
    }, async () => error(warning)), /Confirm table changes/);
    assert.equal(prompts, 1);
});

test('other validation errors retain their original plain text and length cap', () => {
    const status = {};
    const reason = 'A configured table requires a table key.';
    showLayoutSaveError(status, reason);
    assert.equal(status.className, 'layout-status error-text');
    assert.equal(status.textContent, 'Save failed: ' + reason);
    showLayoutSaveError(status, 'x'.repeat(250));
    assert.equal(status.textContent, 'Save failed: ' + 'x'.repeat(200) + '…');
});

test('only a newly promoted tier or terrace forces the editor to read back the physical outline', () => {
    for (const mode of ['TIERED', 'TERRACE']) {
        const legacy = { clientKey: 'draft', name: 'VIP', bookingMode: mode === 'TIERED' ? 'SEATED' : 'GENERAL_ADMISSION',
            points: [{x:0,y:0},{x:120,y:0},{x:120,y:60}], tiering: { mode } };
        const linked = { ...legacy, id: 17, clientKey: 'other', surfaceKey: 'original' };
        const draft = { sections: [legacy, linked], seats: mode === 'TIERED' ? [{ label:'A-1', sectionKey:'draft' }] : [] };
        const saved = { ...legacy, id: 42 };
        const hall = { sections: [linked, saved], seats: draft.seats.map(s => ({label:s.label, sectionId:42})) };
        // Same names and reverse order. An unrelated surface cannot force a reload.
        assert.equal(needsLayoutReload(draft, hall, savedIds(draft, hall)), false);
        saved.surfaceKey = 'promoted';
        if (mode === 'TIERED') saved.points = [];
        assert.equal(needsLayoutReload(draft, hall, savedIds(draft, hall)), true);
        const next = { ...draft, sections: [saved, linked] };
        assert.equal(needsLayoutReload(next, hall, savedIds(next, hall)), false);
        assert.equal(needsLayoutReload(next, hall, null), true);
    }
});

test('newly generated seated outlines are read back without a second reload', () => {
    const section = {id: 1, clientKey:'s1', name:'A', surfaceKey:'bank', bookingMode:'SEATED', points:[]};
    const draft = {sections:[section], seats:[]};
    const hall = structuredClone(draft);
    hall.sections[0].points = [{x:20,y:20},{x:100,y:20},{x:70,y:100}];
    assert.ok(needsLayoutReload(draft, hall, savedIds(draft, hall)));
    assert.equal(needsLayoutReload(hall, hall, savedIds(hall, hall)), false);
});

test('V2 defaults follow a sole occupied stand without absorbing a shared or split fare', () => {
    const stand = {key:'rear', points:[{x:20,y:20},{x:100,y:20},{x:70,y:100}]};
    const single = {surfaceKey:'rear', bookingMode:'SEATED', clientKey:'a', points:[]};
    const seat = {sectionKey:'a', standKey:'rear'};
    fillSingleStandOutlines([stand], [single], [seat, {...seat,sectionKey:'shared'}]);
    assert.deepEqual(single.points, []);
    fillSingleStandOutlines([stand], [single, {...single, clientKey:'b'}], [seat]);
    assert.deepEqual(single.points, []);
    fillSingleStandOutlines([stand], [single], [seat]);
    assert.deepEqual(single.points, stand.points);
    assert.notEqual(single.points[0], stand.points[0]);
    const custom = [{x:30,y:30},{x:80,y:30},{x:65,y:75}];
    single.points = custom;
    fillSingleStandOutlines([stand], [single], [seat]);
    assert.equal(single.points, custom);
});

test('a stand and all its zones use one movement without rounding dividers or drifting', () => {
    const left = {surfaceKey:'stand', points:[[10,20],[55.25,20],[55.25,90],[10,90]]};
    const right = {surfaceKey:'stand', points:[[55.25,20],[100,20],[100,90],[55.25,90]]};
    const floor = {points:[[120,20],[200,20],[200,90]]};
    const stand = {key:'stand', points:[{x:10,y:20},{x:100,y:20},{x:100,y:90},{x:10,y:90}]};
    const plan = planSectionMove([stand], [left, right, floor], [left]);
    assert.deepEqual(plan.movers, [left, right]);
    assert.equal(plan.outlines.length, 1);
    assert.deepEqual(plan.fixed, [floor]);
    plan.apply(8, 12);
    plan.apply(4, -9);
    assert.deepEqual(stand.points[0], {x:14,y:11});
    assert.deepEqual(left.points[0], [14,11]);
    assert.deepEqual(left.points[1], [59.25,11]);
    assert.deepEqual(right.points[0], left.points[1]);
    assert.deepEqual(right.points[2], [104,81]);
    assert.deepEqual(floor.points[0], [120,20]);
});

test('standing on a valid platform is insufficient if a chair crosses a drawn sale boundary', () => {
    const rect = x => [{x:5,y:5},{x,y:5},{x,y:75},{x:5,y:75}];
    const footprints = new Map([['s', {polygon:rect(90)}]]);
    const sections = new Map([['vip',{polygon:rect(40),surfaceKey:'s'}], ['mixed',{polygon:[]}]]);
    const seat = {x:20,y:12,w:18,h:18,rot:0,sectionKey:'vip',standKey:'s'};
    assert.ok(validSeatPlacement(seat, sections, footprints));
    assert.equal(validSeatPlacement({...seat, rot:45}, sections, footprints), false);
    assert.ok(validSeatPlacement({...seat, x:22.000001}, sections, footprints));
    assert.ok(validSeatPlacement({...seat, sectionKey:'mixed',x:50}, sections, footprints));
    assert.equal(validSeatPlacement({...seat, sectionKey:'mixed',x:80}, sections, footprints), false);
});

test('typed table confirmation accepts translated text only for the recognized code', async () => {
    const code = 'TABLE_CHANGE_CONFIRMATION_REQUIRED';
    const typed = (message, value = code, status = 400) => ({
        ...error(message, status), headers: new Headers({'X-Ticketing-Error-Code': value})
    });
    const calls = [];
    const result = await saveHallLayout(url, {sections: []}, headers, text => {
        assert.match(text, /راجع/);
        return true;
    }, async (_, request) => {
        calls.push(request);
        return calls.length === 1 ? typed('راجع', code, 422) : Response.json({id: 9});
    });
    assert.equal(result.id, 9);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].credentials, 'same-origin');
    assert.equal(JSON.parse(calls[1].body).confirmTableChanges, true);
    await assert.rejects(saveHallLayout(url, {}, headers, assert.fail, async () => typed(warning, 'OTHER')),
        {status: 400, code: 'OTHER'});
    await assert.rejects(saveHallLayout(url, {}, headers, assert.fail, async () => typed(warning, code, 503)),
        {status: 503});
});

test('Studio cancellation and expired sessions do not retry or discard the draft', async () => {
    const draft = {hallDesign: {id: 3}};
    const labels = {warning: reason => 'studio ' + reason, expired: 'session timeout'};
    const cancelled = await saveHallLayout(url, draft, headers, question => {
        assert.match(question, /^studio /);
        return false;
    }, async () => error(warning), labels);
    assert.equal(cancelled, null);
    for (const reply of [new Response('<html>'), {redirected: true, ok: true}]) {
        await assert.rejects(saveHallLayout(url, draft, headers, assert.fail, async () => reply, labels),
            /session timeout/);
    }
    assert.deepEqual(draft, {hallDesign: {id: 3}});
});

test('an older backend can return a 422 prefix while other 422 errors never confirm', async () => {
    assert.equal(await saveHallLayout(url, {}, headers, () => false, async () => error(warning, 422)), null);
    await assert.rejects(saveHallLayout(url, {}, headers, assert.fail, async () => error('Other table rule', 422)),
        {status: 422});
});
