// Portable hall geometry shared by the setup preview and Venue Studio.
const Amphitheatre = (() => {
    'use strict';
    const width = 12, height = 10, maxSeats = 5000;

    function defaults() {
        return {
            sweep: 180, innerRadius: 150, rowDepth: 20, aisleCount: 6, aisleWidth: 18,
            gap: 26, rise: 10, base: 10, gates: 2,
            direction: 'ltr', firstRow: 'A', firstSeat: 1,
            stageShape: 'chamfer', stageWidth: 506, stageDepth: 104, stageOffset: 0,
            bands: [
                // Keep the former automatic totals as editable admission capacities.
                {name: 'Orchestra', color: '#ae3d2c', rows: 7, seats: 0, bookingMode: 'GENERAL_ADMISSION', capacity: 202},
                {name: 'Gallery', color: '#167772', rows: 7, seats: 0, bookingMode: 'GENERAL_ADMISSION', capacity: 421},
                {name: 'Upper Circle', color: '#355887', rows: 7, seats: 0, bookingMode: 'GENERAL_ADMISSION', capacity: 643}
            ]
        };
    }

    function integer(value, min, max, name) {
        if (!Number.isInteger(value) || value < min || value > max)
            throw Error(name + ' must be a whole number from ' + min + ' to ' + max + '.');
    }

    function validate(c) {
        integer(c.sweep, 60, 180, 'Arc angle');
        integer(c.innerRadius, 80, 1500, 'Inner radius');
        integer(c.rowDepth, 18, 48, 'Row depth');
        integer(c.aisleCount, 0, 16, 'Aisle count');
        integer(c.aisleWidth, 10, 60, 'Aisle width');
        integer(c.gap, 4, 120, 'Band gap');
        integer(c.rise, 1, 40, 'Rise per row');
        integer(c.base, 0, 200, 'First row height');
        if (c.direction !== 'ltr' && c.direction !== 'rtl') throw Error('Choose left-to-right or right-to-left seat numbering.');
        if (typeof c.firstRow !== 'string' || !/^[A-Z]{1,2}$/i.test(c.firstRow))
            throw Error('Use one or two letters for the first row, for example A or AB.');
        integer(c.firstSeat, 1, 9999, 'First seat number');
        integer(c.stageWidth, 60, 1200, 'Stage width');
        integer(c.stageDepth, 40, 500, 'Stage depth');
        integer(c.stageOffset, -1200, 1200, 'Stage offset');
        if (![0, 2, 4].includes(c.gates)) throw Error('Choose 0, 2 or 4 entrances.');
        if (!['chamfer', 'rect', 'bow', 'runway'].includes(c.stageShape))
            throw Error('Choose a chamfered, rectangular, bowed or runway stage.');
        if (!Array.isArray(c.bands) || !c.bands.length || c.bands.length > 8)
            throw Error('Choose between 1 and 8 seating bands.');
        let elevation = c.base;
        for (const [i, band] of c.bands.entries()) {
            const at = 'Band ' + (i + 1);
            if (typeof band?.name !== 'string' || !band.name.trim() || band.name.trim().length > 80)
                throw Error(at + ' needs a name of up to 80 characters.');
            if (!/^#[\da-f]{6}$/i.test(band.color)) throw Error(at + ' needs a six-digit hex color.');
            integer(band.rows, 1, 30, at + ' rows');
            if (band.bookingMode === 'GENERAL_ADMISSION') {
                integer(band.capacity, 1, 10000000, at + ' general admission capacity');
            } else {
                if (band.bookingMode != null && band.bookingMode !== 'SEATED')
                    throw Error(at + ' must have numbered seats or general admission.');
                integer(band.seats ?? 0, 0, maxSeats, at + ' seats per row');
            }
            if (band.bookingMode !== 'GENERAL_ADMISSION' && band.counts != null) {
                if (!Array.isArray(band.counts) || band.counts.length !== band.rows)
                    throw Error(at + ' needs one seat count for each of its ' + band.rows + ' rows.');
                for (const count of band.counts) integer(count, 0, maxSeats, at + ' row seat count');
            }
            if (elevation + (band.rows - 1) * c.rise > 300)
                throw Error(at + ' exceeds the 300-unit height limit. Reduce the rise, first height or row count.');
            elevation += band.rows * c.rise + 4;
        }
    }

    function rowName(index) {
        let name = '';
        while (index) {
            index--;
            name = String.fromCharCode(65 + index % 26) + name;
            index = Math.floor(index / 26);
        }
        return name;
    }

    function tiering(base, rise, rows, unnumbered) {
        const plan = {mode: unnumbered ? 'TERRACE' : 'TIERED', setting: 'OUTDOOR', angle: 180, base: Math.min(200, base), rise};
        // The section base field stops at 200. Explicit levels can reach 300.
        if (base > 200 || unnumbered) {
            plan.heights = {};
            for (let row = 0; row < rows; row++) plan.heights[row + 1] = base + row * rise;
        }
        return plan;
    }

    function outline(c, polar, sweep, inner, outer) {
        // The inner arc is uniform. Limit chord sagitta to a quarter of a unit.
        const segments = r => Math.max(12, 2 * Math.ceil(sweep * Math.sqrt(r / 2) / 2));
        const points = [];
        const half = sweep / 2, spacing = sweep / (c.aisleCount + 1);
        const notch = Math.asin(c.aisleWidth / (2 * outer));
        if (c.aisleCount && notch * 2 >= spacing)
            throw Error('Aisle exits overlap. Reduce the number or width of aisles, or increase the inner radius.');
        let start = -half;
        points.push(polar(start, outer));
        for (let i = 1; i <= c.aisleCount + 1; i++) {
            const angle = -half + i * spacing;
            const end = i > c.aisleCount ? half : angle - notch;
            const count = Math.max(2, Math.ceil((end - start) * segments(outer) / sweep));
            for (let j = 1; j < count; j++) points.push(polar(start + (end - start) * j / count, outer));
            points.push(polar(end, outer));
            if (i <= c.aisleCount) {
                // The four consecutive corners preserve the exit after a V1 round trip.
                start = angle + notch;
                points.push(polar(end, outer - 4), polar(start, outer - 4), polar(start, outer));
            }
        }
        const n = segments(inner);
        for (let i = 0; i <= n; i++) points.push(polar(half - i * sweep / n, inner));
        return points;
    }

    function blocksFor(c, sweep, radius, at) {
        // The first inset matches the standard chair margin. The second accounts for
        // the corners on tighter curves, including integer position and angle rounding.
        function inset(margin) {
            const r = radius - height / 2, w = width / 2;
            return Math.max(Math.asin((margin + w + 1.5) / radius),
                Math.atan2(w, r) + Math.asin((margin + 0.8) / Math.hypot(r, w)));
        }
        const aisle = inset(c.aisleWidth / 2), side = inset(10);
        const wedges = c.aisleCount + 1, spacing = sweep / wedges;
        const pitch = 2 * Math.asin(17 / (2 * radius));
        const blocks = [];
        for (let i = 0; i < wedges; i++) {
            const start = -sweep / 2 + i * spacing + (i === 0 ? side : aisle);
            const end = -sweep / 2 + (i + 1) * spacing - (i === wedges - 1 ? side : aisle);
            if (end < start)
                throw Error(at + ' has too little room between aisles. Increase the radius or arc angle, or use fewer or narrower aisles.');
            const slots = (end - start) / pitch;
            const maximum = 1 + Math.floor(slots);
            const edge = i === 0 || i === wedges - 1;
            const auto = Math.max(1, 1 + Math.floor(slots - (edge ? 0.5 : 0)));
            blocks.push({start, end, maximum, auto});
        }
        return blocks;
    }

    const seatLabel = (row, number) => row + '-' + String(number).padStart(2, '0');

    function addRow(c, polar, sweep, section, seats, radius, rowIndex, requested) {
        const rowLabel = rowName(c.rowOrigin + rowIndex - 1);
        const at = section.name + ' row ' + rowLabel;
        const blocks = blocksFor(c, sweep, radius, at);
        const capacity = blocks.reduce((n, b) => n + b.maximum, 0);
        const total = requested || blocks.reduce((n, b) => n + b.auto, 0);
        if (requested > capacity)
            throw Error(at + ' fits at most ' + capacity + ' seats. Reduce the count or increase the radius or arc angle.');
        if (seats.length + total > maxSeats)
            throw Error('The hall exceeds 5,000 seats. Reduce the number of rows or seats per row.');
        let number = 0, slots = 0;
        for (const block of blocks) {
            // Round cumulative shares to keep the exact total even for sparse rows.
            slots += block.maximum;
            const count = requested ? Math.round(requested * slots / capacity) - number : block.auto;
            for (let i = 0; i < count; i++) {
                const fraction = count === 1 ? 0.5 : i / (count - 1);
                const angle = block.start + fraction * (block.end - block.start);
                const {x, y} = polar(angle, radius);
                const degrees = Math.round(180 + angle * 180 / Math.PI);
                const seatNumber = c.firstSeat + (c.direction === 'rtl' ? total - 1 - number : number);
                number++;
                seats.push({
                    label: seatLabel(rowLabel, seatNumber), rowLabel, rowIndex,
                    seatNumber, layoutX: Math.round(x) - width / 2, layoutY: Math.round(y) - height / 2,
                    layoutWidth: width, layoutHeight: height, rotationDegrees: degrees > 180 ? degrees - 360 : degrees,
                    sectionKey: section.clientKey, sectionName: section.name
                });
            }
        }
    }

    function stage(c, cx, cy) {
        const x = cx + c.stageOffset, y = cy + 13, w = c.stageWidth, h = c.stageDepth;
        const left = x - w / 2, right = x + w / 2;
        const front = [];
        if (c.stageShape === 'chamfer') {
            const cut = Math.min(16, w / 6, h / 3);
            front.push([left, y + cut], [left + cut, y], [right - cut, y], [right, y + cut]);
        } else if (c.stageShape === 'bow') {
            const curve = Math.min(w / 6, h / 3);
            for (let i = -8; i <= 8; i++) front.push([x + w * i / 16, y + curve * (i / 8) ** 2]);
        } else if (c.stageShape === 'runway') {
            const shoulder = y + h * 0.45, half = Math.min(w / 5, 42);
            front.push([left, shoulder], [x - half, shoulder], [x - half, y],
                [x + half, y], [x + half, shoulder], [right, shoulder]);
        } else front.push([left, y], [right, y]);
        return [...front, [right, y + h], [left, y + h]].map(([x, y]) => ({x, y}));
    }

    function entrances(c, cx, cy) {
        const count = c.gates / 2, objects = [];
        for (const side of [-1, 1]) {
            const edge = Math.ceil((c.stageWidth / 2 + side * c.stageOffset) / 10) * 10;
            const span = cx - 80 - edge;
            const size = Math.min(128, 2 * Math.floor((span - (count + 1) * 20) / (2 * count)));
            const gap = (span - count * size) / (count + 1);
            for (let i = 0; i < count; i++) {
                const center = cx + side * Math.round(edge + gap + size / 2 + i * (gap + size));
                objects.push({
                    objectType: 'ENTRANCE', label: (side < 0 ? 'West Gate' : 'East Gate') + (count > 1 ? ' ' + (i + 1) : ''),
                    shape: 'RECTANGLE', layoutX: center - size / 2, layoutY: cy + 36, layoutZ: 0,
                    layoutWidth: size, layoutDepth: 24, objectHeight: 72, rotationDegrees: 0
                });
            }
        }
        return objects;
    }

    function generate(config = {}) {
        const c = {...defaults(), ...config};
        validate(c);
        c.rowOrigin = [...c.firstRow.toUpperCase()].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
        const sweep = c.sweep * Math.PI / 180;
        const outer = c.bands.reduce((r, band) => r + band.rows * c.rowDepth + c.gap, c.innerRadius) - c.gap;
        const gateSpace = c.gates ? 20 + c.gates / 2 * (64 + 20) : 0;
        const stageExtent = Math.abs(c.stageOffset) + c.stageWidth / 2 + gateSpace;
        const cx = Math.max(160, 10 * Math.ceil(Math.max(outer * Math.sin(sweep / 2) + 75, stageExtent + 80) / 10));
        const cy = outer + 65;
        const layoutWidth = cx * 2, layoutHeight = cy + 13 + c.stageDepth + 96;
        if (layoutWidth > 12000 || layoutHeight > 12000)
            throw Error('The room exceeds 12,000 units. Reduce the radius, row depth, gap or row count.');
        const polar = (a, r) => ({x: cx + r * Math.sin(a), y: cy - r * Math.cos(a)});
        const sections = [], seats = [];
        let inner = c.innerRadius, base = c.base, rowIndex = 0;
        for (const [i, band] of c.bands.entries()) {
            const outerRadius = inner + band.rows * c.rowDepth;
            const general = band.bookingMode === 'GENERAL_ADMISSION';
            if (general && c.aisleCount && 2 * Math.asin(c.aisleWidth / (2 * inner)) >= sweep / (c.aisleCount + 1))
                throw Error(band.name + ' has overlapping aisles. Reduce their width or count.');
            const section = {
                clientKey: 'band-' + (i + 1), name: band.name.trim(), color: band.color,
                bookingMode: general ? 'GENERAL_ADMISSION' : 'SEATED', capacity: general ? band.capacity : null, serviceFeePerTicket: 0,
                shapeKind: 'POLYGON', points: outline(c, polar, sweep, inner, outerRadius),
                tiering: tiering(base, c.rise, band.rows, general)
            };
            sections.push(section);
            for (let row = 0; !general && row < band.rows; row++) {
                const requested = band.counts?.[row] ?? band.seats ?? 0;
                addRow(c, polar, sweep, section, seats, inner + (row + 0.5) * c.rowDepth, ++rowIndex, requested);
            }
            base += band.rows * c.rise + 4;
            inner = outerRadius + c.gap;
        }
        return {
            schema: 'event-ticketing.hall-layout', schemaVersion: 1, layoutWidth, layoutHeight,
            venueStyle: 'GOLD-GOLD', sections, seats,
            layoutObjects: c.gates ? entrances(c, cx, cy) : [], stagePoints: stage(c, cx, cy)
        };
    }

    function inferNumbering(c, bands) {
        const rows = new Map();
        for (const band of bands) for (const chair of Array.isArray(band.seats) ? band.seats : []) {
            const s = chair.source ?? chair;
            const key = s.rowIndex ?? s.rowLabel;
            if (!rows.has(key)) rows.set(key, []);
            rows.get(key).push({label: s.rowLabel, number: s.seatNumber ?? s.c, x: s.layoutX ?? s.x});
        }
        if (!rows.size) return;
        const ordered = [...rows.entries()].sort(([a], [b]) =>
            typeof a === 'string' ? a.length - b.length || a.localeCompare(b) : a - b);
        const first = ordered[0][1];
        c.firstRow = first[0].label;
        c.firstSeat = Math.min(...first.map(s => s.number));
        for (const [, row] of ordered) {
            if (row.length < 2) continue;
            row.sort((a, b) => a.number - b.number);
            c.direction = row[0].x > row.at(-1).x ? 'rtl' : 'ltr';
            break;
        }
    }

    // Bands have already been decoded from their polygon and sorted front to back.
    // Average the repeated measurements before undoing the V1 editor's rounding.
    function infer(bands, stage = [], gates = 0) {
        if (!Array.isArray(bands) || !bands.length || bands.some(b => !Array.isArray(b.counts) || !b.counts.length))
            throw Error('Choose an amphitheatre with rows to recover its settings.');
        const c = defaults(), first = bands[0];
        const mean = values => values.reduce((sum, n) => sum + n, 0) / values.length;
        c.sweep = Math.round(mean(bands.map(b => b.sweep)) * 180 / Math.PI);
        c.innerRadius = Math.round(first.inner);
        c.rowDepth = Math.round(mean(bands.map(b => b.outer - b.inner)) / mean(bands.map(b => b.counts.length)));
        if (bands.length > 1) c.gap = Math.round(mean(bands.slice(1).map((b, i) => b.inner - bands[i].outer)));
        c.aisleCount = first.aisleCount;
        if (c.aisleCount) c.aisleWidth = Math.round(mean(bands.map(b => b.aisleWidth)));
        c.base = first.base;
        c.rise = first.rise;
        c.gates = gates;
        if (stage?.length) {
            const xs = stage.map(p => p.x), ys = stage.map(p => p.y);
            c.stageWidth = Math.round(Math.max(...xs) - Math.min(...xs));
            c.stageDepth = Math.round(Math.max(...ys) - Math.min(...ys));
            c.stageOffset = Math.round((Math.min(...xs) + Math.max(...xs)) / 2 - mean(bands.map(b => b.cx))) || 0;
            c.stageShape = ({4: 'rect', 6: 'chamfer', 8: 'runway'})[stage.length] ?? 'bow';
        }
        inferNumbering(c, bands);
        c.bands = bands.map(b => {
            const config = {name: b.name, color: b.color, rows: b.counts.length, seats: 0};
            if (b.bookingMode === 'GENERAL_ADMISSION') {
                config.bookingMode = b.bookingMode;
                config.capacity = b.capacity;
            }
            if (b.studioId != null) config.studioId = b.studioId;
            return config;
        });
        validate(c);
        let inner = c.innerRadius;
        for (const [i, band] of c.bands.entries()) {
            if (band.bookingMode === 'GENERAL_ADMISSION') {
                inner += band.rows * c.rowDepth + c.gap;
                continue;
            }
            const counts = bands[i].counts;
            const overrides = counts.map((count, j) => {
                integer(count, 1, maxSeats, band.name + ' row seat count');
                const radius = inner + (j + 0.5) * c.rowDepth;
                const blocks = blocksFor(c, c.sweep * Math.PI / 180, radius, band.name);
                return count === blocks.reduce((n, b) => n + b.auto, 0) ? 0 : count;
            });
            if (overrides.some(Boolean)) {
                if (counts.every(n => n === counts[0])) band.seats = counts[0];
                else band.counts = overrides;
            }
            inner += band.rows * c.rowDepth + c.gap;
        }
        return c;
    }

    // Single surfaces share the template's arc and aisle math, without its stage or inventory.
    function surfaceOutline(inner, degrees, depth, rows) {
        integer(inner,80,1500,'Inner radius');
        integer(degrees,60,180,'Arc angle');
        integer(depth,18,48,'Row depth');
        integer(rows,1,30,'Levels');
        return outline({aisleCount:0,aisleWidth:18},(a,r)=>({x:r*Math.sin(a),y:-r*Math.cos(a)}),
            degrees*Math.PI/180,inner,inner+depth*rows);
    }

    function surfaceSeats(ring, rows, count, name) {
        const {inner,outer,cx,cy,sweep,aisleCount,aisleWidth}=ring;
        const c={...defaults(),rowOrigin:1,aisleCount,aisleWidth};
        const offset=ring.offset||0;
        const polar=(a,r)=>({x:cx+r*Math.sin(a+offset),y:cy-r*Math.cos(a+offset)});
        const seats=[];
        for(let i=0;i<rows;i++)addRow(c,polar,sweep,{name},seats,
            inner+(i+.5)*(outer-inner)/rows,i+1,count);
        if(offset)for(const seat of seats)
            seat.rotationDegrees=(seat.rotationDegrees+Math.round(offset*180/Math.PI)+540)%360-180;
        return seats;
    }

    return {defaults, generate, infer, seatLabel, surfaceOutline, surfaceSeats};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Amphitheatre;
