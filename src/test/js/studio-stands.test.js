const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {studioFromHall,linkStudioIds,studioSignature}=require('../../main/resources/static/js/studio-link.js');
const {clearsSeatedSurfaces,confirmSurfaceRemovals}=require('../../main/resources/static/js/seat-layout.js');

function editor(hall={layoutWidth:800,layoutHeight:600,seats:[],sections:[],layoutObjects:[]}){
    // The browser supplies radialBand alongside the import and export helpers.
    const read=f=>fs.readFileSync(path.join(__dirname,'../../main/resources/static',f+'.js'),'utf8');
    const imported=hall.stands?.some(s=>s.type==='CURVED_TIERED')?
        vm.runInNewContext(read('js/seating-tiers')+'\n'+read('js/studio-link')+'\nstudioFromHall(hall)',{hall,structuredClone}):
        studioFromHall(hall);
    const elements={};
    const get=id=>elements[id]??={style:{},clientWidth:1100,clientHeight:860,
        remove(){},setAttribute(){},querySelectorAll:()=>[],after(button){elements.apply=button;},addEventListener(){}};
    const finish=get('finishStyle3');
    let changeFinish;
    finish.addEventListener=(event,handler)=>{if(event==='change')changeFinish=handler;};
    let picker;
    const document={getElementById:get,createElement:id=>id==='dialog'?{
        style:{},buttons:[],append(b){if(b.onclick)this.buttons.push(b);},showModal(){},close(){},remove(){}
    }:id==='button'?{style:{}}:get(id),documentElement:{lang:'en'},body:{append:d=>picker=d},
        querySelector:get,querySelectorAll:()=>[],addEventListener(event,fn){if(event==='keydown')this.keydown=fn;}};
    let draft,dialog,preview;
    const bridge={model:imported.model,hallType:hall.hallType,architectureTemplate:hall.architectureTemplate,venueStyle:hall.venueStyle,title:'Stand test',
        previewAssignment(request){preview=JSON.parse(JSON.stringify(request));return {places:[],selected:[]};},
        apply(layout,model,slots){
        linkStudioIds(imported.index,hall,layout,slots);
        draft=JSON.parse(JSON.stringify(layout));
        return true;
    }};
    const context=vm.createContext({document,window:{opener:{connectVenueV2:()=>bridge},close(){},confirm:()=>true},
        URLSearchParams,location:{search:'?mode=admin'},setTimeout(){},clearTimeout(){},structuredClone,
        openAmphitheatreDialog:options=>{dialog=options;},openAuditoriumDialog:options=>{dialog=options;},ResizeObserver:class{observe(){}}});
    for(const f of ['js/section-identity','js/table-generator','js/venue-designer','js/stadium-builder','js/studio-link','js/amphitheatre','js/auditorium-builder','js/seating-tiers','js/seat-editor','js/assignment-preview','js/studio-boundaries','venue-studio']){
        const code=read(f);
        vm.runInContext(code.replace('new ResizeObserver(draw)',`
            window.actions={choose,beginEdit,moveEdit,current,group:()=>scene.find(g=>g.o===current()),
                select:(i=0)=>{selected=objects.filter(o=>o.kind==='section')[i].id;choose('select');},
                rotate:n=>change(()=>current().angle=n),undo:()=>back(undo,redo),redo:()=>back(redo,undo)};
            new ResizeObserver(draw)`),context);
    }
    const a=context.window.actions;
    return {...a,
        key(key,input=false){document.keydown({key,preventDefault(){},target:{matches:()=>input}});},
        slider(...values){
            const target={id:'turnSlider',type:'range'};
            for(const value of values){target.value=String(value);elements.inspector.oninput({target});}
            elements.inspector.onchange({target});
        },
        angle(value){elements.inspector.onchange({target:{id:'turnAngle',valueAsNumber:value}});},
        shape(type){
        elements.tools.onclick({target:{closest:()=>({dataset:{tool:'stand'}})}});
        this.button({geometry:type});
    },content(kind,values={}){
        this.button({},'addContent');
        this.set('contentKind',kind);
        for(const [key,value] of Object.entries({Name:'East',Kind:kind,Rows:3,Count:6,Capacity:85,Tables:1,Chairs:6,Guests:5,...values}))
            get('content'+key).value=String(value);
        this.button({},'createContent');
    },button(dataset,id){return elements.inspector.onclick({target:{closest:()=>({dataset,id})}});},
        zone(key=''){this.button({chairMode:'pricing'});this.set('zoneTarget',key);},
        fee(n){Object.assign(get('splitFee'),{value:String(n),valueAsNumber:n,checkValidity:()=>true});},
        set(id,value){elements.inspector.onchange({target:{id,dataset:{},value,checkValidity:()=>true}});},
        area(i,key,value){elements.inspector.onchange({target:{dataset:{gaIndex:i,gaField:key},value:String(value),checkValidity:()=>true}});},
        drag(dataset,from,to){
            const target={dataset,closest:s=>s==='[data-object]'?{dataset:{object:a.current()?.id}}:null};
            a.beginEdit({target,button:0},from);
            a.moveEdit({altKey:true},to);
            elements.map.onpointerup();
        },
        grid(cols,rows=1,gap=12,name='Area'){
            this.button({},'sectionGrid');
            for(const [key,value] of Object.entries({areaName:name,areaRows:rows,areaCols:cols,areaGap:gap}))
                get(key).value=String(value);
            this.button({},'areaApply');
        },
        areaDraw(shape,name,from,to){
            this.button({},'sectionStart');
            this.button({areaShape:shape});
            get('areaName').value=name;
            this.drag({},from,to);
        },
        notice:()=>elements.notice?.textContent,
        endPointer:()=>elements.map.onpointerup(),
        confirmation(fn){context.window.confirm=fn;},
        sketch(points){
            this.button({},'drawZone');
            for(const p of points)a.beginEdit({button:0},p);
            this.button({},'finishZone');
        },
        map:()=>elements.map.innerHTML,
        seats(axis,...indices){
            this.button({zoneAxis:axis});
            for(const chair of indices)a.beginEdit({button:0,target:{closest:()=>({dataset:{object:a.current().id,chair}})}},{});
        },
        assign(name,color='#123456',id='assignZone'){
            get('zoneName').value=name;get('zoneColor').value=color;
            this.button({},id);
        },
        preview:()=>preview,
        finish(value){if(value){finish.value=value;changeFinish();}return finish.value;},
        amphitheatre(){a.choose('amphitheatre');return dialog;},
        auditorium(){a.choose('auditorium');return dialog;},
        field(key,n){elements.inspector.onchange({target:{dataset:{standField:key},value:String(n),checkValidity:()=>true}});},
        terrace(key,n){elements.inspector.onchange({target:{dataset:{terrace:key},valueAsNumber:n,checkValidity:()=>true}});},
        level(index,n){elements.inspector.onchange({target:{dataset:{level:String(index)},value:String(n),checkValidity:()=>true}});},
        resize(rows,count){
            get('[data-stand-field="rows"]').value=rows;get('[data-stand-field="count"]').value=count;
            this.button({},'resizeStand');
        },
        place(){a.beginEdit({target:{closest:()=>null},button:0},{x:100,y:100});elements.map.onpointerup();},
        save(){draft=null;elements.apply.onclick();assert.ok(draft,elements.notice?.textContent);return draft;},
        text:()=>elements.inspector.innerHTML};
}
for(const type of ['FLAT','TIERED','CURVED_TIERED']){
    for(const kind of ['GENERAL_ADMISSION','SEATED',...(type==='FLAT'?['TABLES','BARE']:[])]){
        test(type+' remains empty until the admin adds '+kind,()=>{
            const first=editor();
            first.shape(type);
            assert.doesNotMatch(first.text(),/id="surfaceUse"|id="contentKind"/);
            first.place();
            const empty=first.save();
            assert.equal(empty.stands.length,1);
            assert.equal(empty.stands[0].type,type);
            assert.deepEqual([empty.sections.length,empty.seats.length,empty.layoutObjects.length],[0,0,0]);
            const e=editor(empty);e.select();
            assert.match(e.text(),/addContent/);
            e.content(kind);
            const draft=e.save();
            assert.equal(draft.sections.length,1,e.notice());
            assert.equal(draft.sections[0].name,'East');
            assert.equal(draft.sections[0].surfaceKey,empty.stands[0].key);
            assert.equal(draft.stands.length,1);
            assert.deepEqual(draft.stands[0].points,empty.stands[0].points);
            const copy=editor(draft).save();
            assert.equal(copy.seats.length,kind==='SEATED'?(type==='FLAT'?18:30):kind==='TABLES'?6:0);
            if(kind==='GENERAL_ADMISSION')assert.equal(copy.sections[0].capacity,85);
            if(kind==='TABLES'||kind==='BARE'){
                assert.equal(copy.layoutObjects.length,1);
                assert.equal(copy.layoutObjects[0].guestCapacity,kind==='BARE'?5:6);
            }
        });
    }
}
test('split admission keeps one stand and separate sales IDs, prices and capacities through edits',()=>{
    const e=editor();
    e.choose('stand');e.set('surfaceUse','GENERAL_ADMISSION');e.set('surfaceCapacity','180');e.place();
    e.button({},'splitAdmission');
    assert.match(e.text(),/Split direction/);
    assert.match(e.map(),/data-divider="1"/);
    ['Left','Centre','Right'].forEach((name,i)=>{
        e.area(i,'name',name);e.area(i,'capacity',[50,80,50][i]);
    });
    e.area(1,'color','#008899');
    e.area(0,'cut',25);
    const draft=e.save(),stand=draft.stands[0];
    assert.equal(draft.stands.length,1);
    assert.equal(draft.seats.length,0);
    assert.ok(draft.sections.every(s=>s.surfaceKey===stand.key));
    assert.deepEqual(draft.sections.map(s=>s.capacity),[50,80,50]);
    assert.equal(draft.sections[1].color,'#008899');
    assert.equal(new Set(draft.sections.map(s=>s.clientKey)).size,3);
    const span=pts=>Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x));
    assert.equal(span(draft.sections[0].points),span(stand.points)*.25);
    draft.sections.forEach((s,i)=>{s.id=501+i;s.serviceFeePerTicket=1+i;});
    const reopened=editor(draft);reopened.select();
    assert.equal(reopened.current().admissionAxis,'x');
    reopened.area(1,'capacity',70);
    reopened.set('admissionAxis','y');reopened.area(1,'cut',75);
    assert.equal(reopened.current().source.capacity,170);
    reopened.area(0,'cut',90); // Crossed dividers cannot replace a valid plan.
    assert.ok(reopened.current().admissionCuts[0]<.75);
    reopened.rotate(20);
    const moved=reopened.save();
    assert.deepEqual(moved.sections.map(s=>[s.id,s.name,s.capacity,s.serviceFeePerTicket]),
        [[501,'Left',50,1],[502,'Centre',70,2],[503,'Right',50,3]]);
    assert.ok(moved.sections.every(s=>s.surfaceKey===stand.key));
    const rotated=editor(moved);rotated.select();
    rotated.area(0,'name','Left updated');
    const out=rotated.save();
    assert.equal(out.sections[0].id,501);
    assert.equal(out.sections[0].name,'Left updated');
    rotated.button({},'mergeAdmission');
    assert.deepEqual(rotated.save().sections.map(s=>[s.id,s.capacity]),[[501,170]]);
    rotated.undo();assert.equal(rotated.save().sections.length,3);
});
test('a copied GA surface has its own keys, scalable dividers and independent inventory',()=>{
    const e=editor();
    e.choose('stand');e.set('surfaceUse','GENERAL_ADMISSION');e.set('surfaceType','FLAT');e.set('surfaceCapacity','121');e.place();
    e.button({},'splitAdmission');e.set('admissionCount','2');
    const {x,y,w,h}=e.current();
    e.drag({divider:'0'},{x:x+w*.5,y:y+h*.5},{x:x+w*.2,y:y+h*.5});
    e.drag({handle:'2'},{x:x+w,y:y+h},{x:x+w+40,y:y+h+40});
    e.button({},'copy');
    e.drag({}, {x:0,y:0},{x:0,y:h+10});
    e.area(0,'capacity',99);
    const out=e.save();
    assert.equal(new Set(out.stands.map(s=>s.key)).size,2);
    assert.equal(new Set(out.sections.map(s=>s.clientKey)).size,4);
    assert.deepEqual(out.sections.map(s=>s.capacity),[61,60,99,60]);
    for(const s of [out.sections[0],out.sections[2]]){
        const xs=s.points.map(p=>p.x);
        assert.ok(Math.abs(Math.max(...xs)-Math.min(...xs)-(w+40)*.2)<1e-6);
    }
});
test('curved GA sectors survive an amphitheatre rebuild and can be split by depth',()=>{
    const {generate,defaults}=require('../../main/resources/static/js/amphitheatre.js');
    const e=editor(),c=defaults();
    e.amphitheatre().onApply(generate(c),c);
    e.select(0);e.button({},'splitAdmission');
    const split=e.save();
    assert.equal(split.stands.length,3);
    assert.equal(split.sections.length,5);
    split.sections.forEach((s,i)=>s.id=800+i);
    const reopened=editor(split);reopened.select();
    assert.equal(reopened.current().admissionAxis,'x');
    reopened.set('admissionAxis','y');
    const {initial,onApply}=reopened.amphitheatre();
    onApply(generate(initial),initial);
    const again=reopened.save();
    assert.deepEqual(again.sections.map(s=>[s.id,s.capacity]),split.sections.map(s=>[s.id,s.capacity]));
    const last=editor(again);last.select();
    assert.equal(last.current().admissionAxis,'y');
});
test('independent surface survives empty, admission and numbered seats with one physical identity',()=>{
    const e=editor();
    e.choose('stand');
    e.set('surfaceUse','EMPTY');
    e.field('rows',6);
    e.place();
    const empty=e.save(),key=empty.stands[0].key;
    assert.equal(empty.stands[0].steps,6);
    assert.equal(empty.stands[0].type,'TIERED');
    assert.equal(empty.seats.length,0);
    assert.equal(empty.sections.length,0);
    const reopened=editor(empty);reopened.select();
    assert.match(reopened.text(),/Empty surface/);
    reopened.set('surfaceUse','GENERAL_ADMISSION');
    reopened.set('surfaceCapacity','260');
    reopened.field('rows',5);
    reopened.field('rise',11);
    reopened.rotate(14);
    const admission=reopened.save();
    assert.equal(admission.stands[0].steps,5);
    assert.equal(admission.stands[0].tiering.angle,14);
    const mirrored=structuredClone(admission);
    mirrored.sections[0].tiering={...mirrored.stands[0].tiering,mode:'TERRACE',heights:{1:8,2:19,3:30,4:41,5:52}};
    assert.deepEqual(studioSignature(mirrored),studioSignature(admission));
    assert.equal(require('../../main/resources/static/js/studio-link.js').studioTiering(mirrored.sections[0].tiering,'Surface',true).angle,14);
    assert.equal(admission.stands[0].tiering.rise,11);
    assert.equal(admission.sections.length,1);
    assert.equal(admission.seats.length,0);
    assert.equal(admission.sections[0].surfaceKey,key);
    assert.equal(admission.sections[0].capacity,260);
    assert.deepEqual(admission.sections[0].points,admission.stands[0].points);
    reopened.rotate(0);
    Object.assign(admission,reopened.save());
    admission.sections[0].id=501;
    const third=editor(admission);third.select();
    third.set('surfaceCapacity','301');
    assert.equal(third.save().sections[0].capacity,301);
    third.set('surfaceUse','SEATED');
    third.field('count',6);
    const numbered=third.save();
    assert.equal(numbered.seats.length,30);
    assert.equal(numbered.sections[0].id,501);
    assert.equal(numbered.sections[0].surfaceKey,key);
    assert.equal(numbered.sections[0].bookingMode,'SEATED');
    assert.equal(numbered.sections[0].capacity,undefined);
    assert.ok(numbered.seats.every(s=>s.standKey===key));
    const final=editor(numbered);final.select();
    final.set('surfaceUse','EMPTY');
    assert.equal(final.save().sections.length,0);
    final.undo();
    assert.deepEqual(final.save().seats,numbered.seats);
});
test('flat surface sales can split by column and non-empty sales zones cannot be replaced silently',()=>{
    const e=editor();e.choose('stand');
    e.set('surfaceType','FLAT');e.field('count',4);e.field('rows',3);e.place();e.set('surfaceUse','SEATED');
    e.zone();e.seats('column',1);e.assign('VIP');
    e.set('surfaceUse','EMPTY');
    const out=e.save();
    assert.equal(out.sections.length,2);
    assert.ok(out.sections.every(s=>s.surfaceKey===out.stands[0].key));
    assert.equal(out.seats.filter(s=>s.sectionName==='VIP').length,3);
    const reopened=editor(out);reopened.select();
    reopened.resize(4,4);
    assert.equal(reopened.save().seats.length,16);
    assert.equal(reopened.save().stands[0].type,'FLAT');
});
test('flat admission surface, no implicit seats and invalid capacities rejected',()=>{
    const e=editor();e.choose('stand');
    e.set('surfaceType','FLAT');e.set('surfaceUse','GENERAL_ADMISSION');e.set('surfaceCapacity',77);
    e.place();
    const flat=e.save();
    assert.equal(flat.stands[0].steps,0);
    assert.equal(flat.stands[0].tiering.mode,'FLAT');
    assert.equal(flat.sections[0].capacity,77);
    assert.equal(flat.seats.length,0);
    const reopened=editor(flat);reopened.select();
    reopened.set('surfaceCapacity','-1');
    assert.equal(reopened.save().sections[0].capacity,77);
    reopened.set('surfaceType','TIERED');
    const raised=reopened.save();
    assert.equal(raised.stands[0].type,'TIERED');
    assert.equal(raised.sections[0].surfaceKey,flat.stands[0].key);
    assert.notEqual(studioSignature(raised),studioSignature(flat));
});
function example(){
    const e=editor();
    e.choose('stand');e.field('rows',4);e.field('count',9);e.button({setting:'OUTDOOR'});e.place();e.set('surfaceUse','SEATED');
    return e;
}
test('V2 can preview deleting the last seated surface, undo it and save only after confirmation',()=>{
    const hall=example().save();
    assert.ok(hall.seats.length);
    const e=editor(hall);
    e.select();e.button({},'delete');
    const draft=e.save();
    assert.deepEqual([draft.stands,draft.sections,draft.seats],[[],[],[]]);
    assert.equal(clearsSeatedSurfaces(hall.seats,hall.stands,draft.stands,true),true);
    assert.equal(clearsSeatedSurfaces(hall.seats,hall.stands,draft.stands,false),false);
    assert.equal(confirmSurfaceRemovals(hall.stands,draft,()=>false),false);
    assert.equal(draft.confirmedRemovedSurfaceKeys,undefined);
    e.undo();
    const restored=e.save();
    assert.equal(confirmSurfaceRemovals(hall.stands,restored,assert.fail),true);
    assert.equal(restored.confirmedRemovedSurfaceKeys,undefined);
    e.redo();
    const ready=e.save();
    assert.equal(confirmSurfaceRemovals(hall.stands,ready,()=>true),true);
    assert.deepEqual(ready.confirmedRemovedSurfaceKeys,[hall.stands[0].key]);
});
test('auditorium is an explicit style and changing it preserves geometry, palette and trim',()=>{
    const hall=example().save();
    for(const style of ['GOLD-GOLD','ROSE-GOLD','NIGHT-SILVER']){
        const e=editor({...hall,venueStyle:style});
        const original=e.save();
        assert.equal(original.venueStyle,style);
        assert.equal(e.finish(),'classic');
        e.finish('auditorium');
        const auditorium=e.save(),trim=style.split('-')[1];
        assert.deepEqual(auditorium,{...original,architectureTemplate:'CULTURE_PALACE'});
        e.undo();assert.equal(e.finish(),'classic');assert.deepEqual(e.save(),original);
        e.redo();assert.equal(e.finish(),'auditorium');assert.deepEqual(e.save(),auditorium);
        e.finish('classic');assert.deepEqual(e.save(),original);
        e.finish('ballroom');assert.deepEqual(e.save(),{...original,architectureTemplate:'LUXURY_BALLROOM'});
        const reopened=editor(auditorium);
        assert.equal(reopened.finish(),'auditorium');
        assert.equal(reopened.save().venueStyle,style);
        reopened.finish('ballroom');
        assert.equal(reopened.save().venueStyle,style);
    }
});
test('stand tool creates requested seat count, supports overrides, rotation, undo and re-import',()=>{
    const e=example();
    assert.match(e.text(),/36 seats/);
    e.field('rise',7);e.level(2,17);e.rotate(24);
    const draft=e.save();
    assert.equal(draft.seats.length,36);
    assert.equal(new Set(draft.seats.map(s=>s.label)).size,36);
    assert.deepEqual(draft.stands[0].tiering,{mode:'TIERED',setting:'OUTDOOR',base:8,rise:7,angle:24,heights:{2:17}});
    assert.equal(draft.sections[0].tiering.mode,'FLAT');
    assert.ok(draft.seats.every(s=>s.standKey===draft.stands[0].key));
    const reopened=editor(draft);
    reopened.select();
    assert.deepEqual(Array.from(reopened.group().levels,l=>l.height),[8,17,22,29]);
    assert.deepEqual(reopened.save().seats,draft.seats);
    reopened.button({stand:'false'});
    assert.equal(reopened.group().tiers,undefined);
    assert.equal(reopened.save().sections[0].tiering.mode,'FLAT');
    assert.equal(reopened.save().stands.length,0);
    assert.ok(reopened.save().seats.every(s=>s.standKey===''));
    reopened.undo();
    assert.equal(reopened.group().tiers.length,4);
});
test('a curved section converted to eight levels stays continuous after rotation, assignment and reopen',()=>{
    const e=editor();
    e.choose('section');e.place();
    e.button({stand:'true'});e.field('rows',8);e.field('count',21);e.rotate(-90);
    function verify(group){
        assert.equal(group.chairs.length,168);
        assert.deepEqual(Array.from(group.tiers,t=>t.height),[8,16,24,32,40,48,56,64]);
        assert.equal(group.curvedTreads.length,1);
        assert.equal(group.curvedTreads[0].edges.length,9);
        assert.ok(group.tiers.every(t=>t.outline.every(p=>Number.isFinite(p.x+p.y))));
    }
    verify(e.group());
    const draft=e.save(),again=editor(draft);again.select();
    verify(again.group());
    again.zone();again.seats('column',3);again.assign('VIP');
    verify(again.group());
    const split=again.save();
    assert.equal(split.sections.length,2);
    assert.equal(split.stands.length,1);
    assert.equal(split.seats.filter(s=>s.sectionName==='VIP').length,8);
    const reopened=editor(split);reopened.select();verify(reopened.group());
});
test('resize saved grid preserves existing physical IDs and adds only the requested new chairs',()=>{
    const draft=example().save();
    draft.seats.forEach((s,i)=>s.id=i+10);
    draft.sections[0].id=51;
    const e=editor(draft);e.select();e.resize(5,10);
    const next=e.save();
    assert.equal(next.seats.length,50);
    for(const s of draft.seats)assert.equal(next.seats.find(t=>t.label===s.label).id,s.id);
    assert.equal(next.sections[0].id,51);
    assert.equal(next.seats.filter(s=>!s.id).length,14);
    e.button({},'flipStand');
    assert.equal(e.group().chairs[0].elevation,40);
    assert.equal(e.save().stands[0].tiering.angle,-180);
});
function asLegacy(hall){
    const [stand]=hall.stands;
    hall.sections[0].tiering=stand.tiering;
    hall.sections[0].points=stand.points;
    delete hall.stands;
    delete hall.sections[0].surfaceKey;
    for(const s of hall.seats)delete s.standKey;
    return hall;
}
test('legacy arena rows are also visible in V2, with explicit flat taking priority',()=>{
    const draft=asLegacy(example().save());
    delete draft.sections[0].tiering;
    draft.layoutObjects.push({objectType:'SCREEN',label:'BOOTH',shape:'RECTANGLE',layoutX:650,
        layoutY:330,layoutWidth:40,layoutDepth:40,layoutZ:0,objectHeight:20,rotationDegrees:0});
    const e=editor(draft);e.select();
    assert.equal(e.group().tiers.length,4);
    e.button({stand:'false'});
    const next=e.save();
    const flat=editor(next);flat.select();assert.equal(flat.group().tiers,undefined);
    assert.deepEqual(next.seats,draft.seats.map(s=>({...s,sectionKey:next.sections[0].clientKey})));
});
test('disallow a non-increasing manual height and support clearing it',()=>{
    const e=example();e.level(2,2);
    assert.throws(()=>e.save(),/Heights must increase/);
    e.level(2,'');
    assert.equal(e.save().seats.length,36);
});

