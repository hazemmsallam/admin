import test from 'node:test';
import assert from 'node:assert/strict';
import {hallPayload} from '../../main/resources/static/js/hall-builder-layout.js';
import {requestSurfaceDeletion,surfaceSavePayload} from '../../main/resources/static/js/hall-surfaces.js';
import {layoutEntries,readLayout,anchorProps,inventoryNames} from '../../main/resources/static/js/hall-shared.js';
import {prepare,project,validateEdits,identity} from '../../main/resources/static/js/hall-precision.js';

const u=[[-6,-4],[6,-4],[6,6],[1,6],[1,0],[-1,0],[-1,6],[-6,6]];
const rect=[[-6,-4],[6,-4],[6,6],[-6,6]];
function build(kind,zone='rear',r=0,shape=u,hall={},finishes){
    const entry={kind,key:'a',name:'Wing',zone,band:0,column:0,range:()=>[-5,5],lim:()=>[-5,5],
        start:1,end:5,at:(x,d)=>[x,d],rows:4,y0:1,rise:.3,places:[],tablePlaces:[],rowNumbers:[],count:0};
    if(kind==='num'){
        entry.places=[[-4,1,3,0],[4,1,3,0]];
        entry.count=2;entry.rowNumbers=[0,0];
    }
    if(kind==='ga')entry.count=101;
    if(kind==='table'){
        entry.tablePlaces=[[-3,0,3,0],[3,0,3,0]];
        entry.places=entry.tablePlaces.flatMap(([x])=>[[x,0,2,0],[x,0,4,0]]);
        entry.count=4;
    }
    const line=shape.map(([x,z])=>({x,z,b:0}));
    return hallPayload({hall,state:{rows:'line',finishes,info:{a:{guests:2,color:'#abcdef',chairShape:'square'}}},
        line,ring:line,stage:{r,form:'none'},entries:[entry],names:{[zone]:'Stand'},spots:[],height:7,colors:{}});
}
function reopen(data){
    const ids=new Map(data.sections.map((s,i)=>[s.clientKey,s.id=i+1]));
    data.seats.forEach((s,i)=>{s.id=i+1;s.sectionId=ids.get(s.sectionKey)});
    data.layoutObjects.forEach((t,i)=>{t.id=i+1;t.sectionId=ids.get(t.sectionKey)});
    return readLayout(data);
}
function edit(hall,update){
    const layout=reopen(hall),state=layout.state;
    update(state,layout);
    const entries=layoutEntries(layout,state);
    prepare(entries);
    return hallPayload({hall,state,layout,line:layout.ring,ring:layout.ring,stage:state.stage,
        entries:project(entries,state.precision),names:{},spots:[],height:7,colors:{}});
}
const base={chair:'weave',frame:'black',upholstery:'#94203d',table:'damask',cloth:'#e8c999',
    candles:true,settings:false,flowers:true};
