const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {studioFromHall,linkStudioIds}=require('../../main/resources/static/js/studio-link.js');

function editor(hall){
    const imported=studioFromHall(hall);
    const elements={};
    const get=id=>elements[id]??={style:{},clientWidth:900,clientHeight:800,
        remove(){},setAttribute(){},after(button){elements.apply=button;},addEventListener(){},value:''};
    const document={getElementById:get,createElement:get,querySelector:get,querySelectorAll:()=>[],addEventListener(){}};
    let draft;
    const bridge={model:imported.model,title:'Existing hall',apply(layout,model,slots){
        linkStudioIds(imported.index,hall,layout,slots);
        draft=JSON.parse(JSON.stringify(layout));
        return true;
    }};
    const confirm=()=>true;
    const context=vm.createContext({document,confirm,window:{opener:{connectVenueV2:()=>bridge},close(){},confirm},
        URLSearchParams,location:{search:'?mode=admin'},setTimeout(){},clearTimeout(){},structuredClone,
        ResizeObserver:class{observe(){}}});
    for(const f of ['js/section-identity','js/table-generator','js/venue-designer','js/stadium-builder','js/seat-editor','venue-studio']){
        const code=fs.readFileSync(path.join(__dirname,'../../main/resources/static',f+'.js'),'utf8');
        vm.runInContext(code.replace('new ResizeObserver(draw)',`
            window.actions={beginEdit,moveEdit,refresh,choose,create,back,
                undo:()=>back(undo,redo),redo:()=>back(redo,undo),
                select:()=>{selected=objects[0].id;choose('select');},
                generate:()=>{objects=[{...create('section',100,100,400,400,'Zone'),rows:2,count:3,angle:90}];},
                current,layout:()=>scene[0]};
            new ResizeObserver(draw)`),context);
    }
    const a=context.window.actions;
    a.select();
    const button=(chairMode,id)=>elements.inspector.onclick({target:{closest:()=>({id,dataset:{chairMode}})}});
    function tap(index,x=0,y=0,mode){
        const target={dataset:{object:String(a.current().id),chair:index},closest(){return this;}};
        a.beginEdit({target,button:0,clientX:0,clientY:0},mode==='add'?{x,y}:{x:0,y:0});
        if(mode!=='add'&&(x||y))a.moveEdit({clientX:x,clientY:y}, {x,y});
        elements.map.onpointerup();
    }
    function drag(mode,index,x,y){
        button(mode);
        tap(index,x,y,mode);
    }
    function numbers(fields={}){
        const defaults={seatFirst:1,seatOrder:'left',seatScope:'row',seatTemplate:'{row}-{n}',
            seatDigits:1,seatStep:1,rowOrder:'front'};
        for(const [id,value] of Object.entries({...defaults,...fields}))get(id).value=String(value);
        button(null,'applySeatNumbers');
    }
    function save(){
        draft=null;
        elements.apply.onclick();
        assert.ok(draft,elements.notice?.textContent);
        return draft;
    }
    return {a,drag,tap,save,button,numbers,panel:()=>elements.inspector.innerHTML,
        remove:(after='keep')=>{get('afterDelete').value=after;button(null,'deleteChairs');},
        reshape:(shape,pitch,bend,angle=0)=>{
            get('rowShape').value=shape;get('rowPitch').value=pitch;
            get('rowBend').value=bend;get('rowAngle').value=angle;
            button(null,'applyRow');
        },add:(x,y,row='')=>{get('extraRow').value=row;drag('add',null,x,y);},
        label:(s,n)=>{
            get('chairNumber').value=String(n??elements.inspector.innerHTML.match(/id="chairNumber"[^>]*value="(\d+)"/)?.[1]??'');
            get('chairLabel').value=s;
            button(null,'applyChair');
        }};
}
test('move, reshape and remove one column without changing the other seats',()=>{
    const e=editor(fixture());
    e.drag('column',0,12,0);
    assert.deepEqual(e.save().seats.map(s=>s.layoutX),[152,190,252]);
    e.reshape('straight',44,0,90);
    assert.deepEqual(e.save().seats.map(s=>s.layoutX),[202,190,202]);
    e.remove();
    assert.deepEqual(e.save().seats.map(s=>s.id),[11]);
});
test('pick the start chair and export section-row-number labels without changing IDs',()=>{
    const e=editor(fixture());
    e.drag('numbers',1);
    e.numbers({seatScope:'continuous',seatAxis:'columns',seatTemplate:'{section}-{row}-{n}'});
    const out=e.save();
    assert.deepEqual(out.seats.map(s=>[s.id,s.label]),[[10,'VIP-A-2'],[11,'VIP-A-1'],[12,'VIP-B-3']]);
    assert.deepEqual(editor(out).save().seats,out.seats);
});
function fixture(){
    const hall={sourceHallId:1,layoutWidth:800,layoutHeight:800,stagePoints:[],layoutObjects:[],
        sections:[{name:'VIP',id:7,clientKey:'section:7',bookingMode:'SEATED',points:[
            {x:100,y:100},{x:600,y:100},{x:600,y:600},{x:100,y:600}]}],
        seats:[0,1,2].map(i=>({id:10+i,sectionKey:'section:7',sectionName:'VIP',
            label:i===2?'B-1':'A-'+(i+1),rowLabel:i===2?'B':'A',rowIndex:i===2?2:1,seatNumber:i===2?1:i+1,
            layoutX:140+50*i,layoutY:i===2?280:180,layoutWidth:20,layoutHeight:20,rotationDegrees:0}))};
    return hall;
}