test('an empty room saves with no sections, seats or stage and can receive a stand later',()=>{
    const e=editor(),draft=e.save();
    assert.deepEqual(draft.sections,[]);
    assert.deepEqual(draft.seats,[]);
    assert.deepEqual(draft.stagePoints,[]);
    assert.equal(draft.layoutWidth,800);assert.equal(draft.layoutHeight,600);
    const again=editor(draft);
    again.choose('stand');again.place();again.set('surfaceUse','SEATED');
    const withSeats=again.save();
    assert.equal(withSeats.seats.length,90);
    assert.equal(withSeats.sections.length,1);
    assert.equal(withSeats.stands[0].tiering.mode,'TIERED');
});

test('mix columns, rows and individual chairs without regenerating numbered seats or changing levels',async()=>{
    const source=asLegacy(example().save());
    source.sections[0].id=17;
    source.seats.forEach((s,i)=>Object.assign(s,{id:50+i,assignmentBlock:1,assignmentPosition:s.seatNumber}));
    const e=editor(source);e.select();
    const undo=e.save();
    assert.equal(undo.stands.length,0);
    e.zone();e.seats('column',1,2);e.seats('row',0);e.seats('seat',5);
    assert.match(e.text(),/14 selected/);
    e.assign('VIP');
    const draft=e.save();
    assert.equal(draft.sections.length,2);
    assert.equal(draft.sections[0].id,17);
    assert.ok(draft.sections.every(s=>s.points.length===0));
    assert.deepEqual(draft.stands[0].points,source.sections[0].points);
    assert.equal(draft.seats.filter(s=>s.sectionName==='VIP').length,14);
    assert.equal(e.group().chairs.filter(s=>s.zoneColor==='#123456').length,14);
    for(const [i,s] of source.seats.entries()){
        assert.deepEqual(draft.seats[i],{...s,sectionName:draft.seats[i].sectionName,sectionKey:draft.seats[i].sectionKey,
            standKey:draft.stands[0].key});
    }
    e.undo();assert.deepEqual(e.save(),undo);
    e.redo();assert.deepEqual(e.save(),draft);
    draft.sections[1].id=98;
    const reopened=editor(draft);reopened.select();
    assert.deepEqual(Array.from(reopened.group().levels,l=>l.height),[8,16,24,32]);
    const reopenedDraft=reopened.save();
    assert.deepEqual(reopenedDraft.seats,draft.seats);
    assert.deepEqual(reopenedDraft.sections.map(s=>s.id),[17,98]);
    reopened.button({chairMode:'assignment'});
    reopened.set('trialZone',reopenedDraft.sections[1].clientKey);
    await reopened.button({trial:'run'});
    const preview=reopened.preview();
    assert.equal(preview.seats.length,36);
    assert.equal(preview.unavailableLabels.length,22);
    assert.ok(preview.seats.every(s=>s.sectionKey===reopenedDraft.sections[1].clientKey));
    assert.deepEqual(reopened.save(),reopenedDraft);
});

