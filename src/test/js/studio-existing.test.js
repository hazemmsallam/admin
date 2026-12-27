const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {studioFromHall,studioSignature,linkStudioIds}=require('../../main/resources/static/js/studio-link.js');

function applyInStudio(hall,edit=()=>{},interact=()=>{}){
    const {model,index}=studioFromHall(hall);
    edit(model.objects);
    const elements={};
    const get=id=>elements[id]??={style:{},clientWidth:900,clientHeight:800,
        setAttribute(){},after(button){elements.apply=button;},addEventListener(){},remove(){}};
    const document={getElementById:get,createElement:get,querySelector:get,querySelectorAll:()=>[],addEventListener(){}};
    let draft;
    const bridge={model,venueStyle:hall.venueStyle,title:'Existing hall',apply(layout,model,slots){
        linkStudioIds(index,hall,layout,slots);
        draft=JSON.parse(JSON.stringify(layout));
        return true;
    }};
    const context=vm.createContext({document,window:{opener:{connectVenueV2:()=>bridge},close(){}},
        DOMPoint:class{matrixTransform(){return {x:100,y:100};}},
        URLSearchParams,location:{search:'?mode=admin'},setTimeout(){},clearTimeout(){},structuredClone,
        ResizeObserver:class{observe(){}}});
    for(const f of ['js/section-identity','js/table-generator','js/venue-designer','js/stadium-builder','venue-studio']){
        vm.runInContext(fs.readFileSync(path.join(__dirname,'../../main/resources/static',f+'.js'),'utf8'),context);
    }
    interact(elements,model);
    elements.apply.onclick();
    assert.ok(draft,elements.notice?.textContent);
    return draft;
}

function fixture(){
    const hall={sourceHallId:3,venueStyle:'ROSE-SILVER',layoutWidth:1200,layoutHeight:900,
        stagePoints:[{x:350,y:20},{x:870,y:20},{x:660,y:110}],sections:[],seats:[],layoutObjects:[]};
    for(const [i,prefix] of ['B','V'].entries()){
        const x=50+i*520,name='Class '+prefix,clientKey='section:'+i;
        hall.sections.push({id:10+i,name,clientKey,bookingMode:'SEATED',color:'#404040',shapeKind:'POLYGON',
            currency:'JOD',serviceFeePerTicket:2,points:[{x,y:150},{x:x+490,y:150},{x:x+490,y:600},{x,y:600}]});
        hall.layoutObjects.push({id:20+i,objectType:'TABLE',shape:'RECTANGLE',label:'9',layoutX:x+35,layoutY:220,
            layoutWidth:175,layoutDepth:62,rotationDegrees:25,objectHeight:35,layoutZ:4});
        hall.seats.push({id:30+i,label:prefix+'9-12',rowLabel:prefix+'9',rowIndex:15+i,seatNumber:12,sectionKey:clientKey,
            sectionName:name,layoutWidth:21,layoutHeight:18,layoutX:x+40,layoutY:180,rotationDegrees:-30});
    }
    hall.layoutObjects.push({id:88,objectType:'GATE_LINE',shape:'RECTANGLE',label:null,layoutX:210,layoutY:700,
        layoutWidth:110,layoutDepth:20,rotationDegrees:90,objectHeight:6,layoutZ:2});
    return hall;
}
test('admin opens the actual hall without a cached model and preserves geometry, IDs and fees',()=>{
    const hall=fixture(),out=applyInStudio(hall);
    assert.equal(studioSignature(out),studioSignature(hall));
    assert.equal(out.venueStyle,hall.venueStyle);
    assert.equal(out.sections[0].serviceFeePerTicket,2);
    for(const list of ['sections','layoutObjects','seats'])assert.deepEqual(out[list].map(i=>i.id).sort(),hall[list].map(i=>i.id).sort());
});
test('moving table 9 only moves the chairs from its own section',()=>{
    const hall=fixture();
    const out=applyInStudio(hall,objects=>{objects.find(o=>o.name==='Class B').manual[0].x+=40;});
    assert.equal(out.seats.find(s=>s.id===30).layoutX,hall.seats[0].layoutX+40);
    assert.equal(out.seats.find(s=>s.id===31).layoutX,hall.seats[1].layoutX);
    assert.equal(out.layoutObjects.find(t=>t.id===20).layoutX,hall.layoutObjects[0].layoutX+40);
});

function configureFirst(hall,changes,edit){
    return applyInStudio(hall,edit,({map,inspector},model)=>{
        const o=model.objects.find(o=>o.name==='Class B');
        map.setPointerCapture=()=>{};
        map.getScreenCTM=()=>({inverse:()=>({})});
        map.onpointerdown({target:{closest:()=>({dataset:{object:o.id,table:o.manual?.[0].num??1}})}});
        for(const [id,value] of changes){
            assert.match(inspector.innerHTML,new RegExp('id="'+id+'"'));
            if(value==null)inspector.onclick({target:{closest:()=>({id,dataset:{}})}});
            else inspector.onchange({target:{id,value,dataset:{},checkValidity:()=>true}});
        }
    });
}

