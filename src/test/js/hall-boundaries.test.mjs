import test from 'node:test';
import assert from 'node:assert/strict';
import {hallPayload} from '../../main/resources/static/js/hall-builder-layout.js';
import {prepare,project,emptyEdits,validateEdits} from '../../main/resources/static/js/hall-precision.js';
import {readLayout,layoutEntries} from '../../main/resources/static/js/hall-shared.js';
const entry=(zone,kind='num',id=0)=>({kind,key:zone+id,zone,name:zone+id,band:0,column:id,
    range:()=>[-2,2],lim:()=>[-2+id, -1+id],start:1,end:3,at:(x,d)=>[x,d],rowNumbers:[0],
    tablePlaces:[],places:kind==='num'?[[-1.5+id,0,2,0]]:[],count:kind==='num'||kind==='ga'?1:0,rows:1,rise:.2,y0:1});
const line=[[-3,0],[1,0],[1,2],[0,2],[0,4],[-3,4]].map(([x,z])=>({x,z}));
const save=entries=>hallPayload({hall:{},ring:line,state:{rows:'line',info:{}},entries,line,stage:{r:0,form:'none'},spots:[],height:7,names:{},colors:{num:[0,1],off:[0,1],ga:[0,1]}});
test('right and rear seating use distinct ticket labels',()=>{
    const data=save([entry('rear'),entry('right')]);
    assert.equal(new Set(data.seats.map(s=>s.label)).size,2);
});
test('subdivisions persist as empty sections without creating a section on a bare surface',()=>{
    const data=save([entry('floor','void'),entry('floor','off',1)]);
    assert.deepEqual(data.sections.map(s=>s.bookingMode),['EMPTY','EMPTY']);
    assert.equal(save([entry('floor','void')]).sections.length,0);
});
test('generated surface and admission follow a concave wall',()=>{
    const data=save([{...entry('floor','ga'),lim:()=>[-2,2]}]);
    for(const p of [data.stands[0],data.sections[0]]){
        assert.ok(p.points.every(({x,y})=>x<=144&&(x<=120||y<=96)));
        assert.ok(p.points.some(({x,y})=>x===120&&y===96));
    }
});
function saved(){
    const points=[{x:0,y:0},{x:240,y:0},{x:240,y:240},{x:0,y:240}];
    return readLayout({layoutWidth:240,layoutHeight:240,layoutObjects:[],
        stands:[{key:'abc',points,type:'FLAT',name:'floor'}],
        sections:[{id:1,name:'A',points,surfaceKey:'abc',bookingMode:'SEATED'}],
        seats:[{id:1,label:'A1',sectionId:1,layoutX:80,layoutY:80,layoutWidth:8,layoutHeight:8,rowIndex:1,seatNumber:1,rotationDegrees:0}]});
}
test('stage changes invalidate unchanged chairs before saving',()=>{
    const layout=saved(),edits=emptyEdits(),entries=layoutEntries(layout,layout.state);
    prepare(entries);
    assert.throws(()=>validateEdits(project(entries,edits),edits,()=>false),/عائق/);
});
test('redistribution filters obstacles before limiting quantity',()=>{
    const layout=saved(),state=layout.state;
    Object.assign(state.info['p1-0-0'],{qty:4,redistribute:true});
    const [e]=layoutEntries(layout,state,x=>x>0);
    assert.equal(e.places.length,4);
    assert.ok(e.places.every(([x])=>x>0));
});
test('a saved flat section refills facing the active side stage',()=>{
    const layout=saved(),state=layout.state;
    Object.assign(state.info['p1-0-0'],{qty:2,redistribute:true});
    const [e]=layoutEntries(layout,state,()=>true,[[-4,2],[-4,-2],[-3,-2],[-3,2]]);
    assert.ok(Math.abs(e.places[0][0]-e.places[1][0])<1e-6);
    assert.ok(Math.abs(e.places[0][3]-1.5*Math.PI)<1e-6);
});
test('a saved table cannot stay on a newly placed obstacle',()=>{
    const layout=saved(),state=layout.state;
    const key='p1-0-0';
    state.kindOf[key]='table';
    Object.assign(state.info[key],{qty:1,guests:4});
    const entries=layoutEntries(layout,state);
    prepare(entries);
    const preview=project(entries,state.precision);
    preview[0].linked.same=true;
    assert.throws(()=>validateEdits(preview,state.precision,(_,__,margin)=>margin<1),/طاولة/);
});