test('a split inherits a zero fee and combining unlike fees requires an explicit choice',()=>{
    const source=asLegacy(example().save());
    source.sections[0].serviceFeePerTicket=0;
    const e=editor(source);e.select();
    assert.match(e.text(),/>Assign seats<\/button>/);
    e.zone();e.seats('column',1);
    assert.match(e.text(),/Assign seats to sections/);
    assert.match(e.text(),/\+ New section/);
    assert.doesNotMatch(e.text(),/service fee|splitFee|price|editZone/i);
    e.assign('VIP');
    assert.match(e.text(),/<details><summary>Edit section name and colour<\/summary>/);
    assert.doesNotMatch(e.text(),/service fee|splitFee|price/i);
    const split=e.save();
    assert.deepEqual(split.sections.map(s=>s.serviceFeePerTicket),[0,0]);
    const changed=structuredClone(split);
    changed.sections[1].serviceFeePerTicket=3.5;
    assert.notEqual(studioSignature(split),studioSignature(changed));
    const mixed=editor(changed);mixed.select();mixed.zone();mixed.seats('row',0);
    assert.match(mixed.text(),/Different service fees/);
    mixed.set('zoneTarget',mixed.current().zones[1].key);
    assert.doesNotMatch(mixed.text(),/service fee|splitFee/i);
    mixed.set('zoneTarget','');
    assert.match(mixed.text(),/Different service fees/);
    mixed.assign('Gold');
    assert.equal(mixed.save().sections.length,2);
    mixed.fee(1.5);mixed.assign('Gold');
    assert.equal(mixed.save().sections.find(s=>s.name==='Gold').serviceFeePerTicket,1.5);
});

