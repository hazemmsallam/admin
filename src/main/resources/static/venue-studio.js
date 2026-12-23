(()=>{
'use strict';
const $=id=>document.getElementById(id);
const confirmStudio=message=>window.confirm(window.AdminLanguage?.t(message)??message);
const paths={
 auditorium:'M3 7V3H21V7M7 3V8H17V3M7 11Q12 15 17 11M5 15Q12 20 19 15M3 19Q12 25 21 19',
 layers:'M2 7L12 2l10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 select:'M4 3l16 10-7 1 4 6-3 2-4-7-5 5z',
 pan:'M7 12V5a1.5 1.5 0 013 0v6-8a1.5 1.5 0 013 0v8-6a1.5 1.5 0 013 0v7-4a1.5 1.5 0 013 0v8q0 6-6 6H11Q8 22 6 18L2 12q1-3 5 0',
 stage:'M2 5h20v6h-7v9H9v-9H2z',
 section:'M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M12 8v8m-4-4h8',
 stand:'M2 21V16H8V11H14V6H21V21ZM5 12V10H6M11 7V5H12M17 2H18',
 amphitheatre:'M2 5a10 10 0 0 0 20 0M6 5a6 6 0 0 0 12 0M10 5a2 2 0 0 0 4 0M5 17l2 2m10 0 2-2M12 16v4',
 seats:'M5 13V6q0-3 3-3h8q3 0 3 3v7M3 13h18v5H3zM6 18v3m12-3v3',
 tables:'M3 12a9 6 0 1 0 18 0 9 6 0 1 0-18 0M6 17v4m12-4v4M9 3h6',
 gate:'M3 21V3h15v5M18 16v5H3M11 12h11m-4-4 4 4-4 4',
 polygon:'M4 5l12-2 5 10-9 8-9-5zM4 5l8 16',
 undo:'M9 5L3 11l6 6M3 11h11q7 0 7 8',redo:'M15 5l6 6-6 6m6-6H10q-7 0-7 8',
 cube:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
 down:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
 fit:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
 trash:'M3 6h18M9 6V3h6v3M5 6l2 15h10l2-15M10 10v7m4-7v7',
 copy:'M8 8h13v13H8zM3 16V3h13',
 room:'M3 3h18v18H3zM3 8h5V3M16 21v-5h5',
 blank:'M4 3h16v18H4zM8 12h8m-4-4v8'
};
const icon=k=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
const colors=['#7354dc','#d15378','#178d85','#3978ce','#d98a25','#627084'];
const map=$('map');
let W=1200,H=1000,picked=null,editingRoom=false;
let next=0,selected=1,tool='select',zoom=1,pan={x:0,y:0},drag=null,poly=[],undo=[],redo=[],timer;
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function newTableKey(){
    return 'tbl-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
}
function newStandKey(){
    return 'stand-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
}
function create(kind,x,y,w,h,name,pattern='straight',color=colors[0]){
    return {id:next++,name,kind,x,y,w,h,color,pattern,angle:0,rows:['round','rect','square'].includes(pattern)?2:6,cols:3,chairs:8,count:14,bend:65,
        ...(kind==='section'?{tableSeed:newTableKey()}:{})};
}
const demo=()=>[
    create('stage',318,25,564,195,'Stage','runway','#30364c'),
    create('section',42,190,490,325,'VIP','round',colors[0]),
    create('section',668,190,490,325,'Premium','rect',colors[1]),
    create('section',42,575,490,275,'Class A','arc',colors[2]),
    create('section',668,575,490,275,'Class B','arc',colors[3]),
    create('gate',178,905,218,62,'West entrance','gate','#475268'),
    create('gate',804,905,218,62,'East entrance','gate','#475268')
];
let objects=demo();
const current=()=>objects.find(o=>o.id===selected);
const table=o=>['round','rect','square'].includes(o.pattern);
let autoRoom=true;
let hallMode=false,hallStyle='GOLD-GOLD',roomFinish='ballroom';
const finishStyle=$('finishStyle3');
// Ballroom and Classic are preview variants of the existing room palette.
// Save the auditorium explicitly, keeping the hall's original chair trim.
function venueStyle(){
    if(roomFinish==='auditorium')return 'AUDITORIUM-'+hallStyle.split('-')[1];
    return hallStyle.replace(/^AUDITORIUM-/,'GOLD-');
}
function fitContents(){
    // Rotated gates also need a non-negative, unrotated storage rectangle.
    const bounds=roomBounds(objects.flatMap(o=>{
        const points=outline(o).map(([u,v])=>rotate(o,u*o.w,v*o.h));
        if(o.kind==='gate'&&o.angle)points.push({x:o.x,y:o.y},{x:o.x+o.w,y:o.y+o.h});
        return points;
    }));
    if(!bounds)return;
    for(const o of objects){o.x+=bounds.dx;o.y+=bounds.dy;}
    W=bounds.width;H=bounds.height;
}
const snapshot=()=>JSON.stringify({objects,selected,W,H,autoRoom,roomFinish});
function remember(before,fitRoom=true){
    if(before===snapshot())return;
    if(autoRoom&&fitRoom){
        try{fitContents();}
        catch(error){
            ({objects,selected,W,H,autoRoom}=JSON.parse(before));
            picked=null;say(error.message);return;
        }
        if(before===snapshot())return;
    }
    undo.push(before);if(undo.length>80)undo.shift();redo=[];
}
function back(from,to){
    if(!from.length)return;
    to.push(snapshot());({objects,selected,W,H,autoRoom,roomFinish}=JSON.parse(from.pop()));
    if(finishStyle.value!==roomFinish){
        finishStyle.value=roomFinish;
        finishStyle.onchange?.();
    }
    choose('select');
}
// The camera module owns onchange for as long as a preview is open.
finishStyle.addEventListener('change',()=>{
    const before=snapshot();
    roomFinish=finishStyle.value;
    remember(before,false);
    refresh();
});
function say(msg){if(editing3)editStatus(msg,true);$('notice').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',4000);}
function change(fn){const before=snapshot();fn();remember(before);refresh();}
const tools={select:'Select',pan:'Pan',room:'Room',section:'Section',seats:'Seats',stand:'Stand',tables:'Tables',stage:'Stage',gate:'Entrance',polygon:'Outline',blank:'New'};
$('tools').innerHTML=Object.entries(tools).map(([k,v])=>(['section','blank'].includes(k)?'<hr>':'')+'<button data-tool="'+k+'">'+icon(k)+v+'</button>').join('');
// Match the legacy editor's physical dimensions and minimum hit area.
const gateTypes={
    ENTRANCE:{title:'Entrance label',w:240,h:48,height:120,label:'Entrance',path:'M1 5H27V19H1ZM14 16V8M10 12L14 8L18 12'},
    GATE_LINE:{title:'Gate line',w:180,h:20,height:6,path:'M1 12H27'},
    GATE_RECESS:{title:'Gate recess',w:128,h:60,height:6,path:'M2 6V18H26V6'},
    GATE:{title:'Gate',w:100,h:80,height:120,path:'M6 21V10A8 8 0 0 1 22 10V21M14 21V11M10 15L14 11L18 15'}
};
let gateType='ENTRANCE';
function gateLabel(o){
    return o.source?.objectType===o.name?'':o.name;
}
function gateTitle(o){
    return gateTypes[o.source?.objectType]?.title||(o.source?.objectType==='SCREEN'?'Screen':'Entrance');
}
function gatePicker(){
    return '<h3>Entrance pieces</h3><div class="layouts">'+Object.entries(gateTypes).map(([type,spec])=>
        '<button style="flex-direction:column" data-gate-type="'+type+'" class="'+(type===gateType?'active':'')+'" aria-pressed="'+(type===gateType)+'">'+
        '<svg width="28" height="24" viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="'+spec.path+'"/></svg>'+
        spec.title+'</button>').join('')+'</div><p>'+gateHint()+'</p>';
}
function gateHint(){
    return gateType==='GATE_LINE'?'Click for a standard line or drag between endpoints.':'Click to place or drag to size the '+gateTypes[gateType].title.toLowerCase()+'.';
}
function gatePlacement(a,b){
    const spec=gateTypes[gateType];
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),click=length<5;
    const line=gateType==='GATE_LINE';
    const size=n=>Math.max(20,Math.min(600,Math.round(n)));
    const w=click?spec.w:size(line?length:Math.abs(dx));
    const h=click||line?spec.h:size(Math.abs(dy));
    const angle=line&&!click?Math.round(Math.atan2(dy,dx)*180/Math.PI):0;
    return {x:Math.round((a.x+b.x-w)/2),y:Math.round((a.y+b.y-h)/2),w,h,angle};
}
function gateCorners(piece){
    return outline(piece).map(([u,v])=>rotate(piece,u*piece.w,v*piece.h));
}
// Template rebuilds already remap surviving chairs to their original slots.
// Keep their sales assignments in that same pass, including shared sections.
function restoreStand(o,old){
    if(!old?.o.standKey||o.tiering?.mode!=='TIERED')return;
    o.standKey=old.o.standKey;
    const slots=new Map(old.chairs.map(s=>[s.source?.slotKey,s]));
    const used=new Set();
    for(const s of o.loose){
        const prior=slots.get(s.source.slotKey);
        s.zoneKey=prior?.zoneKey??old.o.zones[0].key;
        if(prior)Object.assign(s,physicalOrder(prior));
        used.add(s.zoneKey);
    }
    o.zones=old.o.zones.filter(z=>used.has(z.key));
    o.color=o.zones[0].color;
}
// Recover the form from the portable drawing, even after closing the editor.
function configureAmphitheatre(){
    const banks=scene.filter(g=>g.o.kind==='section').sort((a,b)=>a.radial?.inner-b.radial?.inner);
    const stage=scene.find(g=>g.o.kind==='stage');
    const gates=scene.filter(g=>g.o.kind==='gate');
    let initial=null;
    if(stage&&banks.length&&banks.every(g=>g.radial)&&gates.every(g=>g.o.source?.objectType==='ENTRANCE')){
        try{
            initial=Amphitheatre.infer(banks.map(g=>({...g.radial,studioId:g.o.id,name:g.o.name,color:g.o.color,
                bookingMode:g.o.source?.bookingMode,capacity:g.o.source?.capacity,
                counts:g.levels.map(l=>l.seats),base:g.levels[0].height,rise:g.tierPlan.rise,seats:g.chairs})),
                stage.points,gates.length);
        }catch{/* Manual arrangements may have no equivalent preset. Require explicit replacement. */}
    }
    openAmphitheatreDialog({initial,occupied:objects.length>0,onApply(draft,config){
        const model=studioFromHall(draft).model;
        let index=0;
        for(const o of model.objects){
            // The importer uses old-seat:N for a loaded hall. Never link a new
            // template to that hall merely because its array indices coincide.
            o.id=next++;
            if(o.kind==='gate'){
                const old=initial&&gates.find(g=>g.o.source?.label===o.name);
                o.source.slotKey=old?.o.source.slotKey||'gate:'+o.id;
            }
            if(o.kind!=='section')continue;
            const settings=config.bands[index++];
            const old=banks.find(g=>g.o.id===settings.studioId);
            const fresh=o.id;
            if(old)o.id=old.o.id;
            // Match physical positions from the front and left, independently
            // of section names, numbering direction or the first row letter.
            const rows=old?.levels.map(l=>l.blocks.flatMap(b=>b.members.map(m=>m.seat)));
            let row=-1,col=0,previous;
            for(const s of o.loose){
                if(s.rowLabel!==previous){row++;col=0;previous=s.rowLabel;}
                const prior=rows?.[row]?.[col++];
                s.source.slotKey=prior?.source?.slotKey||'amphi:'+fresh+':'+s.label;
                if(prior&&(prior.customLabel||prior.label!==Amphitheatre.seatLabel(prior.rowLabel,prior.c))){
                    s.label=s.source.label=prior.customLabel||prior.label;
                }
            }
            restoreStand(o,old);
        }
        const before=snapshot();
        ({objects,W,H,autoRoom}=model);
        selected=null;zoom=1;pan={x:0,y:0};
        remember(before);
        choose('select');
        if(editing3)$('fit3').click();
        const ga=draft.sections.reduce((sum,s)=>sum+(s.capacity||0),0);
        say('Amphitheatre ready · '+(ga?ga+draft.seats.length+' places':draft.seats.length+' seats')+'. Review before saving.');
    }});
}
$('amphitheatre').onclick=configureAmphitheatre;
// Build an independent scene for the live preview. Even a camera or style
// change in this dialog must leave the working model and its undo stack alone.
function auditoriumScene(draft){
    const {model}=studioFromHall(draft);
    return model.objects.map(o=>{
        const group={...baseLayout(o),o};
        if(o.tiering)layoutSeatingTiers(group,o.tiering);
        return group;
    });
}
function configureAuditorium(){
    const previous=roomFinish==='auditorium'?AuditoriumBuilder.recover(scene):null;
    openAuditoriumDialog({initial:previous?.config,previous,occupied:objects.length>0,
        previewGroups:auditoriumScene,rotate,
        onApply(draft,config,in3D){
            const {model}=studioFromHall(draft);
            AuditoriumBuilder.bind(model,config,previous,()=>next++);
            if(previous)for(const o of model.objects)restoreStand(o,previous.roles.get(o.auditoriumRole));
            const before=snapshot();
            ({objects,W,H,autoRoom}=model);
            selected=null;zoom=1;pan={x:0,y:0};
            finishStyle.value=roomFinish='auditorium';
            remember(before,false);
            choose('select');
            if(editing3)$('fit3').click();
            else if(in3D)requestAnimationFrame(async()=>{
                await $('preview').onclick();
                if(preview3&&$('view').open)setEditMode(true);
            });
            const ga=draft.sections.reduce((sum,s)=>sum+(s.capacity||0),0);
            say('Auditorium ready · '+draft.seats.length+' numbered seats · '+ga+' standing. Review before saving.');
        }
    });
}
$('auditorium').onclick=configureAuditorium;
function choose(k){
    if(k==='auditorium')return configureAuditorium();
    if(k==='amphitheatre')return configureAmphitheatre();
    trial=null;
    redraw=false;poly=[];drag=null;picked=null;chairMode='section';focusChair=null;
    editingRoom=k==='room';
    if(editingRoom){selected=null;k='select';}
    if(k==='gate'||k==='stand')selected=null;
    if(k==='blank'){change(()=>{objects=[];selected=null;});k='select';}
    tool=k;refresh();
}
$('tools').onclick=e=>{const b=e.target.closest('button');if(b)choose(b.dataset.tool);};
function outline(o){
    if(o.points)return o.points;
    if(o.kind==='stage'&&o.pattern==='runway')return [[0,0],[1,0],[1,.49],[.57,.49],[.57,1],[.43,1],[.43,.49],[0,.49]];
    if(o.kind==='stage'&&o.pattern==='bow')return [[0,0],[1,0],...Array.from({length:25},(_,i)=>[.5+.5*Math.cos(Math.PI*i/24),.63+.37*Math.sin(Math.PI*i/24)])];
    return [[0,0],[1,0],[1,1],[0,1]];
}
function stageHandles(o,path,r){
    if(o.kind!=='stage')return '';
    return path.map((a,i)=>{
        const b=path[(i+1)%path.length];
        if(Math.hypot(b.x-a.x,b.y-a.y)<2*r)return '';
        return '<circle data-edge="'+i+'" cx="'+(a.x+b.x)/2+'" cy="'+(a.y+b.y)/2+'" r="'+r+'" fill="#ffad32" stroke="#fff" stroke-width="2" style="cursor:grab"><title>Drag this stage edge</title></circle>';
    }).join('');
}
// Move just the two endpoints along the edge normal, then rebase the
// local outline around its new center without moving the other corners.
function stretchEdge(o,i,delta){
    const path=outline(o).map(([u,v])=>({x:u*o.w,y:v*o.h}));
    const a=path[i],b=path[(i+1)%path.length];
    const nx=b.y-a.y,ny=a.x-b.x;
    const f=(delta.x*nx+delta.y*ny)/(nx*nx+ny*ny);
    if(!Number.isFinite(f)||Math.abs(f)*Math.hypot(nx,ny)<.5)return o;
    for(const p of [a,b]){p.x+=nx*f;p.y+=ny*f;}
    const xs=path.map(p=>p.x),ys=path.map(p=>p.y);
    const left=Math.min(...xs),top=Math.min(...ys);
    const w=Math.max(...xs)-left,h=Math.max(...ys)-top;
    if(w<50||h<35)return;
    const points=path.map(p=>[(p.x-left)/w,(p.y-top)/h]);
    try{zoneBoundary({outline:'custom',sketch:points,name:o.name},0,0,w,h);}
    catch{return;}
    const shift=localDelta({angle:-o.angle},left+(w-o.w)/2,top+(h-o.h)/2);
    return {...o,x:o.x+(o.w-w)/2+shift.x,y:o.y+(o.h-h)/2+shift.y,w,h,points};
}
function rotate(o,x,y){
    const a=o.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    return {x:Math.round(o.x+o.w/2+(x-o.w/2)*c-(y-o.h/2)*s),y:Math.round(o.y+o.h/2+(x-o.w/2)*s+(y-o.h/2)*c)};
}
// Configured tables have an identity independent of both their number and position.
// Legacy drawings are opt-in, including saved drafts from older versions of Studio.
function defaultSale(count,tableKey=newTableKey()){
    return {tableKey,guestCapacity:count||4,sellingMode:count?'INDIVIDUAL_SEATS':'WHOLE_TABLE',
        ticketMode:count?'PER_SEAT':'PER_TABLE'};
}
function sectionInventory(o,chairs){
    if(o.source?.bookingMode==='GENERAL_ADMISSION')return 'GA '+o.source.capacity;
    const withoutChairs=(o.manual||[]).filter(t=>t.sale&&!t.count);
    const counts=[];
    if(chairs.length||!withoutChairs.length)counts.push(chairs.length+(chairs.length===1?' seat':' seats'));
    if(withoutChairs.length){
        const guests=withoutChairs.reduce((sum,t)=>sum+t.sale.guestCapacity,0);
        counts.push(withoutChairs.length+(withoutChairs.length===1?' table':' tables')+' · '+guests+' guests');
    }
    return counts.join(' + ');
}
function salesPanel(o,t,n){
    if(o.unassigned||o.source?.bookingMode==='GENERAL_ADMISSION')
        return '<p>Place tables in a seated section to sell them.</p>';
    if(!t.sale)return '<h4>Table sales</h4><p>Legacy drawing · '+t.count+' linked chairs. Verify membership before enabling.</p>'+
        '<button id="enableSale" class="border">Set up table sales</button>';
    const whole=t.sale.sellingMode==='WHOLE_TABLE';
    const choice=(id,label,values,value)=>'<label>'+label+'<select id="'+id+'">'+
        Object.entries(values).map(([k,text])=>'<option value="'+k+'" '+(value===k?'selected':'')+'>'+text+'</option>').join('')+'</select></label>';
    return '<h4>Booking defaults</h4>'+
        choice('hasChairs','Has chairs',{yes:'Yes',no:'No'},t.count?'yes':'no')+
        (t.count?choice('sellingMode','Sell by',{INDIVIDUAL_SEATS:'Individual seats',WHOLE_TABLE:'Whole table'},t.sale.sellingMode)+
            (whole?choice('ticketMode','Issue tickets',{PER_TABLE:'One per table',PER_SEAT:'One per seat'},t.sale.ticketMode):
                '<p>One ticket per purchased seat.</p>'):
            '<label>Guest capacity<input type="number" id="guestCapacity" min="1" max="500" required value="'+t.sale.guestCapacity+'"></label>'+
            '<p>Whole table · one ticket for the group.</p>')+
        (n>1?'<button id="sectionSales" class="border">Apply to all '+n+' tables</button>':'')+
        '<p>Set prices and overrides in the event.</p>';
}
function setTableChairs(spec,on){
    if(on===!!spec.count)return;
    if(!on){
        spec.sale.guestCapacity=spec.count;
        spec.previousCount=spec.count;
        spec.count=0;
        if(spec.members){spec.previousMembers=spec.members;spec.members=[];}
        spec.sale.sellingMode='WHOLE_TABLE';
        spec.sale.ticketMode='PER_TABLE';
    }else{
        spec.count=spec.previousCount||Math.min(6,spec.sale.guestCapacity);
        if(spec.previousMembers?.length)spec.members=spec.previousMembers;
        else delete spec.members;
        delete spec.previousMembers;
        delete spec.previousCount;
    }
}
function updateTableSale(o,id,value){
    const g=scene.find(g=>g.o===o);
    const manual=structuredClone(tableSpecs(o,g)),t=manual.find(s=>s.num===picked);
    if(!t)return;
    if(id==='enableSale')t.sale=defaultSale(t.count);
    if(id==='hasChairs')setTableChairs(t,value==='yes');
    if(id==='guestCapacity')t.sale.guestCapacity=Number(value);
    if(id==='sellingMode'){
        t.sale.sellingMode=value;
        if(value==='INDIVIDUAL_SEATS')t.sale.ticketMode='PER_SEAT';
    }
    if(id==='ticketMode')t.sale.ticketMode=value;
    if(id==='sectionSales'){
        const removed=t.count?0:manual.reduce((sum,s)=>sum+s.count,0);
        if(!confirmStudio('Apply chair presence, sale and ticket settings to all '+manual.length+' tables in '+o.name+
            '?'+(removed?' This removes '+removed+' chairs.':' Verify any legacy chair links first.')))return;
        for(const spec of manual){
            spec.sale??=defaultSale(spec.count);
            setTableChairs(spec,!!t.count);
            spec.sale={...t.sale,tableKey:spec.sale.tableKey};
        }
    }
    if(!commitGroup(o,{manual},picked))refresh();
}
// Local coordinates keep the table and all its chairs together as the section moves.
function tableSpecs(o,layout){
    if(o.manual)return o.manual;
    return layout.tables.map(t=>{
        const chairs=layout.chairs.filter(s=>s.rowLabel===t.label);
        return {num:t.num,shape:t.shape,sale:o.tableSeed?defaultSale(chairs.length,o.tableSeed+'-'+t.num):undefined,
            x:t.x+t.w/2,y:t.y+t.d/2,w:t.w,d:t.d,size:chairs[0].w,count:chairs.length};
    });
}
function addGroups(o,g,items){
    const prefix=(table(o)?'':'T')+zonePrefix(o.id);
    const used=[...g.chairs.map(s=>({...s,d:s.h})),...g.tables];
    for(const spec of items){
        const {x,y,w,d,size,count,num,shape}=spec;
        const pad=size+(shape==='CIRCLE'?Math.max(10,Math.ceil(size*.21)+6):10);
        const group=planTables({shape,width:w,depth:d,size,chairs:count,first:num,start:1,prefix,
            x:x-w/2-pad,y:y-d/2-pad,angle:0,rows:1,columns:1,gapX:12,gapY:12},
            {key:'s'+o.id,name:o.name},num-1,new Set());
        const t=group.tables[0];t.num=num;
        const parts=[t,...group.seats.map(s=>({...s,d:s.h}))];
        for(const p of parts){
            const r=zoneRect(p.x,p.y,p.w,p.d);
            if(p.y<28||!insideZone(g.path,r[0])||crossZone(g.path,r))throw Error('Keep the table and all chairs inside the section.');
            if(used.some(b=>p.x<b.x+b.w+2&&b.x<p.x+p.w+2&&p.y<b.y+b.d+2&&b.y<p.y+p.d+2))
                throw Error('Leave space between tables and seats.');
        }
        used.push(...parts);g.tables.push(t);g.chairs.push(...group.seats);
    }
}
function packGroups(o,items){
    const width=o.w-20, height=o.h-40;
    const cols=Math.min(items.length,Math.max(1,Math.ceil(Math.sqrt(items.length*width/height))));
    const rows=Math.ceil(items.length/cols);
    const dy=table(o)?height/rows:Math.min(127,(height-54)/rows);
    const dx=width/cols;
    const size=Math.min(17,Math.floor(Math.min(dx,dy)/7));
    if(size<6)throw Error('Enlarge the section before adding another table.');
    const packed=items.map((t,i)=>{
        const rect=t.shape==='RECTANGLE';
        const w=Math.floor(Math.min(dx-2*size-32,(dy-2*size-32)*(rect?1.65:1)));
        const d=rect?Math.round(w*.59):w;
        if(d<20||w>600)throw Error('Adjust the section dimensions to fit these tables.');
        return {...t,x:Math.round(10+(i%cols+.5)*dx),y:Math.round(o.h-7-(rows-Math.floor(i/cols)-.5)*dy),size,w,d};
    });
    return {manual:packed,reserve:table(o)?0:Math.ceil(dy*rows+6)};
}
function commitGroup(o,patch,index){
    try{
        const result=build({...o,...patch});
        if(!o.imported&&!table(o)&&result.chairs.filter(s=>!s.extraKey&&!s.rowLabel.startsWith('T'+zonePrefix(o.id))).length!==o.rows*o.count&&o.pattern==='straight'&&!o.points)
            throw Error('Enlarge the section to keep the existing rows.');
        change(()=>{Object.assign(o,patch);picked=index;});
        return true;
    }catch(err){say(err.message);return false;}
}
function addTableHere(o,repack=false,at=null){
    try{
        if(o.unassigned||o.source?.bookingMode==='GENERAL_ADMISSION')return say('Choose a seated section.');
        if(scene.find(g=>g.o===o)?.tierPlan)return say('Switch the section to Flat before adding tables.');
        const g=build(o),items=tableSpecs(o,g);
        const num=Math.max(0,...items.map(t=>t.num))+1;
        const spec={num,shape:o.pattern==='rect'?'RECTANGLE':o.pattern==='square'?'SQUARE':'CIRCLE',
            count:table(o)?o.chairs:6,size:12,w:64,d:o.pattern==='rect'?40:64};
        spec.sale=defaultSale(spec.count);
        const append=(x,y)=>[...items,{...spec,x,y}];
        if(repack){
            const patch=packGroups(o,append(0,0));
            return commitGroup(o,patch,num);
        }
        if(at)return commitGroup(o,{manual:append(Math.round(at.x),Math.round(at.y))},num);
        // Search for unused space without shifting any existing furniture.
        for(let y=86;y<o.h-50;y+=12)for(let x=56;x<o.w-50;x+=12){
            const trial={path:g.path,tables:g.tables.slice(),chairs:g.chairs.slice()};
            try{addGroups(o,trial,[{...spec,x,y}]);}catch{continue;}
            return commitGroup(o,{manual:append(x,y)},num);
        }
        say('No free spot. Use Add & arrange to redistribute this section, or enlarge it.');
    }catch(err){say(err.message);}
}
function localDelta(o,dx,dy){
    const a=o.angle*Math.PI/180;
    return {x:dx*Math.cos(a)+dy*Math.sin(a),y:dy*Math.cos(a)-dx*Math.sin(a)};
}
function resizeRoom(w,h){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<320||h<240||w>12000||h>12000){
        say('Room dimensions must be between 320 × 240 and 12,000 × 12,000.');return;
    }
    if(scene.some(g=>g.points.some(p=>p.x>w||p.y>h))){
        say('Move the objects inside the new room bounds first.');return;
    }
    change(()=>{autoRoom=false;W=w;H=h;pan={x:0,y:0};zoom=1;});
}

function buildExisting(o,g){
    g.chairs=o.loose.map(s=>({...s}));
    for(const spec of o.manual||[]){
        const {x,y,w,d,num,shape,source,members}=spec;
        const label='slot:'+num;
        let t,chairs;
        if(members){
            t={num,x:x-w/2,y:y-d/2,w,d,shape,rotation:source.rotationDegrees};
            chairs=members.map(s=>({...s,x:x+s.x,y:y+s.y}));
        }else{
            const single={path:g.path,chairs:[],tables:[]};
            addGroups(o,single,[spec]);
            t=single.tables[0];
            chairs=single.chairs;
            if(source)chairs.forEach((s,i)=>s.source=spec.original?.[i]?.source);
        }
        g.tables.push({...t,label,source});
        for(const s of chairs)g.chairs.push({...s,rowLabel:label});
    }
    numberStudioTables(g,o.numbering);
    const byNum=new Map(g.tables.map(t=>[t.num,t]));
    for(const t of g.tables){
        if(t.source&&!o.numbering?.axis&&!o.numbering?.labels?.[t.num]?.table){
            t.display=t.source.label?.replace(/^[A-Z]+:/,'')||String(t.num);
            t.keepLabel=true;
        }
    }
    for(const s of g.chairs){
        if(s.tableNum==null||!s.source||o.numbering?.axis)continue;
        s.c=s.source.seatNumber;
        const custom=o.numbering?.labels?.[s.tableNum]?.seats?.[s.slot];
        if(!custom){
            const raw=s.source, prefix=raw.rowLabel+'-';
            s.display=raw.label.startsWith(prefix)?raw.label.slice(prefix.length):raw.label;
            s.keepLabel=byNum.get(s.tableNum).keepLabel;
        }
    }
    return g;
}
function degrees(n){return ((n+540)%360)-180;}
function rotationAttr(item,h){
    return item.rotation?' transform="rotate('+item.rotation+' '+(item.x+item.w/2)+' '+(item.y+h/2)+')"':'';
}
// Keep manual adjustments on physical slots. Renumbering a table does not transfer
// a chair's position to its neighbour, and moving a table moves its adjusted chairs.
let chairMode='section',focusChair=null,numberPreview=null;
let previewAssignment=null, trial=null;
const canEditSeats=o=>o?.kind==='section'&&!o.unassigned&&o.source?.bookingMode!=='GENERAL_ADMISSION';
function chairKey(s){
    return s.source?.slotKey||s.extraKey||(s.tableNum!=null?'table:'+s.tableNum+':'+s.slot:'row:'+s.rowLabel+':'+s.c);
}
function chairRow(s){
    return s.tableNum!=null?'table:'+s.tableNum:'row:'+s.rowLabel;
}
function seatLabel(o,g,s){
    if(s.customLabel)return s.customLabel;
    if(s.tableNum==null||s.keepLabel)return s.label;
    const t=g.tables.find(t=>t.num===s.tableNum);
    const row=t.keepLabel&&s.source?s.source.rowLabel:zonePrefix(o.id)+':'+t.display;
    return row+'-'+s.display;
}
function footprint(s){
    const h=s.h??s.d,cx=s.x+s.w/2,cy=s.y+h/2;
    if(s.shape==='CIRCLE')return Array.from({length:32},(_,i)=>({
        x:cx+s.w/2*Math.cos(i*Math.PI/16),y:cy+h/2*Math.sin(i*Math.PI/16)}));
    const rect=zoneRect(s.x,s.y,s.w,h);
    if(!s.rotation)return rect;
    return rect.map(p=>{
        const v=localDelta({angle:-s.rotation},p.x-cx,p.y-cy);
        return {x:cx+v.x,y:cy+v.y};
    });
}
function checkPlacement(g,moved){
    const parts=[...g.chairs,...g.tables];
    for(const s of moved){
        const rect=footprint(s);
        if(!insideZone(g.path,rect[0])||crossZone(g.path,rect))throw Error('Keep the whole chair inside this section.');
        const radius=Math.hypot(s.w,s.h)/2;
        for(const b of parts){
            if(b===s)continue;
            const h=b.h??b.d;
            if(Math.hypot(s.x+s.w/2-b.x-b.w/2,s.y+s.h/2-b.y-h/2)>radius+Math.hypot(b.w,h)/2)continue;
            const other=footprint(b);
            if(crossZone(rect,other)||insideZone(other,rect[0])||insideZone(rect,other[0]))
                throw Error('Leave space between seats and tables.');
        }
    }
}
function build(o){
    const g=baseLayout(o);
    if(!canEditSeats(o))return g;
    const moved=[];
    for(const extra of o.extraSeats||[])g.chairs.push({...extra});
    if(o.chairEdits)g.chairs=g.chairs.filter(s=>!o.chairEdits[chairKey(s)]?.removed);
    const zones=new Map(o.zones?.map(z=>[z.key,z]));
    for(const s of g.chairs){
        const edit=o.chairEdits?.[chairKey(s)];
        if(o.standKey){
            const zone=zones.get(edit?.zoneKey??s.zoneKey)??o.zones[0];
            s.zoneKey=zone.key;s.zoneColor=zone.color;s.zoneName=zone.name;
        }
        if(edit?.assignmentBlock!=null){
            s.assignmentBlock=edit.assignmentBlock;
            s.assignmentPosition=edit.assignmentPosition;
        }
        if(edit?.number!=null&&s.tableNum==null){
            s.number=edit.number;
            if(!edit.label)s.customLabel=s.rowLabel+'-'+s.number;
        }
        if(edit?.label)s.customLabel=edit.label;
        if(edit?.dx||edit?.dy){s.x+=edit.dx;s.y+=edit.dy;}
        if(edit?.dx||edit?.dy||s.extraKey)moved.push(s);
    }
    if(moved.length)checkPlacement(g,moved);
    return g;
}
function highlighted(o,s){
    if(o.id!==selected||!focusChair)return false;
    if(chairMode==='pricing'||chairMode==='multi'||chairMode==='column')return focusChair.keys.includes(chairKey(s));
    return chairMode==='row'?focusChair.row===chairRow(s):focusChair.key===chairKey(s);
}
// The row tool works in section-local coordinates. Persist only offsets keyed by
// physical seat, so subsequent manual edits and the existing save bridge keep IDs.
function selectedRow(g){
    if(chairMode==='column'&&focusChair){
        const seats=new Map(g.chairs.map(s=>[chairKey(s),s]));
        return focusChair.keys.map(key=>seats.get(key)).filter(Boolean);
    }
    if(!focusChair||chairMode!=='row')return [];
    return g.chairs.filter(s=>chairRow(s)===focusChair.row).sort((a,b)=>(a.number??a.c)-(b.number??b.c));
}
function rowPanel(g,s){
    if(!s)return '<p>Click any chair to lay out its row, or drag to move the whole row.</p>';
    if(s.tableNum!=null)return '<p>These chairs belong to a table. Drag them together or edit the table layout.</p>'+
        '<button class="border" id="rowTable">Edit table</button>';
    const row=selectedRow(g),n=row.length;
    const column=chairMode==='column';
    const title=column?'<h3>Column</h3>':'<h3>Row '+esc(s.rowLabel)+' · '+n+(n===1?' seat':' seats')+'</h3>';
    if(n<2)return column?title:title+'<p>Add a second chair to this row to adjust its layout.</p>';
    // Reconstruct sensible controls from the actual coordinates, including after reload.
    const centres=row.map(c=>({x:c.x+c.w/2,y:c.y+c.h/2}));
    const first=centres[0],last=centres[n-1];
    const angle=Math.round(Math.atan2(last.y-first.y,last.x-first.x)*180/Math.PI);
    let pitch=0;
    for(let i=1;i<n;i++)pitch+=Math.hypot(centres[i].x-centres[i-1].x,centres[i].y-centres[i-1].y);
    pitch=Math.max(1,Math.round(pitch/(n-1)));
    const mid=centres[Math.floor(n/2)];
    const sag=localDelta({angle},mid.x-(first.x+last.x)/2,mid.y-(first.y+last.y)/2).y;
    // Inscribed angle through the middle chair also works for even-length rows.
    const a=Math.atan2(mid.y-first.y,mid.x-first.x),b=Math.atan2(last.y-mid.y,last.x-mid.x);
    const sweep=Math.round(2*degrees((a-b)*180/Math.PI));
    const arc=n>=3&&Math.abs(sag)>1;
    return title+'<label>'+(column?'Column layout':'Row layout')+'<select id="rowShape"><option value="straight">Straight</option>'+
        (n>=3?'<option value="arc" '+(arc?'selected':'')+'>Arc</option>':'')+'</select></label>'+
        (n>=3?'<label id="rowBendField" style="display:'+(arc?'block':'none')+'">Bend (−180° to +180°)<input type="number" id="rowBend" min="-180" max="180" value="'+
        (arc?Math.max(-180,Math.min(180,sweep)):60)+'"></label>':'<p>Arc needs at least three chairs.</p>')+
        '<label>Centre spacing (px)<input type="number" id="rowPitch" min="1" max="12000" value="'+pitch+'"></label>'+
        '<label>'+(column?'Column angle (°)':'Row angle in section (°)')+'<input type="number" id="rowAngle" min="-180" max="180" value="'+angle+'"></label>'+
        '<button class="primary" id="applyRow">'+(column?'Apply column layout':'Apply row layout')+'</button>'+
        (column?'':'<p>Seats stay in number order around the row centre. Drag to move this row.</p>');
}
function applyRowLayout(o){
    const g=scene.find(z=>z.o===o),row=selectedRow(g),n=row.length;
    if(n<2||row[0].tableNum!=null)return;
    const arc=$('rowShape').value==='arc';
    const angle=parseFloat($('rowAngle').value),pitch=parseFloat($('rowPitch').value);
    const bend=arc?parseFloat($('rowBend').value):0;
    if(![angle,pitch,bend].every(Number.isInteger)||Math.abs(angle)>180||pitch<1||pitch>12000||
       Math.abs(bend)>180||arc&&(!bend||n<3))return say('Check spacing and angles. An arc needs a nonzero bend.');
    // Equal chord lengths give neighbouring chairs the requested centre spacing.
    const step=bend*Math.PI/180/(n-1),radius=step?pitch/(2*Math.sin(step/2)):0;
    const positions=row.map((s,i)=>{
        const offset=i-(n-1)/2;
        const x=step?radius*Math.sin(offset*step):pitch*offset;
        const y=step?radius*(Math.cos(offset*step)-1):0;
        return localDelta({angle:-angle},x,y);
    });
    let cx=0,cy=0;
    row.forEach((s,i)=>{
        cx+=(s.x+s.w/2-positions[i].x)/n;
        cy+=(s.y+s.h/2-positions[i].y)/n;
    });
    const edits={...o.chairEdits};
    row.forEach((s,i)=>{
        const key=chairKey(s),old=edits[key]||{};
        edits[key]={...old,dx:(old.dx||0)+Math.round(cx+positions[i].x-s.x-s.w/2),
            dy:(old.dy||0)+Math.round(cy+positions[i].y-s.y-s.h/2)};
    });
    try{
        const candidate=build({...o,chairEdits:edits});
        checkPlacement(candidate,selectedRow(candidate));
    }catch(error){return say(error.message);}
    change(()=>o.chairEdits=edits);
}
function selectedChairs(g){
    if(chairMode==='numbers')return g.chairs.filter(s=>s.tableNum==null&&
        (!focusChair?.zone||(s.zoneKey??sectionSlot(g.o))===focusChair.zone));
    return g.chairs.filter(s=>highlighted(g.o,s));
}
function physicalOrder(s){
    const assignmentBlock=s.assignmentBlock??s.source?.assignmentBlock;
    return assignmentBlock==null?{}:{assignmentBlock,assignmentPosition:s.assignmentPosition??s.source?.assignmentPosition};
}
// A physical stand is one editor object. Its sales sections have stable slots
// of their own, even when the same section is reused across multiple stands.
const sectionSlot=o=>o.sectionSlot??'s'+o.id;
function homeZone(o){
    return {key:sectionSlot(o),name:o.name,color:o.color,source:o.source};
}
function standZones(o){
    return o.zones||[homeZone(o)];
}
function separateStand(o){
    o.standKey=newStandKey();
    o.zones=[homeZone(o)];
}
let zoneAxis='column',zoneTarget='',newZoneName='',newZoneColor='';
function zoneCatalog(o){
    const all=new Map(standZones(o).map(z=>[z.key,z]));
    for(const other of objects)for(const z of other.zones||[])all.set(z.key,z);
    return [...all.values()];
}
// A split should not silently replace an explicit zero fee with the event service's default.
function splitFee(o,g,keys){
    const fees=new Map(standZones(o).map(z=>[z.key,z.source?.serviceFeePerTicket??1]));
    const selected=new Set(g.chairs.filter(s=>keys.has(chairKey(s))).map(s=>fees.get(s.zoneKey??sectionSlot(o))));
    return selected.size>1?null:[...selected][0];
}
function zonePanel(o,g){
    const zones=standZones(o),catalog=zoneCatalog(o),count=focusChair?.keys.length||0;
    const zone=catalog.find(z=>z.key===zoneTarget);
    const fee=zone?(zone.source?.serviceFeePerTicket??1):splitFee(o,g,new Set(focusChair?.keys));
    const names=HallSectionIdentity.captions(catalog.map(z=>({id:sectionIds[z.key]??z.source?.id,name:z.name})));
    const groupName=z=>{
        const holders=objects.filter(obj=>obj.zones?.some(other=>other.key===z.key));
        return esc(names[catalog.findIndex(v=>v.key===z.key)])+(holders.length>1?' · '+holders.length+' stands':
            holders.length&&!holders.includes(o)?' · '+esc(holders[0].name):'');
    };
    const axis=(value,title)=>'<button data-zone-axis="'+value+'" aria-pressed="'+(zoneAxis===value)+'" class="'+(zoneAxis===value?'active':'')+'">'+title+'</button>';
    return '<section class="zone-picker"><h3>Sales sections</h3><p>Select seats on this stand. Set prices separately on each event.</p>'+
        '<div class="layouts">'+axis('column','Columns')+axis('row','Rows')+axis('seat','Individual')+'<button id="zoneAll">Select all</button></div>'+
        '<div class="row zone-count"><strong>'+count+' selected</strong><button id="clearSeats">Clear</button></div>'+
        '<label>Assign to<select id="zoneTarget"><option value="">+ New sales section</option>'+
        catalog.map(z=>'<option translate="no" value="'+z.key+'" '+(z.key===zoneTarget?'selected':'')+'>'+groupName(z)+'</option>').join('')+'</select></label>'+
        '<div class="row"><label>Section name<input id="zoneName" maxlength="120" value="'+esc(zone?.name??newZoneName)+'"></label>'+
        '<label>Colour<input id="zoneColor" type="color" value="'+(zone?.color||newZoneColor)+'"></label></div>'+
        (fee===null?'<label>Different service fees · choose one per ticket<input id="splitFee" type="number" min="0" max="999999999.99" step="0.01" required></label>':
            fee===undefined?'':'<p>Service fee per ticket · '+Number(fee).toFixed(2)+'</p>')+
        '<button class="primary seat-action" id="assignZone" '+(!count?'disabled':'')+'>Assign '+count+' seat'+(count===1?'':'s')+'</button>'+
        (zone?'<button class="border seat-action" id="editZone">Update name and colour</button>':'')+
        '<h4>On this stand</h4>'+zones.map(z=>'<button data-zone="'+z.key+'" title="Select all seats here in this section"><i class="dot" style="background:'+z.color+'"></i>'+
        '<span translate="no">'+groupName(z)+'</span><b>'+g.chairs.filter(s=>(s.zoneKey??sectionSlot(o))===z.key).length+'</b></button>').join('')+
        '<p>Choose a section above to select its seats. Changing a shared section updates it on every stand.</p></section>';
}
function pickZoneSeats(g,seat){
    // Levels and column order come from the stand's local geometry, so a
    // rotated or renumbered bank still selects the same physical chairs.
    const rows=g.levels.map(l=>l.blocks.flatMap(b=>b.members).sort((a,b)=>a.u-b.u).map(p=>p.seat));
    const row=rows.find(r=>r.includes(seat)),column=row.indexOf(seat);
    const batch=zoneAxis==='row'?row:zoneAxis==='column'?rows.map(r=>r[column]).filter(Boolean):[seat];
    const keys=new Set(focusChair?.keys);
    const remove=batch.every(s=>keys.has(chairKey(s)));
    for(const s of batch)remove?keys.delete(chairKey(s)):keys.add(chairKey(s));
    focusChair={keys:[...keys]};
    refresh();
}
function applyZone(o,assign){
    const g=scene.find(v=>v.o===o),keys=new Set(focusChair?.keys);
    const name=$('zoneName').value.trim(),color=$('zoneColor').value;
    if(!name||name.length>120||!/^#[\da-f]{6}$/i.test(color))return say('Choose a section name and colour.');
    if(assign&&!keys.size)return say('Select at least one seat.');
    const existing=zoneCatalog(o).find(z=>z.key===zoneTarget);
    if(!assign&&!existing)return;
    let fee=existing?undefined:splitFee(o,g,keys);
    if(fee===null){
        const field=$('splitFee');
        if(!field?.value||!field.checkValidity())return say('Enter one service fee per ticket for this new section.');
        fee=field.valueAsNumber;
    }
    const assigned=g.chairs.map(s=>assign&&keys.has(chairKey(s))?zoneTarget:s.zoneKey??sectionSlot(o));
    const dropped=standZones(o).filter(z=>!assigned.includes(z.key)&&
        !scene.some(other=>other!==g&&other.chairs.some(s=>s.zoneKey===z.key)));
    if(dropped.length&&!confirmStudio('This removes the last seats of '+dropped.map(z=>z.name).join(', ')+
        '. These sales sections will be removed. Continue?'))return;
    change(()=>{
        if(!o.standKey){
            separateStand(o);
            o.tiering=editableStand(g);
        }
        const zone=existing&&assign?existing:{...existing,key:existing?.key??'s'+next++,name,color};
        if(!existing)zone.source={serviceFeePerTicket:fee};
        if(assign){
            const edits=o.chairEdits??={};
            // Freeze unselected slots too when replacing the default section.
            for(const s of g.chairs){
                const key=chairKey(s),zoneKey=keys.has(key)?zone.key:s.zoneKey??sectionSlot(o);
                edits[key]={...edits[key],zoneKey};
            }
            if(!o.zones.some(z=>z.key===zone.key))o.zones.push(zone);
            const used=new Set(assigned.map(k=>k||zone.key));
            o.zones=o.zones.filter(z=>used.has(z.key));
        }
        for(const other of objects)if(other.zones){
            other.zones=other.zones.map(z=>z.key===zone.key?zone:z);
            other.color=other.zones[0].color;
        }
        focusChair=null;zoneTarget=zone.key;newZoneName='';
        newZoneColor=colors.find(c=>!o.zones.some(z=>z.color===c))||colors[o.zones.length%colors.length];
    });
}
function createTrial(o,zoneKey=o.zones?.[0].key){
    const g=scene.find(z=>z.o===o);
    const entries=g.chairs.filter(s=>!zoneKey||s.zoneKey===zoneKey)
        .map(s=>({key:chairKey(s),row:chairRow(s),label:seatLabel(o,g,s),...physicalOrder(s)}));
    const tool=new AssignmentPreviewTool(entries,(quantity,unavailableLabels)=>{
        const draft=exportDraft();
        // Keep the full physical row in the preview. A chair in a different
        // sales section is unavailable for this simulation, never a neighbour.
        const seats=zoneKey?draft.seats.filter(s=>s.standKey===o.standKey):draft.seats.filter(s=>s.sectionKey===sectionSlot(o));
        if(zoneKey)for(const s of seats)if(s.sectionKey!==zoneKey){
            unavailableLabels.push(s.label);
            s.sectionKey=zoneKey;
        }
        return previewAssignment({quantity,unavailableLabels,
            seats,
            layoutObjects:draft.layoutObjects.filter(t=>t.objectType==='TABLE')});
    },()=>{if(tool===trial)refresh();},updates=>{
        if(tool!==trial||current()!==o||!updates.size)return;
        change(()=>{
            const edits=o.chairEdits??={};
            for(const [key,patch] of updates)edits[key]={...edits[key],...patch};
        });
    });
    tool.zoneKey=zoneKey;
    return tool;
}
function chairPanel(o,g){
    if(!canEditSeats(o)||!g)return '';
    const button=(id,title)=>'<button data-chair-mode="'+id+'" class="'+(chairMode===id?'active':'')+'" aria-pressed="'+(chairMode===id)+'">'+title+'</button>';
    const free=g.chairs.filter(s=>s.tableNum==null);
    const rows=[...new Set(free.map(s=>s.rowLabel))];
    const stand=g.tierPlan?.mode==='TIERED'&&free.length&&!g.tables.length;
    let html='<h4>Edit seating</h4><div class="layouts seat-modes">'+button('section',stand?'Stand':'Section')+button('row','Move row')+
        (free.length?button('column','Move column'):'')+button('seat','Single chair')+button('add','+ Chair')+
        (free.length?button('multi','Multi-select')+button('numbers','Number seats'):'')+
        (stand?button('pricing','Sales sections'):'')+
        (previewAssignment&&g.chairs.length?button('assignment','Preview auto assignment'):'')+'</div>';
    if(chairMode==='pricing')return html+zonePanel(o,g);
    if(chairMode==='assignment'&&trial)return html+'<h3 translate="no">'+esc(g.caption||o.name)+'</h3>'+
        (o.standKey?'<label>Sales section · this stand only<select id="trialZone">'+o.zones.map(z=>
            '<option translate="no" value="'+z.key+'" '+(z.key===trial.zoneKey?'selected':'')+'>'+esc(z.name)+'</option>').join('')+'</select></label>':'')+
        trial.panel(esc);
    if(stand&&chairMode==='section')return html+'<p>Move the stand as a unit. Use Sales sections to group seats by price.</p>';
    if(chairMode==='section')return html+'<p>Drag the section background to move everything together.</p>';
    const rowOptions=rows.map(r=>'<option translate="no" value="'+esc(r)+'" '+(focusChair?.row==='row:'+r?'selected':'')+'>'+esc(r)+'</option>').join('');
    if(chairMode==='add')return html+'<p>Click free space inside this section to place a chair.</p><label>Row<select id="extraRow"><option value="">New row</option>'+rowOptions+'</select></label>';
    const s=g.chairs.find(c=>chairKey(c)===focusChair?.key);
    const selectedSeats=selectedChairs(g),count=selectedSeats.length;
    if(chairMode==='seat'){
        html+='<p>Drag one chair or click to edit its number and label.</p>';
        if(!s)return html;
        return html+'<h3 translate="no">'+esc(seatLabel(o,g,s))+'</h3>'+
            (s.tableNum==null?'<label>Seat number<input type="number" id="chairNumber" min="1" max="100000" value="'+SeatEditor.number(s)+'"></label>':'')+
            '<label>Seat label<input id="chairLabel" maxlength="16" value="'+esc(seatLabel(o,g,s))+'"></label>'+
            '<button class="primary seat-action" id="applyChair">Apply changes</button>'+
            (s.tableNum==null?deletePanel(1):'<p>Set chair numbers and counts under table settings.</p>');
    }
    if(chairMode==='row'){
        if(rows.length)html+='<label>Choose row<select id="pickChairRow"><option value="">Click a seat or choose a row</option>'+rowOptions+'</select></label>';
        html+=rowPanel(g,s);
        if(!s||s.tableNum!=null)return html;
    }else if(chairMode==='column'){
        html+='<p>Drag a chair to move its entire column. Columns follow positions in each row.</p>'+
            '<label>Count columns from<select id="columnSide"><option value="left">Left</option><option value="right" '+(focusChair?.right?'selected':'')+'>Right</option></select></label>';
        if(!count)return html;
        html+=rowPanel(g,s);
    }else if(chairMode==='multi'){
        html+='<p>Click seats to add or remove them. Drag a selected seat to move the group.</p>';
        if(!count)return html;
        html+='<div class="row"><h3>'+count+' selected</h3><span class="space"></span><button id="clearSeats">Clear</button></div>';
    }else{
        const zones=standZones(o).filter(z=>free.some(c=>(c.zoneKey??sectionSlot(o))===z.key));
        if(zones.length>1)html+='<label>Sales section<select id="numberZone"><option value="">All seats on this stand</option>'+
            zones.map(z=>'<option translate="no" value="'+esc(z.key)+'" '+(focusChair?.zone===z.key?'selected':'')+'>'+esc(z.name)+'</option>').join('')+'</select></label>';
        html+='<h3 class="seat-heading" translate="no">'+esc(o.name)+'</h3><p>'+count+' seats · '+new Set(selectedSeats.map(c=>c.rowLabel)).size+' rows'+
            (free.length<g.chairs.length?' · Table chairs keep their own numbering.':'')+'</p>';
    }
    if(!count)return html;
    if(chairMode!=='numbers'&&count>=3&&selectedSeats.every(c=>c.rowLabel===selectedSeats[0].rowLabel))
        html+='<button id="distributeSeats" class="border seat-action">Space evenly</button>';
    return html+seatNumbersPanel(o,selectedSeats)+(chairMode==='numbers'?'':deletePanel(count));
}
function deletePanel(count){
    return '<section class="seat-delete"><label>After removal<select id="afterDelete"><option value="keep">Keep other numbers</option>'+
        '<option value="close">Close gaps in affected rows</option></select></label>'+
        '<button class="danger seat-action" id="deleteChairs">'+icon('trash')+'Remove '+count+(count===1?' chair':' chairs')+'</button></section>';
}
function seatNumbersPanel(o,seats){
    const whole=chairMode==='numbers',column=chairMode==='column';
    const saved=whole?(focusChair?.zone?o.zoneNumbering?.[focusChair.zone]:o.seatNumbering):null;
    const sample=seats.reduce((a,b)=>SeatEditor.number(a)<=SeatEditor.number(b)?a:b);
    const rule={first:SeatEditor.number(sample),step:1,order:'number',rowOrder:'front',scope:'row',axis:'rows',...SeatEditor.style(sample),...(whole||column?{first:1,scope:'continuous',order:'left',axis:column?'columns':'rows',template:'{section}-{row}-{n}'}:{}),...saved};
    const options=(obj,v)=>Object.entries(obj).map(([k,title])=>'<option value="'+k+'" '+(String(v)===k?'selected':'')+'>'+title+'</option>').join('');
    const menu=(id,title,obj,v)=>'<label>'+title+'<select id="'+id+'">'+options(obj,v)+'</select></label>';
    const field=(id,title,v)=>'<label>'+title+'<input type="number" min="1" max="100000" id="'+id+'" value="'+v+'"></label>';
    const many=seats.some(s=>s.rowLabel!==seats[0].rowLabel);
    return '<section class="seat-numbers"><h4>Number '+seats.length+' seat'+(seats.length===1?'':'s')+'</h4>'+
        (whole?'<p>Click a starting chair or choose a direction. Counting wraps to the beginning.</p><button type="button" id="resetAnchor">Start automatically</button>':'')+
        '<div '+(many?'':'hidden')+'>'+
        menu('seatScope','Sequence',{row:'Restart in each row',continuous:'Continuous'},rule.scope)+
        '<div class="row">'+menu('seatAxis','Order',{rows:'Horizontal',columns:'Vertical'},rule.axis)+
        menu('rowOrder','First row',{front:'Front',back:'Back'},rule.rowOrder)+'</div></div>'+
        menu('seatOrder','Direction within each row',{left:'Left to right →',right:'Right to left ←',top:'Top to bottom ↓',bottom:'Bottom to top ↑',number:'Current number order',reverse:'Reverse number order'},rule.order)+
        '<div class="row">'+field('seatFirst','From',rule.first)+field('seatLast','To','')+'</div>'+
        '<div class="row">'+menu('seatStep','Count',{1:'Ascending','-1':'Descending'},rule.step)+
        menu('seatDigits','Minimum digits',{1:'1',2:'01',3:'001',4:'0001',5:'00001',6:'000001'},rule.digits)+'</div>'+
        '<label>Label pattern<input id="seatTemplate" maxlength="48" value="'+esc(rule.template)+'"></label>'+
        '<p>{section} = section name</p><p>{row} = row label · {n} = seat number</p><output id="seatPreview" aria-live="polite"></output>'+
        '<button class="primary seat-action" id="applySeatNumbers">Apply numbering</button></section>';
}
function numberingRule(){
    const o=current(),zone=chairMode==='numbers'&&focusChair?.zone;
    return {section:(zone&&standZones(o).find(z=>z.key===zone)?.name)||o.name,first:Number($('seatFirst').value),step:Number($('seatStep').value),order:$('seatOrder').value,
        scope:$('seatScope').value,rowOrder:$('rowOrder').value,axis:$('seatAxis').value,
        digits:Number($('seatDigits').value),template:$('seatTemplate').value.trim()};
}
function validateChairs(g,changes,removed=[]){
    const gone=new Set(removed);
    const rest=scene.flatMap(z=>z===g?[]:z.chairs.map(s=>seatLabel(z.o,z,s)));
    SeatEditor.validate(changes,g.chairs.filter(s=>!gone.has(s)),rest,s=>seatLabel(g.o,g,s));
}
function numberingPlan(seats,rule){
    const anchor=chairMode==='numbers'&&focusChair?.key?seats.find(s=>chairKey(s)===focusChair.key):null;
    return SeatEditor.plan(seats,rule,anchor);
}
function previewNumbers(changed){
    const g=scene.find(z=>z.o===current()),seats=selectedChairs(g);
    const rule=numberingRule(),preview=$('seatPreview');
    const sizes=new Map();
    for(const s of seats)sizes.set(s.rowLabel,(sizes.get(s.rowLabel)||0)+1);
    const reset=rule.scope==='row',span=(reset?Math.max(...sizes.values()):seats.length)-1;
    $('seatAxis').disabled=$('rowOrder').disabled=reset;
    if(reset){
        $('seatAxis').value=rule.axis='rows';
        $('rowOrder').value=rule.rowOrder='front';
    }
    if(changed==='seatLast'&&span){
        const end=Number($('seatLast').value);
        rule.step=end<rule.first?-1:1;
        $('seatStep').value=String(rule.step);
    }else if(!changed||['seatFirst','seatScope','seatStep'].includes(changed))
        $('seatLast').value=String(rule.first+rule.step*span);
    $('seatLast').readOnly=!span;
    numberPreview=null;
    try{
        if(Number($('seatLast').value)!==rule.first+rule.step*span)
            throw Error('Use a range of '+(span+1)+' numbers. Change From to calculate the end.');
        const plan=numberingPlan(seats,rule);
        validateChairs(g,plan);
        // A fresh panel shows committed numbers, including after a reverse
        // operation. Only preview a new sequence while editing the controls.
        if(changed)numberPreview=new Map(plan.map(p=>[chairKey(p.seat),String(p.number).padStart(rule.digits,'0')]));
        const sample=plan.slice(0,2).map(p=>p.label).join(' · ')+(plan.length>2?' … '+plan.at(-1).label:'');
        preview.textContent='Preview · '+sample+(reset&&new Set(sizes.values()).size>1?'\nRange shows the longest row.':
            !reset&&rule.axis==='columns'?'\nOne position per row, then the next column.':'');
        preview.className='';$('applySeatNumbers').disabled=false;
    }catch(error){
        preview.textContent=error.message;preview.className='seat-error';$('applySeatNumbers').disabled=true;
    }
    if(editing3&&changed)preview3.repaint();
    // Updating the text in place keeps the camera, cursor and form focus still.
    for(const el of map.querySelectorAll?.('[data-seat-text]')||[]){
        const seat=g.chairs[Number(el.dataset.seatText)];
        const n=displayNumber(seat);
        el.textContent=n;
        el.setAttribute('font-size',numberSize(seat,n));
    }
}
const displayNumber=s=>numberPreview?.get(chairKey(s))??String(s.number??s.c);
const numberSize=(s,n)=>Math.min(s.h*.64,s.w*1.4/n.length);
function commitChairChanges(g,changes,removed=[],rule){
    const o=g.o,edits={...o.chairEdits};
    try{validateChairs(g,changes,removed);}catch(error){return say(error.message);}
    for(const {seat,number,label} of changes){
        const key=chairKey(seat);
        edits[key]={...edits[key],number,label};
    }
    for(const s of removed)edits[chairKey(s)]={removed:true};
    change(()=>{
        o.chairEdits=edits;
        if(rule&&focusChair?.zone)o.zoneNumbering={...o.zoneNumbering,[focusChair.zone]:rule};
        else if(rule)o.seatNumbering=rule;
        if(removed.length)focusChair=null;
    });
}
function applySeatNumbers(o){
    const g=scene.find(z=>z.o===o),rule=numberingRule();
    try{commitChairChanges(g,numberingPlan(selectedChairs(g),rule),[],chairMode==='numbers'?rule:null);}
    catch(error){say(error.message);}
}
function renameChair(o){
    const g=scene.find(z=>z.o===o),seat=selectedChairs(g)[0];
    if(!seat)return;
    const number=seat.tableNum==null?Number($('chairNumber').value):seat.c;
    commitChairChanges(g,[{seat,number,label:$('chairLabel').value.trim()}]);
}
function deleteChairs(o){
    if(!o||!['seat','row','multi','column'].includes(chairMode))return;
    const g=scene.find(z=>z.o===o),removed=selectedChairs(g);
    if(!removed.length||removed.some(s=>s.tableNum!=null))return say('Select individual seats in a row.');
    if(removed.length===g.chairs.length&&!g.tables.length)return say('Keep at least one chair or remove the entire section.');
    try{
        const changes=$('afterDelete').value==='close'?SeatEditor.closeGaps(g.chairs,removed):[];
        if((changes.length||removed.length>1)&&!confirmStudio('Remove '+removed.length+' seats'+
            (changes.length?' and update '+changes.length+' numbers and labels in these rows':'')+'?'))return;
        commitChairChanges(g,changes,removed);
    }catch(error){say(error.message);}
}
function distributeSeats(o){
    const g=scene.find(z=>z.o===o),edits={...o.chairEdits};
    try{
        for(const {seat,dx,dy} of SeatEditor.distribute(selectedChairs(g))){
            const key=chairKey(seat),old=edits[key]||{};
            edits[key]={...old,dx:(old.dx||0)+dx,dy:(old.dy||0)+dy};
        }
        build({...o,chairEdits:edits});
    }catch(error){return say(error.message);}
    change(()=>o.chairEdits=edits);
}
function placeChair(o,p){
    const g=scene.find(g=>g.o===o);
    if(scene.reduce((n,z)=>n+z.chairs.length,0)>=5000)return say('This hall already has 5,000 seats.');
    const row=$('extraRow').value;
    const peers=g.chairs.filter(s=>s.tableNum==null&&s.rowLabel===row);
    const size=peers[0]?.w||g.chairs[0]?.w||18,h=peers[0]?.h||size;
    const delta=localDelta(o,p.x-o.x-o.w/2,p.y-o.y-o.h/2);
    const labels=new Set(scene.flatMap(z=>z.chairs.map(s=>seatLabel(z.o,z,s).toUpperCase())));
    const taken=new Set([...g.chairs.map(s=>s.rowLabel),...g.tables.map(t=>t.source?.label||t.label)]);
    let i=0,rowLabel=row;
    if(!rowLabel)do{rowLabel='X'+zonePrefix(o.id)+(++i)+'S';}while(taken.has(rowLabel));
    let c=Math.max(0,...peers.map(SeatEditor.number))+1;
    const style=peers.length?SeatEditor.style(peers.reduce((a,b)=>SeatEditor.number(a)<SeatEditor.number(b)?a:b)):{template:'{row}-{n}',digits:1};
    let label;
    try{
        do{label=SeatEditor.format({rowLabel},c,style);if(!labels.has(label.toUpperCase()))break;c++;}while(true);
    }catch(error){return say(error.message);}
    const extraKey='extra:'+((o.extraSeats?.length||0)+1);
    const s={extraKey,x:Math.round(o.w/2+delta.x-size/2),y:Math.round(o.h/2+delta.y-h/2),
        w:size,h,c,rowLabel,label,rotation:peers[0]?.layoutRotation??peers[0]?.rotation??0};
    if(rowLabel.length>8||s.label.length>16)return say('Choose a shorter row label.');
    const extraSeats=[...(o.extraSeats||[]),s];
    try{build({...o,extraSeats});}catch(err){return say(err.message);}
    chairMode='seat';focusChair={key:extraKey,row:chairRow(s)};
    change(()=>o.extraSeats=extraSeats);
}
function beginChairEdit(e,o,p){
    if(chairMode==='add')return placeChair(o,p);
    const index=e.target.closest('[data-chair]')?.dataset.chair;
    const g=scene.find(g=>g.o===o);
    const s=g.chairs[index];
    if(!s)return say('Pick a chair or switch to Section.');
    if(chairMode==='pricing')return pickZoneSeats(g,s);
    if(chairMode==='assignment')return trial.seats.has(chairKey(s))?trial.clickSeat(chairKey(s)):say('Pick a chair in this sales section.');
    if(chairMode==='numbers'){
        if(!selectedChairs(g).includes(s))return say('Pick a seat in this section.');
        focusChair={...focusChair,key:chairKey(s)};
        $('seatScope').value='continuous';
        return previewNumbers('seatScope');
    }
    const key=chairKey(s);
    let toggle=false;
    if(chairMode==='column'){
        if(s.tableNum!=null)return say('Use table numbering for chairs at a table.');
        const right=!!focusChair?.right;
        focusChair={key,right,keys:SeatEditor.column(g.chairs.filter(c=>c.tableNum==null),s,right).map(chairKey)};
    }else if(chairMode==='multi'){
        if(s.tableNum!=null)return say('Select loose seats. Use table controls for table chairs.');
        const keys=focusChair?.keys||[];
        toggle=keys.includes(key);
        focusChair={keys:toggle?keys:[...keys,key]};
    }else focusChair={key,row:chairRow(s)};
    drag={type:'chairs',start:p,before:snapshot(),original:o.chairEdits||{},toggle:toggle?key:null,
        keys:g.chairs.filter(s=>highlighted(o,s)).map(chairKey)};
    refresh();
}
function moveChairs(d,p){
    const o=current(),v=localDelta(o,p.x-d.start.x,p.y-d.start.y);
    if(!d.moved&&Math.hypot(v.x,v.y)<2)return;
    d.moved=true;
    const edits={...d.original};
    for(const key of d.keys){
        const old=d.original[key]||{};
        edits[key]={...old,dx:(old.dx||0)+Math.round(v.x),dy:(old.dy||0)+Math.round(v.y)};
    }
    try{build({...o,chairEdits:edits});o.chairEdits=edits;d.blocked=false;}
    catch(err){d.blocked=err.message;}
}
function baseLayout(o){
    const path=outline(o).map(([u,v])=>({x:u*o.w,y:v*o.h}));
    // Keep the full radius and stair widths when the imported drawing is
    // translated. Pixel snapping the vertices changes the centre of the arc.
    const exact=!o.angle&&o.points&&(o.tiering?.setting==='OUTDOOR'||o.kind==='stage');
    const result={path,points:path.map(p=>exact?{x:o.x+p.x,y:o.y+p.y}:rotate(o,p.x,p.y)),chairs:[],tables:[]};
    if(o.kind!=='section')return result;
    if(o.imported)return buildExisting(o,result);
    function fits(x,y,w,h){
        const rect=zoneRect(x,y,w,h);
        return insideZone(path,rect[0])&&!crossZone(path,rect);
    }
    const prefix=zonePrefix(o.id);
    if(table(o)&&o.manual){
        addGroups(o,result,o.manual);
    }else if(table(o)){
        const dx=(o.w-20)/o.cols,dy=(o.h-40)/o.rows;
        const size=Math.min(18,Math.floor(Math.min(dx,dy)/7));
        const width=Math.floor(Math.min(dx-2*size-30,(dy-2*size-30)*(o.pattern==='rect'?1.65:1)));
        const depth=o.pattern==='rect'?Math.round(width*.59):width;
        if(size<6||depth<20)throw Error('Enlarge this section or use fewer tables.');
        for(let r=0;r<o.rows;r++)for(let c=0;c<o.cols;c++){
            const batch=planTables({shape:{rect:'RECTANGLE',round:'CIRCLE',square:'SQUARE'}[o.pattern],
                columns:1,rows:1,size,chairs:o.chairs,width,depth,angle:0,prefix,first:r*o.cols+c+1,start:1,
                gapX:12,gapY:12,x:10+(c+.5)*dx-width/2-size-10,y:33+(r+.5)*dy-depth/2-size-10},
                {name:o.name,key:'s'+o.id},r*o.cols+c,new Set());
            const t=batch.tables[0];t.num=r*o.cols+c+1;
            if(!fits(t.x,t.y,t.w,t.d)||!batch.seats.every(s=>fits(s.x,s.y,s.w,s.h)))continue;
            result.tables.push(t);result.chairs.push(...batch.seats);
        }
    }else{
        const freeHeight=o.h-(o.reserve||0);
        const rise=o.pattern==='arc'?Math.abs(o.bend)*freeHeight/380:0;
        const dy=(freeHeight-44-rise)/o.rows;
        for(let r=0;r<o.rows;r++){
            const n=o.pattern==='fan'?Math.ceil(o.count*(.55+.45*(r+1)/o.rows)):o.count;
            const dx=(o.w-28)/o.count,size=Math.min(21,Math.floor(Math.min(dx,dy)*.73));
            if(size<5)throw Error('Enlarge this section or reduce the seat count.');
            let number=0;
            for(let c=0;c<n;c++){
                const u=(2*c+1)/n-1;
                const x=o.w/2+u*n*dx/2-size/2,y=34+dy*(r+.5)+rise*(o.bend<0?u*u:1-u*u)-size/2;
                if(!fits(x,y,size,size))continue;
                const rowLabel=prefix+(r+1);
                result.chairs.push({x,y,w:size,h:size,c:++number,rowLabel,label:rowLabel+'-'+number});
            }
        }
    }
    if(!table(o)&&o.manual)addGroups(o,result,o.manual);
    if(!result.chairs.length&&!result.tables.length)throw Error('No seats fit the outline.');
    numberStudioTables(result,o.numbering);
    return result;
}

const pts=p=>p.map(v=>v.x+','+v.y).join(' ');
function editingGuides(){
    if(drag?.type==='new'){
        if(tool==='gate')return venueGuides({...gatePlacement(drag.start,drag.end),kind:tool},objects,W,H);
        return venueGuides({...box(drag.start,drag.end),angle:0,kind:tool},objects,W,H);
    }
    const o=current();
    if(!o)return;
    if(drag?.type==='table'){
        const tables=scene.find(g=>g.o===o)?.tables||[];
        const boxes=tables.map(t=>{
            const p=rotate(o,t.x+t.w/2,t.y+t.d/2);
            return {x:p.x-t.w/2,y:p.y-t.d/2,w:t.w,h:t.d,angle:o.angle,kind:'table',name:t.display,num:t.num};
        });
        const active=boxes.find(t=>t.num===picked);
        if(active)return venueGuides(active,boxes,W,H);
    }
    if(drag?.type==='move'||rangeStart)return venueGuides(o,objects,W,H);
}
function guideOverlay(project,viewScale=1){
    if(!guides)return '';
    let html='<g pointer-events="none" aria-hidden="true">';
    for(const line of guides.lines){
        const a=project(line.a),b=project(line.b);
        const path='M'+a.x+' '+a.y+' L'+b.x+' '+b.y;
        const color=line.aligned?'#008b68':line.middle?'#9131c9':'#1866cf';
        const dash=line.aligned?'':line.middle?'3 5':'8 5';
        html+='<g '+(dash?'stroke-dasharray="'+dash+'"':'')+' opacity="'+(line.aligned?1:.8)+'">'+
            '<path d="'+path+'" stroke="white" stroke-width="3.5" vector-effect="non-scaling-stroke"/>'+
            '<path d="'+path+'" stroke="'+color+'" stroke-width="'+(line.aligned?2:1.25)+'" vector-effect="non-scaling-stroke"/></g>';
    }
    const unit=1/viewScale;
    const fmt=n=>Number(Math.abs(n).toFixed(2));
    for(const gap of guides.gaps){
        const a=project(gap.a),b=project(gap.b);
        const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
        if(!Number.isFinite(length))continue;
        const angle=Math.atan2(dy,dx)*180/Math.PI;
        const exact=Math.abs(gap.delta)<.001;
        const color=exact?'#00664f':'#794100';
        const measure=fmt(gap.gap)+' px';
        const offset=gap.ref+(exact?' ✓':' Δ '+(fmt(gap.delta)||'<0.01')+' px');
        const w=Math.max(76,offset.length*6.3+12),span=length*viewScale;
        const midX=(a.x+b.x)/2,midY=(a.y+b.y)/2;
        const horizontal=Math.abs(dx)>=Math.abs(dy);
        const shiftX=!horizontal&&span<54?w/2+10:0;
        const shiftY=horizontal&&span<w+16?-28:0;
        const arrow=Math.min(5,span/3);
        const path='M0 -6V6 M'+span+' -6V6 M0 0H'+span+' M'+arrow+' -3L0 0L'+arrow+' 3 M'+(span-arrow)+' -3L'+span+' 0L'+(span-arrow)+' 3';
        html+='<g transform="translate('+a.x+' '+a.y+') rotate('+angle+') scale('+unit+')" fill="none">'+
            '<path d="'+path+'" stroke="white" stroke-width="4"/><path d="'+path+'" stroke="'+color+'" stroke-width="2"/></g>'+
            '<g transform="translate('+midX+' '+midY+') scale('+unit+') translate('+shiftX+' '+shiftY+')" text-anchor="middle">'+
            '<rect x="'+(-w/2)+'" y="-18" width="'+w+'" height="36" fill="'+color+'" stroke="white" rx="7"/>'+
            '<text y="-3" fill="white" font-size="12" font-weight="700">'+measure+'</text>'+
            '<text y="11" fill="white" font-size="10">'+offset+'</text></g>';
    }
    return html+'</g>';
}
function guideHint(){
    if(!guides)return '';
    const p=guides.nearest;
    const angle=p?(gateTypes[p.name]?.title||p.name)+' · '+(p.angle===0?'Parallel':'Δ '+p.angle+'°')+' · ':'';
    return angle+'Green = aligned · Purple = center'+(drag?.type==='move'&&drag.handle==null&&drag.edge==null?' · Alt for free move':'');
}
let scale=1,scene=[],problem='',guides;
// Gate line and recess endpoints meet at the wall's centreline. Keep their
// full editing area even when the visible stroke is just a few pixels wide.
function studioGateMarkup(o,ink){
    const {w,h}=o,type=o.source?.objectType;
    const label=type&&o.name===type?'':o.name;
    const title=label||({GATE_LINE:'Gate line',GATE_RECESS:'Gate recess',SCREEN:'Screen',ENTRANCE:'Entrance'})[type]||'Gate';
    const hit='<title>'+esc(title)+'</title><rect width="'+w+'" height="'+h+'" fill="transparent"/>';
    if(type==='GATE_LINE'||type==='GATE_RECESS'){
        const d=type==='GATE_LINE'?'M0 '+h/2+'H'+w:'M0 0V'+h+'H'+w+'V0';
        return hit+'<path d="'+d+'" fill="none" stroke="'+ink+'" stroke-width="'+Math.min(6,h/2)+'" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    if(type==='GATE'&&!label){
        const size=Math.min(w,h)*.8;
        return hit+'<svg x="'+(w-size)/2+'" y="'+(h-size)/2+'" width="'+size+'" height="'+size+'" viewBox="0 0 40 40">'+
            '<path d="M5 36V14C5 -1 35 -1 35 14V36M2 36H10M30 36H38" fill="none" stroke="'+ink+'" stroke-width="3"/>'+
            '<path d="M20 35V14M13 21L20 14L27 21" stroke="#0b897b" fill="none" stroke-linecap="round" stroke-width="3"/></svg>';
    }
    const text=(type==='SCREEN'?'':'↑ ')+title,sz=Math.min(22,h*.54,w/(text.length*.68));
    return hit+'<rect width="'+w+'" height="'+h+'" rx="10" fill="#ecf6f5" stroke="'+ink+'" stroke-width="2"/>'+
        '<text x="'+w/2+'" y="'+(h/2+sz*.35)+'" font-size="'+sz+'" fill="'+ink+'" text-anchor="middle">'+esc(text)+'</text>';
}
function draw(){
    const w=map.clientWidth,h=map.clientHeight;
    scale=Math.max(.05,Math.min((w-50)/W,(h-130)/H))*zoom;
    map.setAttribute('viewBox',[W/2-w/2/scale-pan.x,H/2-h/2/scale-pan.y,w/scale,h/scale].join(' '));
    map.style.cursor=tool==='select'?'default':tool==='pan'?'grab':'crosshair';
    problem='';
    scene=objects.map(o=>{
        try{return {...build(o),o};}catch(err){problem=o.name+' · '+err.message;const g=build({...o,kind:'invalid'});return {...g,o,invalid:true};}
    });
    const legacyArena=objects.some(o=>o.source?.objectType==='SCREEN'&&o.name==='BOOTH');
    for(const [i,g] of scene.entries()){
        if(g.o.tiering?.mode==='TERRACE'||canEditSeats(g.o)&&(g.o.tiering?.mode==='TIERED'||legacyArena&&g.o.imported)){
            layoutSeatingTiers(g,g.o.tiering,legacyArena);
            if(g.levels?.some((l,i)=>l.height>300||i&&l.height<=g.levels[i-1].height)){
                problem=g.o.name+' · Heights must increase from front to back and stay within 300 px.';g.invalid=true;
            }
        }
        const conflict=numberingError(g);
        if(conflict){problem=g.o.name+' · '+conflict;g.invalid=true;}
        if(g.points.some(p=>p.x<0||p.y<0||p.x>W||p.y>H)||g.o.kind==='gate'&&(g.o.x<0||g.o.y<0)){
            problem=(g.o.kind==='gate'?gateLabel(g.o)||gateTitle(g.o):g.o.name)+' is outside the room.';g.invalid=true;
        }
        for(const other of scene.slice(0,i)){
            if(g.o.unassigned||other.o.unassigned||g.o.source?.objectType||other.o.source?.objectType)continue;
            if(g.o.imported&&other.o.imported&&(!g.o.source.points?.length||!other.o.source.points?.length))continue;
            if(crossZone(g.points,other.points)||insideZone(g.points,other.points[0])||insideZone(other.points,g.points[0])){
                problem=g.o.name+' overlaps '+other.o.name;g.invalid=other.invalid=true;
            }
        }
    }
    let html='<rect width="'+W+'" height="'+H+'" fill="#ffffffc0" stroke="#d7dce8" stroke-width="2" rx="16"/>';
    // Captions are presentation only; never include the identifier in the saved name.
    const zones=scene.filter(g=>g.o.kind==='section'&&!g.o.unassigned);
    const captions=HallSectionIdentity.captions(zones.map(({o})=>({
        id:sectionIds['s'+o.id]??o.source?.id,name:o.name
    })));
    zones.forEach((g,i)=>g.caption=captions[i]);
    let seats=0,tables=0,sections=new Set(zones.flatMap(g=>g.chairs.map(s=>s.zoneKey)).filter(Boolean)).size,general=0;
    for(const {o,path,chairs,tables:groups,invalid,caption,levels,radial} of scene){
        const active=o.id===selected,ink=invalid?'#cd3852':o.color;
        const {w,h}=o;
        html+='<g data-object="'+o.id+'" transform="translate('+o.x+' '+o.y+') rotate('+o.angle+' '+w/2+' '+h/2+')">';
        if(o.kind==='section'){
            seats+=chairs.length;tables+=groups.length;if(!o.unassigned&&!o.standKey)sections++;
            html+='<polygon '+(o.unassigned?'pointer-events="none" ':'')+'points="'+pts(path)+'" fill="'+ink+'" fill-opacity=".085" stroke="'+ink+'" stroke-width="'+(active?3:1.3)+'"/>';
            const capacity=o.source?.bookingMode==='GENERAL_ADMISSION'?o.source.capacity||0:0;
            general+=capacity;
            const inventory=sectionInventory(o,chairs);
            const levelsText=levels?levels.length+' tiers':'';
            const label=[caption||o.name, levelsText && (window.AdminLanguage?.t(levelsText) ?? levelsText),
                window.AdminLanguage?.t(inventory) ?? inventory].filter(Boolean).join(' · ');
            if(capacity&&levels&&o.tiering?.setting==='INDOOR'){
                for(let i=1;i<levels.length;i++){
                    const edge=path.slice(0,path.length/2).map((a,j)=>{
                        const b=path.at(-1-j);
                        return {x:a.x+(b.x-a.x)*i/levels.length,y:a.y+(b.y-a.y)*i/levels.length};
                    });
                    html+='<polyline points="'+pts(edge)+'" fill="none" stroke="'+ink+'" stroke-opacity=".45" stroke-width="2"/>';
                }
            }
            if(radial&&capacity){
                const a=radial.sweep/2,depth=(radial.outer-radial.inner)/levels.length;
                const lines=levels.map((_,i)=>{
                    const r=radial.inner+(i+.5)*depth,dx=r*Math.sin(a),y=radial.cy-o.y-r*Math.cos(a),x=radial.cx-o.x;
                    return 'M'+(x-dx)+' '+y+'A'+r+' '+r+' 0 0 1 '+(x+dx)+' '+y;
                });
                html+='<path d="'+lines.join(' ')+'" fill="none" stroke="'+ink+'" stroke-width="'+depth*.62+'" stroke-opacity=".64"/>';
            }
            const width=Math.max(1,w-16),fit=label.length*12>width?' textLength="'+width+'" lengthAdjust="spacingAndGlyphs"':'';
            if(radial){
                // Follow the outside of the bank instead of covering its last row.
                const gap=Math.min(26,...zones.filter(z=>z.radial?.inner>radial.outer).map(z=>z.radial.inner-radial.outer));
                const size=Math.min(15,gap*.64),r=radial.outer+gap*.24,a=radial.sweep/2;
                const x=radial.cx-o.x,y=radial.cy-o.y-r*Math.cos(a),dx=r*Math.sin(a),id='arc-caption-'+o.id;
                if(size>=7){
                    html+='<path id="'+id+'" d="M'+(x-dx)+' '+y+' A'+r+' '+r+' 0 0 1 '+(x+dx)+' '+y+'" fill="none"/>'+
                        '<text pointer-events="none" font-weight="600" fill="'+ink+'" font-size="'+size+'" text-anchor="middle"'+fit+'>'+
                        '<textPath href="#'+id+'" startOffset="50%">'+esc(label)+'</textPath></text>';
                }
            }else if(chairMode==='section'||capacity)html+='<text x="'+w/2+'" y="24" fill="'+ink+'" font-size="20" text-anchor="middle"'+fit+'>'+esc(label)+'</text>';
            for(const t of groups){
                html+='<rect'+rotationAttr(t,t.d)+' data-table="'+t.num+'" x="'+t.x+'" y="'+t.y+'" width="'+t.w+'" height="'+t.d+'" fill="'+(active&&picked===t.num?'#ffe6a4':'white')+'" stroke="'+ink+'" stroke-width="2" rx="'+(t.shape==='CIRCLE'?t.w/2:7)+'"/><text text-anchor="middle" fill="'+ink+'" x="'+(t.x+t.w/2)+'" y="'+(t.y+t.d/2+6)+'" font-size="17">'+esc(t.display)+'</text>';
            }
            for(const [index,s] of chairs.entries()){
                const sim=active&&trial,key=sim&&chairKey(s),color=sim&&trial.color(key);
                html+='<rect '+(sim?'class="trial-chair" ':'')+'data-chair="'+index+'" '+(highlighted(o,s)?'stroke="#ff7900" stroke-width="3" ':'')+rotationAttr(s,s.h)+' x="'+s.x+'" y="'+s.y+'" width="'+s.w+'" height="'+s.h+'" rx="'+s.w*.32+'" fill="'+(color||!invalid&&s.zoneColor||ink)+'"'+(sim&&!color?' fill-opacity=".45"':'')+'>'+
                    (sim?'<title>'+esc(trial.title(key))+'</title>':s.zoneName?'<title>'+esc(s.zoneName)+'</title>':'')+'</rect>';
                if(active&&(s.tableNum==null||trial)&&chairMode!=='section'&&(s.w*scale>10||highlighted(o,s))){
                    const n=displayNumber(s);
                    html+='<text data-seat-text="'+index+'" text-anchor="middle" x="'+(s.x+s.w/2)+'" y="'+(s.y+s.h*.69)+'" fill="white" font-size="'+numberSize(s,n)+'">'+n+'</text>';
                }
                if(active&&picked!=null&&picked===s.tableNum)html+='<text pointer-events="none" text-anchor="middle" x="'+(s.x+s.w/2)+'" y="'+(s.y+s.h*.71)+'" fill="white" font-size="'+s.h*.7+'">'+esc(s.display)+'</text>';
            }
        }else if(o.kind==='stage'){
            const stageY=o.pattern==='runway'&&!o.points ? .29 : path.length===8&&path[0].y>0 ? .79 : .52;
            html+='<polygon '+(o.unassigned?'pointer-events="none" ':'')+'points="'+pts(path)+'" fill="'+ink+'"/><text x="'+w/2+'" y="'+(h*stageY)+'" text-anchor="middle" font-size="'+Math.min(23,w/6,h*.3)+'" letter-spacing="2" fill="white">'+esc(o.name.toUpperCase())+'</text>';
        }else{
            html+=studioGateMarkup(o,ink);
        }
        if(active&&picked!=null){
            const t=groups.find(g=>g.num===picked);
            if(t)html+='<rect x="'+(t.x-6)+'" y="'+(t.y-6)+'" width="'+(t.w+12)+'" height="'+(t.d+12)+'" rx="10" fill="none" stroke="#b36a00" stroke-width="3" pointer-events="none"/>';
        }
        if(active&&tool==='select'&&picked==null&&chairMode==='section'){
            html+=stageHandles(o,path,9);
            html+='<rect x="-5" y="-5" width="'+(w+10)+'" height="'+(h+10)+'" fill="none" stroke="#6248df" stroke-width="2" stroke-dasharray="8 5"/>';
            for(const [i,[x,y]] of [[0,0],[w,0],[w,h],[0,h]].entries())html+='<rect data-handle="'+i+'" x="'+(x-8)+'" y="'+(y-8)+'" width="16" height="16" rx="3" fill="white" stroke="#6248df" stroke-width="3"/>';
        }
        html+='</g>';
    }
    if(poly.length)html+='<polyline points="'+pts(poly)+'" fill="#7965dd30" stroke="#6948d8" stroke-width="4"/>'+poly.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="7" fill="#6248df"/>').join('');
    if(drag?.type==='new'&&tool==='gate')html+='<polygon points="'+pts(gateCorners(gatePlacement(drag.start,drag.end)))+'" stroke="#6747da" stroke-width="3" fill="#6747da20"/>';
    else if(drag?.type==='new')html+='<rect x="'+Math.min(drag.start.x,drag.end.x)+'" y="'+Math.min(drag.start.y,drag.end.y)+'" width="'+Math.abs(drag.start.x-drag.end.x)+'" height="'+Math.abs(drag.start.y-drag.end.y)+'" stroke="#6747da" stroke-width="3" fill="#6747da20"/>';
    guides=editingGuides();
    map.innerHTML=html+guideOverlay(p=>p,scale);
    $('stats').innerHTML='<button id="roomSize" title="Resize room">'+W+' × '+H+'</button><em>·</em><b>'+sections+'</b> sections <em>·</em> <b>'+tables+'</b> tables <em>·</em> <b>'+seats+'</b> seats'+(general?'<em>·</em><b>'+general+'</b> GA':'');
    $('scale').textContent=Math.round(zoom*100)+'%';
    $('hint').textContent=problem||guideHint()||(tool==='polygon'?'Click corners · Enter to finish · Esc to cancel':tool==='select'?'Drag to move · Scroll to zoom':tool==='pan'?'Drag the canvas':tool==='gate'?gateHint():'Drag a rectangle to place');
    $('hint').style.color=problem?'#b92448':'';
    $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
}
function numberingPanel(o,g){
    if(!g?.tables.length)return '';
    const r=o.numbering||{},n=g.tables.length,first=r.first||1;
    const options=(values,value)=>Object.entries(values).map(([key,title])=>'<option value="'+key+'" '+(value===key?'selected':'')+'>'+title+'</option>').join('');
    const field=(id,label,value)=>'<label>'+label+'<input type="number" id="'+id+'" min="1" max="99999" value="'+value+'"></label>';
    return '<h4>Numbering · '+n+' tables</h4><label>Table order<select id="axis">'+
        options({horizontal:'Horizontal · rows',vertical:'Vertical · columns'},r.axis)+'</select></label>'+
        '<div class="row">'+field('firstTable','From',first)+field('lastTable','To',first+(r.reverse?1-n:n-1))+'</div>'+
        '<label>First chair · front is top<select id="corner">'+options({TL:'Front left',TR:'Front right',BR:'Back right',BL:'Back left'},r.corner)+'</select></label>'+
        '<label>Chair direction<select id="direction">'+options({cw:'Clockwise',ccw:'Counterclockwise'},r.ccw?'ccw':'cw')+'</select></label>'+
        field('chairFirst','First number per table',r.chairFirst||1)+
        '<button class="border" id="applyNumbers">Apply numbering</button><p>Order follows the section before rotation. Select a table to edit individual labels.</p>';
}
function labelPanel(o,g){
    const t=g.tables.find(t=>t.num===picked);
    const chairs=g.chairs.filter(s=>s.tableNum===picked).sort((a,b)=>a.c-b.c);
    const custom=o.numbering?.labels?.[picked]||{};
    const input=(slot,name,value,limit)=>'<label>'+name+'<input data-slot="'+slot+'" maxlength="'+limit+'" placeholder="'+name+'" value="'+esc(value||'')+'"></label>';
    return '<h3>Table '+esc(t.display)+'</h3>'+input(0,'Table '+t.sequence,custom.table,7-zonePrefix(o.id).length)+
        '<div class="layouts">'+chairs.map(s=>input(s.slot,'Chair '+s.c,custom.seats?.[s.slot],7)).join('')+'</div>'+
        '<button id="saveLabels" class="border">Apply labels</button><p>Leave blank for automatic numbering.</p>';
}
function numberingError(g){
    const tables=new Set(),chairs=new Set();
    for(const t of g.tables){
        const key=t.display.toUpperCase();
        if(t.sequence<1||t.sequence>99999)return 'Adjust the table range.';
        if(tables.has(key))return 'Duplicate table '+t.display+' in this section.';
        tables.add(key);
    }
    for(const s of g.chairs)if(s.tableNum!=null){
        const key=s.tableNum+':'+s.display.toUpperCase();
        if(chairs.has(key))return 'Duplicate chair '+s.display+' at the same table.';
        chairs.add(key);
    }
    return '';
}
function applyNumbers(o,individual){
    const rules=structuredClone(o.numbering||{});
    const g=scene.find(g=>g.o===o);
    if(individual){
        const custom={seats:{}};
        for(const field of $('inspector').querySelectorAll('[data-slot]')){
            const v=field.value.trim();
            if(!v)continue;
            if(field.dataset.slot==='0')custom.table=v;
            else custom.seats[field.dataset.slot]=v;
        }
        (rules.labels??={})[picked]=custom;
    }else{
        const first=Number($('firstTable').value),last=Number($('lastTable').value),chairFirst=Number($('chairFirst').value);
        if(![first,last,chairFirst].every(v=>Number.isInteger(v)&&v>0&&v<=99999)||Math.abs(last-first)+1!==g.tables.length)
            return say('Use a continuous range of '+g.tables.length+' tables and positive chair numbers.');
        Object.assign(rules,{first,reverse:last<first,axis:$('axis').value,corner:$('corner').value,ccw:$('direction').value==='ccw',chairFirst});
    }
    const error=numberingError(build({...o,numbering:rules}));
    if(error)return say(error);
    change(()=>o.numbering=rules);
}
// Stand parameters are per section. Only the seats define capacity and booking identity.
const standDefaults={rows:5,count:18,mode:'TIERED',setting:'INDOOR',angle:0,base:8,rise:8};
const standPlan=({mode,setting,angle,base,rise,heights})=>({mode,setting,angle,base,rise,heights:{...heights}});
function exportTiering(o){
    if(o.source?.bookingMode==='GENERAL_ADMISSION'&&['TERRACE','AUTO'].includes(o.tiering?.mode))return o.tiering;
    if(!canEditSeats(o))return;
    if(o.tiering?.mode==='TIERED')return {...o.tiering,angle:degrees(o.tiering.angle+o.angle)};
    if(o.tiering)return o.tiering;
    if(o.angle&&o.imported){
        const g=scene.find(group=>group.o===o);
        if(g?.tierPlan)return {...editableStand(g),angle:degrees(g.tierPlan.angle+o.angle)};
    }
    // New flat sections in an old arena must never be promoted by the legacy viewer rule.
    if(!o.imported&&objects.some(s=>s.source?.objectType==='SCREEN'&&s.name==='BOOTH'))return {mode:'FLAT'};
}
function standControls(o,g){
    if(o?.tiering?.mode==='TERRACE'&&o.tiering.setting==='INDOOR'&&(o.auditoriumRole||o.points?.length>4))
        return '<h3>General admission</h3><p>'+o.source.capacity+' places · '+Object.keys(o.tiering.heights).length+
            ' rows. Tickets are sold by quantity.</p><button class="border" id="editAuditorium">Edit auditorium</button>';
    if(o?.source?.bookingMode==='GENERAL_ADMISSION'&&o.tiering?.setting!=='OUTDOOR'&&o.points?.length===4){
        const t=o.tiering?.mode==='TERRACE'?o.tiering:null;
        const field=(key,label,value,min,max)=>'<label>'+label+'<input data-terrace="'+key+'" type="number" min="'+min+'" max="'+max+'" required value="'+value+'"></label>';
        return '<h3>General admission</h3><p>Tickets are sold by quantity. A terrace has no numbered chairs.</p>'+
            field('rows','Indoor steps · 0 for flat',t?Object.keys(t.heights).length:0,0,30)+
            (t?field('capacity','Capacity',o.source.capacity,1,10000000)+field('base','First height',t.base,0,200)+field('rise','Step rise',t.rise,1,40):'');
    }
    if(o?.tiering?.mode==='TERRACE')return '<h3>General admission</h3><p>'+o.source.capacity+' places · '+
        Object.keys(o.tiering.heights).length+' rows. Tickets are sold by quantity.</p><button class="border" id="editAmphitheatre">Edit amphitheatre</button>';
    const placing=!o;
    if(!placing&&(!canEditSeats(o)||g.tables.length||!o.imported&&table(o)))return '';
    const t=placing?standDefaults:g.tierPlan||o.tiering;
    const raised=t?.mode==='TIERED';
    const mode=(value,name)=>'<button data-stand="'+value+'" aria-pressed="'+(raised===value)+'" class="'+(raised===value?'active':'')+'">'+name+'</button>';
    const title=placing?'<h3>Create a stand</h3><p>Click the floor to place it, or drag to size it. Each seat gets a number.</p>':
        '<label>Seating height</label><div class="layouts">'+mode(false,'Flat')+mode(true,'Stand')+'</div>';
    if(!raised)return title;
    const field=(key,label,n,min,max)=>'<label>'+label+'<input type="number" data-stand-field="'+key+'" min="'+min+'" max="'+max+'" value="'+Math.round(n)+'" required></label>';
    const row=(a,b)=>'<div class="row">'+a+b+'</div>';
    const levels=g?.levels||[],reflow=o?.imported;
    const n=placing?t.rows:reflow?levels.length:o.rows;
    const count=placing?t.count:reflow?Math.max(1,...levels.map(l=>l.seats)):o.count;
    const seats=placing?n*count:g.chairs.length;
    const top=Math.round(levels.at(-1)?.height??(t.base+(n-1)*t.rise));
    const settings=['INDOOR','OUTDOOR'].map((s,i)=>'<button class="'+(s===t.setting?'active':'')+'" data-setting="'+s+'" aria-pressed="'+(s===t.setting)+'">'+(i?'Outdoor':'Indoor')+'</button>').join('');
    const qty=row(field('rows','Levels',n,1,60),field('count','Seats / level',count,1,100));
    const summary='<div class="stand-summary">'+icon('stand')+'<span><b>'+seats+' seats</b> · '+(placing?n:levels.length)+' levels<br>Top level '+top+' px</span></div>';
    const sizes=g?.radial?'<button class="border" id="editAmphitheatre">Edit amphitheatre</button>':reflow?'<details class="stand-sizes"><summary>Resize seating grid</summary>'+qty+
        '<p>Evenly space seats within each block. Review any removals before saving.</p><button class="border" id="resizeStand">Resize rows</button></details>':qty;
    const heading=degrees(t.angle+(o?.angle||0));
    const direction=({0:'↑ Top',90:'→ Right','-90':'← Left','-180':'↓ Bottom'})[heading]||heading+'°';
    const flip='<button class="border stand-flip" id="flipStand" title="Reverse front and back">Front '+direction+' · Flip</button>';
    const vertical=row(field('base','First level (px)',t.base,0,200),field('rise','Step rise (px)',t.rise,1,40));
    const custom=levels.length?'<details class="stand-heights" '+(Object.keys(t.heights||{}).length?'open':'')+'><summary>Individual level heights</summary>'+
        levels.map((l,i)=>'<label>Level '+(i+1)+' · '+l.seats+' seats<input type="number" min="0" max="300" data-level="'+(i+1)+'" placeholder="'+Math.round(t.base+i*t.rise)+'" value="'+(t.heights?.[i+1]??'')+'"></label>').join('')+
        '<p>Clear a height to use the regular step rise.</p></details>':'';
    return title+'<div class="stand-options"><div class="layouts">'+settings+'</div>'+summary+sizes+vertical+(g?.radial?'':flip)+custom+'</div>';
}
// Existing sections keep their saved seats until the administrator explicitly
// requests a new grid. Preserve matching slots, including custom labels and IDs.
function resizeSavedStand(o,g){
    const rows=Number(document.querySelector('[data-stand-field="rows"]').value);
    const count=Number(document.querySelector('[data-stand-field="count"]').value);
    const levels=g.levels;
    if(!levels?.length||!Number.isInteger(rows)||rows<1||rows>60||!Number.isInteger(count)||count<1||count>100)
        return say('Use 1–60 levels and 1–100 seats per level.');
    if(scene.reduce((n,s)=>n+(s===g?0:s.chairs.length),0)+rows*count>5000)return say('Keep the hall within 5,000 seats.');
    const t=editableStand(g),angle=t.angle;
    const shape=g.path.map(p=>localDelta({angle},p.x,p.y));
    const minY=Math.min(...shape.map(p=>p.y)),maxY=Math.max(...shape.map(p=>p.y));
    const pitch=(maxY-minY-12)/rows;
    const loose=[],labels=new Set(scene.flatMap(s=>s.chairs.map(c=>seatLabel(s.o,s,c).toUpperCase())));
    const rowNames=new Set(g.chairs.map(s=>s.rowLabel));
    let uid=0;
    for(let i=0;i<rows;i++){
        const blocks=levels[Math.min(i,levels.length-1)].blocks;
        if(count<blocks.length)return say('Keep at least one seat per block.');
        for(const [j,{members}] of blocks.entries()){
            const n=Math.floor(count/blocks.length)+(j<count%blocks.length?1:0);
            const first=members[0],last=members.at(-1);
            const pad=first.seat.w/2;
            const step=(last.u-first.u+2*pad)/n;
            const size=Math.floor(Math.min(first.seat.w,pitch*.78,step*.96));
            if(size<5)return say('Enlarge the stand or choose fewer seats.');
            let rowLabel=first.seat.rowLabel;
            if(i>=levels.length){
                do{rowLabel='R'+zonePrefix(o.id)+(++uid);}while(rowNames.has(rowLabel));
                rowNames.add(rowLabel);
            }
            let number=i<levels.length?Math.max(...members.map(m=>m.seat.number??m.seat.c)):0;
            for(let k=0;k<n;k++){
                const old=i<levels.length&&members[k]?.seat;
                let seat;
                if(old)seat={...old,rotation:old.layoutRotation??old.rotation};
                else{
                    let label;
                    do{label=rowLabel+'-'+(++number);}while(labels.has(label.toUpperCase()));
                    if(rowLabel.length>8||label.length>16)return say('Use a shorter row label.');
                    labels.add(label);
                    seat={rowLabel,c:number,label,rotation:angle};
                }
                const p=localDelta({angle:-angle},first.u-pad+(k+.5)*step,minY+6+(i+.5)*pitch);
                Object.assign(seat,{x:Math.round(p.x-size/2),y:Math.round(p.y-size/2),w:size,h:size});
                delete seat.layoutRotation;delete seat.elevation;delete seat.extraKey;
                loose.push(seat);
            }
        }
    }
    const patch={loose,tiering:t,extraSeats:[],chairEdits:{}};
    try{const candidate=build({...o,...patch});checkPlacement(candidate,candidate.chairs);}
    catch(err){return say('This grid does not fit the outline. Try fewer seats or a rectangular stand.');}
    change(()=>Object.assign(o,patch));
}
function editableStand(g){
    const t=g?.tierPlan||g?.o.tiering;
    // Old arenas used a fractional pitch. Keep it until the first explicit edit.
    if(t?.mode==='TIERED')return {...standPlan(t),base:Math.round(t.base),rise:Math.max(1,Math.round(t.rise))};
    return standPlan(standDefaults);
}
function setStand(o,update){
    if(!o){Object.assign(standDefaults,update);refresh();return;}
    const g=scene.find(z=>z.o===o);
    if(!canEditSeats(o)||g.tables.length)return;
    const tiering=update.mode==='FLAT'?{mode:'FLAT'}:{...editableStand(g),...update};
    if(tiering.mode==='FLAT'&&o.standKey&&(o.zones.length>1||
        objects.some(other=>other!==o&&other.zones?.some(z=>z.key===o.zones[0].key))))
        return say('Keep one independent sales section on this stand before flattening it.');
    change(()=>{
        if(tiering.mode==='FLAT'&&o.standKey){
            const z=o.zones[0];
            o.sectionSlot=z.key;o.name=z.name;o.color=z.color;
            if(o.imported)o.source={...z.source,points:o.source.points};
            for(const s of o.loose||[]){delete s.zoneKey;delete s.zoneColor;delete s.zoneName;}
            for(const edit of Object.values(o.chairEdits||{}))delete edit.zoneKey;
            delete o.standKey;delete o.zones;
        }
        if(tiering.mode==='TIERED'&&o.imported&&!g.chairs.length){
            // Empty sections from older hall forms have an outline but no generated grid.
            o.imported=false;o.pattern='straight';delete o.manual;delete o.loose;
            o.rows=standDefaults.rows;o.count=standDefaults.count;
        }
        o.tiering=tiering;
    });
}
function editStandField(input,o){
    if(!input.checkValidity()){refresh();return;}
    const field=input.dataset.standField,n=Number(input.value);
    if(input.dataset.level){
        const level=input.dataset.level,heights=editableStand(scene.find(g=>g.o===o)).heights;
        if(input.value==='')delete heights[level];else heights[level]=n;
        return setStand(o,{heights});
    }
    if(field==='rows'||field==='count'){
        if(!o)return setStand(null,{[field]:n});
        if(o.imported)return; // Resize only on explicit confirmation.
        if(scene.reduce((total,g)=>total+(g.o===o?0:g.chairs.length),0)+n*(field==='rows'?o.count:o.rows)>5000){
            say('Keep the hall within 5,000 seats.');refresh();return;
        }
        return change(()=>o[field]=n);
    }
    setStand(o,{[field]:n});
}
function refresh(){
    numberPreview=null;
    draw();
    updatePreview();
    document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===tool));
    const o=current();
    const panel=chairPanel(o,scene.find(g=>g.o===o));
    let content=panel||'<h4>Properties</h4>';
    if(tool==='stand'){
        content='<h4>Tiered seating</h4>'+standControls(null,null);
    }else if(tool==='gate'){
        content+=gatePicker();
    }else if(editingRoom){
        content+='<h3>Room size</h3><button id="autoRoom" class="border" aria-pressed="'+autoRoom+'">Auto fit · '+(autoRoom?'On':'Off')+'</button><p>Auto fit leaves 40 px around the layout. Applying a manual size turns it off.</p>'+
        '<div class="row"><label>Width (px)<input type="number" id="roomW" value="'+W+'" min="320" max="12000"></label><label>Height (px)<input type="number" id="roomH" min="240" max="12000" value="'+H+'"></label></div>'+
        '<div class="layouts"><button id="grow">+25% space</button><button id="applyRoom" class="primary">Apply size</button></div>';
    }else if(panel&&chairMode!=='section'){
        // Keep section-level actions out of chair and row modes.
    }else if(o&&picked!=null&&scene.find(g=>g.o===o)?.tables.some(t=>t.num===picked)){
        const t=tableSpecs(o,scene.find(g=>g.o===o)).find(t=>t.num===picked);
        content+='<button id="parent">← '+esc(o.name)+'</button>'+salesPanel(o,t,scene.find(g=>g.o===o).tables.length)+
        '<p>Drag the tabletop to move it with its chairs.</p><label>Shape<select id="tableType">'+
        ['CIRCLE','RECTANGLE','SQUARE'].map((type,i)=>'<option value="'+type+'" '+(type===t.shape?'selected':'')+'>'+['Round','Rectangle','Square'][i]+'</option>').join('')+
        '</select></label>'+(t.count?'<label>Chairs<input type="number" min="1" max="100" required id="tableCount" value="'+t.count+'"></label>':'')+
        '<label>Width (px)<input type="number" min="20" max="600" id="tableWidth" value="'+t.w+'"></label>'+
        labelPanel(o,scene.find(g=>g.o===o))+
        '<div class="layouts"><button id="addOne">+ Table</button><button id="delete" class="danger">Remove table</button></div>';
    }else if(o){
        const prop=(key,label,min,max,type='number')=>'<label>'+label+'<input data-field="'+key+'" type="'+type+'" value="'+esc(o.kind==='gate'&&key==='name'?gateLabel(o):o[key])+'" min="'+min+'" max="'+max+'" maxlength="26"></label>';
        const row=(...parts)=>'<div class="row">'+parts.join('')+'</div>';
        content+='<div class="row"><h3>'+(o.standKey?'Stand':{section:'Section',gate:gateTitle(o),stage:'Stage'}[o.kind])+'</h3><div class="space"></div><button id="copy" title="Duplicate">'+icon('copy')+'</button><button id="delete" class="danger" title="Remove">'+icon('trash')+'</button></div>'+prop('name',o.kind==='gate'?'Label (optional)':o.standKey?'Stand name':'Name',0,0,'text');
        if(o.kind==='gate'){
            content+=row(prop('w','Width (px)',20,600),prop('h','Depth (px)',20,600));
            content+='<button id="anotherGate" class="border">+ Add entrance piece</button>';
        }
        if(o.kind==='section'){
            if(!o.standKey)content+='<div class="swatches">'+colors.map(c=>'<button title="'+c+'" data-color="'+c+'" style="background:'+c+';color:'+c+'" class="'+(c===o.color?'chosen':'')+'"></button>').join('')+'</div>';
            const group=scene.find(g=>g.o===o);
            const stand=['TIERED','TERRACE'].includes((group.tierPlan||o.tiering)?.mode);
            content+=standControls(o,group);
            if(!stand&&o.source?.bookingMode!=='GENERAL_ADMISSION')content+='<div class="layouts"><button class="active" id="addOne">+ Table</button><button id="packOne">Add & arrange</button></div><p>Drag a tabletop with its chairs. Add &amp; arrange reflows this section.</p>';
            content+=numberingPanel(o,scene.find(g=>g.o===o));
            if(o.manual&&!o.imported)content+='<button class="border" id="resetGrid">Reset to generated seating</button>';
            if(!stand&&!o.manual&&!o.imported){
            content+='<label>Seating layout</label><div class="layouts">'+Object.entries({straight:'Rows',arc:'Curved',fan:'Fan',round:'Round',rect:'Rectangle',square:'Square'}).map(([k,v])=>'<button class="'+(k===o.pattern?'active':'')+'" data-pattern="'+k+'">'+icon(['round','rect','square'].includes(k)?'tables':'seats')+v+'</button>').join('')+'</div>';
            content+=row(prop('rows','Rows',1,20),table(o)?prop('cols','Tables / row',1,12):prop('count','Seats / row',1,60));
            if(table(o))content+=prop('chairs','Chairs / table',2,16);
            if(o.pattern==='arc')content+=prop('bend','Curvature',-100,100,'range');
            }
        }
        if(o.kind==='stage')content+='<p>Drag an orange dot to stretch one edge. White corners resize the whole stage.</p><div class="layouts">'+['runway','flat','bow'].map((k,i)=>'<button data-pattern="'+k+'" class="'+(k===o.pattern&&!o.points?'active':'')+'">'+['Runway','Rectangle','Curved'][i]+'</button>').join('')+'</div>';
        if(o.kind!=='gate')content+='<button id="shape" class="border" style="margin-top:12px;width:100%">'+icon('polygon')+'Redraw outline</button>';
        content+=prop('angle','Rotation · '+o.angle+'°',-180,180,'range');
    }else content+='<button class="border" id="roomEdit">Resize room</button><h3>Pick an object</h3><p>Select a section to change its layout, or draw a new one with the tools on the left.</p>';
    $('inspector').innerHTML=content;
    if(content.includes('id="seatPreview"'))previewNumbers();
    if(o?.imported){
        for(const id of ['copy','resetGrid','packOne'])$(id)?.remove();
        if(o.source?.bookingMode==='GENERAL_ADMISSION'||o.unassigned)$('addOne')?.remove();
    }
    $('layers').innerHTML='<h4>Layers</h4>'+scene.map(g=>{
        const name=g.o.kind==='gate'?gateLabel(g.o):g.caption||g.o.name;
        const label=name?'<span translate="no">'+esc(name)+'</span>':g.o.kind==='gate'?esc(gateTitle(g.o)):'';
        return '<button data-layer="'+g.o.id+'" class="'+(g.o.id===selected?'active':'')+'"><span class="dot" style="background:'+g.o.color+'"></span>'+label+'<span class="space"></span><span class="muted">'+(g.o.kind==='section'?esc(sectionInventory(g.o,g.chairs)):'')+'</span></button>';
    }).join('');
}

