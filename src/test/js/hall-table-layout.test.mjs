import test from 'node:test';
import assert from 'node:assert/strict';
import {tablePlanner,tableSize,compactTables,savedTableSettings} from '../../main/resources/static/js/hall-table-layout.js';
import {emptyEdits,identity,prepare,project,validateEdits,inside,nearEdge} from '../../main/resources/static/js/hall-precision.js';
import {hallPayload} from '../../main/resources/static/js/hall-builder-layout.js';
import {readLayout,layoutEntries} from '../../main/resources/static/js/hall-shared.js';

const clear=()=>true;
const rectangle=(w,h)=>[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
const ring=rectangle(24,22).map(([x,z])=>({x,z,b:0}));
const plan=(cfg,polygon=rectangle(9,3.8),free=clear)=>tablePlanner(cfg,free,.05)(polygon);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);

test('compact settings fit four complete tables instead of three in 9 x 3.8 m',()=>{
    const normal=plan({}),compact=plan(compactTables);
    assert.deepEqual([normal.limit,normal.count,normal.tableWidth],[3,24,30]);
    assert.deepEqual([compact.limit,compact.count,compact.tableWidth],[4,32,22]);
    assert.equal(plan({diameterCm:240},rectangle(2,2)).limit,0);
    const single=plan({...compactTables,qty:1});
    assert.equal(single.limit,4);
    assert.equal(single.tabs,1);
    close(single.tablePlaces[0][0],0);
    close(single.tablePlaces[0][2],0);
});
test('row and column gaps independently change capacity on a rotated section',()=>{
    const angle=.61,c=Math.cos(angle),s=Math.sin(angle);
    const polygon=rectangle(9,5.7).map(([x,z])=>[x*c-z*s,z*c+x*s]);
    assert.equal(plan({},polygon).limit,6);
    assert.equal(plan({tableGapCm:160},polygon).limit,4);
    assert.equal(plan({rowGapCm:160},polygon).limit,3);
    assert.equal(plan({tableGapCm:160,rowGapCm:160},polygon).limit,2);
});
test('all chair counts and diameters keep complete circles in bounds and clear of each other',()=>{
    const polygon=[[-5,-4],[5,-4],[5,4],[1,4],[1,0],[-5,0]];
    for(const guests of [4,5,6,7,8,9,10])for(const diameterCm of [90,125,180,240]){
        const cfg={...compactTables,guests,diameterCm};
        const {places,tablePlaces,rowNumbers}=plan(cfg,polygon);
        const {orbit,radius}=tableSize(cfg);
        assert.ok(tablePlaces.length);
        assert.equal(places.length,tablePlaces.length*guests);
        tablePlaces.forEach(([x,,z],i)=>{
            assert.ok(inside([x,z],polygon)&&!nearEdge([x,z],polygon,radius-1e-7));
            for(const [u,,v] of tablePlaces.slice(i+1))assert.ok(Math.hypot(x-u,z-v)>=2*radius-1e-7);
        });
        places.forEach(([x,,z],i)=>{
            const [u,,v]=tablePlaces[rowNumbers[i]];
            close(Math.hypot(u-x,v-z),orbit);
            for(const [a,,b] of places.slice(i+1))assert.ok(Math.hypot(a-x,b-z)>.444);
        });
    }
});
test('shift the grid when an obstacle interferes with a centre or only one chair',()=>{
    const polygon=rectangle(10,3.8);
    const free=(x,z)=>Math.abs(x)>.15||Math.abs(z)>.15;
    const shifted=plan({},polygon,free);
    assert.equal(shifted.limit,3);
    assert.ok(shifted.tablePlaces.every(([x,,z])=>free(x,z)));
    const chair=(x,z)=>Math.hypot(x,z-tableSize({}).orbit)>.15;
    assert.ok(plan({},polygon,chair).places.every(([x,,z])=>chair(x,z)));
});