function twoStands(){
    const source=example().save(),stand=source.stands[0],section=source.sections[0];
    source.layoutWidth*=2;
    Object.assign(section,{id:105,name:'VIP'});
    source.stands.push({...stand,key:'second',points:stand.points.map(p=>({...p,x:p.x+800}))});
    source.sections.push({...section,name:'Regular',clientKey:'other',id:106,surfaceKey:'second'});
    source.seats.push(...source.seats.map(s=>({...s,label:'B'+s.label,rowLabel:'B'+s.rowLabel,layoutX:s.layoutX+800,
        standKey:'second',sectionKey:'other'})));
    source.seats.forEach((s,i)=>s.id=1000+i);
    return source;
}
const seatsOf=(hall,section)=>hall.seats.filter(s=>s.sectionKey===section.clientKey);
test('a stand offers its own sections only, and a new one can have the name of a section elsewhere',()=>{
    const source=twoStands(),first=source.stands[0].key;
    const e=editor(source);e.select(1);e.zone();
    const offered=/<select id="zoneTarget">([\s\S]*?)<\/select>/.exec(e.text())[1];
    assert.deepEqual([...offered.matchAll(/>([^<]+)<\/option>/g)].map(m=>m[1]),['+ New section','Regular']);
    // Not even a choice left over from the other stand puts these seats into its section.
    e.zone('s0');e.seats('column',1);e.assign('VIP');
    const result=e.save();
    assert.deepEqual(result.sections.map(s=>s.name+' '+(s.surfaceKey===first?1:2)+': '+seatsOf(result,s).length).sort(),
        ['Regular 2: 32','VIP 1: 36','VIP 2: 4']);
    for(const s of result.sections)assert.ok(seatsOf(result,s).every(seat=>seat.standKey===s.surfaceKey));
    assert.equal(result.sections.find(s=>s.id===105).surfaceKey,first);
    assert.deepEqual(result.seats.map(s=>s.id),source.seats.map(s=>s.id));
    const reopened=editor(result);reopened.select(1);
    reopened.zone(reopened.current().zones.find(z=>z.name==='VIP').key);
    reopened.assign('First Class','#de5611','editZone');
    const renamed=reopened.save();
    assert.deepEqual(renamed.sections.map(s=>s.name).sort(),['First Class','Regular','VIP']);
    assert.equal(renamed.sections.find(s=>s.id===105).name,'VIP');
    assert.deepEqual(renamed.seats.map(s=>s.id),source.seats.map(s=>s.id));
});
test('a draft with one section on two surfaces is refused until each surface has its own',()=>{
    const source=twoStands(),shared=source.sections[0].clientKey;
    for(const s of source.seats)if(s.standKey==='second'&&s.seatNumber===1)s.sectionKey=shared;
    const e=editor(source);e.select(1);
    const key=e.current().zones.find(z=>z.name==='VIP').key;
    e.zone(key);
    assert.match(e.text(),/also has seats on another surface/);
    assert.doesNotMatch(e.text(),/id="drawZone"/);
    assert.throws(()=>e.save(),/Create a separate section on each surface/);
    e.button({zone:key});e.set('zoneTarget','');e.assign('VIP');
    const result=e.save();
    assert.equal(result.sections.length,3);
    for(const s of result.sections)assert.ok(seatsOf(result,s).every(seat=>seat.standKey===s.surfaceKey));
    assert.deepEqual(result.seats.map(s=>s.id),source.seats.map(s=>s.id));
});
test('a legacy empty full-room rectangle gives its section ID to the first stand',()=>{
    const hall=editor().save();
    hall.sections.push({id:40,name:'Main Section',bookingMode:'SEATED',shapeKind:'RECTANGLE',
        points:[{x:0,y:0},{x:800,y:0},{x:800,y:600},{x:0,y:600}]});
    const e=editor(hall);e.choose('stand');e.place();e.set('surfaceUse','SEATED');
    const out=e.save();
    assert.equal(out.sections.length,1);
    assert.equal(out.sections[0].id,40);
    assert.equal(out.sections[0].name,'Main Section');
    assert.equal(out.seats.length,90);
});

test('amphitheatre settings survive export, reopen, renumbering and removal of the first identical band',()=>{
    const {generate,defaults}=require('../../main/resources/static/js/amphitheatre.js');
    const e=editor(),setup=e.amphitheatre();
    assert.equal(setup.occupied,false);
    const c={...defaults(),sweep:125,aisleCount:3,gates:4,stageShape:'runway',firstRow:'Y',direction:'rtl',
        bands:[1,2].map(()=>({name:'VIP',color:'#65310a',rows:2,seats:9}))};
    const original=generate(c);
    setup.onApply(original,c);
    const hall=e.save();
    assert.equal(hall.seats.length,36);
    assert.deepEqual(hall.seats.map(s=>s.rotationDegrees),original.seats.map(s=>s.rotationDegrees));
    hall.sections.forEach((s,i)=>s.id=101+i);
    hall.seats.forEach((s,i)=>s.id=801+i);
    hall.seats[19].label='Box-42';
    const reopened=editor(hall);
    reopened.select();
    assert.match(reopened.text(),/Edit amphitheatre/);
    const {initial,onApply}=reopened.amphitheatre();
    for(const key of ['sweep','aisleCount','gates','stageShape','firstRow','direction'])assert.equal(initial[key],c[key]);
    initial.bands.shift();
    initial.direction='ltr';
    onApply(generate(initial),initial);
    const result=reopened.save();
    assert.equal(result.sections.length,1);
    assert.equal(result.sections[0].id,102);
    assert.deepEqual(result.seats.map(s=>s.id),hall.seats.slice(18).map(s=>s.id));
    assert.equal(result.seats[0].label,'Y-01');
    assert.equal(result.seats[1].label,'Box-42');
    reopened.undo();
    assert.deepEqual(reopened.save().seats,hall.seats);
});

