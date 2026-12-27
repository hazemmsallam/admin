const test = require('node:test');
const assert = require('node:assert/strict');
const {defaults, generate, infer} = require('../../main/resources/static/js/amphitheatre.js');

const band = (rows, seats = 0) => ({name: 'Seating', color: '#65310a', rows, seats});
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' differs from ' + b);

function edges(points) {
    return points.map((p, i) => [p, points[(i + 1) % points.length]]);
}

function intersects([a, b], [c, d]) {
    const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return Math.min(a.x, b.x) <= Math.max(c.x, d.x) && Math.max(a.x, b.x) >= Math.min(c.x, d.x)
        && Math.min(a.y, b.y) <= Math.max(c.y, d.y) && Math.max(a.y, b.y) >= Math.min(c.y, d.y)
        && cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0;
}

function inside(boundary, p) {
    let hit = false;
    for (const [a, b] of boundary) {
        if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y)) hit = !hit;
    }
    return hit;
}

function footprint(s) {
    const w = s.layoutWidth / 2, h = (s.layoutHeight ?? s.layoutDepth) / 2;
    const c = Math.cos(s.rotationDegrees * Math.PI / 180), t = Math.sin(s.rotationDegrees * Math.PI / 180);
    return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => ({
        x: s.layoutX + w + x * c - y * t, y: s.layoutY + h + y * c + x * t
    }));
}

