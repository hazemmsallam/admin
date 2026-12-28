import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceBands,placeSurface,nextSurface,forgetSurface,surfaceError} from '../../main/resources/static/js/hall-surfaces.js';
import {prepare,project,emptyEdits,identity,validateEdits} from '../../main/resources/static/js/hall-precision.js';
import {hallPayload} from '../../main/resources/static/js/hall-builder-layout.js';

const room=[[-20,-20],[20,-20],[20,20],[-20,20]];
const spec={type:'flat',name:'A',x:-12,z:0,width:8,angle:0,rows:4,cols:1,baseCm:15,riseCm:30};
test('legacy flat drafts stay at ground level while raised decks honour the explicit base',()=>{
    assert.equal(surfaceBands('s1',spec,1)[0][6],0);
    const deck={...spec,structure:'SUSPENDED',baseCm:350};
    assert.equal(surfaceBands('s1',deck,1)[0][6],3.5);
    assert.equal(surfaceError(deck),undefined);
    assert.ok(surfaceError({...deck,baseCm:45}));
});
const state={precision:emptyEdits(),items:[],rows:'line',info:{},surfaces:{
    s1:spec,s2:{...spec,name:'B',x:0},s3:{...spec,name:'C',type:'curved',x:12}
}};
const entries=Object.entries(state.surfaces).flatMap(([zone,s])=>surfaceBands(zone,s,.95).map(
    ([,band,column,,,rows,y0,rise,at,range])=>({zone,band,column,key:zone+'-0-0',spec:s,rows,y0,rise,at,range,lim:range,start:0,end:rows*.95,places:[],tablePlaces:[],kind:'void'})));
prepare(entries);
const current=project(entries,state.precision);
test('repeatable surfaces have no implicit seats or sections',()=>{
    validateEdits(current,state.precision,()=>true,room);
    const out=hallPayload({hall:{sections:[],seats:[],layoutObjects:[]},state,ring:[],line:room.map(([x,z])=>({x,z})),stage:{form:'none'},walk:[],entries:current,spots:[],height:8,names:{s1:'A',s2:'B',s3:'C'},colors:{}});
    assert.deepEqual(out.stands.map(s=>s.type),['FLAT','FLAT','CURVED_TIERED']);
    assert.ok(out.stands.every(s=>s.empty));
    assert.equal(out.sections.length+out.seats.length,0);
    assert.equal(nextSurface(state,[]),'s4');
    assert.equal(surfaceError({...spec,cols:5})!=null,true);
});
test('placement respects obstacles and validates moving just one surface',()=>{
    assert.ok(placeSurface(spec,current,room,()=>true,.95));
    assert.equal(placeSurface(spec,current,room,()=>false,.95),null);
    const edits=emptyEdits();
    edits.shapes.s1={...identity(),dx:12};
    const moved=project(entries,edits);
    assert.deepEqual(moved[1].polygon,current[1].polygon);
    assert.throws(()=>validateEdits(moved,edits,()=>true,room),/تداخل/);
    edits.shapes.s1.dx=-10;
    assert.throws(()=>validateEdits(project(entries,edits),edits,()=>true,room),/حدود/);
});
test('deleting one surface keeps similarly named slots and does not reuse ids',()=>{
    const edits=emptyEdits();
    edits.chairs={'s1-0-0:1:2':{},'s10-0-0:1:2':{}};
    const s={surfaces:{s1:spec,s10:spec},precision:edits,kindOf:{'s1-0-0':'num','s10-0-0':'ga'},info:{},locks:{},lastSurface:12};
    forgetSurface(s,'s1');
    assert.deepEqual(Object.keys(edits.chairs),['s10-0-0:1:2']);
    assert.deepEqual(s.kindOf,{'s10-0-0':'ga'});
    assert.equal(nextSurface(s,[]),'s13');
});
