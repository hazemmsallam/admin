// Display names are editable and non-unique. Only IDs and draft keys identify sections.
const HallSectionIdentity = (() => {
    function captions(sections) {
        const normalized = s => s.name.trim().toLowerCase();
        const counts = new Map();
        for (const s of sections) counts.set(normalized(s), (counts.get(normalized(s)) || 0) + 1);
        return sections.map((s, i) => {
            if (counts.get(normalized(s)) < 2) return s.name;
            return s.name + (s.id != null ? ' #' + s.id : ' · Draft ' + (i+1));
        });
    }

    // A new section has no persistent ID yet. Match its seat ownership first,
    // then its polygon for empty sections. Never guess based on response order.
    function savedIds(draft, hall) {
        const remaining = new Map((hall.sections || []).map(s => [s.id, s]));
        const result = new Map();
        const ownership = new Map((hall.seats || []).map(s => [s.label, s.sectionId]));
        const assigned = new Map();
        for (const seat of draft.seats) {
            if (!seat.sectionKey) continue;
            const id = ownership.get(seat.label);
            if (id == null || (assigned.has(seat.sectionKey) && assigned.get(seat.sectionKey) !== id)) return null;
            assigned.set(seat.sectionKey, id);
        }
        const polygon = s => JSON.stringify((s.points || []).map(p => [p.x, p.y]));
        const pending = [];
        for (const s of draft.sections) {
            const key = s.clientKey;
            if (!key || result.has(key)) return null;
            const id = s.id ?? assigned.get(key);
            if (id == null) { pending.push(s); continue; }
            if (!remaining.delete(id) || (assigned.has(key) && assigned.get(key) !== id)) return null;
            result.set(key, id);
        }
        for (const s of pending) {
            const matches = Array.from(remaining.values()).filter(item =>
                item.bookingMode === s.bookingMode && item.name === s.name.trim() &&
                polygon(item) === polygon(s));
            if (matches.length !== 1) return null;
            result.set(s.clientKey, matches[0].id);
            remaining.delete(matches[0].id);
        }
        return remaining.size || result.size !== draft.sections.length ? null : result;
    }

    return {captions, savedIds};
})();
if (typeof module !== 'undefined') module.exports = HallSectionIdentity;
