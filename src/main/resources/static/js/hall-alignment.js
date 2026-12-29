import {bounds} from './hall-precision.js';

// Work in metres on the room's X/Z plane. Only the last projection depends on
// the camera. A rotated camera must not change which edges are aligned.
const axes = [['x', 'w'], ['z', 'h']];
const mark = (box, axis, size, fraction) => box[axis] + box[size] * fraction;

export function hallGuides(room, active, peers = [], tolerance = {}) {
    const result = {dx: 0, dz: 0, lines: []};
    if (!active) return result;
    for (const [axis, size] of axes) {
        let nearest = Infinity;
        for (const fraction of active[size] > 0 ? [.5, 0, 1] : [.5]) {
            const middle = fraction === .5;
            const at = mark(active, axis, size, fraction);
            let delta = middle ? mark(room, axis, size, .5) - at : Infinity;
            for (const peer of peers) {
                if (peer === active) continue;
                const d = mark(peer, axis, size, fraction) - at;
                if (Math.abs(d) < Math.abs(delta)) delta = d;
            }
            if (Math.abs(delta) < Math.abs(nearest)) nearest = delta;
            const a = [room.x, room.z], b = [room.x + room.w, room.z + room.h];
            const index = axis === 'x' ? 0 : 1;
            a[index] = b[index] = at;
            // The precision editor stores translations to the nearest centimetre.
            result.lines.push({a, b, middle, aligned: Math.abs(delta) <= .005001});
        }
        if (Math.abs(nearest) <= (tolerance[axis] || 0)) result['d' + axis] = nearest;
    }
    return result;
}

// Use a small screen-space capture radius even when the user zooms in.
export function snapRadius(pixelsPerMetre) {
    return pixelsPerMetre > 0 ? Math.min(.35, 6 / pixelsPerMetre) : 0;
}

export function sectionFrames(entries, entry, surface, stagePoints = []) {
    const frames = new Map();
    for (const e of entries) {
        const key = surface ? e.zone : e.key;
        if (!frames.has(key)) frames.set(key, bounds(surface ? e.surface.handles : e.polygon));
    }
    const selected = surface ? entry.zone : entry.key;
    const active = frames.get(selected);
    frames.delete(selected);
    const peers = [...frames.values()];
    if (stagePoints.length) peers.push(bounds(stagePoints));
    return {active, peers};
}

// Break the two centre lines around a label without changing any snap targets.
export function aroundLabel(lines, x, z, radius) {
    return lines.flatMap(line => {
        if (!line.middle) return [line];
        const along = line.a[0] === line.b[0] ? 1 : 0;
        const centre = along ? z : x;
        const left = [...line.a], right = [...line.b];
        left[along] = centre - radius;
        right[along] = centre + radius;
        return [{...line, b: left}, {...line, a: right}];
    });
}

// Shared by the WebGL viewport and the fine-tuning SVG. No user-provided
// strings are used here. Keep paths out of hit testing and the saved layout.
export function paintGuides(layer, lines, project = (x, z) => [x, z]) {
    const fragment = document.createDocumentFragment();
    for (const {a, b, middle, aligned} of lines) {
        const start = project(...a), end = project(...b);
        if (!start || !end || ![...start, ...end].every(Number.isFinite)) continue;
        const d = 'M' + start.join(' ') + 'L' + end.join(' ');
        const color = aligned ? '#008b68' : middle ? '#9131c9' : '#1866cf';
        for (const halo of [true, false]) {
            const path = document.createElementNS(layer.namespaceURI, 'path');
            path.setAttribute('d', d);
            path.setAttribute('stroke', halo ? 'white' : color);
            path.setAttribute('stroke-width', halo ? '3.5' : aligned ? '2' : '1.5');
            path.setAttribute('vector-effect', 'non-scaling-stroke');
            if (!aligned) path.setAttribute('stroke-dasharray', middle ? '3 5' : '8 5');
            fragment.append(path);
        }
    }
    layer.replaceChildren(fragment);
}
