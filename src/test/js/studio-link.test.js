const {test}=require('node:test');
const assert=require('node:assert/strict');
const {studioSignature,studioIndex,linkStudioIds,studioRekey,studioAssignment,studioFromHall}=require('../../main/resources/static/js/studio-link.js');

function sample(){
    return {sourceHallId:7,layoutWidth:900,layoutHeight:700,stagePoints:[{x:10,y:20}],
        sections:[{id:4,name:'VIP',currency:'JOD',serviceFeePerTicket:2}],
        seats:[{id:13,label:'B:1-1',layoutX:42},{id:14,label:'B:1-2',layoutX:68}],
        layoutObjects:[{id:15,objectType:'GATE',label:'Entry',layoutX:10},
                       {id:16,objectType:'GATE',label:'Entry',layoutX:230}]};
}
const slots={sections:['s1'],seats:['s1:table:1:1','s1:table:1:2'],layoutObjects:['gate:2','gate:3']};

test('seated sale boundaries become local polygons while source IDs and world coordinates survive',()=>{
    const polygon=(x,end)=>[{x,y:20},{x:end,y:20},{x:end,y:100},{x,y:100}];
    const room={layoutWidth:400,layoutHeight:300,layoutObjects:[],stagePoints:[],
        stands:[{key:'rear',name:'Gallery',points:polygon(50,250),steps:3,
            tiering:{mode:'TIERED',setting:'INDOOR',base:3,angle:0,rise:10}}],
        sections:[0,1].map(i=>({id:11+i,name:'VIP',bookingMode:'SEATED',surfaceKey:'rear',
            points:polygon(50+100*i,150+100*i)})),
        seats:[0,1].map(i=>({id:40+i,sectionId:11+i,label:'A'+i,rowLabel:'A',standKey:'rear',
            layoutX:80+i*100,layoutY:50,layoutWidth:12,layoutHeight:10,rotationDegrees:0}))};
    const copy=structuredClone(room);
    const [stand]=studioFromHall(room).model.objects;
    assert.deepEqual(room,copy);
    assert.deepEqual(stand.zones[1].points,[{x:.5,y:0},{x:1,y:0},{x:1,y:1},{x:.5,y:1}]);
    assert.deepEqual(stand.zones[1].source,room.sections[1]);
    assert.deepEqual(stand.loose.map(c=>c.zoneKey),stand.zones.map(z=>z.key));
    room.seats.pop();
    room.sections.pop();
    for(const points of [room.stands[0].points,[]]){
        room.sections[0].points=points;
        assert.equal(studioFromHall(room).model.objects[0].zones[0].points,undefined);
    }
});
test('assignment pairs distinguish omitted fields, intentional reset and manual order',()=>{
    const pair=(assignmentBlock,assignmentPosition)=>({assignmentBlock,assignmentPosition});
    assert.deepEqual(studioAssignment({}),{});
    assert.deepEqual(studioAssignment(pair(null,null)),{});
    for(const valid of [pair(0,0),pair(1,5000),pair(5000,1)])
        assert.deepEqual(studioAssignment(valid),valid);
    for(const invalid of [pair(1,null),pair(0,2),pair(undefined,0),pair(1,0),pair(-1,1),pair(3,1.2),pair('2',2),pair(2,5001)])
        assert.throws(()=>studioAssignment(invalid,'Seat 4'),/Seat 4 needs an assignment/);
});
test('only changes in effective manual order invalidate the V2 cache and physical slots retain overrides',()=>{
    const room=sample(),seat=room.seats[0];
    room.layoutObjects=[];
    room.seats=[{...seat,sectionId:4,rowIndex:1,rowLabel:'A',seatNumber:77,
        layoutY:110,layoutWidth:18,layoutHeight:18,rotationDegrees:0}];
    const auto=studioSignature(room);
    for(const value of [0,null]){
        room.seats[0].assignmentBlock=value;
        room.seats[0].assignmentPosition=value;
        assert.equal(studioSignature(room),auto);
    }
    Object.assign(room.seats[0],{assignmentBlock:2,assignmentPosition:3});
    const manual=studioSignature(room);
    assert.notEqual(manual,auto);
    const source=studioFromHall(room).model.objects.find(o=>o.kind==='section').loose[0].source;
    assert.equal(source.id,13);
    assert.equal(source.assignmentBlock,2);
    assert.equal(source.assignmentPosition,3);
    room.seats[0].assignmentPosition=1;
    assert.notEqual(studioSignature(room),manual);
    room.seats[0].assignmentPosition=3;
    room.seats[0].assignmentBlock=4;
    assert.notEqual(studioSignature(room),manual);
});
test('a reordered API response matches, a moved seat or stage does not',()=>{
    const a=sample(),b=sample();
    b.seats.reverse();
    assert.equal(studioSignature(a),studioSignature(b));
    b.seats[0].layoutX++;
    assert.notEqual(studioSignature(a),studioSignature(b));
    b.seats[0].layoutX--;
    b.stagePoints[0].y++;
    assert.notEqual(studioSignature(a),studioSignature(b));
});
test('renaming and reversing labels keep physical IDs, new chairs get none',()=>{
    const old=sample(),index=studioIndex(old,slots);
    const draft={sections:[{name:'Premium'}],seats:[{label:'B:1-2'},{label:'B:1-1'},{label:'B:1-3'}],
        layoutObjects:[{label:'East'},{label:'West'}]};
    old.seats.reverse();
    linkStudioIds(index,old,draft,{...slots,seats:[...slots.seats,'s1:table:1:3']});
    assert.equal(draft.sourceHallId,7);
    assert.deepEqual(draft.seats.map(s=>s.id),[13,14,undefined]);
    assert.deepEqual(draft.layoutObjects.map(t=>t.id),[15,16]);
    assert.deepEqual(draft.sections[0],{name:'Premium',id:4,currency:'JOD',serviceFeePerTicket:2});
});
test('reject ambiguous physical slots',()=>{
    assert.throws(()=>studioIndex(sample(),{...slots,seats:['same','same']}),/Duplicate/);
});