test('drag one imported chair then its row, edit unique label, undo and redo',()=>{
    const e=editor(fixture());
    e.drag('seat',0,12,24);
    e.label('A-2');
    assert.equal(e.save().seats[0].label,'A-1');
    e.label('Custom');
    e.drag('row',1,0,33);
    let out=e.save();
    assert.deepEqual(out.seats.map(s=>[s.id,s.layoutX,s.layoutY,s.label,s.rowIndex,s.seatNumber]),
        [[10,152,237,'Custom',1,1],[11,190,213,'A-2',1,2],[12,240,280,'B-1',2,1]]);
    e.a.undo(); assert.equal(e.save().seats[0].layoutY,204);
    e.a.redo(); assert.equal(e.save().seats[0].layoutY,237);
    assert.deepEqual(editor(out).save().seats,out.seats);
});

test('reject collisions, outside drops and new chairs outside a section',()=>{
    const e=editor(fixture());
    e.drag('seat',0,50,0);
    e.drag('row',0,-100,0);
    e.add(145,185);
    e.add(599,450);
    assert.deepEqual(e.save().seats.map(s=>s.layoutX),[140,190,240]);
    e.add(320,190,'A');
    e.label('New-A');
    const added=e.save().seats.at(-1);
    assert.equal(added.id,undefined);
    assert.equal(added.label,'New-A');
    assert.equal(added.rowIndex,1);
    assert.equal(added.seatNumber,3);
    assert.equal(added.layoutX,310);
});

test('generated rotated section keeps neighbouring chairs still and places a single seat at cursor',()=>{
    const e=editor(fixture());
    e.a.generate();e.a.select();
    const before=e.save();
    e.drag('seat',0,0,20);
    const after=e.save();
    assert.equal(after.seats[0].layoutY,before.seats[0].layoutY+20);
    assert.deepEqual(after.seats.slice(1),before.seats.slice(1));
    e.add(300,300);
    const final=e.save();
    assert.equal(final.seats.length,7);
    assert.ok(Math.abs(final.seats.at(-1).layoutX+10.5-300)<=1);
});

test('moving one table chair retains its original table association and ID',()=>{
    const hall=fixture();
    hall.layoutObjects=[{id:15,objectType:'TABLE',shape:'RECTANGLE',label:'A',layoutX:125,layoutY:215,
        layoutWidth:100,layoutDepth:50,rotationDegrees:0,objectHeight:35,layoutZ:0}];
    const e=editor(hall);
    const index=e.a.layout().chairs.findIndex(s=>s.label==='A-1');
    e.drag('seat',index,0,45);
    assert.equal(e.save().seats.find(s=>s.id===10).layoutY,180);
    e.drag('seat',index,0,-15);
    const chair=e.save().seats.find(s=>s.id===10);
    assert.equal(chair.layoutY,165);
    assert.equal(chair.rowLabel,'A');
    assert.equal(chair.seatNumber,1);
    assert.equal(e.save().layoutObjects[0].layoutY,215);
});

