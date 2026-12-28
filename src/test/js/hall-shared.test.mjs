import test from 'node:test';
import assert from 'node:assert/strict';
import {readLayout,layoutEntries} from '../../main/resources/static/js/hall-shared.js';
import {prepare,project,validateEdits} from '../../main/resources/static/js/hall-precision.js';
import {hallPayload} from '../../main/resources/static/js/hall-builder-layout.js';
const points=[{x:48,y:48},{x:528,y:48},{x:528,y:528},{x:48,y:528}];
test('a saved surface changes support without replacing its seats or losing elevation',()=>{
    const h=sample();
    const raised=save(h,s=>s.mounts.p1={base:96,structure:'SUSPENDED'});
    assert.deepEqual(raised.stands[0].tiering,{mode:'FLAT',base:96,structure:'SUSPENDED'});
    assert.deepEqual(raised.seats.map(s=>s.id),[1,3,4]);
    const layout=readLayout({...h,stands:raised.stands});
    const [e]=layoutEntries(layout,layout.state);
    assert.equal(e.linked.prof.underside,3.55);
    assert.ok(e.places.every(p=>p[1]===4.05));
    layout.state.mounts.p1={base:96,structure:'SOLID'};
    assert.equal(layoutEntries(layout,layout.state)[0].linked.prof.underside,0);
});
function sample(){
    const hall={layoutWidth:576,layoutHeight:576,stagePoints:[],stands:[{key:'custom',name:'floor',type:'FLAT',tiering:{mode:'FLAT'},steps:0,points}],
        sections:[{id:5,surfaceKey:'custom',name:'Renamed',bookingMode:'SEATED',points,shapeKind:'POLYGON',color:'#558899'}],
        seats:[1,3,4].map(i=>({id:i,label:'C'+i,rowLabel:'R',rowIndex:1,seatNumber:i,sectionId:5,standKey:'custom',
            layoutX:66+i*35,layoutY:185,rotationDegrees:-32,layoutWidth:8,layoutHeight:8})),layoutObjects:[]};
    hall.seats[1].layoutY+=20;
    return hall;
}
function save(hall,edit=()=>{}){
    const layout=readLayout(hall),{state,ring}=layout;
    const entries=layoutEntries(layout,state);
    prepare(entries);edit(state);
    const preview=project(entries,state.precision);
    validateEdits(preview,state.precision,()=>true);
    return hallPayload({hall,state,ring,line:ring,stage:state.stage,entries:preview,spots:[],height:7,names:state.linked,colors:{},layout});
}
test('V2 gaps, moved chairs, IDs and renamed sections survive Builder and an appearance-only save',()=>{
    const h=sample();
    h.stands[0].points=[{x:69.59999999999991,y:48},...points.slice(1)];
    const a=save(h,s=>s.look='luxe');
    assert.deepEqual(a.seats.map(s=>[s.id,s.label,s.layoutX,s.layoutY,s.rotationDegrees]),h.seats.map(s=>[s.id,s.label,s.layoutX,s.layoutY,s.rotationDegrees]));
    assert.deepEqual(a.stands[0].points,h.stands[0].points);
    assert.deepEqual(a.sections[0].points,h.sections[0].points);
    assert.equal(a.sections[0].id,5);assert.equal(a.sections[0].name,'Renamed');
    assert.equal(a.hallDesign.state.look,'luxe');
    assert.deepEqual(Object.keys(a.hallDesign.state).sort(),['h','items','l','look','shape','stage','w']);
    assert.equal(a.hallDesign.sections,undefined);
    const restored=save({...h,hallDesign:a.hallDesign,seats:a.seats.slice(1)});
    assert.deepEqual(restored.seats.map(s=>s.id),[3,4]);
});
test('explicit edits affect only the target chair and preserve assignment metadata',()=>{
    const h=sample();h.seats[1].assignmentBlock=4;h.seats[1].assignmentPosition=1;
    const saved=save(h,s=>{s.precision.chairs['p1-0-0:0:1']={dx:0,dz:1,turn:30}});
    assert.equal(saved.seats[1].layoutY,h.seats[1].layoutY+24);
    assert.equal(saved.seats[1].assignmentBlock,4);assert.equal(saved.seats[0].layoutY,h.seats[0].layoutY);
});
test('an empty saved surface stays empty and orphaned data is never dropped silently',()=>{
    const h=sample();h.sections=[];
    assert.throws(()=>readLayout(h),/غير مرتبط/);
    h.seats=[];const saved=save(h);
    assert.equal(saved.sections.length,0);assert.equal(saved.stands[0].empty,true);
});