test('replacing a regular stand with an amphitheatre cannot transfer unrelated saved IDs',()=>{
    const {generate,defaults}=require('../../main/resources/static/js/amphitheatre.js');
    const hall=example().save();
    hall.sections[0].id=87;
    hall.seats.forEach((s,i)=>s.id=201+i);
    const e=editor(hall),dialog=e.amphitheatre();
    assert.equal(dialog.occupied,true);
    assert.equal(dialog.initial,null);
    const numbered=defaults();
    numbered.bands.forEach(b=>b.bookingMode='SEATED');
    dialog.onApply(generate(numbered),numbered);
    const result=e.save();
    assert.equal(result.seats.length,1266);
    assert.ok([...result.sections,...result.seats].every(s=>s.id==null));
    e.undo();
    assert.equal(e.save().sections[0].id,87);
});

test('an old terrace becomes a surface only on split, preserving the existing sales ID and heights',()=>{
    const {generate,defaults}=require('../../main/resources/static/js/amphitheatre.js');
    const layout=generate(defaults());
    layout.sections.forEach((s,i)=>s.id=401+i);
    const e=editor(layout);e.select(2);
    assert.ok(!e.current().standKey);
    assert.match(e.text(),/Split admission area/);
    e.button({},'splitAdmission');
    const draft=e.save(),stand=draft.stands[0];
    assert.equal(stand.type,'CURVED_TIERED');
    assert.equal(draft.stands.length,1);
    assert.deepEqual(stand.tiering.heights,layout.sections[2].tiering.heights);
    const zones=draft.sections.filter(s=>s.surfaceKey===stand.key);
    assert.equal(zones.length,3);
    assert.equal(zones[0].id,403);
    assert.equal(zones.reduce((n,z)=>n+z.capacity,0),layout.sections[2].capacity);
    e.undo();
    assert.ok(!e.current().standKey);
});

test('a seatless amphitheatre reopens with independent capacities and stable section identities',()=>{
    const {generate,defaults}=require('../../main/resources/static/js/amphitheatre.js');
    const e=editor(),c=defaults();
    c.bands.forEach((band,i)=>band.capacity=320+i);
    e.amphitheatre().onApply(generate(c),c);
    const hall=e.save();
    assert.equal(hall.seats.length,0);
    assert.equal(hall.stands.length,3);
    assert.ok(hall.stands.every((s,i)=>s.type==='CURVED_TIERED'&&s.steps===7&&s.key===hall.sections[i].surfaceKey));
    hall.sections.forEach((s,i)=>s.id=101+i);
    const reopened=editor(hall);
    const {initial,onApply}=reopened.amphitheatre();
    assert.deepEqual(Array.from(initial.bands,b=>b.capacity),[320,321,322]);
    initial.bands[1].capacity=450;
    onApply(generate(initial),initial);
    const out=reopened.save();
    assert.deepEqual(Array.from(out.sections,s=>[s.id,s.capacity,s.tiering.mode]),
        [[101,320,'TERRACE'],[102,450,'TERRACE'],[103,322,'TERRACE']]);
    assert.equal(out.seats.length,0);
});

test('a rectangular indoor terrace keeps one admission inventory through editing and reset',()=>{
    const hall={layoutWidth:800,layoutHeight:600,seats:[],layoutObjects:[],sections:[{
        id:18,clientKey:'GA',name:'Upper Terrace',bookingMode:'GENERAL_ADMISSION',capacity:120,
        points:[{x:100,y:200},{x:700,y:200},{x:700,y:450},{x:100,y:450}]}]};
    const e=editor(hall);
    e.select();
    e.terrace('rows',12);
    e.terrace('base',116);
    e.terrace('capacity',180);
    const draft=e.save();
    assert.equal(draft.seats.length,0);
    assert.equal(draft.sections.length,1);
    const section=draft.sections[0];
    assert.equal(section.id,18);
    assert.equal(section.capacity,180);
    assert.equal(section.tiering.setting,'INDOOR');
    assert.equal(section.tiering.heights[12],204);
    const reopened=editor(draft);
    reopened.select();
    assert.equal(reopened.group().balcony.edges.length,13);
    reopened.terrace('rows',0);
    const flat=reopened.save().sections[0];
    assert.equal(flat.bookingMode,'GENERAL_ADMISSION');
    assert.equal(flat.capacity,180);
    assert.deepEqual(flat.tiering,{mode:'AUTO'});
});

test('converted Culture Palace reopens in the builder and keeps surface IDs, section assignments and edited seats',()=>{
    const {build,defaults,palaceBanks}=require('../../main/resources/static/js/auditorium-builder.js');
    const hall=build(defaults()),rows=new Map(palaceBanks().map(b=>[b.key,b.rows.length]));
    hall.stands=hall.sections.map((s,i)=>{
        const key='platform-'+i,tiering={...s.tiering,mode:'TIERED'},steps=rows.get(s.clientKey);
        const stand={key,steps,name:'Bank '+i,type:'TIERED',tiering,points:s.points};
        Object.assign(s,{id:100+i,surfaceKey:key,name:'Sales '+i,serviceFeePerTicket:1.25});
        if(s.bookingMode==='SEATED')Object.assign(s,{tiering:{mode:'FLAT'},points:[]});
        return stand;
    });
    hall.stands[0].tiering.heights={1:0};
    hall.stands.at(-1).tiering.heights={...hall.stands.at(-1).tiering.heights,1:113};
    const split={...hall.sections[2],clientKey:'extra',id:222,name:'Extra'};
    hall.sections.push(split);
    hall.seats.forEach((s,i)=>{
        const section=hall.sections.find(section=>section.clientKey===s.sectionKey);
        Object.assign(s,{id:i+1,standKey:section.surfaceKey,sectionName:section.name});
        if(s.sectionKey==='P3'&&s.seatNumber===1)Object.assign(s,{sectionKey:split.clientKey,sectionName:split.name});
    });
    const moved=hall.seats.find(s=>s.sectionKey==='extra');
    Object.assign(moved,{layoutX:moved.layoutX+1,label:'VIP-888',assignmentBlock:4,assignmentPosition:1});
    const e=editor(hall),{initial,previous,onApply}=e.auditorium();
    assert.ok(previous?.fixed);
    assert.equal(previous.roles.size,18);
    const banks=Object.fromEntries(palaceBanks().map(({key,mode,count})=>[key,{mode,count}]));
    const config={...initial,banks};
    banks.GA.count=220;
    onApply(build(config,previous),config);
    const out=e.save();
    assert.equal(out.stands.length,hall.stands.length);
    assert.deepEqual(out.stands.map(s=>s.key),hall.stands.map(s=>s.key));
    assert.deepEqual(out.stands.map(s=>s.name),hall.stands.map(s=>s.name));
    assert.equal(out.stands[0].tiering.heights[1],0);
    assert.equal(out.stands.at(-1).tiering.heights[1],113);
    const sections=h=>h.sections.map(s=>[s.id,s.name,s.surfaceKey,s.serviceFeePerTicket]).sort();
    assert.deepEqual(sections(out),sections(hall));
    const standing=out.sections.find(s=>s.bookingMode==='GENERAL_ADMISSION');
    assert.equal(standing.capacity,220);
    assert.equal(standing.name,'Sales 17');
    const expected=hall.seats.map(s=>[s.id,s.standKey,s.sectionName,s.label,s.layoutX,s.layoutY,s.assignmentBlock,s.assignmentPosition]);
    assert.deepEqual(out.seats.map(s=>[s.id,s.standKey,s.sectionName,s.label,s.layoutX,s.layoutY,s.assignmentBlock,s.assignmentPosition]),expected);
    const again=editor(out).auditorium();
    assert.equal(again.initial.banks.GA.count,220);
});
test('reopening a converted Roman terrace keeps distinct physical and admission section names and IDs',()=>{
    const {generate,defaults}=require('../../main/resources/static/js/amphitheatre.js');
    const e=editor(),c=defaults();e.amphitheatre().onApply(generate(c),c);
    const hall=e.save();
    hall.stands.forEach((t,i)=>t.name='Platform '+i);
    hall.sections.forEach((s,i)=>{s.id=101+i;s.serviceFeePerTicket=i+.5;});
    const reopened=editor(hall);
    const {initial,onApply}=reopened.amphitheatre();
    assert.deepEqual(Array.from(initial.bands,b=>b.name),hall.sections.map(s=>s.name));
    initial.bands[1].capacity++;
    onApply(generate(initial),initial);
    const out=reopened.save();
    assert.deepEqual(out.stands.map(s=>[s.key,s.name]),hall.stands.map(s=>[s.key,s.name]));
    assert.deepEqual(out.sections.map(s=>[s.id,s.name,s.surfaceKey,s.serviceFeePerTicket]),hall.sections.map(s=>[s.id,s.name,s.surfaceKey,s.serviceFeePerTicket]));
    assert.equal(out.sections[1].capacity,hall.sections[1].capacity+1);
});