test('row arc in both directions includes added chairs and preserves IDs, labels and other rows',()=>{
    const hall=fixture();
    hall.seats.reverse();
    const e=editor(hall);
    e.add(250,190,'A');
    e.label('Custom-3');
    const before=e.save().seats;
    e.drag('row',1,0,0);
    assert.match(e.panel(),/Row layout/);
    e.reshape('arc',50,90);
    const after=e.save().seats;
    assert.deepEqual(after.find(s=>s.id===12),before.find(s=>s.id===12));
    const row=after.filter(s=>s.rowLabel==='A').sort((a,b)=>a.seatNumber-b.seatNumber);
    assert.deepEqual(row.map(s=>[s.id,s.label,s.seatNumber]),[[10,'A-1',1],[11,'A-2',2],[undefined,'Custom-3',3]]);
    assert.ok(row[0].layoutX<row[1].layoutX&&row[1].layoutX<row[2].layoutX);
    assert.ok(row[1].layoutY>row[0].layoutY);
    assert.ok(Math.abs(row.reduce((a,b)=>a+b.layoutY,0)/3-180)<1);
    e.reshape('arc',50,-90);
    const reversed=e.save().seats;
    assert.ok(reversed.find(s=>s.id===11).layoutY<reversed.find(s=>s.id===10).layoutY);
    e.a.undo();assert.deepEqual(e.save().seats,after);
    e.a.redo();assert.deepEqual(e.save().seats,reversed);
    e.drag('row',1,10,12);
    assert.equal(e.save().seats.find(s=>s.id===11).layoutY,reversed.find(s=>s.id===11).layoutY+12);
});

test('straightening one generated row rotates relative to section and rejects bad spacing atomically',()=>{
    const e=editor(fixture());
    e.a.generate();e.a.select();
    e.drag('row',0,0,0);
    const before=e.save().seats;
    e.reshape('straight',42,0,90);
    const after=e.save().seats;
    assert.deepEqual(after.slice(3),before.slice(3));
    assert.equal(after[0].layoutY,after[2].layoutY);
    assert.equal(after[0].layoutX-after[2].layoutX,84);
    e.reshape('straight',5,0,90);
    assert.deepEqual(e.save().seats,after);
    e.reshape('straight',600,0,90);
    assert.deepEqual(e.save().seats,after);
});

test('a table ring offers table editing instead of row layout',()=>{
    const hall=fixture();
    hall.layoutObjects=[{id:15,objectType:'TABLE',shape:'RECTANGLE',label:'A',layoutX:125,layoutY:215,
        layoutWidth:100,layoutDepth:50,rotationDegrees:0,objectHeight:35,layoutZ:0}];
    const e=editor(hall);
    e.drag('row',e.a.layout().chairs.findIndex(s=>s.label==='A-1'),0,0);
    assert.match(e.panel(),/Edit table/);
    assert.doesNotMatch(e.panel(),/Apply row layout/);
    e.button(null,'rowTable');
    assert.match(e.panel(),/tableCount/);
});

test('section numbering follows the selected section ID and row direction, even with duplicate names',()=>{
    const hall=fixture();
    hall.sections.push({...hall.sections[0],id:8,clientKey:'section:8',points:[
        {x:620,y:100},{x:790,y:100},{x:790,y:600},{x:620,y:600}]});
    hall.seats.push({...hall.seats[0],id:13,sectionKey:'section:8',layoutX:680,label:'Other-A-1'});
    const e=editor(hall);
    const before=e.save().seats;
    e.button('numbers');
    e.numbers({seatFirst:7,seatOrder:'right',seatDigits:2,seatTemplate:'VIP-{row}-{n}'});
    const perRow=e.save().seats;
    assert.deepEqual(perRow.slice(0,3).map(s=>[s.id,s.seatNumber,s.label,s.rowIndex,s.layoutX]),
        [[10,8,'VIP-A-08',1,140],[11,7,'VIP-A-07',1,190],[12,7,'VIP-B-07',2,240]]);
    assert.deepEqual(perRow[3],before[3]);
    e.button('numbers');
    e.numbers({seatFirst:12,seatStep:-1,seatScope:'continuous',rowOrder:'back'});
    const out=e.save();
    assert.deepEqual(out.seats.slice(0,3).map(s=>[s.id,s.seatNumber,s.label]),
        [[10,11,'A-11'],[11,10,'A-10'],[12,12,'B-12']]);
    assert.deepEqual(out.seats[3],before[3]);
    assert.deepEqual(editor(out).save().seats,out.seats);
    e.a.undo();
    assert.deepEqual(e.save().seats,perRow);
});