test('the cache follows assigned IDs for identical GA names, even without geometry',()=>{
    const old=sample();
    old.sections=['a','b'].map((clientKey,i)=>({name:'Floor',bookingMode:'GENERAL_ADMISSION',
        clientKey,capacity:40,serviceFeePerTicket:4+i}));
    const keys={...slots,sections:['s8','s9']};
    const index=studioIndex(old,keys);
    const saved=structuredClone(old);
    saved.sections.forEach((s,i)=>{s.id=i+51;s.clientKey='section:'+s.id;});
    saved.sections.reverse();
    assert.equal(studioSignature(old,true),studioSignature(saved,true));
    assert.notEqual(studioSignature(old),studioSignature(saved));
    assert.throws(()=>studioRekey(index,saved),/Reopen/);
    studioRekey(index,saved,new Map([['a',51],['b',52]]));
    const draft={sections:[{name:'Floor'},{name:'General'}],seats:[],layoutObjects:[]};
    linkStudioIds(JSON.parse(JSON.stringify(index)),saved,draft,keys);
    assert.deepEqual(draft.sections.map(s=>[s.id,s.serviceFeePerTicket]),[[51,4],[52,5]]);
    assert.throws(()=>linkStudioIds({...index,sections:{s8:'Floor',s9:'Floor'}},saved,draft,keys),/Ambiguous/);
});

test('a unique outline can rekey reordered drafts if the server omits client keys',()=>{
    const old=sample();
    old.sections=[0,50].map(x=>({name:'VIP',clientKey:'new'+x,points:[[x,0],[x+20,0],[x,20]]}));
    const index=studioIndex(old,{...slots,sections:['s3','s4']});
    const saved={sections:old.sections.map((s,i)=>({id:9+i,name:s.name,points:s.points.map(([x,y])=>({x,y}))})).reverse()};
    studioRekey(index,saved);
    assert.deepEqual([index.sections.s3.id,index.sections.s4.id],[9,10]);
});