function checkGeometry(c) {
    const plan = generate(c);
    const {sections, seats, stagePoints, layoutObjects, layoutWidth: w, layoutHeight: h} = plan;
    const cx = w / 2, cy = h - c.stageDepth - 109, sweep = c.sweep * Math.PI / 180;
    const radius = p => Math.hypot(p.x - cx, cy - p.y);
    const angle = p => Math.atan2(p.x - cx, cy - p.y);
    const polygons = [...sections.map(s => s.points), stagePoints, ...layoutObjects.map(footprint)].map(edges);
    assert.ok(w >= 320 && w <= 12000 && h >= 240 && h <= 12000);
    for (const [i, polygon] of polygons.entries()) {
        for (const [j, e] of polygon.entries()) {
            const {x, y} = e[0];
            assert.ok(x >= 75 && x <= w - 75 && y >= 65 && y <= h - 96);
            for (let k = j + 2; k < polygon.length; k++) {
                if (j || k !== polygon.length - 1) assert.ok(!intersects(e, polygon[k]), 'self-intersection');
            }
        }
        for (const other of polygons.slice(0, i)) {
            assert.ok(!inside(other, polygon[0][0]) && !inside(polygon, other[0][0]));
            assert.ok(!polygon.some(e => other.some(f => intersects(e, f))), 'boundaries touch');
        }
    }
    assert.equal(layoutObjects.length, c.gates);
    assert.equal(new Set(layoutObjects.map(g => g.label)).size, c.gates);
    for (const gate of layoutObjects) {
        assert.equal(gate.objectType, 'ENTRANCE');
        assert.equal(gate.shape, 'RECTANGLE');
        assert.ok(gate.layoutWidth >= 20 && gate.layoutWidth <= 128);
        assert.deepEqual([gate.layoutDepth, gate.objectHeight, gate.layoutY + 12], [24, 72, cy + 48]);
    }
    const xs = stagePoints.map(p => p.x), ys = stagePoints.map(p => p.y);
    close(Math.min(...xs), cx + c.stageOffset - c.stageWidth / 2);
    close(Math.max(...xs), cx + c.stageOffset + c.stageWidth / 2);
    close(Math.min(...ys), cy + 13);
    close(Math.max(...ys), h - 96);

    assert.equal(new Set(seats.map(s => s.label)).size, seats.length);
    assert.equal(new Set(sections.map(s => s.clientKey)).size, c.bands.length);
    let inner = c.innerRadius, index = 0, n = 0, expectedHeight = c.base;
    for (const [i, section] of sections.entries()) {
        const {points, tiering} = section;
        assert.ok(points.length <= 2000);
        const group = c.bands[i], outer = inner + group.rows * c.rowDepth;
        assert.equal(section.shapeKind, 'POLYGON');
        assert.equal(section.bookingMode, 'SEATED');
        assert.deepEqual([tiering.mode, tiering.setting, tiering.angle], ['TIERED', 'OUTDOOR', 180]);
        assert.ok(tiering.base <= 200);
        const split = points.findIndex(p => Math.abs(radius(p) - inner) < 1e-7);
        const front = points.slice(split), back = points.slice(0, split);
        assert.ok(front.length >= 13 && back.length >= 13);
        for (const [j, p] of front.entries()) {
            close(radius(p), inner);
            close(angle(p), sweep * (0.5 - j / (front.length - 1)));
        }
        close(angle(back[0]), -sweep / 2);
        close(angle(back.at(-1)), sweep / 2);
        let exits = 0;
        for (let j = 0; j < back.length; j++) {
            if (j) assert.ok(angle(back[j]) >= angle(back[j - 1]) - 1e-8);
            if (Math.abs(radius(back[j]) - outer) < 1e-7) continue;
            const notch = back.slice(j - 1, j + 3);
            const mid = sweep * (++exits / (c.aisleCount + 1) - 0.5);
            const delta = Math.asin(c.aisleWidth / (2 * outer));
            for (const [k, p] of notch.entries()) {
                close(radius(p), k === 1 || k === 2 ? outer - 4 : outer);
                close(angle(p), mid + (k < 2 ? -delta : delta));
            }
            j++;
        }
        assert.equal(exits, c.aisleCount);
        for (let j = 0; j < group.rows; j++) {
            index++;
            const row = seats.filter(s => s.rowIndex === index);
            const requested = group.counts?.[j] ?? group.seats;
            assert.ok(row.length > 0);
            if (requested) assert.equal(row.length, requested);
            assert.equal(tiering.heights?.[j + 1] ?? tiering.base + j * tiering.rise, expectedHeight);
            expectedHeight += c.rise;
            n += row.length;
            let last;
            for (const [k, seat] of row.entries()) {
                assert.equal(seat.sectionKey, section.clientKey);
                assert.equal(seat.sectionName, section.name);
                const number = c.firstSeat + (c.direction === 'rtl' ? row.length - 1 - k : k);
                assert.equal(seat.seatNumber, number);
                assert.equal(seat.label, seat.rowLabel + '-' + String(number).padStart(2, '0'));
                assert.ok(seat.rowLabel.length <= 8 && seat.label.length <= 16);
                assert.ok([seat.layoutX, seat.layoutY, seat.rotationDegrees].every(Number.isInteger));
                assert.equal(seat.layoutWidth, 12);
                assert.equal(seat.layoutHeight, 10);
                assert.ok(Math.abs(seat.rotationDegrees) <= 180);
                const p = {x: seat.layoutX + 6, y: seat.layoutY + 5};
                assert.ok(Math.abs(radius(p) - inner - (j + 0.5) * c.rowDepth) <= Math.SQRT1_2);
                assert.ok(Math.cos(angle(p) + Math.PI - seat.rotationDegrees * Math.PI / 180) > Math.cos(Math.PI / 180));
                // A pitch greater than the diagonal prevents overlap even after rotation.
                if (last) assert.ok(angle(p) > angle(last) && Math.hypot(p.x - last.x, p.y - last.y) > Math.hypot(12, 10));
                last = p;
                const corners = footprint(seat);
                assert.ok(inside(polygons[i], corners[0]));
                assert.ok(!edges(corners).some(e => polygons[i].some(f => intersects(e, f))), seat.label);
                for (const corner of corners) {
                    for (let a = 0; a <= c.aisleCount + 1; a++) {
                        const dir = sweep * (a / (c.aisleCount + 1) - 0.5);
                        const distance = Math.abs((corner.x - cx) * Math.cos(dir) + (corner.y - cy) * Math.sin(dir));
                        const clearance = a === 0 || a === c.aisleCount + 1 ? 10 : c.aisleWidth / 2;
                        assert.ok(distance >= clearance, seat.label + ' blocks an aisle or side');
                    }
                }
            }
        }
        inner = outer + c.gap;
        expectedHeight += 4;
    }
    assert.equal(n, seats.length);
    return plan;
}

function numberedPreset() {
    const c = defaults();
    // Older numbered layouts and the dialog omit bookingMode for seats.
    c.bands = c.bands.map(({name, color, rows}) => ({name, color, rows, seats: 0}));
    return c;
}