test('new Culture Palace banks are independent surfaces across empty, GA and numbered modes',()=>{
    const {build,defaults,palaceBanks}=require('../../main/resources/static/js/auditorium-builder.js');
    const e=editor(),config={...defaults(),banks:Object.fromEntries(palaceBanks().map(({key,mode,count})=>[key,{mode,count}]))};
    config.banks.P1={mode:'EMPTY',count:0};
    config.banks.P2={mode:'GENERAL_ADMISSION',count:80};
    e.auditorium().onApply(build(config),config);
    const hall=e.save(),keys=hall.stands.map(t=>t.key);
    assert.equal(new Set(keys).size,18);
    assert.equal(hall.sections.length,17);
    assert.ok(hall.stands.every(t=>t.type==='TIERED'&&t.tiering.mode==='TIERED'&&t.steps>0));
    assert.ok(hall.seats.every(s=>keys.includes(s.standKey)));
    assert.ok(hall.sections.every(s=>keys.includes(s.surfaceKey)));
    assert.ok(hall.stands[0].empty);
    assert.equal(hall.sections.find(s=>s.surfaceKey===keys[1]).capacity,80);
    hall.stands[2].tiering.heights={}; // A linear profile needs no overrides.
    const reopened=editor(hall),{initial,previous,onApply}=reopened.auditorium();
    assert.equal(initial.banks.P1.mode,'EMPTY');
    assert.equal(initial.banks.P2.mode,'GENERAL_ADMISSION');
    initial.banks.P1={mode:'GENERAL_ADMISSION',count:100};
    initial.banks.P2={mode:'SEATED',count:40};
    initial.banks.P3={mode:'EMPTY',count:0};
    onApply(build(initial,previous),initial);
    const updated=reopened.save();
    assert.deepEqual(updated.stands.map(t=>t.key),keys);
    assert.equal(updated.sections.find(s=>s.surfaceKey===keys[0]).capacity,100);
    assert.equal(updated.seats.filter(s=>s.standKey===keys[1]).length,40);
    assert.ok(updated.stands[2].empty);
    assert.equal(updated.stands[2].steps,hall.stands[2].steps);
    assert.ok(!updated.sections.some(s=>s.surfaceKey===keys[2]));
});

const rect=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
function bankWithSections(){
    const key='independent';
    const sections=['Left','Right'].map((name,i)=>({name,clientKey:name,id:500+i,surfaceKey:key,bookingMode:'SEATED',
        color:i?'#AA0088':'#11AA22',tiering:{mode:'FLAT'},points:[]}));
    const seats=sections.flatMap((s,i)=>[1,2].map(n=>({label:s.name+n,seatNumber:n,id:s.id*10+n,standKey:key,
        rowLabel:'A',rowIndex:1,layoutX:130+i*100+30*(n-1),layoutY:140,layoutWidth:16,layoutHeight:16,
        rotationDegrees:n===1?45:0,sectionKey:s.clientKey,sectionName:s.name})));
    const stands=[{key,name:'Main',type:'FLAT',tiering:{mode:'FLAT'},points:rect(100,100,200,100),steps:0}];
    return {stands,seats,sections,stagePoints:[],layoutObjects:[],layoutWidth:800,layoutHeight:600};
}
test('seated section outlines stay independent through redraw, touching edges, save, reset, undo and transformations',()=>{
    const hall=bankWithSections(),e=editor(hall);
    e.select();e.zone('s0');
    assert.match(e.text(),/Draw section boundary/);
    e.sketch(rect(100,100,100,100));
    assert.match(e.map(),/data-section-boundary="s0"/);
    e.zone('s1');e.sketch(rect(200,100,100,100));
    const out=e.save();
    assert.deepEqual(out.sections.map(s=>s.points),[rect(100,100,100,100),rect(200,100,100,100)]);
    assert.deepEqual(out.sections.map(s=>s.id),[500,501]);
    assert.deepEqual(out.seats.map(s=>s.id),hall.seats.map(s=>s.id));
    assert.deepEqual(out.stands[0].points,hall.stands[0].points);
    const loaded=editor(out);loaded.select();loaded.zone('s0');
    assert.match(loaded.text(),/Redraw section boundary/);
    loaded.sketch(rect(110,110,75,75));
    assert.deepEqual(loaded.save().sections[0].points,rect(110,110,75,75));
    loaded.button({},'resetZone');
    assert.deepEqual(loaded.save().sections[0].points,[]);
    loaded.undo();
    loaded.rotate(90);
    const rotated=loaded.save();
    assert.deepEqual(rotated.sections[0].points.map(p=>[Math.round(p.x),Math.round(p.y)]),
        [[240,60],[240,135],[165,135],[165,60]]);
    const moved=editor(rotated);moved.select();moved.drag({}, {x:180,y:110},{x:230,y:130});
    const movedDraft=moved.save();
    for(const [i,p] of movedDraft.sections[0].points.entries()){
        assert.ok(Math.abs(p.x-rotated.sections[0].points[i].x-50)<1e-6);
        assert.ok(Math.abs(p.y-rotated.sections[0].points[i].y-20)<1e-6);
    }
});
test('seated section boundaries reject self-crossing shapes, clipped rotated seats, outside corners, overlaps and other seats',()=>{
    const hall=bankWithSections();
    hall.sections[1].points=rect(200,100,100,100);
    const e=editor(hall);e.select();
    for(const [path,message] of [
        [[{x:110,y:105},{x:190,y:180},{x:115,y:180},{x:190,y:105}],/distinct corners/],
        [rect(130,110,65,80),/assigned chair/],
        [rect(80,110,105,80),/inside the surface/],
        [rect(110,110,105,80),/cannot overlap/]
    ]){
        e.zone('s0');e.sketch(path);assert.match(e.notice(),message);
        e.button({},'cancelZone');
        assert.deepEqual(e.save().sections[0].points,[]);
    }
    e.zone('s1');e.button({},'resetZone');
    e.zone('s0');e.sketch(rect(110,110,140,80));
    assert.match(e.notice(),/other sections/);
});
test('seat reassignment can cancel or reset affected outlines without changing the stand',()=>{
    const hall=bankWithSections();
    hall.sections[0].points=rect(100,100,100,100);hall.sections[1].points=rect(200,100,100,100);
    const e=editor(hall);e.select();e.zone('s1');e.seats('seat',0);
    e.confirmation(text=>{assert.match(text,/resetting/);return false;});
    e.assign('Right');
    assert.deepEqual(e.save().sections.map(s=>s.points),hall.sections.map(s=>s.points));
    e.confirmation(()=>true);
    e.assign('Right');
    const updated=e.save();
    assert.ok(updated.sections.every(s=>!s.points.length));
    assert.equal(updated.seats.filter(s=>s.sectionName==='Right').length,3);
    assert.deepEqual(updated.stands[0].points,hall.stands[0].points);
    e.undo();
    assert.deepEqual(e.save().sections.map(s=>s.points),hall.sections.map(s=>s.points));
});