function preview(cfg,edits=emptyEdits()){
    const entries=[{key:'a',zone:'floor',name:'A',kind:'table',column:0,band:0,range:()=>[-4.5,4.5],
        lim:()=>[-4.5,4.5],at:(x,z)=>[x,z],start:-1.9,end:1.9,y0:0,rows:4,places:[],tablePlaces:[],
        arrangeTables:tablePlanner(cfg,clear,.05)}];
    prepare(entries);
    return project(entries,edits);
}
test('surface and section handles recalculate capacity without stretching furniture or compounding edits',()=>{
    const original=preview(compactTables);
    const edits=emptyEdits();
    edits.shapes.floor={...identity(),sx:1.5,sz:1.5};
    const enlarged=project(original,edits);
    assert.equal(enlarged[0].tabs,12);
    assert.equal(enlarged[0].tableWidth,22);
    validateEdits(enlarged,edits,clear);
    edits.shapes.a={...identity(),sx:2/3,sz:2/3};
    const shrunk=project(enlarged,edits);
    assert.equal(shrunk[0].tabs,4);
    validateEdits(shrunk,edits,clear);
    assert.deepEqual(project(shrunk,emptyEdits())[0].places,original[0].places);
});
const save=(state,entries,hall={},layout)=>hallPayload({hall,layout,state,ring,line:ring,entries,
    stage:{form:'none',r:0},spots:[],height:7,names:{floor:'Floor'},colors:{table:['',1]}});
function roundTrip(hall,edit=()=>{}){
    const ids=new Map(hall.sections.map((s,i)=>[s.clientKey,s.id=i+1]));
    for(const list of [hall.seats,hall.layoutObjects])list.forEach((s,i)=>{
        s.sectionId=ids.get(s.sectionKey);s.id=i+1;
    });
    const layout=readLayout(hall),state=layout.state;
    edit(state.info['p1-0-0'],state);
    const entries=layoutEntries(layout,state);
    prepare(entries);
    const result=project(entries,state.precision);
    validateEdits(result,state.precision,clear);
    return save(state,result,hall,layout);
}
test('table size, membership, positions and IDs survive reopening until explicit redistribution',()=>{
    const cfg={diameterCm:137,guests:7,tableGapCm:15,policy:'group'};
    const original=save({info:{a:cfg},rows:'line'},preview(cfg));
    assert.equal(original.layoutObjects.length,3);
    assert.ok(original.layoutObjects.every(t=>t.layoutWidth===33&&t.layoutDepth===33));
    assert.ok(original.layoutObjects.every(t=>t.sellingMode==='WHOLE_TABLE'&&t.ticketMode==='PER_SEAT'));
    const saved=roundTrip(original);
    const fields=({id,tableKey,layoutX,layoutY,layoutWidth,layoutDepth,guestCapacity})=>[id,tableKey,layoutX,layoutY,layoutWidth,layoutDepth,guestCapacity];
    assert.deepEqual(saved.layoutObjects.map(fields),original.layoutObjects.map(fields));
    assert.deepEqual(saved.seats.map(fields),original.seats.map(fields));
    const moved=roundTrip(saved,cfg=>Object.assign(cfg,{redistribute:true,diameterCm:150,guests:5,qty:2}));
    assert.equal(moved.layoutObjects.length,2);
    for(const t of moved.layoutObjects){
        assert.equal(t.layoutWidth,36);
        assert.equal(t.layoutDepth,36);
        assert.equal(t.guestCapacity,5);
        assert.equal(moved.seats.filter(s=>s.tableKey===t.tableKey).length,5);
        assert.ok(!saved.layoutObjects.some(old=>old.tableKey===t.tableKey));
    }
});
test('a smaller capacity cannot silently save fewer than the requested quantity',()=>{
    const cfg={qty:5};
    assert.throws(()=>save({info:{a:cfg},rows:'line'},preview(cfg)),/يتّسع/);
});
test('refill suggests the measured spacings only where saved geometry contains them',()=>{
    const cfg={diameterCm:125,tableGapCm:35,rowGapCm:52,guests:6};
    const polygon=rectangle(10,7),tables=plan(cfg,polygon).tablePlaces.map(([x,,z])=>({
        shape:'CIRCLE',guestCapacity:6,layoutWidth:30,layoutDepth:30,
        layoutX:Math.round(x*24-15),layoutY:Math.round(z*24-15)
    }));
    const settings=savedTableSettings(tables,polygon);
    assert.equal(settings.diameterCm,cfg.diameterCm);
    assert.ok(Math.abs(settings.tableGapCm-cfg.tableGapCm)<5);
    assert.ok(Math.abs(settings.rowGapCm-cfg.rowGapCm)<5);
    assert.deepEqual(savedTableSettings(tables.slice(0,1),polygon),{diameterCm:125});
    tables[0].shape='RECTANGLE';
    assert.deepEqual(savedTableSettings(tables,polygon),{});
});
