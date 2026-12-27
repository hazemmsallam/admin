const test = require('node:test');
const assert = require('node:assert/strict');
const { designVenue, portableVenue } = require('../../main/resources/static/js/venue-designer');
const tables = require('../../main/resources/static/js/table-generator');
const options = { zoneA:'VIP', zoneB:'Premium', rows:4, cols:3, aisle:220, chairs:8 };

for (const preset of ['concert','dinner','wedding','conference']) {
    test(preset+' produces a complete draft with numbered seats inside their own section', () => {
        for(let chairs=2;chairs<=12;chairs++) {
            const d=designVenue({...options,preset,chairs}, tables);
            const theatre=preset==='conference';
            assert.equal(d.sections.length,2);
            assert.equal(d.layoutObjects.filter(t=>t.objectType==='TABLE').length,theatre?0:24);
            assert.equal(d.layoutObjects.filter(t=>t.objectType==='GATE').length,2);
            assert.equal(d.seats.length,24*(theatre?6:chairs));
            assert.equal(new Set(d.seats.map(s=>s.label)).size,d.seats.length);
            assert.equal(d.stagePoints.length,preset==='concert'?8:4);
            for(const s of d.seats){
                const [min,,max]=d.sections.find(z=>z.clientKey===s.sectionKey).points;
                assert.ok(s.layoutX>=min.x && s.layoutY>=min.y);
                assert.ok(s.layoutX+s.layoutWidth<=max.x && s.layoutY+s.layoutHeight<=max.y);
            }
        }
    });
}
test('templates drop database identity and preserve section keys without mutating source',()=>{
    const d=designVenue({...options,preset:'concert'}, tables);
    d.sourceHallId=42;
    d.venueStyle='ROSE-SILVER';
    for(const items of [d.sections,d.seats,d.layoutObjects]) items[0].id=11;
    const result=portableVenue(d);
    assert.equal(result.sourceHallId,undefined);
    for(const items of [result.sections,result.seats,result.layoutObjects]) assert.equal(items[0].id,undefined);
    assert.equal(result.seats[0].sectionKey,result.sections[0].clientKey);
    assert.equal(result.venueStyle,d.venueStyle);
    assert.equal(d.seats[0].id,11);
});
test('stage and chair arrangements vary independently, with no table objects',()=>{
    for(const pattern of ['straight','arc','wave','chevron','fan']){
        for(const stage of ['runway','oval','bow','flat','custom']){
            const spec={...options,pattern,stage,perRow:18,sketch:[[0,0],[1,0],[.7,.7],[.4,1],[0,.8]]};
            const d=designVenue(spec,tables);
            assert.equal(d.layoutObjects.some(o=>o.objectType==='TABLE'),false);
            assert.equal(d.stagePoints.length,{runway:8,oval:48,bow:27,flat:4,custom:5}[stage]);
            for(const seat of d.seats){
                const [min,,max]=d.sections.find(z=>z.clientKey===seat.sectionKey).points;
                assert.ok(seat.layoutX>=min.x && seat.layoutX+24<=max.x);
                assert.ok(seat.layoutY>=min.y && seat.layoutY+24<=max.y);
            }
        }
    }
});
test('custom cutouts compact row numbering without moving adjacent seats',()=>{
    const spec={...options,pattern:'arc',perRow:18,stage:'bow'};
    const original=designVenue(spec,tables);
    const d=designVenue({...spec,mask:new Set(['A1:1'])},tables);
    assert.equal(d.seats.length,143);
    assert.equal(d.seats[1].layoutX,original.seats[2].layoutX);
    assert.equal(d.seats[1].label,'A1-2');
    assert.equal(d.seats[1].seatNumber,2);
    assert.ok(original.seats[0].layoutY<original.seats[17].layoutY);
    const reversed=designVenue({...spec,bend:-70},tables);
    assert.ok(reversed.seats[0].layoutY>reversed.seats[17].layoutY);
});
test('crossing freeform stages are rejected',()=>{
    assert.throws(()=>designVenue({...options,pattern:'straight',stage:'custom',
        sketch:[[0,0],[1,1],[0,1],[1,0]]},tables),/cross/);
});
test('four independent sections support different row counts and unique labels',()=>{
    const zones=['VIP','Premium','C','D'].map((name,i)=>({name,rows:i?4:3}));
    for(const pattern of ['arc','RECTANGLE']){
        const d=designVenue({...options,zones,pattern,across:2,stage:'bow'},tables);
        assert.equal(d.seats.length,pattern==='arc'?270:360);
        assert.equal(new Set(d.seats.map(s=>s.label)).size,d.seats.length);
        assert.equal(new Set(d.seats.map(s=>s.sectionKey)).size,4);
        assert.ok(d.sections[2].points[0].y>d.sections[1].points[2].y);
    }
});
test('an odd number of columns leaves room for a runway and centres the final section',()=>{
    const zones=['VIP','Premium','C','D'].map(name=>({name}));
    const d=designVenue({...options,zones,pattern:'straight',across:3,stage:'runway'},tables);
    assert.ok(d.sections[1].points[0].y>Math.max(...d.stagePoints.map(p=>p.y)));
    assert.equal(d.sections[3].points[0].x,d.sections[1].points[0].x);
    assert.throws(()=>designVenue({...options,zones:[...zones,{name:' '}],pattern:'straight'},tables),/needs a name/);
});
const {checkVenue}=require('../../main/resources/static/js/venue-designer');
const mixed={...options,rows:3,perRow:18,stage:'runway',pattern:'arc',across:2,zones:[
    {name:'VIP',pattern:'CIRCLE'},{name:'Premium',pattern:'RECTANGLE'},
    {name:'C'},{name:'D'}
]};
test('independent seating groups translate with their chairs and gates',()=>{
    const d=designVenue(mixed,tables);
    const moved=designVenue({...mixed,zones:mixed.zones.map((z,i)=>i===1?{...z,dx:-32,dy:100}:z)},tables);
    checkVenue(moved);
    assert.equal(moved.seats.length,252);
    assert.deepEqual(moved.layoutObjects.filter(t=>t.objectType==='TABLE').map(t=>t.shape),
        [...Array(9).fill('CIRCLE'),...Array(9).fill('RECTANGLE')]);
    for(const [i,s] of moved.seats.entries()){
        assert.equal(s.layoutX,d.seats[i].layoutX-(s.sectionName==='Premium'?32:0));
        assert.equal(s.layoutY,d.seats[i].layoutY+(s.sectionName==='Premium'?100:0));
    }
    for(const kind of ['TABLE','GATE','ENTRANCE']){
        const original=d.layoutObjects.filter(t=>t.objectType===kind);
        const second=kind==='TABLE'?9:1;
        assert.equal(moved.layoutObjects.filter(t=>t.objectType===kind)[second].layoutY,original[second].layoutY+100);
    }
});
test('outline excludes complete tables, never leaving detached chairs',()=>{
    const d=designVenue({...mixed,zones:[{name:'A',pattern:'CIRCLE',outline:'custom',
        sketch:[[0,0],[1,0],[1,.55],[.5,.55],[.5,1],[0,1]]}]},tables);
    checkVenue(d);
    const labels=d.layoutObjects.filter(t=>t.objectType==='TABLE').map(t=>t.label);
    assert.ok(labels.length>0&&labels.length<9);
    assert.equal(d.seats.length,labels.length*8);
    assert.ok(d.seats.every(s=>labels.includes(s.rowLabel)));
});
test('overlap and out of bounds placements block application',()=>{
    const draft=override=>designVenue({...mixed,zones:[{...mixed.zones[0],...override},mixed.zones[1]]},tables);
    assert.throws(()=>checkVenue(draft({dy:-80})),/Stage/);
    assert.throws(()=>checkVenue(draft({dx:-300})),/outside/);
    assert.throws(()=>checkVenue(draft({dx:1100})),/overlaps/);
});
test('same display name is independent of section and seat identity',()=>{
    const d=designVenue({...options,preset:'wedding',zoneB:' VIP '},tables);
    assert.deepEqual(d.sections.map(s=>s.name),['VIP','VIP']);
    assert.equal(new Set(d.sections.map(s=>s.clientKey)).size,2);
    assert.equal(new Set(d.seats.map(s=>s.label)).size,d.seats.length);
    for(const section of d.sections)assert.ok(d.seats.some(s=>s.sectionKey===section.clientKey));
});