$('layers').onclick=e=>{const b=e.target.closest('[data-layer]');if(b){selected=Number(b.dataset.layer);choose('select');}};
$('stats').onclick=()=>choose('room');
function remove(){
    if(chairMode!=='section')return deleteChairs(current());
    if(picked!=null&&current()){
        const o=current(),manual=tableSpecs(o,scene.find(g=>g.o===o)).filter(t=>t.num!==picked);
        if(!manual.length&&table(o)&&!o.imported)return say('Keep one table or remove the whole section.');
        const numbering=structuredClone(o.numbering);
        if(numbering?.labels)delete numbering.labels[picked];
        commitGroup(o,{manual:manual.length||o.imported?manual:undefined,reserve:manual.length?o.reserve:0,numbering},null);
        return;
    }
    if(current())change(()=>{objects=objects.filter(o=>o.id!==selected);selected=null;});}
let redraw=false;
$('inspector').onclick=e=>{
    const b=e.target.closest('button'),o=current();if(!b)return;
    if(b.id==='autoRoom')return change(()=>{autoRoom=!autoRoom;});
    if(b.id==='grow')return resizeRoom(Math.round(W*1.25),Math.round(H*1.25));
    if(b.id==='applyRoom')return resizeRoom(Number($('roomW').value),Number($('roomH').value));
    if(b.id==='roomEdit')return choose('room');
    if(b.id==='anotherGate')return choose('gate');
    if(gateTypes[b.dataset.gateType]){gateType=b.dataset.gateType;return choose('gate');}
    if(b.dataset.setting)return setStand(o,{setting:b.dataset.setting});
    if(b.id==='flipStand'){
        const t=o?editableStand(scene.find(g=>g.o===o)):standDefaults;
        return setStand(o,{angle:degrees(t.angle+180)});
    }
    if(!o)return;
    if(b.dataset.stand)return setStand(o,{mode:b.dataset.stand==='true'?'TIERED':'FLAT'});
    if(b.id==='resizeStand')return resizeSavedStand(o,scene.find(g=>g.o===o));
    if(b.id==='editAmphitheatre')return configureAmphitheatre();
    if(b.id==='editAuditorium')return configureAuditorium();
    if(b.dataset.chairMode){
        if(tool!=='select')choose('select');
        chairMode=b.dataset.chairMode;focusChair=null;picked=null;
        if(chairMode==='pricing'){
            zoneAxis='column';zoneTarget='';newZoneName='';
            newZoneColor=colors.find(c=>!standZones(o).some(z=>z.color===c))||colors[0];
        }
        trial=chairMode==='assignment'?createTrial(o):null;refresh();return;
    }
    if(b.dataset.zoneAxis){zoneAxis=b.dataset.zoneAxis;return refresh();}
    if(b.id==='zoneAll'||b.dataset.zone){
        if(b.dataset.zone)zoneTarget=b.dataset.zone;
        const g=scene.find(z=>z.o===o);
        focusChair={keys:g.chairs.filter(s=>!b.dataset.zone||(s.zoneKey??sectionSlot(o))===zoneTarget).map(chairKey)};
        return refresh();
    }
    if(b.id==='assignZone'||b.id==='editZone')return applyZone(o,b.id==='assignZone');
    if(b.dataset.trial&&trial)return trial.action(b.dataset.trial);
    if(b.id==='resetAnchor'){focusChair={zone:focusChair?.zone};return previewNumbers('resetAnchor');}
    if(b.id==='clearSeats'){focusChair=null;return refresh();}
    if(b.id==='deleteChairs')return deleteChairs(o);
    if(b.id==='distributeSeats')return distributeSeats(o);
    if(b.id==='applySeatNumbers')return applySeatNumbers(o);
    if(b.id==='applyRow')return applyRowLayout(o);
    if(b.id==='rowTable'){
        const s=selectedRow(scene.find(g=>g.o===o))[0];
        if(s?.tableNum!=null){picked=s.tableNum;chairMode='section';focusChair=null;refresh();}
        return;
    }
    if(b.id==='applyChair')return renameChair(o);
    if(b.id==='applyNumbers'||b.id==='saveLabels')return applyNumbers(o,b.id==='saveLabels');
    if(b.id==='sectionSales'||b.id==='enableSale')return updateTableSale(o,b.id);
    if(b.id==='parent')return choose('select');
    if(b.id==='resetGrid')return change(()=>{delete o.manual;delete o.reserve;});
    if(b.id==='addOne'||b.id==='packOne')return addTableHere(o,b.id==='packOne');
    if(b.id==='delete')return remove();
    if(b.id==='shape'){choose('polygon');redraw=true;return;}
    change(()=>{
        if(b.id==='copy'){
            if(o.imported)return;
            const copy=structuredClone(o);copy.x+=35;copy.y+=35;copy.id=next++;
            if(copy.kind==='gate'&&copy.source){
                const {objectType,shape,objectHeight,layoutZ}=copy.source;
                const label=gateLabel(o);
                copy.name=label?label+' copy':objectType;
                copy.source={objectType,shape,objectHeight,layoutZ,slotKey:'gate:'+copy.id,label:label?copy.name:null};
            }else{
                delete copy.source;
                if(copy.kind!=='section')copy.name+=' copy';
            }
            if(copy.kind==='section'){
                delete copy.sectionSlot;
                const remap=new Map();
                if(copy.standKey){
                    copy.standKey=newStandKey();
                    copy.zones=copy.zones.map(z=>{
                        const key='s'+next++;
                        remap.set(z.key,key);
                        return {key,name:z.name,color:z.color};
                    });
                }
                copy.tableSeed=newTableKey();
                for(const spec of copy.manual||[])if(spec.sale)spec.sale.tableKey=newTableKey();
                // A copied section gets its own row namespace; labels must be hall-unique.
                const old=zonePrefix(o.id),prefix=zonePrefix(copy.id);
                const rename=r=>r.startsWith('X'+old)?'X'+prefix+r.slice(old.length+1):prefix+r.slice(old.length);
                for(const s of copy.extraSeats||[]){
                    s.rowLabel=rename(s.rowLabel);
                    s.label=s.rowLabel+'-'+s.c;
                }
                if(copy.chairEdits)copy.chairEdits=Object.fromEntries(Object.entries(copy.chairEdits)
                    .map(([key,{dx,dy,number,removed,assignmentBlock,assignmentPosition,zoneKey}])=>[key.replace('row:'+old,'row:'+prefix),{dx,dy,number,removed,assignmentBlock,assignmentPosition,zoneKey:remap.get(zoneKey)}]));
            }
            objects.push(copy);selected=copy.id;
        }
        if(b.dataset.color)o.color=b.dataset.color;
        if(b.dataset.pattern){
            const was=table(o);o.pattern=b.dataset.pattern;
            if(!was&&table(o)&&o.manual){delete o.manual;delete o.reserve;}
            if(o.kind==='stage')delete o.points;
            else if(was!==table(o))o.rows=table(o)?2:5;
        }
    });
};
let rangeStart;
$('inspector').oninput=e=>{
    if(!zoneTarget&&e.target.id==='zoneName')newZoneName=e.target.value;
    if(!zoneTarget&&e.target.id==='zoneColor')newZoneColor=e.target.value;
    if(e.target.dataset?.trialField&&trial){
        trial.field(e.target.dataset.trialField,e.target.value);
        $('inspector').querySelector('.trial-result')?.remove();
        $('inspector').querySelector('[data-trial="run"]')?.removeAttribute('disabled');
        draw();if(editing3)preview3.repaint();
        return;
    }
    if(e.target.id==='chairLabel')e.target.dataset.manual='true';
    if(e.target.id==='chairNumber'&&!$('chairLabel').dataset.manual){
        const s=selectedChairs(scene.find(z=>z.o===current()))[0];
        try{$('chairLabel').value=SeatEditor.format(s,Number(e.target.value),SeatEditor.style(s));}
        catch{/* Keep the last valid label while typing. */}
    }
    if(e.target.closest('.seat-numbers'))return previewNumbers(e.target.id);
    if(e.target.type!=='range')return;
    rangeStart??=snapshot();current()[e.target.dataset.field]=Number(e.target.value);draw();
    if(editing3)preview3.repaint();
};
$('inspector').onchange=e=>{
    if(e.target.id==='splitFee')return;
    const t=e.target,o=current();
    if(t.id==='zoneTarget'){zoneTarget=t.value;return refresh();}
    if(t.id==='trialZone'){trial=createTrial(o,t.value);return refresh();}
    if(t.dataset.terrace&&o?.source?.bookingMode==='GENERAL_ADMISSION'){
        if(!t.checkValidity())return refresh();
        const key=t.dataset.terrace,n=t.valueAsNumber;
        if(key==='capacity')return change(()=>o.source.capacity=n);
        const cfg=o.tiering?.mode==='TERRACE'?o.tiering:null;
        const {base,rise,rows}={base:cfg?.base??8,rise:cfg?.rise??8,rows:Object.keys(cfg?.heights||{}).length,[key]:n};
        if(base+(rows-1)*rise>300){say('Keep the top step at or below 300.');return refresh();}
        const heights=Object.fromEntries(Array.from({length:rows},(_,i)=>[i+1,base+rise*i]));
        return change(()=>o.tiering=rows?{mode:'TERRACE',setting:'INDOOR',angle:0,base,rise,heights}:{mode:'AUTO'});
    }
    if(t.dataset.standField||t.dataset.level)return editStandField(t,o);
    if(t.id==='numberZone'){focusChair={zone:t.value};return refresh();}
    if(t.id==='columnSide'){focusChair={keys:[],right:t.value==='right'};return refresh();}
    if(t.id==='pickChairRow'){
        const s=scene.find(z=>z.o===o).chairs.find(s=>s.tableNum==null&&s.rowLabel===t.value);
        focusChair=s?{key:chairKey(s),row:chairRow(s)}:null;
        return refresh();
    }
    if(t.id==='rowShape'){
        if($('rowBendField'))$('rowBendField').style.display=t.value==='arc'?'block':'none';
        return;
    }
    if(t.id==='firstTable'){
        const n=scene.find(g=>g.o===o).tables.length;
        $('lastTable').value=Number(t.value)+(o.numbering?.reverse?1-n:n-1);
        return;
    }
    if(o&&picked!=null&&['hasChairs','guestCapacity','sellingMode','ticketMode'].includes(t.id)){
        if(!t.checkValidity()){refresh();return;}
        return updateTableSale(o,t.id,t.value);
    }
    if(o&&picked!=null&&['tableType','tableCount','tableWidth'].includes(t.id)){
        if(!t.checkValidity()){refresh();return;}
        const manual=structuredClone(tableSpecs(o,scene.find(g=>g.o===o))),spec=manual.find(s=>s.num===picked);
        if(spec.members){spec.original=spec.members;delete spec.members;}
        if(spec.count)spec.count=Number($('tableCount').value);
        spec.shape=$('tableType').value;
        spec.w=Number($('tableWidth').value);spec.d=spec.shape==='RECTANGLE'?Math.max(20,Math.round(spec.w*.6)):spec.w;
        if(!commitGroup(o,{manual},picked))refresh();
        return;
    }
    if(!o||!t.dataset.field)return;
    if(t.type==='range'){remember(rangeStart||snapshot());rangeStart=null;refresh();return;}
    if(o.kind==='gate'&&o.source&&t.dataset.field==='name'&&t.checkValidity()){
        change(()=>{
            o.source.label=t.value.trim()||null;
            o.name=o.source.label||o.source.objectType;
        });
        return;
    }
    if(!t.checkValidity()||!t.value.trim()){refresh();return;}
    change(()=>o[t.dataset.field]=t.type==='text'?t.value.trim():Number(t.value));
};
function point(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse());}
function box(a,b){
    return {x:Math.round(Math.min(a.x,b.x)),y:Math.round(Math.min(a.y,b.y)),w:Math.round(Math.abs(b.x-a.x)),h:Math.round(Math.abs(b.y-a.y))};
}
function insert(bounds,kind,pattern,points){
    // Reuse the original ID of an empty full-room placeholder from the old form.
    const placeholder=tool==='stand'&&scene.length===1&&scene[0];
    const reuse=placeholder&&canEditSeats(placeholder.o)&&!placeholder.chairs.length&&!placeholder.tables.length&&
        placeholder.o.imported&&placeholder.o.source?.shapeKind==='RECTANGLE'&&
        placeholder.o.x===0&&placeholder.o.y===0&&placeholder.o.w===W&&placeholder.o.h===H;
    const old=kind==='stage'?objects.find(o=>o.kind==='stage'):reuse?placeholder.o:null;
    const o=old||create(kind,0,0,0,0,kind==='gate'?'Entrance':kind==='stage'?'Stage':'Section '+zonePrefix(next),pattern,kind==='stage'?'#30364c':colors[next%colors.length]);
    if(!old)objects.push(o);
    Object.assign(o,bounds,{points,angle:0,pattern});
    if(kind==='gate'){
        const spec=gateTypes[gateType];
        o.name=spec.label||gateType;
        o.angle=bounds.angle||0;
        o.color='#475268';
        o.source={objectType:gateType,slotKey:'gate:'+o.id,shape:'RECTANGLE',objectHeight:spec.height,layoutZ:0,label:spec.label||null};
    }
    if(kind==='section'){
        o.cols=Math.max(1,Math.floor(o.w/150));o.rows=Math.max(1,Math.min(12,Math.floor((o.h-25)/(table(o)?150:40))));
        o.count=Math.min(60,Math.max(1,Math.floor(o.w/33)));
        if(tool==='stand'){
            if(old){o.imported=false;delete o.manual;delete o.loose;}
            else o.name='Stand '+zonePrefix(o.id);
            o.tiering=standPlan(standDefaults);
            separateStand(o);
            o.rows=standDefaults.rows;
            o.count=standDefaults.count;
        }
    }
    selected=o.id;
}
function finish(){
    if(poly.length<3)return say('Choose at least three corners.');
    const xs=poly.map(p=>p.x),ys=poly.map(p=>p.y);
    const bounds=box({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)});
    if(bounds.w<50||bounds.h<50)return say('Draw a larger outline.');
    const points=poly.map(p=>[(p.x-bounds.x)/bounds.w,(p.y-bounds.y)/bounds.h]);
    try{zoneBoundary({outline:'custom',sketch:points,name:'Outline'},0,0,bounds.w,bounds.h);}
    catch(err){return say(err.message);}
    change(()=>{
        if(redraw&&current())Object.assign(current(),bounds,{points,angle:0});
        else insert(bounds,'section','straight',points);
    });
    choose('select');
}
map.onpointerdown=e=>{
    if(tool!=='polygon')map.setPointerCapture(e.pointerId);
    beginEdit(e,point(e));
};
function beginEdit(e,p){
    if(drag)return;
    if(tool==='polygon'){
        if(poly.length>=3&&Math.hypot(p.x-poly[0].x,p.y-poly[0].y)<15/scale)finish();
        else{poly.push({x:Math.round(p.x),y:Math.round(p.y)});draw();}
        return;
    }
    const group=e.target.closest('[data-object]');
    if(tool==='select'&&chairMode!=='section'&&e.button!==1){
        if(!group||Number(group.dataset.object)!==selected)return say('Click inside the selected section or press Esc.');
        return beginChairEdit(e,current(),p);
    }
    if(tool==='tables'&&group){
        const o=objects.find(s=>s.id===Number(group.dataset.object));
        if(o?.kind==='section'){
            const delta=localDelta(o,p.x-o.x-o.w/2,p.y-o.y-o.h/2);
            selected=o.id;choose('select');
            addTableHere(o,false,{x:o.w/2+delta.x,y:o.h/2+delta.y});return;
        }
    }
    if(tool==='pan'||e.button===1||tool==='select'&&!group){
        if(tool==='select'){selected=null;picked=null;editingRoom=false;refresh();}
        drag={type:'pan',x:e.clientX,y:e.clientY,prev:{...pan}};return;
    }
    const before=snapshot();
    if(tool!=='select'){drag={type:'new',start:p,end:p,before};return;}
    selected=Number(group.dataset.object);picked=null;editingRoom=false;
    const target=e.target.closest('[data-table]');
    if(target&&!e.shiftKey){
        const o=current(),g=scene.find(s=>s.o===o);
        picked=Number(target.dataset.table);
        const manual=tableSpecs(o,g),orig=manual.find(s=>s.num===picked);
        drag={type:'table',start:p,before,manual,orig,parent:selected};
        refresh();return;
    }
    drag={type:'move',edge:e.target.dataset.edge,start:p,orig:{...current()},before,handle:e.target.dataset.handle};refresh();
};
map.onpointermove=e=>{if(drag)moveEdit(e,point(e));};
function moveEdit(e,p){
    const d=drag;
    if(d.type==='pan')pan={x:d.prev.x+(e.clientX-d.x)/scale,y:d.prev.y+(e.clientY-d.y)/scale};
    if(d.type==='new')d.end=p;
    if(d.type==='chairs')moveChairs(d,p);
    if(d.type==='table'){
        const o=current(),delta=localDelta(o,p.x-d.start.x,p.y-d.start.y);
        const x=Math.round(d.orig.x+delta.x),y=Math.round(d.orig.y+delta.y);
        const other=d.manual.find(s=>s.num!==picked&&Math.abs(s.x-x)<s.w/2&&Math.abs(s.y-y)<s.d/2);
        const manual=d.manual.map(s=>s.num===picked?{...s,x:other?.x??x,y:other?.y??y}:
            s===other?{...s,x:d.orig.x,y:d.orig.y}:s);
        try{build({...o,manual});o.manual=manual;d.blocked=false;}
        catch{d.blocked=true;}
    }
    if(d.type==='move'){
        const o=current(),a=d.orig,dx=p.x-d.start.x,dy=p.y-d.start.y;
        if(d.edge!=null){
            const next=stretchEdge(a,Number(d.edge),localDelta(a,dx,dy));
            if(next){if(!next.points)delete o.points;Object.assign(o,next);}
        }else if(d.handle==null){
            o.x=Math.round(a.x+dx);o.y=Math.round(a.y+dy);
            if(!e.altKey){
                const snap=venueGuides(o,objects,W,H,true);
                o.x+=snap.dx;o.y+=snap.dy;
            }
        }
        else{
            const angle=a.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
            const u=[0,3].includes(+d.handle)?-1:1,v=+d.handle<2?-1:1;
            const resize=(value,min)=>o.kind==='gate'?Math.max(20,Math.min(600,Math.round(value))):Math.max(min,Math.round(value));
            o.w=resize(a.w+u*(dx*c+dy*s),60);o.h=resize(a.h+v*(dy*c-dx*s),40);
            const x=u*(o.w-a.w)/2,y=v*(o.h-a.h)/2;
            o.x=Math.round(a.x+(a.w-o.w)/2+x*c-y*s);o.y=Math.round(a.y+(a.h-o.h)/2+x*s+y*c);
        }
    }
    draw();
};
map.onpointerup=()=>{
    if(!drag)return;
    const d=drag;drag=null;
    if(d.type==='chairs'&&d.toggle&&!d.moved){
        focusChair.keys=focusChair.keys.filter(key=>key!==d.toggle);
        if(!focusChair.keys.length)focusChair=null;
    }
    if(d.type==='chairs'&&d.blocked){
        ({objects,selected,W,H,autoRoom}=JSON.parse(d.before));say(d.blocked);
    }
    if(d.type==='table'&&d.blocked){
        ({objects,selected,W,H,autoRoom}=JSON.parse(d.before));selected=objects.find(o=>o.id===d.parent).id;
        say('No space here. Drop on another table to swap, or enlarge the section.');
    }
    if(d.type==='new'){
        if(tool==='gate')insert(gatePlacement(d.start,d.end),'gate','gate');
        else{
            const b=box(d.start,d.end);
            const kind=tool==='stage'?'stage':'section';
            if(tool==='stand'){
                const {rows,count,base,rise}=standDefaults;
                if(base+rise*(rows-1)>300||scene.reduce((n,g)=>n+g.chairs.length,0)+rows*count>5000)
                    return say('Keep the top level within 300 px and the hall within 5,000 seats.');
                if(b.w<5&&b.h<5)Object.assign(b,{w:count*28+28,h:rows*32+44});
                if(b.w<count*7+28||b.h<rows*7+44)return say('Drag a larger area or reduce the number of seats.');
            }else if(b.w<50||b.h<35)Object.assign(b,kind==='stage'?{w:400,h:120}:{w:340,h:230});
            insert(b,kind,tool==='tables'?'round':tool==='stage'?'flat':tool==='section'?'arc':'straight');
        }
    }
    if(d.before&&!d.blocked&&!(d.type==='table'&&d.blocked===undefined))remember(d.before);
    if(d.type==='new')choose('select');else refresh();
};
map.onpointercancel=()=>{if(drag?.before)({objects,selected,W,H,autoRoom}=JSON.parse(drag.before));drag=null;refresh();};
function magnify(f,e){
    const p=e&&point(e);zoom=Math.max(.35,Math.min(5,zoom*f));draw();
    if(e){const q=point(e);pan.x+=q.x-p.x;pan.y+=q.y-p.y;draw();}
}
map.onwheel=e=>{e.preventDefault();magnify(e.deltaY>0?.89:1.125,e);};
$('plus').onclick=()=>magnify(1.2);$('minus').onclick=()=>magnify(1/1.2);
$('fit').onclick=()=>{pan={x:0,y:0};zoom=1;draw();};
$('undo').onclick=()=>back(undo,redo);$('redo').onclick=()=>back(redo,undo);
document.addEventListener('keydown',e=>{
    if(e.target.matches('input,select')||($('view').open&&!editing3))return;
    if(editing3&&e.key==='Escape')e.preventDefault();
    if(e.key==='Escape'){map.onpointercancel();choose('select');}
    if(tool==='polygon'&&e.key==='Enter'){e.preventDefault();finish();}
    if(e.key==='Delete')remove();
    if(e.ctrlKey&&['z','y'].includes(e.key)){e.preventDefault();$(e.key==='z'?'undo':'redo').click();}
});

