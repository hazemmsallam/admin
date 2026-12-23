// Generate editor states only. The editor validates the entire batch before committing it.
function planTables(spec, section, baseRow, occupied) {
    const { rows, columns, chairs, size, width, shape, first, start, gapX, gapY } = spec;
    const depth = shape === "RECTANGLE" ? spec.depth : width;
    const clearance = shape === "CIRCLE" ? Math.max(10, Math.ceil(size * .21) + 6) : 10;
    const inset = size + clearance;
    const pitchX = width + 2 * inset + gapX;
    const pitchY = depth + 2 * inset + gapY;
    const count = rows * columns;
    if (start + chairs - 1 > 100000) { throw new Error("Chair numbers cannot exceed 100,000."); }
    if (count > 400 || count * chairs > 4000) {
        throw new Error("Generate up to 400 tables and 4,000 chairs at a time.");
    }
    const tables = [], seats = [];
    const radius = width / 2 + size / 2 + clearance;
    const radians = spec.angle * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    // Rotate the complete grid about its centre, then anchor its bounding box at X/Y.
    const w = columns * pitchX - gapX, h = rows * pitchY - gapY;
    const boxW = Math.ceil(Math.abs(w * cos) + Math.abs(h * sin));
    const boxH = Math.ceil(Math.abs(h * cos) + Math.abs(w * sin));
    function position(x, y, a, b) {
        return {
            x: Math.round(spec.x + (boxW - a) / 2 + x * cos - y * sin),
            y: Math.round(spec.y + (boxH - b) / 2 + x * sin + y * cos),
            rot: spec.angle
        };
    }
    // Spread rectangular seating over the four sides in proportion to their lengths.
    const sides = [0, 0, 0, 0];
    for (let i = 0; i < chairs; i++) {
        const weights = sides.map((n, side) => (side % 2 ? depth : width) / (n + 1));
        const order = [0, 2, 1, 3];
        sides[order.find(side => weights[side] === Math.max(...weights))]++;
    }
    for (let index = 0; index < count; index++) {
        const label = spec.prefix + (first + index);
        if (label.length > 8) { throw new Error("Use at most 8 characters per table number including prefix."); }
        if (occupied.has(label.toUpperCase())) { throw new Error(label + " already exists. Change the starting table number."); }
        const x = (index % columns - (columns - 1) / 2) * pitchX;
        const y = (Math.floor(index / columns) - (rows - 1) / 2) * pitchY;
        tables.push({ ...position(x, y, width, depth), label, shape, w: width, d: depth, objectType: "TABLE" });
        let number = start;
        const offsets = [];
        function chair(dx, dy) {
            if (offsets.some(([x, y]) => Math.abs(x - dx) < size + 6 && Math.abs(y - dy) < size + 6)) {
                throw new Error("Not enough chair spacing. Increase table size or reduce chair size or count.");
            }
            offsets.push([dx, dy]);
            const seatLabel = label + "-" + number;
            if (occupied.has(seatLabel.toUpperCase())) { throw new Error("Seat " + seatLabel + " already exists."); }
            seats.push({ ...position(x + dx, y + dy, size, size), w: size, h: size,
                id: null, label: seatLabel, rowLabel: label, r: baseRow + index + 1, c: number++,
                sectionKey: section.key, section: section.name });
        }
        if (shape === "CIRCLE") {
            for (let n = 0; n < chairs; n++) {
                const a = 2 * Math.PI * n / chairs;
                chair(radius * Math.sin(a), -radius * Math.cos(a));
            }
        } else {
            sides.forEach((total, side) => {
                for (let n = 0; n < total; n++) {
                    const along = ((n + .5) / total - .5) * (side % 2 ? depth : width);
                    const away = (side % 2 ? width : depth) / 2 + 10 + size / 2;
                    const sign = side < 2 ? 1 : -1;
                    if (side % 2) { chair(sign * away, sign * along); }
                    else { chair(sign * along, -sign * away); }
                }
            });
        }
    }
    return { tables, seats, boxW, boxH };
}
// The generator emits chairs clockwise. Keep physical slots independent of display order.
function numberStudioTables(layout, rules = {}) {
    const {tables, chairs} = layout;
    const byRow = new Map(tables.map(t => [t.label, []]));
    for (const seat of chairs) byRow.get(seat.rowLabel)?.push(seat);
    const vertical = rules.axis === 'vertical';
    const across = t => vertical ? t.y+t.d/2 : t.x+t.w/2;
    const line = t => vertical ? t.x+t.w/2 : t.y+t.d/2;
    const span = t => vertical ? t.w : t.d;
    // Group slightly misaligned tables in the same local row or column.
    const lines = [];
    for (const t of [...tables].sort((a,b)=>line(a)-line(b))) {
        const last = lines.at(-1);
        if (!last || line(t)-line(last[0]) > Math.min(span(t),span(last[0]))*.45) lines.push([t]);
        else last.push(t);
    }
    const ordered = lines.flatMap(group=>group.sort((a,b)=>across(a)-across(b)||a.num-b.num));
    ordered.forEach((t,index)=>{
        const seats = byRow.get(t.label);
        const custom = rules.labels?.[t.num] || {};
        t.sequence = (rules.first || 1) + (rules.reverse ? -index : index);
        t.display = custom.table || String(t.sequence);
        const corner = rules.corner || 'TL';
        const sx = corner.endsWith('L') ? -1 : 1, sy = corner.startsWith('T') ? -1 : 1;
        const score = s => {
            const dx = s.x+s.w/2-t.x-t.w/2, dy = s.y+s.h/2-t.y-t.d/2;
            return t.shape==='CIRCLE' ? sx*dx+sy*dy : sy*dy*10000+sx*dx;
        };
        let start = 0;
        seats.forEach((s,i)=>{if(score(s)>score(seats[start])+.001)start=i;});
        seats.forEach((s,i)=>{
            s.tableNum = t.num;
            s.slot = i+1;
            s.c = (rules.chairFirst || 1) + ((rules.ccw ? start-i : i-start)+seats.length)%seats.length;
            s.display = custom.seats?.[s.slot] || String(s.c);
        });
    });
}
if (typeof module !== "undefined") planTables.numberStudioTables = numberStudioTables;
if (typeof module !== "undefined") { module.exports = planTables; }
