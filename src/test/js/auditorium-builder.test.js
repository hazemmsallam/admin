const test = require('node:test');
const assert = require('node:assert/strict');
const {defaults, build, recover, bind} = require('../../main/resources/static/js/auditorium-builder.js');
const {studioFromHall, studioTiering} = require('../../main/resources/static/js/studio-link.js');

const layout = overrides => build({...defaults(), ...overrides});
const count = (hall, pattern) => hall.seats.filter(s => pattern.test(s.sectionKey)).length;

function checkSeats(hall, total) {
    assert.equal(hall.seats.length, total);
    const sections = new Map(hall.sections.map(s => [s.clientKey, s]));
    assert.equal(sections.size, hall.sections.length);
    for (const s of [...hall.sections, {points:hall.stagePoints}]) {
        assert.ok(s.points.length >= 3);
        for (const {x,y} of s.points) {
            assert.ok(x >= 0 && x <= hall.layoutWidth && y >= 0 && y <= hall.layoutHeight);
        }
    }
    const labels = new Set(), slots = new Set();
    for (const seat of hall.seats) {
        const section = sections.get(seat.sectionKey);
        assert.equal(section?.bookingMode, 'SEATED');
        assert.equal(seat.sectionName, section.name);
        assert.ok(seat.label.length <= 16 && seat.rowLabel.length <= 8);
        assert.ok(seat.seatNumber > 0 && seat.rowIndex > 0);
        assert.ok(Number.isInteger(seat.rotationDegrees) && Math.abs(seat.rotationDegrees) <= 180);
        labels.add(seat.label.toUpperCase());
        slots.add([seat.sectionKey,seat.rowLabel,seat.seatNumber].join(':'));
    }
    assert.equal(labels.size, total);
    assert.equal(slots.size, total);
}

test('Culture Palace defaults open as editable V2 sections, with standing capacity separate', () => {
    const hall = layout();
    checkSeats(hall, 1767);
    assert.equal(hall.venueStyle, 'AUDITORIUM-GOLD');
    assert.deepEqual([/^P/, /^L\d/, /^R\d/, /^R[LCR]$/, /^BOX$/].map(p => count(hall,p)),
        [709,294,294,462,8]);
    assert.equal(hall.sections.length, 18);
    const {model} = studioFromHall(hall);
    const sections = model.objects.filter(o => o.kind === 'section');
    assert.equal(sections.length, 18);
    assert.equal(sections.reduce((n,o) => n+o.loose.length, 0), 1767);
    for (const o of sections) {
        assert.equal(o.tiering.setting, 'INDOOR');
        if (o.source.bookingMode === 'SEATED') {
            assert.equal(o.tiering.mode, 'TIERED');
            assert.ok(o.loose.length);
        } else {
            assert.equal(o.tiering.mode, 'TERRACE');
            assert.equal(o.source.capacity, 180);
            assert.equal(Object.keys(o.tiering.heights).length, 12);
            assert.equal(o.loose.length, 0);
        }
    }
    assert.equal(sections.filter(o => o.tiering.mode === 'TERRACE').length, 1);
});

test('three floor blocks alone receive every seat, without leftover wings, box or terrace', () => {
    const hall = layout({seats:61, floorBlocks:3, wingCount:0, rearShare:0, boxSeats:0, terraceCapacity:0});
    checkSeats(hall, 61);
    assert.deepEqual(hall.sections.map(s => s.clientKey).sort(), ['P2','P3','P4']);
});

test('left, right and paired wings share one allocation, including odd totals', () => {
    for (const [wingCount,left,right] of [[1,true,false],[3,false,true],[2,true,true]]) {
        const hall = layout({seats:1005, boxSeats:4, wingCount, wingShare:25, rearShare:20});
        checkSeats(hall, 1005);
        const l = count(hall,/^L\d/), r = count(hall,/^R\d/);
        assert.equal(l>0,left);
        assert.equal(r>0,right);
        assert.equal(l+r,250);
        assert.equal(count(hall,/^R[LCR]$/),200);
        assert.equal(count(hall,/^BOX$/),4);
    }
});

