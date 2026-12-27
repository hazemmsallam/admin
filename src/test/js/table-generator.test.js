const test = require("node:test");
const assert = require("node:assert/strict");
const plan = require("../../main/resources/static/js/table-generator.js");
const section = { key: "section:7", name: "VIP" };
const spec = { rows: 2, columns: 3, chairs: 8, size: 24, width: 112, depth: 100,
    shape: "CIRCLE", prefix: "T", first: 11, start: 3, gapX: 20, gapY: 30, angle: 0, x: 12, y: 50 };
function generate(options, labels = []) {
    return plan({ ...spec, ...options }, section, 20, new Set(labels));
}
test("each numbered table has its own row and restarts the seat numbers", () => {
    const { seats, tables } = generate({});
    assert.equal(tables.length, 6);
    assert.equal(seats.length, 48);
    assert.equal(new Set(seats.map(s => s.label)).size, 48);
    tables.forEach((t, i) => {
        assert.equal(t.label, "T" + (11 + i));
        const row = seats.filter(s => s.r === 21 + i);
        assert.deepEqual(row.map(s => s.c), [3,4,5,6,7,8,9,10]);
        assert.ok(row.every(s => s.sectionKey === section.key && s.rowLabel === t.label &&
            s.label === t.label + "-" + s.c));
    });
});
test("rectangle, square and circle support rotated grids", () => {
    for (const shape of ["CIRCLE", "SQUARE", "RECTANGLE"]) {
        const { tables, seats, boxW, boxH } = generate({ shape, angle: 90 });
        assert.equal(tables[0].d, shape === "RECTANGLE" ? 100 : 112);
        assert.equal(tables[1].x, tables[0].x);
        assert.ok(tables[1].y > tables[0].y);
        assert.ok(seats.every(s => s.rot === 90 && s.x >= spec.x && s.y >= spec.y &&
            s.x + s.w <= spec.x + boxW && s.y + s.h <= spec.y + boxH));
    }
});
test("reject ambiguous, oversized and crowded plans before returning a draft", () => {
    assert.throws(() => generate({}, ["T14"]), /already exists/);
    assert.throws(() => generate({}, ["T11-4"]), /already exists/);
    assert.throws(() => generate({prefix:"TABLE", first:9999}), /8 characters/);
    assert.throws(() => generate({chairs:40}), /spacing/);
    assert.throws(() => generate({columns:100, rows:100}), /400 tables/);
});
