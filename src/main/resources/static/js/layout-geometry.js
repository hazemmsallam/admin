// Pure layout decisions shared with the section editor through the existing seat editor facade.
(function (root) {
    'use strict';
    function needsLayoutReload(draft, hall, savedIds) {
        if (!draft.sections) return false;
        if (!savedIds) return true; // Ambiguous empty sections cannot safely share an ID.
        // Promotion moves the outline and profile to a surface. Updating IDs
        // alone leaves a stale section that would be submitted on the next save.
        const saved = new Map((hall.sections || []).map(s => [s.id, s]));
        return draft.sections.some(s => {
            const section = saved.get(savedIds.get(s.clientKey));
            if ((section?.surfaceKey || "") !== (s.surfaceKey || "")) return true;
            if (!section?.surfaceKey) return false;
            // A single zone can acquire the stand's full boundary on save.
            const before = s.points || [], after = section.points || [];
            return before.length !== after.length ||
                before.some((p, i) => p.x !== after[i].x || p.y !== after[i].y);
        });
    }

    // V2 leaves a default outline empty. Show the same boundary the API will
    // supply, without replacing custom outlines or guessing where a split lies.
    function fillSingleStandOutlines(stands, sections, seats) {
        const only = new Map();
        for (const zone of sections) {
            if (zone.surfaceKey) only.set(zone.surfaceKey, only.has(zone.surfaceKey) ? null : zone);
        }
        const occupied = new Set();
        for (const seat of seats) {
            if (!seat.standKey) continue;
            occupied.add(seat.standKey);
            if (only.get(seat.standKey)?.clientKey !== seat.sectionKey) only.delete(seat.standKey);
        }
        for (const stand of stands) {
            const zone = only.get(stand.key);
            if (occupied.has(stand.key) && zone?.bookingMode === "SEATED" && !zone.points.length) {
                zone.points = structuredClone(stand.points);
            }
        }
    }

    // Translate a physical stand as one unit, including across a selection of
    // several sales zones. Snapshot once so repeated pointer events cannot drift.
    function planSectionMove(stands, sections, selection) {
        const keys = new Set(selection.map(s => s.surfaceKey).filter(Boolean));
        const movers = sections.filter(s => selection.includes(s) || keys.has(s.surfaceKey));
        const zones = movers.map(s => ({section: s, pts: s.points}));
        const physical = stands.map(stand => ({stand, pts: stand.points.map(p => [p.x, p.y])}));
        const moving = physical.filter(item => keys.has(item.stand.key));
        const outlines = zones.filter(item => !item.section.surfaceKey).concat(moving);
        const fixed = sections.filter(s => !s.surfaceKey && !movers.includes(s)).map(s => ({points: s.points}))
            .concat(physical.filter(item => !keys.has(item.stand.key)).map(item => ({points: item.pts})));
        const shifted = (item, dx, dy) => item.pts.map(([x, y]) => [x + dx, y + dy]);
        return {
            movers, fixed, outlines,
            footprints: (dx, dy) => outlines.map(item => ({points: shifted(item, dx, dy)})),
            apply(dx, dy) {
                for (const item of zones) item.section.points = shifted(item, dx, dy);
                for (const item of moving) item.stand.points = shifted(item, dx, dy).map(([x, y]) => ({x, y}));
            }
        };
    }

    const api = Object.freeze({needsLayoutReload, fillSingleStandOutlines, planSectionMove});
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.HallLayoutGeometry = api;
})(globalThis);