test('a concave cut through a seat or beyond a notched surface is rejected even when all corners fit',()=>{
    const hall=bankWithSections(),e=editor(hall);
    e.select();e.zone('s0');
    e.sketch([{x:110,y:110},{x:165,y:110},{x:165,y:151},{x:170,y:151},{x:170,y:110},
        {x:190,y:110},{x:190,y:190},{x:110,y:190}]);
    assert.match(e.notice(),/assigned chair/);
    hall.stands[0].points.splice(1,0,{x:148,y:100},{x:148,y:130},{x:156,y:130},{x:156,y:100});
    const notched=editor(hall);notched.select();notched.zone('s0');
    notched.sketch(rect(115,120,75,65));
    assert.match(notched.notice(),/inside the surface/);
});
test('default stand perimeter permits a smaller section, and a moved chair may not cross it',()=>{
    const hall=bankWithSections();
    hall.sections.splice(1);hall.seats.splice(2);
    hall.sections[0].points=hall.stands[0].points;
    const e=editor(hall);e.select();e.zone('s0');
    assert.match(e.text(),/entire surface/);
    e.sketch(rect(120,120,65,55));
    const before=e.save();
    assert.equal(before.stands[0].points[0].x,100);
    assert.equal(before.sections[0].points[0].x,120);
    e.button({chairMode:'seat'});
    const index=1;
    e.beginEdit({button:0,target:{closest:selector=>({dataset:{object:e.current().id,chair:index}})}},{x:160,y:140});
    e.moveEdit({}, {x:190,y:140});
    e.endPointer();
    assert.match(e.notice(),/assigned chair/);
    assert.deepEqual(e.save().seats,before.seats);
});

test('a floor reopens with seats, tables, a partial GA and an empty area',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:20,y:20},{x:780,y:580});e.grid(2,2);
    const empty=e.save();assert.equal(empty.sections.length,4,e.notice());
    const reopened=editor(empty);
    for(const [i,kind] of ['GENERAL_ADMISSION','SEATED','TABLES'].entries()){
        reopened.select(i+1);reopened.content(kind,{Name:'Group '+i});
    }
    const full=reopened.save();
    assert.equal(full.stands.length,1);
    assert.deepEqual(Array.from(full.sections,s=>s.bookingMode),['GENERAL_ADMISSION','SEATED','SEATED','EMPTY']);
    assert.equal(full.layoutObjects.length,1);
    assert.equal(full.seats.length,24);
    const saved=editor(full).save();
    assert.equal(saved.sections.length,4);
    assert.equal(saved.seats.length,24);
    assert.deepEqual(saved.sections.map(s=>s.points),full.sections.map(s=>s.points));
});
for(const shape of ['RECTANGLE','SQUARE','CIRCLE','ELLIPSE','TRAPEZOID','HEXAGON','CURVE']){
    test('draw and furnish '+shape+' independently of its parent',()=>{
        const e=editor();e.shape('FLAT');e.drag({},{x:20,y:20},{x:780,y:580});
        e.areaDraw(shape,'A',{x:65,y:60},{x:655,y:540});
        const draft=e.save();
        assert.equal(draft.sections[0].shapeKind,shape);
        assert.equal(draft.sections[0].bookingMode,'EMPTY');
        e.content('SEATED',{Count:4,Rows:3});
        assert.equal(editor(e.save()).save().seats.length,12,e.notice());
    });
    test('draw a '+shape+' floor and partition it without inventory',()=>{
        const e=editor();e.shape('FLAT');e.button({footprint:shape});e.drag({},{x:20,y:20},{x:780,y:580});
        e.grid(3);
        const saved=editor(e.save()).save();
        assert.equal(saved.sections.length,3,e.notice());
        assert.equal(saved.seats.length,0);
        assert.equal(saved.stands.length,1);
    });
}
test('curved tiers support mixed radial sections',()=>{
    const e=editor();e.shape('CURVED_TIERED');e.place();e.grid(3);
    const r=editor(e.save());r.select(1);r.content('GENERAL_ADMISSION');r.select(2);r.content('SEATED',{Count:4});
    const draft=editor(r.save()).save();
    assert.equal(draft.seats.length,20,r.notice());
    assert.equal(draft.stands.length,1);
    assert.deepEqual(Array.from(draft.sections,s=>s.bookingMode),['GENERAL_ADMISSION','SEATED','EMPTY']);
});
test('moving the floor carries the children and collisions never commit',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:20,y:20},{x:600,y:500});e.grid(2);
    const before=e.save();e.select(0);
    e.drag({},{x:30,y:30},{x:60,y:70});
    const after=e.save();
    assert.equal(after.sections[0].points[0].x-before.sections[0].points[0].x,30);
    assert.equal(after.sections[1].points[0].y-before.sections[1].points[0].y,40);
    e.select(1);e.drag({},{x:90,y:90},{x:260,y:90});
    assert.deepEqual(e.save().sections,after.sections);
});

for(const [kind,tables,seats] of [['BARE',1,0],['TABLES',1,6],['SEATED',0,18],['GENERAL_ADMISSION',0,0]]){
    test('hexagon with trapezoid preserves '+kind+' on resize and reload',()=>{
        const e=editor({layoutWidth:1400,layoutHeight:900,seats:[],sections:[],layoutObjects:[]});
        e.shape('FLAT');e.button({footprint:'HEXAGON'});
        e.drag({},{x:40,y:30},{x:761,y:571});
        e.areaDraw('TRAPEZOID','A',{x:160,y:137},{x:640,y:415});
        e.content(kind,{Tables:1,Guests:4});
        assert.equal(e.notice(),undefined);
        if(kind==='BARE')assert.equal(e.current().manual[0].sale.guestCapacity,4);
        e.select(0);
        e.drag({handle:'2'},{x:761,y:571},{x:940,y:705});
        assert.ok(e.current().w>890);
        e.undo();assert.equal(e.current().w,721);
        e.redo();e.select(1);assert.ok(e.current().w>590);
        const f=editor(e.save());f.select(1);
        const width=f.current().w;
        f.drag({handle:'2'},{x:500,y:400},{x:460,y:370});
        assert.equal(f.current().w,Math.round(width-40));
        const valid=f.current().w;
        f.drag({handle:'2'},{x:460,y:370},{x:1350,y:850});
        assert.equal(f.current().w,valid);
        assert.equal(f.group().tables.length,tables);
        assert.equal(f.group().chairs.length,seats);
        const draft=f.save();
        assert.equal(draft.seats.length,seats);
        if(kind==='GENERAL_ADMISSION')assert.equal(draft.sections[0].capacity,85);
    });
}

test('indoor curved tiers do not select the Roman theme and switching themes preserves the surface',()=>{
    const e=editor();e.shape('CURVED_TIERED');e.place();e.content('GENERAL_ADMISSION');
    const plain=e.save();
    assert.equal(plain.venueStyle,'GOLD-GOLD');
    assert.equal(plain.stands[0].tiering.setting,'INDOOR');
    assert.equal(plain.stands[0].type,'CURVED_TIERED');
    e.finish('roman');
    const roman=e.save();
    assert.deepEqual(roman,{...plain,architectureTemplate:'ROMAN_THEATRE'});
    const reopened=editor(roman);
    assert.equal(reopened.finish(),'roman');
    reopened.finish('ballroom');
    assert.equal(reopened.save().venueStyle,'GOLD-GOLD');
});

test('a stage can share the structural floor with a separate table section',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:20,y:20},{x:780,y:580});
    e.areaDraw('RECTANGLE','A',{x:100,y:240},{x:660,y:520});
    e.content('TABLES',{Tables:2,Chairs:4});
    const hall=e.save();hall.stagePoints=rect(200,45,320,130);
    const copy=editor(hall).save();
    assert.equal(copy.seats.length,8);
    assert.equal(copy.stands.length,1);
    assert.equal(copy.stagePoints.length,4);
    hall.stagePoints=rect(200,180,320,120);
    assert.throws(()=>editor(hall).save(),/overlaps Stage/);
});

test('architectural cards follow the physical venue type even before the catalog arrives',()=>{
    for(const [hallType,expected] of [['REGULAR',['auditorium','ballroom','classic','custom']],['AMPHITHEATER',['custom','roman']],['STADIUM',['custom','stadium']]]){
        const e=editor({layoutWidth:800,layoutHeight:600,seats:[],sections:[],layoutObjects:[],hallType,
            architectureTemplate:hallType==='REGULAR'?'STANDARD':'CUSTOM'});
        e.choose('room');
        assert.deepEqual([...e.text().matchAll(/data-architecture="([^"]+)"/g)].map(m=>m[1]).sort(),expected);
    }
});

for(const kind of ['TABLES','SEATED','BARE']){
    test('automatic growth fits '+kind+' and undoes the surface and contents together',()=>{
        const e=editor();e.shape('FLAT');e.drag({},{x:60,y:60},{x:230,y:210});
        e.grid(1);e.select(1);
        const before=e.current().w;
        e.content(kind,{Tables:36,Chairs:4,Rows:28,Count:36});
        assert.ok(e.current().w>before,e.notice());
        assert.equal(e.group().chairs.length,kind==='SEATED'?1008:kind==='TABLES'?144:0);
        assert.equal(e.group().tables.length,kind==='SEATED'?0:36);
        const draft=e.save();
        assert.equal(editor(draft).save().seats.length,draft.seats.length);
        e.undo();e.select(1);
        assert.equal(e.current().w,before);
        assert.equal(e.current().surfaceUse,'EMPTY');
        e.redo();e.select(1);assert.ok(e.current().w>before);
    });
}
test('growing a section leaves its neighbour in place',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:400,y:60},{x:780,y:240});
    e.grid(2);e.select(2);
    const before=JSON.stringify(e.current());
    e.select(1);e.content('SEATED',{Rows:22,Count:40});
    assert.equal(e.group().chairs.length,880,e.notice());
    e.select(2);assert.equal(JSON.stringify(e.current()),before);
    e.save();
});
test('adding another table preserves its predecessor',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:60,y:60},{x:230,y:210});
    e.grid(1);e.select(1);e.content('TABLES',{Tables:1,Chairs:4});
    const key=e.current().manual[0].sale.tableKey;
    e.button({},'addOne');
    assert.equal(e.group().tables.length,2,e.notice());
    assert.equal(e.current().manual[0].sale.tableKey,key);
    assert.equal(e.save().seats.length,8);
});