test('renumber a row in reverse without swapping physical IDs or changing another row',()=>{
    const e=editor(fixture());
    const before=e.save().seats;
    e.drag('row',0,0,0);
    e.numbers({seatOrder:'right'});
    const out=e.save().seats;
    assert.deepEqual(out[0],{...before[0],label:'A-2',seatNumber:2});
    assert.deepEqual(out[1],{...before[1],label:'A-1',seatNumber:1});
    assert.deepEqual(out[2],before[2]);
    e.a.undo();
    assert.deepEqual(e.save().seats,before);
    e.a.redo();
    assert.deepEqual(e.save().seats,out);
});

test('single and batch numbering reject conflicts without changing any labels or numbers',()=>{
    const e=editor(fixture());
    const before=e.save().seats;
    e.drag('seat',0,0,0);
    e.label('Custom',2);
    assert.deepEqual(e.save().seats,before);
    e.label('b-1',9);
    assert.deepEqual(e.save().seats,before);
    e.label('VIP-A-09',9);
    const edited=e.save().seats;
    assert.deepEqual(edited,[{...before[0],label:'VIP-A-09',seatNumber:9},...before.slice(1)]);
    e.button('numbers');
    e.numbers({seatTemplate:'VIP-{n}'});
    assert.deepEqual(e.save().seats,edited);
});

test('multi-select toggles chairs, moves the selected group and limits edits to those chairs',()=>{
    const e=editor(fixture());
    const before=e.save().seats;
    e.button('multi');
    e.tap(0);e.tap(1);e.tap(2);e.tap(2);
    e.tap(0,12,15);
    const moved=e.save().seats;
    assert.deepEqual(moved,before.map((s,i)=>i===2?s:{...s,layoutX:s.layoutX+12,layoutY:s.layoutY+15}));
    e.numbers({seatFirst:5,seatDigits:2});
    const numbered=e.save().seats;
    assert.deepEqual(numbered,[{...moved[0],label:'A-05',seatNumber:5},
        {...moved[1],label:'A-06',seatNumber:6},before[2]]);
    e.button('multi');
    e.tap(1);e.tap(0);
    e.remove();
    assert.deepEqual(e.save().seats,[before[2]]);
    e.a.undo();
    assert.deepEqual(e.save().seats,numbered);
});

test('deleting one chair preserves gaps or closes them in that row only, preserving padding and IDs',()=>{
    const hall=fixture();
    hall.seats[0].label='A-01';hall.seats[1].label='A-02';
    const e=editor(hall);
    const before=e.save().seats;
    e.drag('seat',0,0,0);
    e.remove();
    assert.deepEqual(e.save().seats,before.slice(1));
    e.a.undo();
    e.drag('seat',0,0,0);
    e.remove('close');
    const out=e.save();
    assert.deepEqual(out.seats,[{...before[1],seatNumber:1,label:'A-01'},before[2]]);
    assert.deepEqual(editor(out).save().seats,out.seats);
    e.a.undo();
    assert.deepEqual(e.save().seats,before);
});

test('space a selected row between fixed endpoints without moving another row',()=>{
    const e=editor(fixture());
    e.add(320,190,'A');
    const before=e.save().seats;
    e.drag('row',0,0,0);
    e.button(null,'distributeSeats');
    assert.deepEqual(e.save().seats,before.map(s=>s.id===11?{...s,layoutX:225}:s));
    e.a.undo();
    assert.deepEqual(e.save().seats,before);
});

test('generated slots survive renumbering, deletion and re-adding a chair with the same number',()=>{
    const e=editor(fixture());
    e.a.generate();e.a.select();
    e.button('numbers');
    e.numbers({seatFirst:7,seatOrder:'right',seatDigits:2});
    const seats=e.save().seats;
    assert.deepEqual(seats.map(s=>s.seatNumber),[9,8,7,9,8,7]);
    e.drag('seat',0,0,0);
    e.remove();
    assert.deepEqual(e.save().seats,seats.slice(1));
    e.add(seats[0].layoutX+10,seats[0].layoutY+10,seats[0].rowLabel);
    const out=e.save().seats;
    assert.equal(out.at(-1).label,seats[0].label);
    assert.equal(out.at(-1).seatNumber,9);
    assert.deepEqual(out.slice(0,-1),seats.slice(1));
});