let sectionIds={};
function exportDraft(slots){
    if(problem)throw Error(problem);
    const seats=[],layoutObjects=[],sections=[],stands=[],soldZones=new Set();
    let stagePoints=[],baseRow=0;
    for(const g of scene)for(const s of g.chairs)if(s.source)baseRow=Math.max(baseRow,s.source.rowIndex);
    for(const {o,chairs,tables,points} of scene){
        function item(x,y,w,h,rotation=0){
            const v=localDelta({angle:-o.angle},x+w/2-o.w/2,y+h/2-o.h/2);
            const angle=o.angle+rotation;
            return {layoutX:Math.round(o.x+(o.w-w)/2+v.x),layoutY:Math.round(o.y+(o.h-h)/2+v.y),
                layoutWidth:w,rotationDegrees:Math.abs(angle)<=180?angle:degrees(angle)};
        }
        function object(type,label,shape,x,y,w,h){
            if(w>600||h>600)throw Error('Reduce the size of '+label+' to 600 px or less.');
            layoutObjects.push({...item(x,y,w,h),objectType:type,shape,label,layoutDepth:h,objectHeight:40,layoutZ:0});
        }
        if(o.kind==='stage'){stagePoints=points;continue;}
        if(o.kind==='gate'&&o.source){
            const {objectType,shape,label,objectHeight,layoutZ,slotKey}=o.source;
            slots?.layoutObjects.push(slotKey);
            layoutObjects.push({...item(0,0,o.w,o.h),objectType,shape,objectHeight,layoutZ,
                label:o.name===(label||objectType)?label:o.name,layoutDepth:o.h});
            continue;
        }
        if(o.kind==='gate'){slots?.layoutObjects.push('gate:'+o.id);object('GATE',o.name,'RECTANGLE',0,0,o.w,o.h);continue;}
        const clientKey=o.unassigned?'':sectionSlot(o);
        if(o.standKey){
            if(!o.name?.trim()||tables.length||!chairs.length)throw Error('Give every stand a name and numbered seats.');
            stands.push({key:o.standKey,name:o.name,points,tiering:exportTiering(o)});
            for(const z of o.zones){
                if(soldZones.has(z.key)||!chairs.some(s=>s.zoneKey===z.key))continue;
                if(!z.name?.trim())throw Error('Give each sales section a name.');
                soldZones.add(z.key);slots?.sections.push(z.key);
                sections.push({name:z.name,clientKey:z.key,bookingMode:'SEATED',shapeKind:'POLYGON',
                    currency:z.source?.currency,serviceFeePerTicket:z.source?.serviceFeePerTicket,
                    tiering:{mode:'FLAT'},color:z.color,points:[]});
            }
        }else if(!o.unassigned){
            if(!o.name?.trim())throw Error('Give each section a name.');
            slots?.sections.push(clientKey);
            const src=o.source||{};
            sections.push({name:o.name,clientKey,bookingMode:src.bookingMode||'SEATED',shapeKind:src.shapeKind||'POLYGON',
                currency:src.currency,capacity:src.capacity,serviceFeePerTicket:src.serviceFeePerTicket,
                tiering:exportTiering(o),color:o.color,points:o.imported&&!o.points?src.points:points});
        }
        const rows=new Map();
        const error=numberingError({tables,chairs});
        if(error)throw Error(o.name+' · '+error);
        const keys=new Map();
        const sales=new Map(tableSpecs(o,{tables,chairs}).filter(t=>t.sale).map(t=>[t.num,t.sale]));
        for(const t of tables){
            const key=t.keepLabel?t.source.label:zonePrefix(o.id)+':'+t.display;
            if(!t.keepLabel&&key.length>8)throw Error('Shorten table label '+t.display);
            keys.set(t.num,key);
            slots?.layoutObjects.push(t.source?.slotKey||clientKey+':table:'+t.num);
            if(t.source){
                const {layoutZ,objectHeight}=t.source;
                layoutObjects.push({...item(t.x,t.y,t.w,t.d,t.rotation),layoutDepth:t.d,objectType:'TABLE',
                    shape:t.shape,label:key,layoutZ,objectHeight});
            }else object('TABLE',key,t.shape,t.x,t.y,t.w,t.d);
            const sale=sales.get(t.num);
            if(sale){
                const count=chairs.filter(c=>c.tableNum===t.num).length;
                Object.assign(layoutObjects.at(-1),sale,{sectionKey:clientKey,guestCapacity:count||sale.guestCapacity});
            }
        }
        for(const seat of chairs){
            const rowLabel=seat.source&&tables.some(t=>t.num===seat.tableNum&&t.keepLabel)?
                seat.source.rowLabel:keys.get(seat.tableNum);
            const s=seat.keepLabel?{...seat,rowLabel:seat.source.rowLabel,label:seat.source.label}:
                rowLabel?{...seat,rowLabel,label:rowLabel+'-'+seat.display}:seat;
            if(!rows.has(s.rowLabel))rows.set(s.rowLabel,s.source?.rowIndex??++baseRow);
            slots?.seats.push(s.source?.slotKey||clientKey+':'+chairKey(seat));
            seats.push({...item(s.x,s.y,s.w,s.h,s.layoutRotation??s.rotation),layoutHeight:s.h,label:s.customLabel||s.label,rowLabel:s.rowLabel,
                rowIndex:s.source?.rowIndex??rows.get(s.rowLabel),seatNumber:s.number??s.c,...physicalOrder(s),
                ...(sales.has(seat.tableNum)?{tableKey:sales.get(seat.tableNum).tableKey}:{}),
                ...(o.standKey?{standKey:o.standKey,sectionName:s.zoneName,sectionKey:s.zoneKey}:
                    {...(s.source?.standKey?{standKey:''}:{}),sectionName:o.unassigned?s.source?.sectionName||null:o.name,sectionKey:clientKey})});
        }
    }
    if(new Set(seats.map(s=>s.label.toUpperCase())).size!==seats.length)throw Error('Use distinct full seat labels.');
    if(seats.length>5000||layoutObjects.length>1000||sections.length>500)throw Error('Use up to 5,000 seats, 500 sections and 1,000 objects.');
    return {schema:'event-ticketing.hall-layout',schemaVersion:1,layoutWidth:W,layoutHeight:H,venueStyle:venueStyle(),stagePoints,sections,seats,layoutObjects,stands};
}
$('download').onclick=()=>{
    try{
        const data=exportDraft(),a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
        a.download='venue-studio.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(e){say(e.message);}
};
// Keep unsaved objects in editor coordinates; viewing must not mutate the draft.
// Poster selection is local to this preview and never edits the event or hall.
const posterSelect=$('eventPoster'),posterFile=$('posterFile'),host3=$('scene3');
let objectUrl=null,posterRevision=0,eventsLoaded=false;
const apiOrigin=location.port==='18764'?'http://127.0.0.1:8082':location.origin;
function showPoster(src,message=''){
    const revision=++posterRevision;
    host3.classList.remove('withPoster');
    host3.style.removeProperty('--poster');
    $('posterNote').textContent=message;
    if(!src)return;
    const image=new Image();
    image.onload=()=>{
        if(revision!==posterRevision)return;
        host3.style.setProperty('--poster','url('+JSON.stringify(image.src)+')');
        host3.classList.add('withPoster');
    };
    image.onerror=()=>{
        if(revision===posterRevision)$('posterNote').textContent='Image unavailable';
    };
    image.src=src;
}
function selectPoster(){
    const option=posterSelect.selectedOptions[0];
    if(option.value==='file')return showPoster(objectUrl);
    const src=option.dataset.src;
    showPoster(src,!src&&option.value?'No poster for this event':'');
}
posterSelect.onchange=selectPoster;
$('choosePoster').onclick=()=>posterFile.click();
posterFile.onchange=()=>{
    const file=posterFile.files[0];
    if(!file)return;
    posterFile.value='';
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)){
        $('posterNote').textContent='Choose a PNG, JPEG or WebP image.';return;
    }
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=URL.createObjectURL(file);
    let local=posterSelect.querySelector('option[value="file"]');
    if(!local){local=new Option('Local image','file');posterSelect.add(local);}
    local.translate=false;
    local.textContent=file.name;posterSelect.value='file';selectPoster();
};
async function loadPosters(){
    if(eventsLoaded)return;
    eventsLoaded=true;
    try{
        const response=await fetch(apiOrigin+'/api/events/available',{credentials:'omit',signal:AbortSignal.timeout(6000)});
        if(!response.ok)throw Error('Events unavailable');
        const events=await response.json();
        const requested=new URLSearchParams(location.search).get('eventId');
        let initial=null;
        for(const event of events){
            const opt=new Option(event.name,String(event.id));
            opt.translate=false;
            if(event.imageUrl){
                try{
                    const url=new URL(event.imageUrl,apiOrigin);
                    if(url.pathname.startsWith('/uploads/'))opt.dataset.src=apiOrigin+url.pathname;
                }catch{ /* This event can still use a local image. */ }
            }
            posterSelect.add(opt);
            if(requested===opt.value||(!requested&&!initial&&opt.dataset.src))initial=opt;
        }
        if(initial&&!posterSelect.value){posterSelect.value=initial.value;selectPoster();}
    }catch{
        eventsLoaded=false;
        if(!objectUrl)$('posterNote').textContent='Events unavailable · Choose a local image';
    }
}