test('blocked central section aborts without changing the layout',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:100,y:100},{x:750,y:550});
    e.grid(3,3);e.select(5);
    const before=e.save();
    e.content('SEATED',{Rows:30,Count:70});
    assert.match(e.notice(),/No clear space/);
    assert.deepEqual(e.save(),before);
});
test('automatic growth for an edited grid and reopened rows',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:60,y:60},{x:230,y:210});
    e.grid(1);e.select(1);e.content('SEATED',{Rows:3,Count:5});
    e.field('count',35);assert.equal(e.save().seats.length,105);
    const copy=editor(e.save());copy.select(1);copy.resize(4,60);
    assert.equal(copy.save().seats.length,240,copy.notice());
});

test('four horizontal sections share five physical treads without stacking seats',()=>{
    const e=editor({layoutWidth:1400,layoutHeight:800,seats:[],sections:[],layoutObjects:[]});
    e.shape('TIERED');e.drag({},{x:40,y:50},{x:992,y:350});
    e.grid(1,4,12);
    const levels=[];
    for(let i=1;i<=4;i++){
        e.select(i);
        const before=JSON.stringify([e.current().y,e.current().h]);
        e.content('SEATED',{Name:'Band '+i,Count:26});
        const g=e.group();
        assert.equal(JSON.stringify([e.current().y,e.current().h]),before,e.notice());
        assert.ok(g.chairs.every(s=>s.w>=18&&s.h>=18));
        levels.push(...new Set(g.chairs.map(s=>s.elevation)));
        for(const s of g.chairs)assert.equal((g.o.y+s.y+s.h/2-50)%60,30);
    }
    assert.equal(levels.length,5);
    assert.equal(new Set(levels).size,5);
    const draft=e.save();
    assert.equal(draft.seats.length,130);
    assert.equal(editor(draft).save().seats.length,130);
});
test('straight bank rejects more section rows than physical treads',()=>{
    const e=editor();e.shape('TIERED');e.place();e.grid(1,6,0);
    assert.match(e.notice(),/physical level/);
    assert.equal(e.save().sections.length,0);
});

test('turn a surface, its sections, tables and chairs with Arabic keys, typed degrees and undo',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:220,y:170},{x:580,y:430});
    e.grid(2);e.select(1);e.content('TABLES',{Tables:1,Chairs:4});
    e.select(2);e.content('SEATED',{Rows:3,Count:4});e.select(0);
    assert.match(e.text(),/turnAngle/);assert.match(e.map(),/data-turn/);
    const before=e.save();
    e.key('ض',true);assert.equal(e.current().angle,0);
    e.key('ض');assert.equal(e.current().angle,-5,e.notice());
    e.key('ث');assert.equal(e.current().angle,0);
    e.angle(90);
    const after=e.save();
    assert.equal(after.seats.length,16);
    assert.equal(after.layoutObjects[0].rotationDegrees,90);
    assert.equal(after.seats.at(-1).rotationDegrees,90);
    assert.equal(editor(after).save().seats.length,16);
    e.undo();assert.deepEqual(e.save(),before);
});
test('turn handle rotates only the selected section and rejects an outside turn',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:50,y:50},{x:750,y:550});
    e.areaDraw('RECTANGLE','Inner',{x:250,y:200},{x:550,y:400});
    e.content('SEATED',{Rows:2,Count:4});
    const before=e.save();
    e.drag({turn:'1'},{x:400,y:170},{x:620,y:300});
    assert.equal(e.current().angle,90,e.notice());
    assert.deepEqual(e.save().stands,before.stands);
    e.undo();assert.deepEqual(e.save(),before);
    const f=editor();f.shape('FLAT');f.drag({},{x:100,y:200},{x:700,y:400});f.grid(1);f.select(1);
    const original=f.save();f.angle(90);assert.deepEqual(f.save(),original);
});
test('rotating tiered surface preserves child treads',()=>{
    const e=editor();e.shape('TIERED');e.drag({},{x:190,y:150},{x:610,y:450});
    e.grid(1,4);e.select(1);e.content('SEATED',{Count:12});e.select(0);
    e.angle(30);assert.equal(e.current().angle,30,e.notice());
    const draft=e.save();assert.equal(draft.seats.length,12);
    assert.equal(draft.stands[0].tiering.angle,30);
    assert.equal(editor(draft).save().seats.length,12);
});

test('grid drawn after rotating a tiered surface inherits its local direction',()=>{
    const e=editor();e.shape('TIERED');e.drag({},{x:190,y:150},{x:610,y:450});
    e.angle(-25);e.grid(1,4);e.select(2);
    assert.equal(e.current().angle,-25,e.notice());
    e.content('SEATED',{Count:12});
    const draft=e.save();
    assert.equal(draft.seats.length,24,e.notice());
    assert.ok(draft.seats.every(s=>s.rotationDegrees===-25));
});

test('rotation slider updates the complete group in one undo step',()=>{
    const e=editor();e.shape('FLAT');e.drag({},{x:190,y:150},{x:610,y:450});
    e.grid(2);e.select(0);const before=e.save();
    e.slider(5,10,15,45);
    assert.equal(e.current().angle,45);
    e.undo();assert.deepEqual(e.save(),before);
});

test('stage rotation uses the same controls and retains edge editing, undo and saved points',()=>{
    const e=editor();e.choose('stage');e.drag({},{x:250,y:220},{x:550,y:380});
    assert.equal(e.current().kind,'stage');
    assert.match(e.map(),/data-turn/);assert.match(e.map(),/data-edge/);
    assert.match(e.text(),/turnAngle/);
    const before=e.save();
    e.key('ض');assert.equal(e.current().angle,-5);
    e.key('ث');assert.equal(e.current().angle,0);
    e.slider(15,25,30);assert.equal(e.current().angle,30);
    e.undo();assert.deepEqual(e.save(),before);
    e.angle(-45);assert.equal(e.current().angle,-45);
    e.undo();
    e.drag({turn:'1'},{x:400,y:180},{x:610,y:300});
    assert.equal(e.current().angle,90);
    const rotated=e.save();
    assert.notDeepEqual(rotated.stagePoints,before.stagePoints);
    assert.deepEqual(editor(rotated).save().stagePoints,rotated.stagePoints);
    e.drag({edge:'0'},{x:480,y:300},{x:500,y:300});
    assert.notDeepEqual(e.save().stagePoints,rotated.stagePoints);
    e.undo();assert.deepEqual(e.save(),rotated);
});

test('Amman stadium keeps a section per block, five sales areas and VIP assignments after reopening',()=>{
    const source=require('../../main/resources/static/js/amman-stadium.json');
    const first=editor({...source,hallType:'STADIUM'}).save();
    const draft=editor({...first,hallType:'STADIUM'}).save();
    assert.equal(draft.architectureTemplate,'STADIUM');
    assert.equal(draft.stands.length,74);
    assert.equal(draft.sections.length,74);
    assert.equal(new Set(draft.sections.map(s=>s.surfaceKey)).size,74);
    assert.ok(draft.sections.every(s=>s.bookingMode==='SEATED'));
    assert.equal(draft.seats.length,17620);
    assert.equal(new Set(draft.seats.map(s=>s.standKey)).size,74);
    assert.equal(new Set(draft.seats.map(s=>s.label)).size,17620);
    const areas={};
    for(const z of draft.sections){
        const seats=seatsOf(draft,z),area=z.name.replace(/ #\d+$/,'');
        assert.ok(seats.every(s=>s.standKey===z.surfaceKey));
        areas[area]=(areas[area]??0)+seats.length;
    }
    assert.deepEqual(Object.values(areas).sort((a,b)=>a-b),[468,3077,4146,4536,5393]);
});