test('enabling a whole table preserves existing chair identity, keeps the other section legacy and survives reopening',()=>{
    const hall=fixture(),out=configureFirst(hall,[['enableSale'],['sellingMode','WHOLE_TABLE'],['ticketMode','PER_TABLE']]);
    const table=out.layoutObjects.find(t=>t.id===20);
    assert.match(table.tableKey,/^[A-Za-z0-9_-]{1,64}$/);
    assert.equal(table.sectionKey,out.sections.find(s=>s.id===10).clientKey);
    assert.equal(table.sellingMode,'WHOLE_TABLE');
    assert.equal(table.ticketMode,'PER_TABLE');
    assert.equal(table.guestCapacity,1);
    assert.equal(out.seats.find(s=>s.id===30).tableKey,table.tableKey);
    assert.ok(!out.seats.find(s=>s.id===31).tableKey);
    assert.ok(!out.layoutObjects.find(t=>t.id===21).tableKey);
    const saved=structuredClone(out);
    saved.seats[0].label='New name';
    saved.seats[0].rowLabel='Unrelated';
    const reopened=configureFirst(saved,[['sellingMode','INDIVIDUAL_SEATS']]);
    const edited=reopened.layoutObjects.find(t=>t.id===20);
    assert.equal(edited.tableKey,table.tableKey);
    assert.equal(edited.ticketMode,'PER_SEAT');
    assert.equal(edited.sellingMode,'INDIVIDUAL_SEATS');
    assert.equal(reopened.seats.find(s=>s.id===30).tableKey,table.tableKey);
});

test('a chairless table can be the only inventory in the hall and links no seats',()=>{
    const hall=fixture();
    hall.layoutObjects.splice(1,1); hall.seats.pop(); hall.sections.pop();
    const out=configureFirst(hall,[['enableSale'],['hasChairs','no'],['guestCapacity','8']]);
    const t=out.layoutObjects.find(t=>t.id===20);
    assert.equal(t.sellingMode,'WHOLE_TABLE');
    assert.equal(t.ticketMode,'PER_TABLE');
    assert.equal(t.guestCapacity,8);
    assert.equal(out.seats.length,0);
    assert.equal(studioSignature(applyInStudio(out)),studioSignature(out));
});

test('generated tables in the same section can mix whole-table and seat sales',()=>{
    const out=configureFirst(fixture(),[['sellingMode','WHOLE_TABLE']],objects=>{
        const o=objects.find(o=>o.name==='Class B');
        delete o.manual;
        Object.assign(o,{imported:false,rows:1,cols:2,chairs:4,tableSeed:'tbl-abcd'});
    });
    const tables=out.layoutObjects.filter(t=>t.tableKey);
    assert.deepEqual(tables.map(t=>t.sellingMode),['WHOLE_TABLE','INDIVIDUAL_SEATS']);
    assert.deepEqual(tables.map(t=>t.ticketMode),['PER_SEAT','PER_SEAT']);
    assert.equal(new Set(tables.map(t=>t.tableKey)).size,2);
    for(const t of tables)assert.equal(out.seats.filter(s=>s.tableKey===t.tableKey).length,4);
    assert.equal(studioSignature(applyInStudio(out)),studioSignature(out));
});

test('no stage or section is invented for a flat seat map',()=>{
    const hall=fixture();
    hall.stagePoints=[];hall.sections=[];hall.layoutObjects=[];
    hall.seats.forEach(s=>{s.sectionName=null;s.sectionKey='';});
    assert.equal(studioSignature(applyInStudio(hall)),studioSignature(hall));
});

test('same-name sections and repeated table numbers keep their own seats, IDs and pricing',()=>{
    const hall=fixture();
    hall.sections.forEach((s,i)=>{s.name='VIP';s.serviceFeePerTicket=3+i;});
    hall.seats.forEach(s=>s.sectionName='VIP');
    hall.sections.reverse();
    const out=applyInStudio(hall,objects=>{
        objects.find(o=>o.source?.id===10).manual[0].x+=30;
    });
    assert.deepEqual(out.sections.map(s=>[s.name,s.id,s.serviceFeePerTicket]),[['VIP',11,4],['VIP',10,3]]);
    assert.equal(out.seats.find(s=>s.id===30).layoutX,hall.seats[0].layoutX+30);
    assert.equal(out.seats.find(s=>s.id===31).layoutX,hall.seats[1].layoutX);
    for(const seat of out.seats){
        assert.equal(out.sections.find(s=>s.clientKey===seat.sectionKey).id,seat.id-20);
    }
    assert.equal(studioSignature(applyInStudio(out)),studioSignature(out));
    const stale=structuredClone(out);
    stale.seats[0].sectionKey=stale.seats[1].sectionKey;
    assert.notEqual(studioSignature(stale),studioSignature(out));
});

test('legacy names are only used when the owner is unambiguous',()=>{
    const hall=fixture();
    for(const s of hall.seats)delete s.sectionKey;
    const groups=()=>studioFromHall(hall).model.objects.filter(o=>o.kind==='section');
    assert.equal(groups()[0].manual[0].count,1);
    hall.sections[1].name=hall.sections[0].name;
    hall.seats[1].sectionName=hall.sections[0].name;
    assert.equal(groups().find(o=>o.unassigned).loose.length,2);
    for(const [i,s] of hall.seats.entries())s.sectionId=hall.sections[i].id;
    assert.deepEqual(groups().map(o=>o.manual[0].members[0].source.id),[30,31]);
});