test('wing bend changes the turn at the end of a row, aisle width changes floor spacing', () => {
    const straight = layout({wingBend:0, aisle:20}), curved = layout({wingBend:65, aisle:60});
    const angles = hall => new Set(hall.seats.filter(s => s.rowLabel === 'L1B-A').map(s => s.rotationDegrees));
    assert.equal(angles(straight).size, 1);
    assert.ok(angles(curved).size > 1);
    function gap(hall) {
        const front = code => {
            const section = hall.sections.find(s => s.clientKey === code);
            return section.points.slice(0,section.points.length/2).map(p => p.x);
        };
        return Math.min(...front('P4')) - Math.max(...front('P3'));
    }
    assert.ok(gap(curved) > gap(straight));
    assert.deepEqual(curved.seats.map(s => s.label), straight.seats.map(s => s.label));
});

test('large plans and custom standing steps stay within the portable tier limits', () => {
    const hall = layout({seats:5000, terraceCapacity:10000, terraceSteps:24});
    checkSeats(hall, 5000);
    const terrace = hall.sections.find(s => s.bookingMode === 'GENERAL_ADMISSION');
    assert.equal(terrace.capacity, 10000);
    assert.equal(terrace.points.length, 4);
    const heights = Object.values(studioTiering(terrace.tiering).heights);
    assert.equal(heights.length,24);
    assert.ok(heights.every((h,i) => h <= 300 && (!i || h > heights[i-1])));
});

test('invalid capacities, arrangements and fractional step counts are rejected', () => {
    for (const invalid of [{seats:59}, {seats:5001}, {seats:101.5}, {floorBlocks:4}, {aisle:0},
        {wingCount:4}, {wingBend:66}, {wingShare:46}, {rearShare:5}, {boxSeats:-1},
        {terraceCapacity:-1}, {terraceSteps:2.5}, {terraceSteps:25}]) {
        assert.throws(() => layout(invalid), Error, JSON.stringify(invalid));
    }
});

function unpack(hall) {
    const {model}=studioFromHall(hall);
    return model.objects.map(o=>({o,points:o.source?.points,chairs:o.loose}));
}

test('reopening an auditorium restores its settings from geometry without relying on section names',()=>{
    for(const c of [defaults(),{...defaults(),seats:539,wingCount:3,wingBend:3,aisle:45,floorBlocks:3},
        {...defaults(),seats:1213,wingBend:25,boxSeats:0,terraceCapacity:91,terraceSteps:7}]) {
        const hall=build(c);
        hall.sections.forEach(s=>s.name='VIP');
        const recovered=recover(unpack(hall));
        assert.deepEqual(recovered.config,c);
    }
    const groups=unpack(layout());
    groups[1].points[1].x+=20;
    assert.equal(recover(groups),null);
});

test('regeneration keeps the physical section and seat slots including custom labels, with no ID reuse on replacement',()=>{
    const groups=unpack(layout());
    const previous=recover(groups);
    const centre=previous.roles.get('P3');
    const first=centre.chairs[0];
    first.customLabel='VIP-107';
    first.number=107;
    centre.o.seatNumbering={first:107,order:'right'};
    const setup={...defaults(),floorBlocks:3,wingBend:22,seats:1941};
    const {model}=studioFromHall(build(setup));
    let next=100;
    bind(model,setup,previous,()=>next++);
    const updated=model.objects.find(o=>o.auditoriumRole==='P3');
    assert.equal(updated.id,centre.o.id);
    assert.equal(updated.loose[0].source.slotKey,first.source.slotKey);
    assert.equal(updated.loose[0].label,'VIP-107');
    assert.equal(updated.loose[0].number,107);
    assert.equal(updated.loose[0].source.seatNumber,107);
    assert.deepEqual(updated.seatNumbering,centre.o.seatNumbering);
    assert.equal(new Set(model.objects.flatMap(o=>(o.loose||[]).map(s=>s.source.slotKey))).size,setup.seats);
    assert.equal(new Set(model.objects.map(o=>o.id)).size,model.objects.length);
    const fresh=studioFromHall(build(setup)).model;
    bind(fresh,setup,null,()=>next++);
    for(const o of fresh.objects) {
        assert.ok(o.id>=100);
        for(const s of o.loose||[])assert.ok(!s.source.slotKey.startsWith('old-seat:'));
    }
});