test('new Amman layouts start with three editable GA terraces and no seat records', () => {
    const c = defaults(), plan = generate();
    assert.deepEqual(plan, generate(c));
    assert.equal(plan.seats.length, 0);
    assert.deepEqual(plan.sections.map(s => s.capacity), [202, 421, 643]);
    for (const s of plan.sections) {
        assert.equal(s.bookingMode, 'GENERAL_ADMISSION');
        assert.equal(s.tiering.mode, 'TERRACE');
        assert.equal(Object.keys(s.tiering.heights).length, 7);
    }
    c.bands[0].capacity = 370;
    c.bands[1].bookingMode = 'SEATED';
    const mixed = generate(c);
    assert.deepEqual(mixed.sections.map(s => s.capacity), [370, null, 643]);
    assert.equal(mixed.seats.length, 421);
    assert.ok(mixed.seats.every(s => s.sectionKey === mixed.sections[1].clientKey));
    assert.deepEqual(generate(), plan);
});

test('the numbered Amman option retains all 1,266 seats', () => {
    const c = numberedPreset(), copy = structuredClone(c);
    const plan = checkGeometry(c);
    assert.deepEqual(c, copy);
    assert.equal(plan.schema, 'event-ticketing.hall-layout');
    assert.equal(plan.schemaVersion, 1);
    assert.equal(plan.venueStyle, 'GOLD-GOLD');
    assert.deepEqual(plan.sections.map(s => plan.seats.filter(t => t.sectionKey === s.clientKey).length), [202, 421, 643]);
    assert.deepEqual(plan.sections.map(s => s.tiering.base), [10, 84, 158]);
    assert.deepEqual(plan.layoutObjects.map(g => g.label), ['West Gate', 'East Gate']);
    assert.deepEqual(JSON.parse(JSON.stringify(plan)), generate(numberedPreset()));
    plan.seats[0].label = 'edited';
    c.bands[0].rows = 9;
    assert.equal(generate(numberedPreset()).seats[0].label, 'A-01');
    assert.deepEqual(numberedPreset(), copy);
});

test('partial arcs, off-centre stages, gates and independently sized rows keep clearances', () => {
    checkGeometry({...defaults(), sweep: 60, innerRadius: 80, rowDepth: 18, aisleCount: 0,
        gates: 0, stageShape: 'rect', stageDepth: 40, stageWidth: 60, bands: [band(1)]});
    checkGeometry({...defaults(), sweep: 135, innerRadius: 180, rowDepth: 19, aisleCount: 3, aisleWidth: 25,
        gates: 4, gap: 4, stageShape: 'bow', stageOffset: -1200, stageWidth: 1200, stageDepth: 500,
        bands: [{...band(4), counts: [1, 3, 0, 16]}, band(5, 22)]});
    checkGeometry({...defaults(), sweep: 170, innerRadius: 1500, rowDepth: 48, aisleCount: 16, aisleWidth: 60,
        gates: 2, gap: 120, stageShape: 'runway', stageOffset: 1200, bands: [band(2, 200), band(1, 20)]});
});

test('all eight bands support 30 rows, alphabetic labels and height overrides above 200', () => {
    const plan = checkGeometry({...defaults(), sweep: 60, rowDepth: 18, innerRadius: 80, gap: 4, base: 10,
        rise: 1, aisleCount: 0, bands: Array.from({length: 8}, () => band(30, 1))});
    assert.equal(plan.seats[26].label, 'AA-01');
    assert.equal(plan.sections[7].tiering.base, 200);
    assert.equal(plan.sections[7].tiering.heights[30], 277);
});

test('the seat limit is inclusive and never silently truncates a row', () => {
    const c = {...defaults(), innerRadius: 1500, bands: [band(25, 200)]};
    assert.equal(generate(c).seats.length, 5000);
    assert.throws(() => generate({...c, bands: [band(25, 201)]}), /5,000/);
});

function decoded(plan) {
    return plan.sections.map(s => {
        const seats = plan.seats.filter(t => t.sectionKey === s.clientKey).reverse();
        const rows = [...new Set(seats.map(t => t.rowIndex))].sort((a, b) => a - b);
        const counts = rows.map(r => seats.filter(t => t.rowIndex === r).length);
        const p = s.points[0], q = s.points.at(-1);
        const cx = plan.layoutWidth / 2;
        const sweep = 2 * Math.atan2(q.x - p.x, q.y - p.y);
        const outer = (cx - p.x) / Math.sin(sweep / 2), inner = (cx - q.x) / Math.sin(sweep / 2);
        const cy = p.y + outer * Math.cos(sweep / 2);
        const notches = s.points.filter(t => Math.abs(Math.hypot(t.x - cx, t.y - cy) - (outer - 4)) < 1e-6);
        const aisleCount = notches.length / 2;
        const aisleWidth = aisleCount && Math.hypot(notches[0].x - notches[1].x, notches[0].y - notches[1].y)
            * outer / (outer - 4);
        return {inner, outer, cx, cy, sweep, aisleCount, aisleWidth, counts, seats,
            base: s.tiering.base, rise: s.tiering.rise, name: s.name, color: s.color};
    });
}