let preview3=null,editing3=false,lastModel='',cameraHelp='',dragHeight=0;
const side=$('inspector').parentElement;
function modelKey(){return JSON.stringify([W,H,objects]);}
function updatePreview(){
    if(!editing3||!preview3)return;
    const nextModel=modelKey();
    if(nextModel!==lastModel){
        preview3.sync(W,H,scene);
        lastModel=nextModel;
    }
    $('undo3').disabled=!undo.length;
    $('redo3').disabled=!redo.length;
    for(const b of $('editTools3').querySelectorAll('[data-action]'))
        b.classList.toggle('active',b.dataset.action===(editingRoom?'room':tool));
    preview3.repaint();
}
function editStatus(msg,error=false){
    $('help3').textContent=msg;
    $('help3').classList.toggle('error',error);
}
function setEditMode(enabled){
    if(!preview3)return;
    if(drag)map.onpointercancel();
    editing3=enabled;
    $('view').classList.toggle('editing',enabled);
    $('editMode3').textContent=enabled?'View mode':'Edit room';
    $('editMode3').setAttribute('aria-pressed',String(enabled));
    const slot=enabled?$('side3'):side;
    slot.append($('inspector'),$('layers'));
    preview3.editing(enabled?editBridge:null);
    if(enabled){choose('room');}
    else {choose('select');editStatus(preview3.tips?.()||cameraHelp);}
}
$('editMode3').onclick=()=>setEditMode(!editing3);
$('editTools3').onclick=e=>{
    if(drag)return;
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.action)choose(b.dataset.action);
    else if(b.id==='finish3')finish();
    else if(b.id==='undo3')back(undo,redo);
    else if(b.id==='redo3')back(redo,undo);
};
const editBridge={
    orbitAt(e){return tool==='select'&&!e.target.closest('[data-object]');},
    start(e,world){
        const h=tool==='select'&&chairMode!=='add'?Number(e.target.closest('[data-height]')?.dataset.height||0):0;
        const p=world(e,h);
        if(!p)return;
        dragHeight=h;

        beginEdit(e,p);
        preview3.repaint();
    },
    move(e,world){
        if(!drag)return;
        const p=world(e,dragHeight);
        if(p){moveEdit(e,p);preview3.repaint();}
    },
    end(){if(drag)map.onpointerup();},
    cancel(){map.onpointercancel();},
    paint(svg,project){
        let html='';
        const coords=(points,height)=>pts(points.map(p=>project(p,height)));
        const activeTool=tool==='select';
        svg.style.cursor=activeTool?'default':'crosshair';
        for(const g of scene){
            const {o,points,invalid}=g,active=o.id===selected;
            const h=o.kind==='stage'?24:o.kind==='gate'?18:0;
            const color=invalid?'#c6273e':active?'#5b34ef':'#664e3b';
            const boundary=coords(points,h);
            html+='<g data-object="'+o.id+'" data-height="'+h+'">'+
                '<polygon '+(o.unassigned?'pointer-events="none" ':'')+'points="'+boundary+'" fill="'+color+'" fill-opacity="'+(active?.09:.025)+'" stroke="'+color+'" stroke-width="'+(active?2:1)+'" stroke-dasharray="'+(active?'7 3':'3 6')+'"/>';
            for(const t of g.tables){
                const ring=t.shape==='CIRCLE'?Array.from({length:24},(_,i)=>[t.x+t.w/2*(1+Math.cos(i*Math.PI/12)),t.y+t.d/2*(1+Math.sin(i*Math.PI/12))]):
                    [[t.x,t.y],[t.x+t.w,t.y],[t.x+t.w,t.y+t.d],[t.x,t.y+t.d]];
                const xy=coords(ring.map(([x,y])=>{
                    if(!t.rotation)return rotate(o,x,y);
                    const cx=t.x+t.w/2,cy=t.y+t.d/2;
                    const v=localDelta({angle:-t.rotation},x-cx,y-cy);
                    return rotate(o,cx+v.x,cy+v.y);
                }),19);
                html+='<polygon data-table="'+t.num+'" data-height="19" points="'+xy+'" fill="transparent" stroke="'+(active&&picked===t.num?'#ff7900':'transparent')+'" stroke-width="3"/>';
            }
            if(activeTool&&chairMode==='section'){
                for(const t of g.tiers||[]){
                    const r=t.angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
                    const face=zoneRect(-t.width/2,-t.depth/2,t.width,t.depth)
                        .map(p=>({x:t.x+p.x*c-p.y*s,y:t.z+p.x*s+p.y*c}));
                    html+='<polygon data-height="'+t.height+'" points="'+coords(face,t.height)+'" fill="transparent"/>';
                }
            }
            if(active&&picked!=null&&activeTool){
                for(const s of g.chairs.filter(s=>s.tableNum===picked)){
                    const p=project(rotate(o,s.x+s.w/2,s.y+s.h/2),17);
                    html+='<text pointer-events="none" x="'+p.x+'" y="'+(p.y+4)+'" font-size="11" text-anchor="middle" fill="white" stroke="#282443" stroke-width="3" paint-order="stroke">'+esc(s.display)+'</text>';
                }
            }
            if(active&&chairMode!=='section'&&chairMode!=='add'&&activeTool){
                for(const [index,s] of g.chairs.entries()){
                    const h=(s.elevation||0)+(g.radial?3.2:s.w*.72);
                    const corners=footprint(s).map(p=>project(rotate(o,p.x,p.y),h)),xy=pts(corners);
                    const color=trial?.color(chairKey(s))||(highlighted(o,s)?'#ff7900':null);
                    html+='<polygon data-chair="'+index+'" data-height="'+h+'" points="'+xy+'" fill="'+(color||'#ff7900')+'" fill-opacity="'+
                        (color?(trial?.82:.5):.025)+'" stroke="'+(color||'transparent')+'" stroke-width="2">'+
                        (trial?'<title>'+esc(trial.title(chairKey(s)))+'</title>':'')+'</polygon>';
                    if(s.tableNum==null||trial){
                        const span=axis=>Math.max(...corners.map(p=>p[axis]))-Math.min(...corners.map(p=>p[axis]));
                        const n=displayNumber(s),size=Math.min(14,span('x')*1.35/n.length,span('y')*.78);
                        if(size>=9){
                            const p=project(rotate(o,s.x+s.w/2,s.y+s.h/2),h);
                            html+='<text pointer-events="none" text-anchor="middle" x="'+p.x+'" y="'+(p.y+size*.34)+'" font-size="'+size+'" fill="white" stroke="#282443" stroke-width="2.5" paint-order="stroke">'+n+'</text>';
                        }
                    }
                }
            }
            if(active&&picked==null&&activeTool&&chairMode==='section'){
                html+=stageHandles(o,points.map(p=>project(p,h)),6);
                for(const [i,[x,y]] of [[0,0],[o.w,0],[o.w,o.h],[0,o.h]].entries()){
                    const p=project(rotate(o,x,y),h);
                    html+='<circle data-handle="'+i+'" cx="'+p.x+'" cy="'+p.y+'" r="6" fill="white" stroke="'+color+'" stroke-width="2"/>';
                }
            }
            html+='</g>';
        }
        if(drag?.type==='new'){
            const b=box(drag.start,drag.end);
            const preview=tool==='gate'?gateCorners(gatePlacement(drag.start,drag.end)):zoneRect(b.x,b.y,b.w,b.h);
            html+='<polygon points="'+coords(preview,0)+'" fill="#6845de25" stroke="#5b34ef" stroke-width="2"/>';
        }
        if(poly.length){
            html+='<polyline points="'+coords(poly,0)+'" fill="#6845de25" stroke="#5b34ef" stroke-width="2"/>';
            for(const p of poly){
                const v=project(p);html+='<circle cx="'+v.x+'" cy="'+v.y+'" r="5" fill="#5b34ef"/>';
            }
        }
        svg.innerHTML=html+guideOverlay(p=>project(p,0));
        $('finish3').hidden=tool!=='polygon';
        $('finish3').disabled=poly.length<3;
        const issue=drag?.blocked?'Not enough space for this table.':problem;
        editStatus(issue||guideHint()||(tool==='polygon'?'Mark corners on the floor, then finish the outline.':activeTool?
            'Drag furniture to move · Drag empty space to orbit · Right-drag or Shift + drag to pan · Scroll to zoom':
            tool==='gate'?gateHint():'Drag on the floor to place an object.'),!!issue);
    }
};
$('preview').onclick=async()=>{
    const dialog=$('view'),host=$('scene3');
    $('editMode3').disabled=true;
    dialog.showModal();
    loadPosters();
    host.textContent='Preparing venue…';
    try{
        const {openVenue}=await import('./js/studio-camera.js?v=stands6');
        if(!dialog.open)return;
        preview3=openVenue(host,W,H,scene,rotate);
        cameraHelp=$('help3').textContent;
        lastModel=modelKey();
        $('editMode3').disabled=false;
    }catch(error){
        console.error(error);host.textContent='Could not display the venue: '+error.message;
    }
};
$('close').onclick=()=>$('view').close();
$('view').onclose=()=>{
    if(editing3)setEditMode(false);
    preview3?.dispose();preview3=null;$('scene3').replaceChildren();
};
if(new URLSearchParams(location.search).get('mode')==='admin'){
    let bridge;
    try{bridge=window.opener?.connectVenueV2?.(window);}catch{/* opener closed or changed origin */}
    document.title='V2 Editor · '+(bridge?.title||'Hall');
    document.querySelector('.title').textContent=bridge?.title||'Disconnected';
    const note=document.querySelector('header small');
    note.textContent='Hall layout';
    if(!bridge){
        document.body.textContent='Open V2 Editor from the hall page in the admin console.';
        return;
    }
    previewAssignment=bridge.previewAssignment;
    hallMode=true;hallStyle=bridge.venueStyle||hallStyle;
    finishStyle.value=roomFinish=hallStyle.startsWith('AUDITORIUM-')?'auditorium':'ballroom';
    if(bridge.model){
        ({objects,W,H,autoRoom,next}=structuredClone(bridge.model));
        sectionIds=bridge.sectionIds||{};
        selected=null;
    }else{
        document.body.textContent='Hall data unavailable. Reopen V2 from the hall page.';
        return;
    }
    const apply=document.createElement('button');
    apply.className='primary';apply.textContent='Apply to editor';
    $('download').className='border';
    $('download').after(apply);
    apply.onclick=()=>{
        try{
            const slots={seats:[],sections:[],layoutObjects:[]};
            const draft=exportDraft(slots);
            if(bridge.apply(draft,{objects,W,H,autoRoom,next},slots))window.close();
        }catch(e){say(e.message);}
    };
}else fitContents();
// Redraw display captions without rebuilding the inspector or changing the layout.
if(window.AdminLanguage)document.addEventListener('adminlanguagechange',draw);
new ResizeObserver(draw).observe(map);refresh();
})();
