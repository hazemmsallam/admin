const test = require('node:test');
const assert = require('node:assert/strict');
const {defaults, build, palaceBanks, bind, recover} = require('../../main/resources/static/js/auditorium-builder.js');
const {studioFromHall, studioTiering} = require('../../main/resources/static/js/studio-link.js');
const preset = () => Object.fromEntries(palaceBanks().map(({key, count, mode}) => [key, {count, mode}]));
const seats = (hall, key) => hall.seats.filter(s => s.sectionKey === key);
const section = (hall, key) => hall.sections.find(s => s.clientKey === key);
const groups = hall => studioFromHall(hall).model.objects.map(o => ({o, points:o.source?.points, chairs:o.loose}));

test('fixed Culture Palace preserves all original seats, labels and standing capacity', () => {
    const draft = build({banks:preset()}), prior = build(defaults());
    assert.deepEqual(draft.seats, prior.seats);
    assert.equal(draft.seats.length, 1767);
    assert.equal(section(draft, 'GA').capacity, 180);
    assert.equal(draft.sections.length, 18);
    assert.deepEqual(draft.stagePoints, prior.stagePoints);
});

test('quantity, empty, sparse numbered and seated terrace keep all physical tiers and outlines', () => {
    const prior = build(defaults());
    const banks = {...preset(), P1:{mode:'GENERAL_ADMISSION', count:99}, L1F:{mode:'EMPTY', count:0},
        BOX:{mode:'SEATED', count:1}, P3:{mode:'SEATED', count:2}, GA:{mode:'SEATED', count:315}};
    const draft = build({banks});
    assert.deepEqual(draft.sections.map(s => s.points), prior.sections.map(s => s.points));
    for (const {key,rows} of palaceBanks()) {
        const part = section(draft,key), t = studioTiering(part.tiering);
        assert.equal(t.setting, 'INDOOR');
        assert.equal(Object.keys(t.heights).length, rows.length);
        assert.equal(t.mode, key === 'P1' ? 'TERRACE' : 'TIERED');
        assert.equal(part.capacity, key === 'P1' ? 99 : null);
        assert.equal(seats(draft,key).length, banks[key].mode === 'SEATED' ? banks[key].count : 0);
    }
    assert.deepEqual(seats(draft,'R1F'), seats(prior,'R1F'));
    assert.deepEqual(seats(draft,'P3').map(s => s.rowIndex), [1,2]);
    assert.equal(new Set(draft.seats.map(s => s.label)).size, draft.seats.length);
});

test('reopening by outline retains mixed modes, small placement changes, custom labels and section IDs', () => {
    const banks = {...preset(), P3:{mode:'GENERAL_ADMISSION', count:77}, L1F:{mode:'EMPTY', count:0},
        R1F:{mode:'SEATED', count:53, dx:10, dy:5}};
    const draft = build({banks}), objects = groups(draft);
    for (const g of objects) if(g.o.kind === 'section')g.o.name='VIP';
    const previous = recover(objects);
    assert.deepEqual(build(previous.config), draft);
    const old = previous.roles.get('R1F');
    old.chairs[0].customLabel='Front';
    old.chairs[0].source.slotKey='existing';
    const {model} = studioFromHall(build(previous.config));
    let id=1000;
    bind(model,previous.config,previous,()=>++id);
    const current = model.objects.find(o=>o.auditoriumRole==='R1F');
    assert.equal(current.id, old.o.id);
    assert.equal(current.name, 'VIP');
    assert.equal(current.loose[0].label,'Front');
    assert.equal(current.loose[0].source.slotKey,'existing');
});

test('invalid modes, counts and missing banks fail instead of redistributing inventory', () => {
    const banks = preset(), max = palaceBanks().find(g => g.key === 'BOX').max;
    for (const invalid of [null, {mode:'SEATED',count:max+1}, {mode:'SEATED',count:1.5},
        {mode:'GENERAL_ADMISSION',count:0}, {mode:'GENERAL_ADMISSION',count:10001},
        {mode:'EMPTY',count:1}, {mode:'unknown',count:1}]) {
        assert.throws(()=>build({banks:{...banks, BOX:invalid}}), Error);
    }
});

test('unaffected fixed wings retain manually placed seats in the preview and after applying', () => {
    const initial = build({banks:{...preset(), L2F:{mode:'SEATED',count:5}}});
    for (const [i,s] of seats(initial,'L2F').entries()) {
        s.label=['R1','R2','S1','T1','U1'][i];
        s.rowLabel=s.label[0];
        s.seatNumber=Number(s.label[1]);
        s.layoutX+=i+2;
        s.layoutWidth=s.layoutHeight=16;
        s.rotationDegrees=45;
    }
    const previous = recover(groups(initial));
    const old = previous.roles.get('L2F');
    old.chairs[1].assignmentBlock=2;
    old.chairs[1].assignmentPosition=3;
    old.chairs[2].x+=3;
    const expected=seats(initial,'L2F');
    expected[2].layoutX+=3;
    for (const config of [previous.config,{banks:{...previous.config.banks,P1:{mode:'EMPTY',count:0}}}]) {
        assert.deepEqual(seats(build(config,previous),'L2F'),expected);
        const {model}=studioFromHall(build(config));
        let next=2000;
        bind(model,config,previous,()=>next++);
        const current=model.objects.find(o=>o.auditoriumRole==='L2F');
        assert.deepEqual(current.loose.map(s=>s.source.slotKey),old.chairs.map(s=>s.source.slotKey));
        assert.deepEqual(current.loose.map(s=>[s.label,s.rowLabel,s.c,s.x,s.y,s.w,s.h,s.rotation]),
            old.chairs.map(s=>[s.label,s.rowLabel,s.c,s.x,s.y,s.w,s.h,s.rotation]));
        assert.equal(current.loose[1].assignmentBlock,2);
        assert.equal(current.loose[1].assignmentPosition,3);
    }
    for(const changed of [{mode:'SEATED',count:6},{mode:'SEATED',count:5,dx:2},{mode:'GENERAL_ADMISSION',count:5}]) {
        const config={banks:{...previous.config.banks,L2F:changed}};
        assert.deepEqual(seats(build(config,previous),'L2F'),seats(build(config),'L2F'));
    }
});