test('finish settings follow renamed and split sections without changing inventory or original geometry',()=>{
    const material={...base,chair:'leather',upholstery:'#243566'};
    const light={x:2.25,y:-1.5,z:6.9,tx:-3,ty:2.75,tz:.76,power:76,angle:31,temp:3600};
    const original=build('table');
    const hall=build('table','rear',0,u,{}, {base,sections:{a:material},lights:[light]});
    assert.equal(original.hallDesign.scene.finishes,undefined);
    const {finishes,...scene}=hall.hallDesign.scene;
    assert.deepEqual({...hall,hallDesign:{...hall.hallDesign,scene}},original);
    assert.equal(hall.sections.length,2);
    assert.deepEqual(finishes.sections,Object.fromEntries(hall.sections.map(s=>[s.name,material])));
    assert.deepEqual(finishes.lights,[{...light,x:246,y:108,tx:120,ty:210}]);
    const updated=edit(hall,state=>{
        assert.deepEqual(state.finishes.lights,[light]);
        assert.deepEqual(state.finishes.sections,{'p1-0-0':material,'p2-0-0':material});
        state.info['p1-0-0'].name='Garden';
        state.finishes.sections['p1-0-0'].chair='velvet';
        delete state.finishes.sections['p2-0-0'];
    });
    const revised=updated.hallDesign.scene.finishes;
    assert.deepEqual(revised.sections,{Garden:{...base,chair:'velvet',upholstery:'#243566'}});
    assert.deepEqual(revised.lights,finishes.lights);
    assert.equal(finishes.sections.Wing.chair,'leather');
    assert.deepEqual(reopen(updated).state.finishes.lights,[light]);
    assert.equal(edit(updated,s=>{delete s.finishes}).hallDesign.scene.finishes,undefined);
});
test('saved chair overrides follow renumbering and disappear on deletion or redistribution',()=>{
    const hall=build('num','rear',0,rect,{}, {base,sections:{},lights:[]});
    const seat={...base,upholstery:'#221133'};
    hall.seats[0].label='__proto__';
    const saved=edit(hall,state=>{
        state.finishes.seats={['__proto__']:seat,stale:seat};
    });
    assert.deepEqual(saved.hallDesign.scene.finishes.seats,{['__proto__']:seat});
    const numbered=edit(saved,state=>{
        assert.deepEqual(state.finishes.seats,{['__proto__']:seat});
        state.precision.numbers['p1-0-0']={prefix:'NEW',first:11};
    });
    assert.equal(numbered.seats[0].label,'NEW-11');
    assert.deepEqual(numbered.hallDesign.scene.finishes.seats,{'NEW-11':seat});
    const deleted=edit(numbered,state=>{state.precision.chairs['p1-0-0:0:0']={removed:true}});
    assert.equal(deleted.seats.length,1);
    assert.equal(deleted.hallDesign.scene.finishes.seats,undefined);
    const refilled=edit(numbered,state=>{state.info['p1-0-0'].redistribute=true});
    assert.equal(refilled.hallDesign.scene.finishes.seats,undefined);
});
test('individual table finishes use a stable key and never attach to replacement tables or GA',()=>{
    const hall=build('table','rear',0,rect,{}, {base,sections:{},lights:[]});
    const key=hall.layoutObjects[0].tableKey;
    const table={...base,table:'linen',candles:false};
    const saved=edit(hall,s=>{s.finishes.tables={[key]:table,unknown:table}});
    assert.deepEqual(saved.hallDesign.scene.finishes.tables,{[key]:table});
    saved.layoutObjects[0].label='T7';
    assert.deepEqual(reopen(saved).state.finishes.tables,{[key]:table});
    const vacant=edit(saved,s=>{s.kindOf['p1-0-0']='off'});
    assert.equal(vacant.hallDesign.scene.finishes.tables,undefined);
    const ga=build('ga','rear',0,rect,{}, {base,sections:{},lights:[]});
    assert.equal(edit(ga,()=>{}).hallDesign.scene.finishes.seats,undefined);
});
test('deleting the last seated surface needs a named confirmation and survives undo and redo only in this draft',()=>{
    const hall=build('num','rear',0,rect);
    let before,after;
    const draft=edit(hall,(state,layout)=>{
        state.linked.p1='Renamed';
        const entries=layoutEntries(layout,state);
        before=JSON.stringify(state);
        assert.equal(requestSurfaceDeletion(state,'p1',entries,question=>{
            assert.match(question,/Stand/);
            assert.match(question,/hall-rear/);
            assert.match(question,/Renamed/);
            assert.match(question,/الفعاليات/);
            assert.match(question,/مقاعد/);
            return false;
        }),false);
        assert.equal(JSON.stringify(state),before);
        assert.ok(requestSurfaceDeletion(state,'p1',entries,()=>true));
        after=JSON.stringify(state);
    });
    assert.equal(draft.stands.length+draft.sections.length+draft.seats.length,0);
    assert.ok(!JSON.stringify(draft).includes('confirmedRemovedSurfaceKeys'));
    const undo=JSON.parse(before),redo=JSON.parse(after);
    const restored=edit(hall,state=>Object.assign(state,undo));
    assert.equal(restored.seats.length,2);
    assert.equal(surfaceSavePayload(undo,hall,restored).confirmedRemovedSurfaceKeys,undefined);
    assert.throws(()=>surfaceSavePayload(undo,hall,draft),/Stand/);
    const request=surfaceSavePayload(redo,hall,draft);
    assert.deepEqual(request.confirmedRemovedSurfaceKeys,['hall-rear']);
    assert.equal(surfaceSavePayload(redo,hall,restored).confirmedRemovedSurfaceKeys,undefined);
    const reopened=reopen(request);
    assert.equal(reopened.blocks.length,0);
    assert.deepEqual(reopened.state.confirmedRemovedSurfaceKeys,[]);
});
test('each missing saved key needs its own delete action, including split surfaces',()=>{
    const hall=build('num');
    hall.hallDesign.state.confirmedRemovedSurfaceKeys=['hall-rear','hall-rear-2'];
    hall.hallDesign.state.replacingLayout=true;
    const layout=reopen(hall),{state}=layout;
    const blank={stands:[],confirmedRemovedSurfaceKeys:['hall-rear','hall-rear-2']};
    assert.throws(()=>surfaceSavePayload(state,hall,blank,assert.fail),/Stand/);
    const entries=layoutEntries(layout,state);
    assert.ok(requestSurfaceDeletion(state,'p2',entries,()=>true));
    const partial=edit(hall,s=>Object.assign(s,state));
    assert.deepEqual(partial.seats.map(s=>s.standKey),['hall-rear']);
    assert.deepEqual(surfaceSavePayload(state,hall,partial).confirmedRemovedSurfaceKeys,['hall-rear-2']);
    assert.throws(()=>surfaceSavePayload(state,hall,blank),/Stand/);
    assert.ok(requestSurfaceDeletion(state,'p1',entries,()=>true));
    assert.deepEqual(surfaceSavePayload(state,hall,blank).confirmedRemovedSurfaceKeys,['hall-rear','hall-rear-2']);
});
test('an intentional blank or demo replacement still needs a fresh review of the exact saved surfaces',()=>{
    const hall=build('num'),draft={stands:[]},state={replacingLayout:true};
    assert.equal(surfaceSavePayload(state,hall,draft,()=>false),null);
    const request=surfaceSavePayload(state,hall,draft,question=>{
        for(const {key,name} of hall.stands){
            assert.ok(question.includes(name));
            assert.ok(question.includes('['+key+']'));
        }
        assert.match(question,/الفعاليات/);
        return true;
    });
    assert.deepEqual(request.confirmedRemovedSurfaceKeys,['hall-rear','hall-rear-2']);
    assert.equal(surfaceSavePayload(state,hall,draft,()=>false),null);
    assert.deepEqual(draft,{stands:[]});
    assert.throws(()=>surfaceSavePayload({},hall,draft,assert.fail),/Stand/);
});
test('draft-only surfaces and the implicit hall floor grant no saved deletion approval',()=>{
    const hall={stands:[{key:'@floor'}]};
    const state={surfaces:{s1:{name:'Temporary'}},precision:{shapes:{},chairs:{},numbers:{}},
        kindOf:{},info:{},locks:{},confirmedRemovedSurfaceKeys:[]};
    assert.ok(requestSurfaceDeletion(state,'s1',[{zone:'s1',kind:'void'}],()=>true));
    assert.deepEqual(state.surfaces,{});
    assert.deepEqual(state.confirmedRemovedSurfaceKeys,[]);
    const request=surfaceSavePayload(state,hall,{stands:[],confirmedRemovedSurfaceKeys:['@floor','hall-s1']});
    assert.deepEqual(JSON.parse(JSON.stringify(request)),{stands:[]});
});
test('turning a saved terrace into seats or an empty section drops the derived GA tiering',()=>{
    for(const mode of ['num','off']){
        const data=build('ga','rear',0,rect);
        data.sections[0].tiering={mode:'TERRACE',setting:'INDOOR',angle:0};
        const saved=edit(data,s=>{s.kindOf['p1-0-0']=mode;s.info['p1-0-0'].qty=2});
        assert.equal(saved.sections[0].bookingMode,mode==='num'?'SEATED':'EMPTY');
        assert.equal(saved.sections[0].tiering,undefined);
        assert.equal(saved.stands[0].tiering.mode,'TIERED');
        assert.equal(saved.seats.length,mode==='num'?2:0);
    }
});
test('replacing tables creates fresh keys while a normal save preserves keys and IDs',()=>{
    const original=build('table','floor',0,rect);
    const saved=edit(original,()=>{});
    assert.deepEqual(saved.layoutObjects.map(t=>[t.id,t.tableKey]),original.layoutObjects.map(t=>[t.id,t.tableKey]));
    const replacement=build('table','floor',0,rect,saved);
    for(const t of replacement.layoutObjects){
        assert.ok(!saved.layoutObjects.some(o=>o.tableKey===t.tableKey));
        assert.equal(replacement.seats.filter(s=>s.tableKey===t.tableKey).length,2);
    }
});
test('emptying and refilling two sections across saves keeps the first section’s numbers after a reorder',()=>{
    let data=build('num','floor',0,rect);
    const [section]=data.sections;
    const half=right=>section.points.map(p=>({...p,x:right?Math.max(192,p.x):Math.min(192,p.x)}));
    data.sections=[{...section,name:'A',points:half(false)},{...section,clientKey:'b',name:'B',points:half(true)}];
    data.seats[1].sectionKey='b';
    const refillFirst=s=>{s.kindOf['p1-0-0']='num';s.info['p1-0-0'].qty=2};
    const emptyFirst=s=>{s.kindOf['p1-0-0']='off'};
    data=edit(edit(data,emptyFirst),refillFirst);
    const retained=data.seats.filter(s=>s.sectionName==='A').map(s=>s.label);
    assert.equal(retained.length,2);
    data.sections.reverse();
    const saved=edit(edit(data,emptyFirst),refillFirst);
    assert.equal(saved.seats.length,4);
    assert.equal(new Set(saved.seats.map(s=>s.label)).size,4);
    assert.deepEqual(saved.seats.filter(s=>s.sectionName==='A').map(s=>s.label),retained);
});
test('row codes fit eight characters even on large and split sections',()=>{
    const names=inventoryNames({},[]);
    const codes=new Set();
    for(const prefix of ['S10-10','P100-10','S1000-24P3']){
        const code=names.section(prefix,'R');
        for(let row=0;row<30;row++){
            const key=code(row);
            assert.ok(key.length<=8);
            assert.equal(code(row),key);
            assert.ok(!codes.has(key));
            codes.add(key);
        }
    }
});
test('side tiers increase toward the wall with the stage on any of four sides',()=>{
    for(const r of [0,Math.PI/2,Math.PI,-Math.PI/2]){
        for(const [zone,side] of [['left',-1],['right',1]]){
            const layout=reopen(build('num',zone,r,rect));
            const [{linked:{prof}}]=layoutEntries(layout,layout.state);
            const wall=[side*Math.cos(r),-side*Math.sin(r)];
            assert.ok(prof.depth(wall)>prof.depth([0,0]));
        }
    }
});
test('disconnected U wings keep separate surface ownership, chair settings and labels',()=>{
    const data=build('num');
    assert.deepEqual(data.stands.map(s=>s.key),['hall-rear','hall-rear-2']);
    assert.equal(data.sections.length,2);
    assert.equal(data.seats.length,2);
    assert.equal(new Set(data.seats.map(s=>s.label)).size,2);
    for(const section of data.sections){
        const chair=data.seats.find(s=>s.sectionKey===section.clientKey);
        assert.equal(chair.standKey,section.surfaceKey);
        assert.equal(section.color,'#abcdef');
        assert.equal(data.hallDesign.scene.chairShapes[section.name],'square');
    }
    assert.equal(reopen(data).blocks.length,2);
});
test('split admission never duplicates capacity and empty partition boundaries survive',()=>{
    const data=build('ga');
    assert.deepEqual(data.sections.map(s=>s.capacity).sort(),[50,51]);
    assert.deepEqual(build('off').sections.map(s=>s.bookingMode),['EMPTY','EMPTY']);
});
test('each table stays with all its own seats on its side of the cut',()=>{
    const data=build('table','floor');
    assert.equal(data.layoutObjects.length,2);
    assert.equal(new Set(data.seats.map(s=>s.label)).size,4);
    for(const table of data.layoutObjects){
        const members=data.seats.filter(s=>s.tableKey===table.tableKey);
        assert.equal(members.length,2);
        assert.ok(members.every(s=>s.sectionKey===table.sectionKey));
    }
});
test('only unchanged saved chairs get half a pixel of obstacle clearance tolerance',()=>{
    const layout=reopen(build('num','floor',0,rect)),state=layout.state,edits=state.precision;
    const check=()=>{
        const entries=layoutEntries(layout,state);
        prepare(entries);
        validateEdits(project(entries,edits),edits,(x,z,m,pad)=>pad===.5/24);
    };
    check();
    edits.chairs['p1-0-0:0:0']={dx:.1};
    assert.throws(check,/عائق/);
    edits.chairs={};edits.shapes.p1={...identity(),dx:.1};
    assert.throws(check,/عائق/);
    edits.shapes={};state.info['p1-0-0'].resize=true;
    assert.throws(check,/عائق/);
});

test('enlarging a saved hall fixes columns in metres and slides doors only along their normal',()=>{
    const state={items:[{},{},{}],w:30,l:40};
    const spots=[{x:5,z:-4,r:.5},{x:15,z:3,r:Math.PI/2,on:true},{x:-2,z:20,r:0,on:true}];
    anchorProps(state,spots,32/30,42/40);
    const positions=state.items.map(o=>[o.u*16,o.v*21].map(x=>Math.round(x*100)/100));
    assert.deepEqual(positions,[[5,-4],[16,3],[-2,21]]);
});
