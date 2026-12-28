// Work entirely in metres relative to the stage. The renderer clips the bands to the walls.
// Keep the same tuple order as surfaceBands in hall-surfaces.js.
export function planRoomBands(line, stage, options, rowPitch, aisle) {
    const {sin, cos, min, max, hypot} = Math;
    const c = cos(stage.r), s = sin(stage.r);
    const world = (u, v) => [stage.x + u*c + v*s, stage.z - u*s + v*c];
    const local = line.map(point => {
        const x = point.x - stage.x, z = point.z - stage.z;
        return [x*c - z*s, x*s + z*c];
    });
    const left = min(...local.map(p => p[0])) + .9;
    const right = max(...local.map(p => p[0])) - .9;
    const start = stage.front + 2;
    const ringed = options.rows === 'ring';
    const columns = ringed ? options.cols * 2 : options.cols;
    let depth, arcRadius, at, range;
    if (options.rows === 'line') {
        depth = max(...local.map(p => p[1])) - start - .7;
        const reserve = options.side ? 4*rowPitch + 1.5 : 0;
        at = (m, d) => world(m, start + d);
        range = () => [left + reserve, right - reserve];
    } else {
        arcRadius = ringed ? stage.reach + 2 : max(9, stage.w * .8);
        const center = ringed ? 0 : start - arcRadius;
        depth = max(...local.map(p => hypot(p[0], p[1] - center))) - arcRadius - .7;
        const span = Math.atan2((right - left)/2, arcRadius + depth*.3);
        const angle = ringed ? Math.PI : min(1.35, max(.45, span));
        at = (m, d) => {
            const radius = arcRadius + d;
            return world(radius * sin(m/radius), center + radius * cos(m/radius));
        };
        range = d => [-angle*(arcRadius+d), angle*(arcRadius+d)];
    }

    let balcony = null, rear = null, height = 0;
    if (options.balc && depth > 9) {
        balcony = depth - 5*rowPitch;
        depth = balcony - .15;
    }
    if (options.rear && depth > 9) {
        rear = depth - 6*rowPitch;
        depth = rear - 1.6;
        height = .4 + 5*.36;
    }
    const bands = [];
    function addBand(zone, index, distance, rows, base, rise) {
        for (let k = 0; k < columns; k++) {
            bands.push([zone, index, k, columns, distance, rows, base, rise, at, range]);
        }
    }
    const groups = [];
    for (let d = 0; depth - d >= 3*rowPitch; d += options.per*rowPitch + aisle) {
        const rows = min(options.per, Math.floor((depth - d) / rowPitch));
        addBand('floor', groups.length, d, rows, 0, 0);
        groups.push([d, rows]);
    }
    if (options.side && options.rows === 'line') {
        groups.forEach(([distance, rows], index) => {
            const along = () => [distance, distance + rows*rowPitch];
            const onLeft = (m, q) => world(left + 4*rowPitch - q, start + m);
            const onRight = (m, q) => world(right - 4*rowPitch + q, start + m);
            bands.push(['left', index, 0, 1, 0, 4, .4, .36, onLeft, along]);
            bands.push(['right', index, 0, 1, 0, 4, .4, .36, onRight, along]);
        });
    }
    if (rear !== null) addBand('rear', 0, rear, 6, .4, .36);
    if (balcony !== null) {
        const base = height + 3.4;
        height = base + 4*.46;
        addBand('balc', 0, balcony, 5, base, .46);
    }
    return {bands, ringed, arcRadius, height};
}