test('inference preserves automatic growth and reverses saved custom numbering without changing geometry', () => {
    const initial = generate(numberedPreset());
    assert.deepEqual(infer(decoded(initial), initial.stagePoints, 2), numberedPreset());
    const byBand = decoded(initial).map(({seats, ...b}, studioId) => ({...b, studioId}));
    const restored = infer(byBand, initial.stagePoints, 2);
    assert.deepEqual(restored.bands.map(b => b.studioId), [0, 1, 2]);
    assert.deepEqual(generate(restored), initial);
    for (const stageShape of ['rect', 'chamfer', 'bow', 'runway']) {
        const c = {...defaults(), sweep: 132, aisleCount: 3, aisleWidth: 24, rowDepth: 21, innerRadius: 224,
            stageOffset: -81, stageWidth: 557, stageDepth: 99, stageShape, gates: 4,
            direction: 'rtl', firstRow: 'Z', firstSeat: 101, base: 170, rise: 6, gap: 14,
            bands: [{...band(4), counts: [1, 13, 0, 25]}, band(5, 15), band(3)]};
        const plan = checkGeometry(c);
        assert.equal(plan.seats[0].label, 'Z-101');
        assert.equal(plan.seats[1].label, 'AA-113');
        const recovered = infer(decoded(plan), plan.stagePoints, plan.layoutObjects.length);
        assert.deepEqual(recovered, c);
        assert.deepEqual(generate(recovered), plan);
    }
});

test('reverse numbering starts on the right and crosses ZZ without invalid labels', () => {
    const plan = checkGeometry({...defaults(), firstRow: 'ZZ', firstSeat: 9999, direction: 'rtl', bands: [band(2, 3)]});
    assert.deepEqual(plan.seats.map(s => s.label),
        ['ZZ-10001', 'ZZ-10000', 'ZZ-9999', 'AAA-10001', 'AAA-10000', 'AAA-9999']);
});

test('invalid geometry, values and requested counts explain what to fix', () => {
    for (const [overrides, message] of [
        [{sweep: 59}, /Arc angle/], [{rowDepth: 17}, /Row depth/], [{aisleCount: 17}, /Aisle count/],
        [{gates: 3}, /entrances/], [{stageShape: 'circle'}, /stage/], [{stageOffset: 1201}, /offset/],
        [{firstRow: '12'}, /first row/], [{firstSeat: 0}, /First seat/], [{direction: 'down'}, /numbering/],
        [{bands: []}, /bands/], [{bands: [band(31)]}, /rows/], [{bands: [band(1, 1.5)]}, /whole number/],
        [{bands: [{...band(2), counts: [9]}]}, /each/], [{bands: [band(1, 500)]}, /fits at most/],
        [{rise: 40}, /300/], [{sweep: 60, innerRadius: 80, aisleCount: 16}, /aisle/i],
        [{rise: 1, rowDepth: 48, bands: Array.from({length: 8}, () => band(30, 1))}, /12,000/]
    ]) assert.throws(() => generate(overrides), message);
});

test('terrace capacities are independent of steps and numbered rows',()=>{
    const c=defaults();
    const general={...band(3),bookingMode:'GENERAL_ADMISSION',capacity:640};
    c.bands=[general,band(2,10)];
    const layout=generate(c);
    assert.equal(layout.seats.length,20);
    assert.equal(layout.sections[0].tiering.mode,'TERRACE');
    assert.equal(Object.keys(layout.sections[0].tiering.heights).length,3);
    assert.equal(layout.sections[0].capacity,640);
    assert.equal(layout.sections[1].tiering.mode,'TIERED');
    c.bands=[general];
    assert.deepEqual(generate(c).seats,[]);
    for(const capacity of [0,-1,2.5,10000001,undefined]){
        general.capacity=capacity;
        assert.throws(()=>generate(c),/capacity/);
    }
});
