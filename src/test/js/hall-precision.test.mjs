import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare,project,emptyEdits,identity,validateEdits} from '../../main/resources/static/js/hall-precision.js';

function block(key,x){
    return {key,name:key,zone:'floor',kind:'num',start:0,end:2,range:()=>[0,7],lim:()=>[x,x+3],
      at:(u,v)=>[u,v],rowNumbers:[0,0,1,1,1],gridCols:[1,2,0,1,2],tablePlaces:[],
      places:[[1.5,.5],[2.5,.5],[.5,1.5],[1.5,1.5],[2.5,1.5]].map(([u,v])=>[u+x,0,v,0])};
}
const raw=[block('a',0),block('b',4)];
prepare(raw);
const check=edits=>validateEdits(project(raw,edits),edits,()=>true);
test('corner deformation moves nearby chairs, preserves opposite edge and rejects folding',()=>{
    const edits=emptyEdits();
    const t=edits.shapes.floor={...identity(),corners:Array.from({length:4},()=>({x:0,z:0}))};
    t.corners[0].x=.4;
    const [a,b]=project(raw,edits);
    assert.ok(Math.abs(a.surface.handles[0][0]-.4)<1e-9);
    assert.deepEqual(b.surface.handles[2],[7,2]);
    assert.ok(a.live[0].p[0]>1.5);
    check(edits);
    t.corners[0].x=8;
    assert.throws(()=>check(edits),/تنطوي/);
});
test('vertical numbering follows real columns even across aisle gaps',()=>{
    const edits=emptyEdits();
    edits.numbers.a={first:1,prefix:'VIP',right:true,vertical:true};
    const [a]=project(raw,edits);
    assert.deepEqual(a.live.map(s=>s.label),['VIP-3','VIP-1','VIP-5','VIP-4','VIP-2']);
    edits.chairs['a:0:0']={removed:true};
    assert.equal(project(raw,edits)[0].live[0].id,'a:0:1');
    edits.numbers.a.vertical=false;
    edits.numbers.a.back=true;
    assert.deepEqual(project(raw,edits)[0].live.map(s=>s.label),['VIP-4','VIP-3','VIP-2','VIP-1']);
    check(edits);
});
test('surface moves both sections together, a section cannot leave or cross into another',()=>{
    const edits=emptyEdits();
    edits.shapes.floor={...identity(),dx:5};
    assert.equal(project(raw,edits)[1].live[0].p[0],10.5);
    edits.shapes.a={...identity(),dx:.5};check(edits);
    edits.shapes.a.dx=-.5;assert.throws(()=>check(edits),/حدود/);
    edits.shapes.a.dx=2;assert.throws(()=>check(edits),/يتداخل/);
});
test('chairs cannot overlap and a repeated ticket number is rejected',()=>{
    const edits=emptyEdits();
    edits.chairs['a:0:0']={dx:1};assert.throws(()=>check(edits),/تداخل/);
    edits.chairs={};
    edits.numbers.a=edits.numbers.b={first:1,prefix:'VIP'};
    assert.throws(()=>check(edits),/مكرر/);
});
