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
 stadium:'M2 12q0-7 7-7h6q7 0 7 7t-7 7H9q-7 0-7-7zM8 10h8v4H8z',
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
let autoRoom=true, sharedRoom=false;
let hallMode=false,hallStyle='GOLD-GOLD',roomFinish='classic';
const finishStyle=$('finishStyle3');
// Ballroom and Classic are preview variants of the existing room palette.
// The theme is saved per layout. Surface geometry never selects a theme.
const architectures={built:StadiumBuilder.TEMPLATE,stadium:'STADIUM',classic:'STANDARD',ballroom:'LUXURY_BALLROOM',roman:'ROMAN_THEATRE',auditorium:'CULTURE_PALACE',custom:'CUSTOM'};
const architectureChoices=[
    ['built','Your own stadium','M6 21Q6 6 24 6H56Q74 6 74 21Q74 36 56 36H24Q6 36 6 21ZM22 15H58V27H22ZM40 15V27M6 21H15M65 21H74M40 6V11M40 31V36M22 6V11M58 6V11M22 31V36M58 31V36'],
    ['stadium','Amman International Stadium','M6 20a34 16 0 1 0 68 0a34 16 0 1 0 -68 0M19 12H61V28H19ZM40 12V28M35 20a5 5 0 1 0 10 0a5 5 0 1 0 -10 0'],
    ['classic','Standard hall','M9 34V14L40 5L71 14V34ZM9 14H71M21 34V20H59V34M33 34V27H47V34'],
    ['ballroom','Luxury Ballroom','M8 34V9H72V34ZM14 10V33M66 10V33M40 10V17M30 16Q40 29 50 16M34 14V19M46 14V19M23 34V28H57V34'],
    ['roman','Roman Theatre','M5 34A35 29 0 0 1 75 34H55A15 12 0 0 0 25 34ZM12 34A28 23 0 0 1 68 34M19 34A21 18 0 0 1 61 34M40 5V22M16 13L30 25M64 13L50 25M32 35H48'],
    ['auditorium','Culture Palace','M7 32L17 9H63L73 32L40 38ZM27 12H53V19H27ZM16 19L14 27L22 30L24 21ZM64 19L66 27L58 30L56 21ZM30 25H50M28 29H52M25 33H55'],
    ['custom','Custom layout','M8 27L27 18L44 24L62 16L73 23L46 37ZM34 20L53 4L58 9L39 25L31 27Z']
];
const artwork=new Map(architectureChoices.map(([key,,path])=>[{classic:'standard',built:StadiumBuilder.RENDERER}[key]??key,path]));
let venueType=null;
const seatLimit=()=>venueType==='STADIUM'?StadiumBuilder.MAX_SEATS:5000;
const tooManySeats=()=>'Keep the hall within '+seatLimit().toLocaleString('en')+' seats.';
function compatible(key,template){
    if(sharedRoom)return architectures[key]==='CUSTOM_HALL';
    if(!venueType)return key!=='stadium'&&key!=='built';
    // The server has to know a built stadium before one can be saved.
    if(key==='built'&&!template)return roomFinish==='built';
    if(venueType==='STADIUM'&&!template)return key==='custom'||key==='stadium';
    if(template?.hallTypes)return template.hallTypes.includes(venueType);
    // Used only during startup or with a pre-V44 catalog.
    return key==='custom'||(venueType==='AMPHITHEATER'?key==='roman':['classic','ballroom','auditorium'].includes(key));
}
function syncArchitectureOptions(){
    if(!venueType)return;
    for(const option of Array.from(finishStyle.options??[])){
        const row=architectureChoices.find(([key])=>key===option.value);
        option.hidden=!row||!compatible(row[0],row[3])||row[3]?.enabled===false&&option.value!==roomFinish;
        option.disabled=option.hidden||row?.[3]?.enabled===false;
    }
    $('stadium').hidden=venueType!=='STADIUM';
    $('buildStadium').hidden=!canBuildStadium();
    const amphitheater=venueType==='AMPHITHEATER';
    for(const el of document.querySelectorAll('#auditorium,[data-action="auditorium"]'))el.hidden=venueType!=='REGULAR';
    for(const el of document.querySelectorAll('#amphitheatre,[data-action="amphitheatre"]'))el.hidden=!amphitheater;
}
const canBuildStadium=()=>venueType==='STADIUM'&&architectureChoices.some(([key,,,t])=>key==='built'&&(t?.enabled||!t&&roomFinish==='built'));
function installCatalog(rows){
    if(!Array.isArray(rows)||!rows.some(t=>t.code==='STANDARD'&&t.enabled))throw Error('Missing default');
    const next=[];
    for(const t of rows){
        if(sharedRoom?t.code!=='CUSTOM_HALL':t.code==='CUSTOM_HALL')continue; // Requires a room outline from Hall Builder 3D.
        if(!/^[A-Z][A-Z0-9_]{0,31}$/.test(t.code)||!/^[a-z][a-z0-9-]{0,47}$/.test(t.rendererKey)||t.rendererVersion!==1)continue;
        const key=Object.keys(architectures).find(k=>architectures[k]===t.code)??'model_'+t.code;
        architectures[key]=t.code;
        let option=Array.from(finishStyle.options).find(o=>o.value===key);
        if(!option){option=new Option(t.displayName,key);finishStyle.add(option);}
        option.dataset.renderer=t.rendererKey;
        option.disabled=!t.enabled;
        next.push([key,t.displayName,artwork.get(t.thumbnail)||artwork.get(t.rendererKey)||artwork.get('custom'),t]);
    }
    architectureChoices.splice(0,architectureChoices.length,...next);
    syncArchitectureOptions();
    finishStyle.value=roomFinish;
    if(editingRoom||!objects.length&&canBuildStadium())refresh();
}
function architecturePanel(){
    const cards=architectureChoices.filter(([key,,,t])=>compatible(key,t)&&(!t||t.enabled||key===roomFinish)).map(([key,label,shape,t])=>
        '<button type="button" data-architecture="'+key+'" aria-pressed="'+(roomFinish===key)+'" '+(t&&!t.enabled?'disabled':'')+'>'+
        '<svg viewBox="0 0 80 42" aria-hidden="true"><path d="'+shape+'"/></svg><span>'+esc(label)+'</span></button>').join('');
    return '<h4>Architecture template</h4><div class="architecture-grid">'+cards+'</div>'+
        (canBuildStadium()?'<button type="button" class="primary surface-add" id="openStadium">'+(roomFinish==='built'?'Edit this stadium':'Build your own stadium')+'</button>':'');
}
// ---- A stadium from the stadium builder. Its 3D building is drawn from its choices, so the two have to agree:
// blocks are moved and reshaped in the builder, everything else about them can be edited here.
let stadiumDesign=null;
const builtBlocks=()=>objects.filter(o=>StadiumBuilder.blockKey(o.standKey)&&!o.parentKey);
function placeOf(o,pitch){
    return [o.x-pitch.x,o.y-pitch.y,o.w,o.h,o.angle,o.tiering?.heights,o.points];
}
const placeText=place=>JSON.stringify(place,(k,v)=>typeof v==='number'?Math.round(v*1e4)/1e4||0:v);
function lockStadium(){
    const pitch=objects.find(o=>o.kind==='stage');
    if(pitch)for(const o of builtBlocks())o.builtAt=placeText(placeOf(o,pitch));
}
function stadiumInPlace(){
    const pitch=objects.find(o=>o.kind==='stage'),list=builtBlocks();
    return !!stadiumDesign&&!!pitch&&list.length>0&&list.every(o=>o.builtAt===placeText(placeOf(o,pitch)));
}
const isPitch=o=>o?.kind==='stage'&&roomFinish==='built'&&!!stadiumDesign;
const planName=o=>isPitch(o)?window.AdminLanguage?.t('Pitch')??'Pitch':o.name;
/** The pitch of a built stadium in the plan: grass with the lines of a 105 × 68 m field. */
function pitchMarkup(w,h,label){
    return '<g pointer-events="none"><g transform="scale('+w/105+' '+h/68+')"><path fill="#5f9e49" d="M0 0H105V68H0Z"/>'+
        '<path fill="none" stroke="white" stroke-opacity=".8" stroke-width=".35" d="M.2 .2H104.8V67.8H.2ZM52.5 .2V67.8M61.65 34a9.15 9.15 0 1 1-18.3 0a9.15 9.15 0 1 1 18.3 0M.2 13.8H16.5V54.2H.2M104.8 13.8H88.5V54.2H104.8"/></g>'+
        '<text x="'+w/2+'" y="'+h*.52+'" text-anchor="middle" font-size="'+h*.06+'" font-weight="600" fill="white">'+esc(label)+'</text></g>';
}
/** A block of a built stadium shows its number, upright and in the middle, however the block is cut or turned. */
function blockNumber(o,path,number,color){
    let area=0,x=0,y=0,edge=0;
    path.forEach((a,i)=>{
        const b=path[(i+1)%path.length],cross=a.x*b.y-b.x*a.y;
        area+=cross/2;x+=(a.x+b.x)*cross/6;y+=(a.y+b.y)*cross/6;edge+=Math.hypot(b.x-a.x,b.y-a.y);
    });
    if(!area)return '';
    x/=area;y/=area;
    const size=1.5*Math.abs(area)/edge;
    return '<text pointer-events="none" transform="rotate('+-o.angle+' '+x+' '+y+')" x="'+x+'" y="'+(y+size*.35)+'" text-anchor="middle" font-size="'+size+
        '" font-weight="700" fill="'+color+'" stroke="white" stroke-width="'+size*.2+'" stroke-linejoin="round" paint-order="stroke">'+number+'</text>';
}
/** After an edit by hand: refuse a moved block, and note the blocks that are gone or sell something else. */
function followStadium(before){
    if(roomFinish!=='built'||!stadiumDesign)return;
    const sells={},keyOf=o=>o.parentKey?null:StadiumBuilder.blockKey(o.standKey);
    for(const o of JSON.parse(before).objects)if(keyOf(o))sells[keyOf(o)]='none';
    for(const o of builtBlocks())sells[keyOf(o)]=o.surfaceUse==='GENERAL_ADMISSION'?'ga':o.surfaceUse==='EMPTY'?null:'seats';
    if(!builtBlocks().length){stadiumDesign=null;roomFinish=finishStyle.value='custom';return;}
    if(!stadiumInPlace())throw Error('Use the stadium builder to move this block or change its shape.');
    stadiumDesign=StadiumBuilder.follow(stadiumDesign,sells);
}
function venueStyle(){
    return hallStyle.replace(/^(AUDITORIUM|ROMAN)-/,'GOLD-');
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
const snapshot=()=>JSON.stringify({objects,selected,W,H,autoRoom,roomFinish,stadiumDesign});
function remember(before,fitRoom=true,byHand=true){
    if(before===snapshot())return;
    try{
        if(byHand)followStadium(before);
        if(autoRoom&&fitRoom)fitContents();
    }catch(error){
        ({objects,selected,W,H,autoRoom,stadiumDesign}=JSON.parse(before));
        // A new template stays chosen. Only a stadium that lost its last block here returns to its own.
        if(stadiumDesign&&byHand&&roomFinish==='custom')finishStyle.value=roomFinish=JSON.parse(before).roomFinish;
        picked=null;say(error.message);return;
    }
    if(before===snapshot())return;
    undo.push(before);if(undo.length>80)undo.shift();redo=[];
}
function back(from,to){
    if(!from.length)return;
    to.push(snapshot());({objects,selected,W,H,autoRoom,roomFinish,stadiumDesign}=JSON.parse(from.pop()));
    if(finishStyle.value!==roomFinish){
        finishStyle.value=roomFinish;
        finishStyle.onchange?.();
    }
    choose('select');
}
// The camera module owns onchange for as long as a preview is open.
finishStyle.addEventListener('change',()=>{
    const before=snapshot();
    if(finishStyle.value==='built'&&roomFinish!=='built'&&!stadiumInPlace()){
        finishStyle.value=roomFinish;
        say('Use the stadium builder to make your own stadium.');return;
    }
    roomFinish=finishStyle.value;
    remember(before,false);
    refresh();
});
function say(msg,time=4000){if(editing3)editStatus(msg,true);$('notice').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',time);}
function change(fn){const before=snapshot();fn();remember(before);refresh();}
const tools={select:'Select',pan:'Pan',room:'Room',stand:'Surface',stage:'Stage',gate:'Entrance',blank:'New'};
$('tools').innerHTML=Object.entries(tools).map(([k,v])=>(['stand','blank'].includes(k)?'<hr>':'')+'<button data-tool="'+k+'">'+icon(k)+v+'</button>').join('');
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
    const prior=old?.o,zone=prior?.zones?.[0];
    if(prior&&!prior.standKey)return; // Keep legacy layouts as authored.
    if(prior){
        o.standKey=prior.standKey;
        o.surfaceType=prior.surfaceType;
        o.sectionSlot=zone?.key??sectionSlot(prior);
    }else separateStand(o);
    if(!o.loose.length){
        if(zone&&(prior.zones.length>1||objects.some(other=>other!==prior&&other.zones?.some(z=>z.key===zone.key))))
            throw Error('Keep one independent section on this stand before changing its content.');
        o.surfaceUse=o.source.bookingMode==='GENERAL_ADMISSION'?'GENERAL_ADMISSION':'EMPTY';
        o.admissionName=prior?.admissionName||zone?.name||o.name;
        o.rows=Object.keys(o.tiering.heights||{}).length||prior?.rows||1;
        o.tiering.mode='TIERED';
        o.zones=[];
        if(zone)o.source.serviceFeePerTicket=zone.source?.serviceFeePerTicket??0;
        return;
    }
    if(!prior)return;
    const zones=zone?prior.zones:[{...homeZone(o),name:prior.admissionName||o.name}];
    const slots=new Map(old.chairs.map(s=>[s.source?.slotKey,s]));
    const used=new Set();
    for(const s of o.loose){
        const seat=slots.get(s.source.slotKey);
        s.zoneKey=seat?.zoneKey??zones[0].key;
        if(seat)Object.assign(s,physicalOrder(seat));
        used.add(s.zoneKey);
    }
    o.zones=zones.filter(z=>used.has(z.key));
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
            initial=Amphitheatre.infer(banks.map(g=>({...g.radial,studioId:g.o.id,
                name:g.admissionZones?g.o.name:g.o.admissionName??g.o.name,color:g.o.color,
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
            // New radial bands use independent surfaces. Retain older layouts as authored.
            if(!old||old.o.surfaceType==='CURVED_TIERED'){
                o.standKey=old?.o.standKey||newStandKey();
                o.surfaceType='CURVED_TIERED';
                o.rows=settings.rows;
                o.sectionSlot=old?.o.zones?.[0]?.key||old?.o.sectionSlot||'s'+o.id;
                if(o.source.bookingMode==='GENERAL_ADMISSION'){
                    o.surfaceUse='GENERAL_ADMISSION';
                    o.admissionName=o.name;
                    if(!old?.admissionZones&&old?.o.admissionName&&old.o.admissionName!==old.o.name)o.name=old.o.name;
                    o.zones=[];
                    o.tiering.mode='TIERED';
                    if(old?.admissionZones){
                        const prior=old.o;
                        if(!prior.admissionAxis)throw Error('Merge or repartition custom zones before redrawing the surface.');
                        if(prior.source.capacity!==o.source.capacity)throw Error('Change split capacities in the surface inspector first.');
                        const path=outline(o).map(([u,v])=>({x:o.w*u,y:o.h*v}));
                        const parts=studioSplitAdmission(path,prior.admissionAxis,prior.admissionCuts);
                        syncAdmission(o,old.admissionZones.map((z,i)=>({...z,points:parts[i]})));
                        Object.assign(o,{admissionAxis:prior.admissionAxis,admissionCuts:prior.admissionCuts,admissionWidth:o.w,admissionHeight:o.h});
                    }
                }else if(old?.o.zones?.length){
                    const color=o.color;
                    restoreStand(o,old);
                    if(o.zones.length===1&&!objects.some(other=>other!==old.o&&other.zones?.some(z=>z.key===o.zones[0].key))){
                        o.color=color;o.zones[0]={...o.zones[0],name:o.name,color};
                    }
                }else o.zones=[homeZone(o)];
            }else restoreStand(o,old);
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
    if(venueType==='AMPHITHEATER')return;
    const previous=roomFinish==='auditorium'?AuditoriumBuilder.recover(scene):null;
    openAuditoriumDialog({initial:previous?.config,previous,occupied:objects.length>0,
        previewGroups:auditoriumScene,rotate,
        onApply(draft,config,in3D){
            const {model}=studioFromHall(draft);
            AuditoriumBuilder.bind(model,config,previous,()=>next++);
            for(const o of model.objects){
                if(o.kind!=='section')continue;
                const old=previous?.roles.get(o.auditoriumRole);
                // A capacity edit in the fixed template must not reset customised levels.
                if(old?.o.standKey&&previous.fixed&&config.banks){
                    const steps=old.levels?.length||Object.keys(o.tiering.heights).length;
                    const t=o.tiering=standPlan(old.o.tiering);
                    if(!o.loose.length)for(let i=1;i<=steps;i++)t.heights[i]??=t.base+(i-1)*t.rise;
                }
                restoreStand(o,old);
            }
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
function configureStadium(){
    if(!canBuildStadium())return;
    // The names of the classes are in the drawing, not in the saved choices.
    const drawn=builtBlocks().map(o=>({key:StadiumBuilder.blockKey(o.standKey),name:o.zones?.[0]?.name??o.admissionName,color:o.zones?.[0]?.color??o.color}));
    const initial=stadiumDesign&&{...stadiumDesign,...StadiumBuilder.look(stadiumDesign,drawn)},previous=stadiumInPlace()?initial:null;
    openStadiumDialog({initial,keeps:!!previous,replaces:!previous&&objects.length>0,onApply(layout,geometry){
        const {model}=studioFromHall(layout),before=snapshot();
        objects=StadiumBuilder.merge({geometry,model,layout,previous,objects,take:()=>next++});
        ({W,H}=model);autoRoom=false;stadiumDesign=layout.stadiumDesign;
        lockStadium();
        selected=null;picked=null;zoom=1;pan={x:0,y:0};
        finishStyle.value=roomFinish='built';
        remember(before,false,false);
        choose('select');
        const standing=layout.sections.reduce((sum,s)=>sum+(s.capacity||0),0);
        say('Stadium ready · '+(layout.seats.length+standing).toLocaleString('en')+' places. Review before saving.');
    }});
}
$('buildStadium').onclick=configureStadium;
let addingTo=null;
function chooseTool(k){
    if(k==='stand'){standDefaults.mode=null;standDefaults.outline='RECTANGLE';}
    choose(k);
}
// The geometry lives on the surface. Each child has an independent outline
// and stable section slot; no chairs or capacity exist until explicitly added.
const footprints={
    RECTANGLE:['Rectangle','M2 5H22V19H2Z'],SQUARE:['Square','M4 4H20V20H4Z'],
    CIRCLE:['Circle','M12 2a10 10 0 1 0 .01 0Z'],ELLIPSE:['Ellipse','M12 5a10 7 0 1 0 .01 0Z'],
    TRAPEZOID:['Trapezoid','M6 4H18L22 20H2Z'],HEXAGON:['Hexagon','M7 3H17L23 12L17 21H7L1 12Z'],
    CURVE:['Arc','M2 17A10 10 0 0 1 22 17H17A5 5 0 0 0 7 17Z']
};
function shapeTiles(attr,active){
    return '<div class="footprints">'+Object.entries(footprints).map(([k,[label,path]])=>
        '<button data-'+attr+'="'+k+'" aria-pressed="'+(active===k)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'+label+'</button>').join('')+'</div>';
}
// Largest centred rectangle with the original aspect ratio inside a convex preset.
function interiorBox(o){
    const path=outline(o).map(([u,v])=>({x:u*o.w,y:v*o.h}));
    if(path.length===4&&path.every(p=>(!p.x||p.x===o.w)&&(!p.y||p.y===o.h)))return {x:0,y:0,w:o.w,h:o.h};
    for(let k=99;k>=20;k--){
        const w=o.w*k/100,h=o.h*k/100,x=(o.w-w)/2,y=(o.h-h)/2;
        if(StudioBoundaries.contains(path,zoneRect(x,y,w,h)))return {x,y,w,h};
    }
    throw Error('Draw a section inside the surface.');
}
function presetPath(shape){
    if(shape==='CURVE'){
        const pts=Amphitheatre.surfaceOutline(150,180,30,5);
        return pts.map(p=>[(p.x+300)/600,(p.y+300)/300]);
    }
    if(shape==='TRAPEZOID')return [[.18,0],[.82,0],[1,1],[0,1]];
    if(['HEXAGON','CIRCLE','ELLIPSE'].includes(shape)){
        const n=shape==='HEXAGON'?6:64;
        return Array.from({length:n},(_,i)=>{
            const a=2*Math.PI*i/n;
            return [.5+.5*Math.cos(a),.5+.5*Math.sin(a)/(n===6?Math.sin(Math.PI/3):1)];
        });
    }
    return [[0,0],[1,0],[1,1],[0,1]];
}
function placementPreview(){
    if(tool==='gate')return gateCorners(gatePlacement(drag.start,drag.end));
    const shape=tool==='area'?sectionForm?.shape:tool==='stand'&&standDefaults.mode==='FLAT'?standDefaults.outline:null;
    const b=fitShape(box(drag.start,drag.end),shape);
    return presetPath(shape).map(([x,y])=>({x:b.x+x*b.w,y:b.y+y*b.h}));
}
function fitShape(b,shape){
    const ratio=shape==='CURVE'?2:['CIRCLE','SQUARE'].includes(shape)?1:null;
    if(!ratio)return b;
    const w=Math.min(b.w,b.h*ratio),h=w/ratio;
    return {x:b.x+(b.w-w)/2,y:b.y+(b.h-h)/2,w,h};
}
const childrenOf=o=>o?.standKey&&!o.parentKey?objects.filter(c=>c.parentKey===o.standKey):[];
const parentOf=o=>o?.parentKey?objects.find(p=>!p.parentKey&&p.standKey===o.parentKey):null;
const localOutline=o=>outline(o).map(([u,v])=>({x:u*o.w,y:v*o.h}));
const ringFor=o=>radialBand(localOutline(o));
let sectionForm=null;
function partitionPanel(o){
    const kids=childrenOf(o),ring=ringFor(o);
    if(sectionForm?.id!==o.id){
        return (kids.length?'':'<div class="surface-empty">Empty surface</div>')+'<div class="section-list">'+kids.map(c=>'<button data-child="'+c.id+'"><i style="background:'+c.color+'"></i><span translate="no">'+esc(c.name)+'</span></button>').join('')+'</div>'+
            '<button class="primary surface-add" id="sectionStart">+ Add section</button>'+
            (!kids.length?'<button class="border surface-add" id="sectionGrid">Auto distribution</button><button class="border surface-add" id="addContent">Use entire surface</button>':'');
    }
    const grid=sectionForm.grid;
    const input=(id,title,value,min,max)=>'<label>'+title+'<input type="number" id="'+id+'" required min="'+min+'" max="'+max+'" value="'+value+'"></label>';
    return '<div class="surface-form"><label>Section name<input id="areaName" maxlength="65" value="Section '+(kids.length+1)+'"></label>'+
        (ring?'<p>Sections follow the arc.</p>':shapeTiles('area-shape',sectionForm.shape))+
        (grid?'<div class="row">'+(ring?'':input('areaRows','Rows',1,1,30))+input('areaCols',ring?'Sectors':'Columns',3,1,30)+'</div>'+
            input('areaGap','Aisle width (px)',12,0,500):
            ring?'<div class="row">'+input('arcFrom','Start (%)',0,0,99)+input('arcTo','End (%)',100,1,100)+'</div>':
            '<p>Drag inside the surface to draw a section.</p>')+
        '<div class="row"><button id="areaCancel">Cancel</button>'+
        (grid||ring?'<button class="primary" id="areaApply">Create sections</button>':'')+'</div></div>';
}
function sectorPath(r,start,end,gap){
    const a=r.sweep*(start-.5)+gap/(2*r.inner),b=r.sweep*(end-.5)-gap/(2*r.inner);
    if(b<=a||r.inner*(b-a)<12)throw Error('Reduce the gap or number of sections.');
    const n=Math.max(16,Math.ceil((b-a)*50));
    const arc=(radius,from,to)=>Array.from({length:n+1},(_,i)=>{
        const angle=from+(to-from)*i/n;
        return {x:r.cx+radius*Math.sin(angle),y:r.cy-radius*Math.cos(angle)};
    });
    // Inscribe both chords so that the parent polygon contains every point.
    const edge=Math.max(1,r.outer*.001);
    return arc(r.outer-edge,a,b).concat(arc(r.inner+edge,b,a));
}
// A section on a straight bank owns only the treads whose centres it covers.
// Recompute from geometry so previously drawn empty sections work too.
function straightBank(o){
    return o?.surfaceType==='TIERED'&&!(o.tiering?.angle%180)&&
        outline(o).length===4&&outline(o).every(([x,y])=>(x===0||x===1)&&(y===0||y===1));
}
function localTreads(o){
    const p=parentOf(o);
    if(!straightBank(p)||!straightBank(o))return null;
    const pitch=p.h/p.rows;
    const offset=localDelta(p,o.x+o.w/2-p.x-p.w/2,o.y+o.h/2-p.y-p.h/2);
    const centres=Array.from({length:p.rows},(_,i)=>(i+.5)*pitch-p.h/2-offset.y+o.h/2)
        .filter(y=>y>=0&&y<o.h);
    return {pitch,centres};
}
function updateSeatTotal(){
    const output=$('seatTotal');
    if(output){
        const count=Number($('contentCount').value);
        output.textContent=Number.isInteger(count)&&count>0&&count<=100?String(count*Number(output.dataset.rows)):'–';
    }
}
function partition(o,box){
    try{
        if(!o||sectionForm?.id!==o.id||o.parentKey||o.surfaceUse!=='EMPTY')return;
        const name=$('areaName').value.trim();
        if(!name)throw Error('Give each section a name.');
        const integer=(id,min,max)=>{
            const value=$(id).value,n=Number(value);
            if(value===''||!Number.isInteger(n)||n<min||n>max)throw Error('Check the section quantities.');
            return n;
        };
        const grid=sectionForm.grid,ring=ringFor(o),shape=ring?'CURVE':sectionForm.shape;
        const rows=grid&&!ring?integer('areaRows',1,30):1,cols=grid?integer('areaCols',1,30):1;
        const gap=grid?integer('areaGap',0,500):0;
        if(rows*cols>500)throw Error('Check the section quantities.');
        const list=[],parent=baseLayout(o).points,used=childrenOf(o).map(c=>baseLayout(c).points);
        const frame=grid&&!ring?interiorBox(o):o;
        const width=(frame.w-(cols+1)*gap)/cols,height=(frame.h-(rows+1)*gap)/rows;
        const snap=grid&&straightBank(o)&&shape==='RECTANGLE';
        if(snap&&rows>o.rows)throw Error('Use at most one section row per physical level.');
        for(let i=0;i<rows*cols;i++){
            let path,localCell;
            if(ring){
                const a=grid?i/cols:integer('arcFrom',0,99)/100,b=grid?(i+1)/cols:integer('arcTo',1,100)/100;
                path=sectorPath(ring,a,b,gap).map(p=>precisePoint(o,p.x,p.y));
            }else{
                const row=Math.floor(i/cols);
                const cell=fitShape(box||{x:frame.x+gap+i%cols*(width+gap),y:frame.y+gap+row*(height+gap),w:width,h:height},shape);
                if(snap){
                    const cut=j=>Math.round(j*o.rows/rows)*o.h/o.rows;
                    cell.y=cut(row)+(row?gap/2:gap);
                    cell.h=cut(row+1)-(row===rows-1?gap:gap/2)-cell.y;
                }
                if(cell.w<24||cell.h<24)throw Error('Reduce the gap or number of sections.');
                if(!box&&o.angle)localCell=cell;
                path=presetPath(shape).map(([u,v])=>box?{x:cell.x+cell.w*u,y:cell.y+cell.h*v}:precisePoint(o,cell.x+cell.w*u,cell.y+cell.h*v));
            }
            if(!StudioBoundaries.contains(parent,path))throw Error('Keep the section boundary inside the surface.');
            if(used.some(p=>StudioBoundaries.overlaps(path,p)))throw Error('Section boundaries cannot overlap.');
            used.push(path);
            const xs=path.map(p=>p.x),ys=path.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
            const c=create('section',x,y,w,h,grid?name+' · '+(i+1):name,'straight',colors[(childrenOf(o).length+i)%colors.length]);
            if(localCell){
                const {x,y,w,h}=localCell,centre=precisePoint(o,x+w/2,y+h/2);
                Object.assign(c,{x:centre.x-w/2,y:centre.y-h/2,w,h,angle:o.angle});
            }
            const levels=snap?Math.round((Math.floor(i/cols)+1)*o.rows/rows)-Math.round(Math.floor(i/cols)*o.rows/rows):o.rows;
            list.push({...c,parentKey:o.standKey,standKey:o.standKey,surfaceType:o.surfaceType,rows:levels,
                tiering:{...o.tiering},source:{bookingMode:'EMPTY',shapeKind:shape},surfaceUse:'EMPTY',zones:[],
                points:localCell?presetPath(shape):path.map(p=>[(p.x-x)/w,(p.y-y)/h])});
        }
        sectionForm=null;tool='select';addingTo=null;
        change(()=>{objects.push(...list);selected=grid?o.id:list[0].id;});
    }catch(err){say(window.AdminLanguage?.t(err.message)??err.message);}
}

function shapeOptions(){
    const field=(key,label,min,max)=>'<label>'+label+'<input type="number" data-stand-field="'+key+'" min="'+min+'" max="'+max+'" value="'+standDefaults[key]+'" required></label>';
    const type=standDefaults.mode;
    let html='<div class="surface-types">'+[['FLAT','Flat','M3 16h18v3H3z'],['TIERED','Straight tiers',paths.stand],
        ['CURVED_TIERED','Curved tiers',paths.amphitheatre]].map(([key,label,path])=>
        '<button data-geometry="'+key+'" aria-pressed="'+(type===key)+'"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="'+path+'"/></svg>'+label+'</button>').join('')+'</div>';
    if(!type)return html+'<p>Choose the shape first. The surface starts empty.</p>';
    if(type==='FLAT')html+=shapeTiles('footprint',standDefaults.outline||'RECTANGLE');
    if(type!=='FLAT')html+=field('rows','Levels',1,30)+'<div class="row">'+field('base','First level (px)',0,200)+field('rise','Step rise (px)',1,40)+'</div>';
    if(type==='CURVED_TIERED')return html+'<div class="row">'+field('radius','Inner radius',80,1500)+field('sweep','Arc angle',60,180)+'</div>'+
        field('depth','Row depth',18,48)+'<p>Click to place the arc at the selected size.</p>';
    return html+'<p>Click the floor to place it or drag to set the size.</p>';
}
function emptyControls(o){
    const values={SEATED:'Numbered seats',GENERAL_ADMISSION:'General admission'};
    if(o.surfaceType==='FLAT')Object.assign(values,{TABLES:'Tables with chairs',BARE:'Tables without chairs'});
    if(!o.parentKey&&addingTo!==o.id)return partitionPanel(o);
    const heading='<div class="surface-empty">'+icon('layers')+'<b>Empty section</b></div>';
    if(addingTo!==o.id)return heading+'<button class="primary surface-add" id="addContent">+ Add content</button>';
    return heading+'<div class="surface-form"><label>Section name<input id="contentName" maxlength="80" value="'+esc(o.name)+'"></label>'+
        '<label>Section content<select id="contentKind">'+Object.entries(values).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('')+'</select></label>'+
        '<div id="contentOptions">'+contentOptions(o,'SEATED')+'</div><div class="row"><button id="cancelContent">Cancel</button>'+
        '<button class="primary" id="createContent">Add section</button></div></div>';
}
function contentOptions(o,kind){
    const input=(id,label,n,max)=>'<label>'+label+'<input id="'+id+'" type="number" required min="1" max="'+max+'" value="'+n+'"></label>';
    if(kind==='GENERAL_ADMISSION')return input('contentCapacity','Capacity',100,10000000);
    if(kind==='TABLES'||kind==='BARE')return input('contentTables','Number of tables',1,1000)+
        (kind==='BARE'?input('contentGuests','Guests per table',4,500):input('contentChairs','Chairs / table',6,16));
    const rows=o.surfaceType==='FLAT'?input('contentRows','Rows',Math.max(1,Math.min(5,Math.floor((o.h-44)/26))),60):'';
    const levels=localTreads(o)?.centres.length;
    const count=Math.max(1,Math.min(levels?100:o.surfaceType==='CURVED_TIERED'?8:18,Math.floor((o.w-28)/25)));
    const summary=levels==null?'':'<p>'+ (document.documentElement.lang==='ar'?'عدد الدرجات داخل القسم':'Levels in this section')+
        ' <b>'+levels+'</b> · '+(document.documentElement.lang==='ar'?'إجمالي المقاعد':'Total seats')+
        ' <b id="seatTotal" data-rows="'+levels+'">'+levels*count+'</b></p>';
    return rows+input('contentCount','Seats / level',count,100)+summary;
}
// Trial layouts never touch the model. Grow towards free edges and keep
// siblings fixed. A containing surface only grows if the section needs it.
function growthPosition(o,next){
    const {contains,overlaps}=StudioBoundaries;
    const parent=parentOf(o),floor=scene.find(g=>g.o===parent);
    const obstacles=scene.filter(g=>g.o.id!==o.id&&g.o!==parent&&!g.o.unassigned);
    const anchors=[.5,0,1];
    const inRoom=points=>points.every(p=>p.x>=0&&p.y>=0&&p.x<=12000&&p.y<=12000);
    let fallback;
    for(const ax of next.w===o.w?[0]:anchors)for(const ay of next.h===o.h?[0]:anchors){
        const shift=localDelta({angle:-o.angle},(next.w-o.w)*(.5-ax),(next.h-o.h)*(.5-ay));
        const x=Math.round(o.x+(o.w-next.w)/2+shift.x),y=Math.round(o.y+(o.h-next.h)/2+shift.y);
        const child={...next,x,y};
        const points=baseLayout({...child,kind:'invalid'}).points;
        if(!inRoom(points)||obstacles.some(g=>overlaps(points,g.points)))continue;
        const plan={child,points};
        if(!parent||contains(floor.points,points)){
            if(points.every(p=>p.x<=W&&p.y<=H))return plan;
            if(!fallback||fallback.surface)fallback=plan;
            continue;
        }
        if(fallback||parent.angle||parent.surfaceUse!=='EMPTY')continue;
        const left=Math.min(parent.x,...points.map(p=>p.x)),top=Math.min(parent.y,...points.map(p=>p.y));
        const right=Math.max(parent.x+parent.w,...points.map(p=>p.x)),bottom=Math.max(parent.y+parent.h,...points.map(p=>p.y));
        for(const margin of [0,.05,.15,.35,.65]){
            const dx=Math.ceil((right-left)*margin),dy=Math.ceil((bottom-top)*margin);
            const x=Math.max(0,Math.floor(left)-dx),y=Math.max(0,Math.floor(top)-dy);
            const surface={...parent,x,y,w:Math.ceil(right)+dx-x,h:Math.ceil(bottom)+dy-y};
            const outline=baseLayout(surface).points;
            if(!inRoom(outline)||!contains(outline,floor.points)||!contains(outline,points))continue;
            if(obstacles.some(g=>!g.o.parentKey&&overlaps(outline,g.points)))continue;
            fallback={child,surface,points:outline};
            break;
        }
    }
    return fallback;
}
const spaceError=/enlarge|fit the outline|fit these tables|inside the section|inside this section|space between|no seats fit|spacing/i;
function fitAddition(o,prepare,sizes){
    try{return {child:prepare({...o})};}
    catch(err){
        if(!spaceError.test(err.message)
            ||ringFor(o)||parentOf(o)&&ringFor(parentOf(o))||o.zones?.some(z=>z.points?.length))throw err;
    }
    const seen=new Set();
    for(const [width,height] of sizes){
        const w=Math.ceil(Math.max(width,o.w)),h=Math.ceil(Math.max(height,o.h));
        const key=w+'x'+h;
        if(w>12000||h>12000||seen.has(key)||w===o.w&&h===o.h)continue;
        seen.add(key);
        const trial={...o,w,h};
        resizeContents(trial,o);
        let next;
        try{next=prepare(trial);}catch(err){
            if(!spaceError.test(err.message))throw err;
            continue;
        }
        const plan=growthPosition(o,next);
        if(plan)return plan;
    }
    throw Error('No clear space to expand. Move the section to an open area or reduce the quantity.');
}
function applyAddition(o,plan,after){
    const parent=parentOf(o);
    change(()=>{
        if(plan.surface)Object.assign(parent,plan.surface);
        if(plan.points&&!autoRoom){
            W=Math.max(W,...plan.points.map(p=>Math.ceil(p.x)));
            H=Math.max(H,...plan.points.map(p=>Math.ceil(p.y)));
        }
        Object.assign(o,plan.child);
        after?.();
    });
    if(plan.points){
        const msg=plan.surface?'Section and surface expanded automatically.':'Section expanded automatically.';
        say((window.AdminLanguage?.t(msg)??msg)+' '+o.w+' × '+o.h);
    }
}
function tableSizes(o,items){
    const sizes=[],n=items.length;
    const pitch=items.some(t=>t.count)?64:28;
    for(const k of [1,1.2,1.55,2,3,4,6,9,13]){
        const cell=pitch*k;
        for(const cols of [Math.round(Math.sqrt(n*o.w/o.h)),Math.floor((o.w-6)/cell),Math.ceil(n/Math.max(1,Math.floor((o.h-32)/cell)))]){
            const c=Math.max(1,Math.min(n,cols));
            sizes.push([6+c*cell,32+Math.ceil(n/c)*cell]);
        }
        sizes.push([o.w*k,o.h*k]);
    }
    return sizes.sort((a,b)=>Math.max(a[0],o.w)*Math.max(a[1],o.h)-Math.max(b[0],o.w)*Math.max(b[1],o.h));
}
function fitPackedTables(o,items){
    return fitAddition(o,trial=>{
        Object.assign(trial,packGroups(trial,items));
        const g=build(trial);
        if(g.tables.length!==items.length)throw Error('Adjust the section dimensions to fit these tables.');
        return trial;
    },tableSizes(o,items));
}
function changeSeatQuantity(o,field,n){
    try{
        const next={...o,[field]:n},frame=interiorBox(next);
        if(scene.reduce((total,g)=>total+(g.o===o?0:g.chairs.length),next.count*next.rows)>seatLimit())
            throw Error(tooManySeats());
        const sizes=[7,8,10,12,16,20,24].map(pitch=>[
            (28+pitch*next.count)*o.w/frame.w,(44+pitch*next.rows)*o.h/frame.h
        ]);
        const plan=fitAddition(next,trial=>{build(trial);return trial;},sizes);
        applyAddition(o,plan);
    }catch(err){refresh();say(window.AdminLanguage?.t(err.message)??err.message);}
}
function createContent(o){
    if(addingTo!==o.id||o.surfaceUse!=='EMPTY')return;
    const kind=$('contentKind').value,name=$('contentName').value.trim();
    const quantity=(id,max)=>{
        const n=Number($(id).value);
        if(!Number.isInteger(n)||n<1||n>max)throw Error('Check the section quantities.');
        return n;
    };
    try{
        if(!name)throw Error('Give each section a name.');
        const slot=sectionSlot(o);
        const src={...o.source,bookingMode:'SEATED',capacity:undefined};
        let plan,candidate={...o,...(o.parentKey?{name}:{}),source:src,sectionSlot:slot,admissionName:name,surfaceUse:'SEATED',
            imported:false,loose:[],manual:undefined,extraSeats:[],chairEdits:{},pattern:'straight',reserve:0,
            zones:[{key:slot,name,color:o.color,source:src}]};
        if(kind==='GENERAL_ADMISSION'){
            candidate.source={...src,bookingMode:kind,capacity:quantity('contentCapacity',10000000)};
            candidate.surfaceUse=kind;candidate.zones=[];
        }else if(kind==='TABLES'||kind==='BARE'){
            if(o.surfaceType!=='FLAT')throw Error('Tables need a flat surface.');
            const count=quantity('contentTables',1000),chairs=kind==='BARE'?0:quantity('contentChairs',16);
            const guests=chairs||quantity('contentGuests',500);
            if(count*chairs>seatLimit())throw Error(tooManySeats());
            candidate={...candidate,flatKey:o.standKey,flatName:o.name,name,pattern:'round',chairs:chairs||6,
                standKey:undefined,zones:undefined,surfaceUse:undefined,tableSeed:newTableKey()};
            const specs=Array.from({length:count},(_,i)=>({num:i+1,shape:'CIRCLE',count:chairs,
                sale:{...defaultSale(chairs),guestCapacity:guests}}));
            plan=fitPackedTables(candidate,specs);
        }else if(kind==='SEATED'){
            candidate.count=quantity('contentCount',100);
            if(o.surfaceType==='FLAT')candidate.rows=quantity('contentRows',60);
            const treads=localTreads(o);
            if(treads){
                candidate.rows=treads.centres.length;
                if(!candidate.rows)throw Error('Align the section with at least one level.');
            }
            const parent=parentOf(o),bank=parent&&ringFor(parent);
            if(bank||o.surfaceType==='CURVED_TIERED'||ringFor(o)){
                let ring=ringFor(o);
                if(bank){
                    const cx=parent.x+bank.cx-o.x,cy=parent.y+bank.cy-o.y;
                    const angles=baseLayout(o).path.map(p=>Math.atan2(p.x-cx,cy-p.y));
                    const start=Math.min(...angles),end=Math.max(...angles);
                    ring={...bank,cx,cy,sweep:end-start,offset:(start+end)/2,aisleCount:0};
                }
                if(!ring||o.angle)throw Error('Keep the original arc before placing seats.');
                candidate.imported=true;
                candidate.loose=Amphitheatre.surfaceSeats(ring,candidate.rows,candidate.count,name).map(s=>({
                    label:zonePrefix(o.id)+s.label,rowLabel:zonePrefix(o.id)+s.rowLabel,c:s.seatNumber,
                    x:s.layoutX,y:s.layoutY,w:s.layoutWidth,h:s.layoutHeight,rotation:s.rotationDegrees,zoneKey:slot
                }));
            }
        }else return;
        if(kind==='SEATED'&&!candidate.imported){
            const {rows,count}=candidate;
            if(rows*count>seatLimit())throw Error(tooManySeats());
            const frame=interiorBox(candidate);
            const sizes=[18,14,10,8,7].map(pitch=>[
                (28+pitch*count)*o.w/frame.w,localTreads(o)?o.h:(44+pitch*rows)*o.h/frame.h
            ]);
            plan=fitAddition(candidate,trial=>{
                const layout=build(trial);
                if(layout.chairs.length!==rows*count||o.parentKey&&layout.chairs.some(s=>!StudioBoundaries.contains(layout.points,seatWorld(trial,s))))
                    throw Error('No seats fit the outline.');
                return trial;
            },sizes);
        }
        candidate=plan?.child??candidate;
        const g=build(candidate);
        if(kind==='SEATED'&&(g.chairs.length!==candidate.rows*candidate.count||o.parentKey&&g.chairs.some(s=>!StudioBoundaries.contains(g.points,seatWorld(candidate,s)))))throw Error('This grid does not fit the outline. Try fewer seats or a rectangular stand.');
        if(scene.reduce((n,s)=>n+(s.o===o?0:s.chairs.length),g.chairs.length)>seatLimit())throw Error(tooManySeats());
        addingTo=null;
        applyAddition(o,plan??{child:candidate});
    }catch(error){say(window.AdminLanguage?.t(error.message)??error.message);}
}
function placeArc(bounds){
    const {radius,sweep,depth,rows}=standDefaults;
    const arc=Amphitheatre.surfaceOutline(radius,sweep,depth,rows);
    const xs=arc.map(p=>p.x),ys=arc.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);
    const w=Math.max(...xs)-x,h=Math.max(...ys)-y;
    insert({...bounds,w,h},'section','straight',arc.map(p=>[(p.x-x)/w,(p.y-y)/h]));
}
function choose(k){
    sectionForm=null;
    addingTo=null;
    if(k==='auditorium')return configureAuditorium();
    if(k==='amphitheatre')return configureAmphitheatre();
    trial=null;
    redraw=false;drawingSection=null;poly=[];drag=null;picked=null;chairMode='section';focusChair=null;
    editingRoom=k==='room';
    if(editingRoom){selected=null;k='select';}
    if(k==='gate'||k==='stand')selected=null;
    if(k==='blank'){change(()=>{objects=[];selected=null;});k='select';}
    tool=k;refresh();
}
$('tools').onclick=e=>{const b=e.target.closest('button');if(b)chooseTool(b.dataset.tool);};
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
function precisePoint(o,x,y){
    const a=o.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    return {x:o.x+o.w/2+(x-o.w/2)*c-(y-o.h/2)*s,y:o.y+o.h/2+(x-o.w/2)*s+(y-o.h/2)*c};
}
function rotate(o,x,y){
    const p=precisePoint(o,x,y);
    return {x:Math.round(p.x),y:Math.round(p.y)};
}
// Configured tables have an identity independent of both their number and position.
// Legacy drawings are opt-in, including saved drafts from older versions of Studio.
function defaultSale(count,tableKey=newTableKey()){
    return {tableKey,guestCapacity:count||4,sellingMode:count?'INDIVIDUAL_SEATS':'WHOLE_TABLE',
        ticketMode:count?'PER_SEAT':'PER_TABLE'};
}
function sectionInventory(o,chairs){
    if(o.surfaceUse==='EMPTY')return o.parentKey?'Empty section':childrenOf(o).length?'':'Empty surface';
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
function chairPattern(t){
    if(t.arrangement)return t.arrangement;
    if(t.shape==='CIRCLE'||!t.members?.length)return 'auto';
    if(t.members.every(s=>Math.abs(s.y+s.h/2)>=t.d/2))return 'rows';
    if(t.members.every(s=>Math.abs(s.x+s.w/2)>=t.w/2))return 'columns';
    return 'auto';
}
function tableDimensions(o,t,g){
    const ar=document.documentElement?.lang==='ar',tr=(en,a)=>ar?a:en;
    const peers=tableSpecs(o,g).filter(p=>p.num!==t.num&&!!p.count===!!t.count);
    const field=(id,label,value,min,max)=>'<label>'+label+'<input type="number" required id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'"></label>';
    const options=[['auto',tr('Around the table','حول الطاولة')],['rows',tr('Top and bottom','أعلى وأسفل')],['columns',tr('Left and right','يمين ويسار')],['top',tr('Top only','أعلى فقط')],['bottom',tr('Bottom only','أسفل فقط')]];
    return '<div class="row">'+field('tableWidth','Width (px)',t.w,20,600)+field('tableDepth',tr('Depth (px)','العمق (بكسل)'),t.d,20,600)+'</div>'+
        (t.count?field('chairSize',tr('Chair size (px)','حجم الكرسي (بكسل)'),t.size,6,80)+
        '<label>'+tr('Chair arrangement','توزيع الكراسي')+'<select id="chairArrangement">'+options.map(([key,name])=>'<option value="'+key+'" '+(chairPattern(t)===key?'selected':'')+'>'+name+'</option>').join('')+'</select></label>':'')+
        '<button class="primary" id="applyDimensions">'+tr('Apply dimensions and seating','تطبيق المقاسات والتوزيع')+'</button>'+
        (peers.length?'<label>'+tr('Match a table in this section','مطابقة طاولة في هذا القسم')+'<select id="tablePeer">'+peers.map(p=>{
            const ref=g.tables.find(q=>q.num===p.num);
            return '<option value="'+p.num+'">'+esc(String(ref.display||p.num))+' · '+p.w+' × '+p.d+' · '+p.count+' '+tr('chairs','كرسي')+'</option>';
        }).join('')+'</select></label><button id="matchDimensions">'+tr('Copy size and seating','نسخ المقاسات وتوزيع الكراسي')+'</button>':'');
}
function editTableDimensions(o,match){
    const g=scene.find(z=>z.o===o),manual=structuredClone(tableSpecs(o,g)),t=manual.find(z=>z.num===picked);
    if(!match){
        for(const id of ['tableWidth','tableDepth','tableCount','chairSize']){
            const input=$(id);
            if(input?.reportValidity&&!input.reportValidity())return;
        }
    }
    if(t.members){t.original=t.members;delete t.members;}
    const peer=match&&manual.find(z=>z.num===Number($('tablePeer').value));
    if(match&&!peer)return;
    if(peer){
        for(const k of ['w','d','shape','count','size'])t[k]=peer[k];
        t.arrangement=chairPattern(peer);
        if(Math.abs(t.x-peer.x)<t.w/3)t.x=peer.x;
        else if(Math.abs(t.y-peer.y)<t.d/3)t.y=peer.y;
        // Only copy local geometry. Keep the target's own inventory and labels.
        t.offsets=g.chairs.filter(s=>s.tableNum===peer.num).map(s=>({x:s.x-peer.x,y:s.y-peer.y,w:s.w,h:s.h,rotation:s.rotation}));
    }else{
        t.shape=$('tableType').value;
        t.w=Number($('tableWidth').value);
        t.d=t.shape==='RECTANGLE'?Number($('tableDepth').value):t.w;
        if(t.count){
            t.count=Number($('tableCount').value);
            t.size=Number($('chairSize').value);
            t.arrangement=t.shape==='CIRCLE'?'auto':$('chairArrangement').value;
        }
        delete t.offsets;
    }
    if(t.sale&&t.count)t.sale.guestCapacity=t.count;
    const trial={path:localOutline(o),tables:g.tables.filter(v=>v.num!==picked),chairs:g.chairs.filter(v=>v.tableNum!==picked)};
    try{addGroups(o,trial,[t]);}
    catch(e){return say(e.message);}
    commitGroup(o,{manual},picked);
}
function tableGeometry(spec,prefix,o,pad){
    const {x,y,w,d,size,count,num,shape,arrangement}=spec;
    const custom=spec.offsets?.length===count&&count>0;
    const sides=count&&shape!=='CIRCLE'&&['rows','columns','top','bottom'].includes(arrangement);
    const group=planTables({shape,width:w,depth:d,size,chairs:custom||sides?0:count,first:num,start:1,prefix,
        x:x-w/2-pad,y:y-d/2-pad,angle:0,rows:1,columns:1,gapX:12,gapY:12},
        {key:'s'+o.id,name:o.name},num-1,new Set());
    if(!custom&&!sides)return group;
    const t=group.tables[0];
    function chair(geometry){
        const c=group.seats.length+1;
        group.seats.push({...geometry,c,r:num,rowLabel:t.label,label:t.label+'-'+c});
    }
    if(custom){
        for(const s of spec.offsets)chair({...s,x:x+s.x,y:y+s.y});
    }else{
        const vertical=arrangement==='columns',span=vertical?d:w;
        const first=arrangement==='top'?count:arrangement==='bottom'?0:Math.ceil(count/2);
        for(const [side,n] of [first,count-first].entries()){
            if(n*size+Math.max(0,n-1)*2>span)throw Error('Not enough chair spacing. Increase table size or reduce chair size or count.');
            for(let i=0;i<n;i++){
                const a=Math.round((side?n-i-.5:i+.5)*span/n-size/2);
                chair({x:t.x+(vertical?(side?w:-size):a),y:t.y+(vertical?a:(side?d:-size)),w:size,h:size});
            }
        }
    }
    return group;
}

function addGroups(o,g,items){
    const prefix=(table(o)?'':'T')+zonePrefix(o.id);
    const used=[...g.chairs.map(s=>({...s,d:s.h})),...g.tables];
    for(const spec of items){
        const {x,y,w,d,size,count,num,shape}=spec;
        const pad=size+(shape==='CIRCLE'?Math.max(10,Math.ceil(size*.21)+6):10);
        const group=tableGeometry(spec,prefix,o,pad);
        const t=group.tables[0];t.num=num;
        const parts=[t,...group.seats.map(s=>({...s,d:s.h}))];
        for(const p of parts){
            const r=zoneRect(p.x,p.y,p.w,p.d);
            if((!o.imported&&p.y<28)||!insideZone(g.path,r[0])||crossZone(g.path,r))throw Error('Keep the table and all chairs inside the section.');
            if(used.some(b=>p.x<b.x+b.w+2&&b.x<p.x+p.w+2&&p.y<b.y+b.d+2&&b.y<p.y+p.d+2))
                throw Error('Leave space between tables and seats.');
        }
        used.push(...parts);g.tables.push(t);g.chairs.push(...group.seats);
    }
}
// Find a centred grid whose actual furniture fits the outline. Start with
// comfortable sizes and only shrink where the requested quantity needs it.
function fitTableGroups(o,items){
    const path=localOutline(o),count=items.length;
    const seated=items.some(t=>t.count),rect=items.some(t=>t.shape==='RECTANGLE');
    const gap=6,top=29,space=o.h-top-3;
    const grids=Array.from({length:count},(_,i)=>{
        const cols=i+1,rows=Math.ceil(count/cols);
        const dx=(o.w-6)/cols,dy=space/rows;
        return {cols,rows,dx,dy,room:Math.min(dx,dy)};
    }).filter(g=>g.room>=20+gap).sort((a,b)=>b.room-a.room||a.cols-b.cols);
    const fits=(x,y,w,h)=>StudioBoundaries.contains(path,zoneRect(x-w/2,y-h/2,w,h));
    for(const grid of grids.slice(0,12)){
        const {cols,rows,dx,dy,room}=grid;
        for(let cell=Math.min(Math.floor(room-gap),seated?158:96);cell>=20;cell-=cell>28?4:1){
            const size=seated?Math.max(6,Math.min(17,Math.floor(cell/8))):6;
            const pad=seated?size+11:0;
            const diameter=cell-2*pad;
            if(diameter<20||rect&&diameter<34)break;
            const packed=[];
            for(let i=0;i<count;i++){
                const row=Math.floor(i/cols),n=Math.min(cols,count-row*cols);
                const x=Math.round(o.w/2+(i%cols-(n-1)/2)*Math.min(dx,cell+gap+8));
                const y=Math.round(top+space/2+(row-(rows-1)/2)*Math.min(dy,cell+gap+8));
                if(!fits(x,y,cell+1,cell+1))break;
                const t=items[i],w=diameter,d=t.shape==='RECTANGLE'?Math.round(w*.59):w;
                packed.push({...t,x,y,size,w,d});
            }
            if(packed.length!==count)continue;
            try{
                addGroups(o,{path,chairs:[],tables:[]},packed);
                return {manual:packed,reserve:0};
            }catch(error){
                if(!/spacing|inside the section|between tables/.test(error.message))throw error;
            }
        }
    }
    throw Error('Drag a corner to enlarge the section or request fewer tables.');
}
function packGroups(o,items){
    if(o.flatKey&&table(o)&&!o.imported&&!ringFor(o)&&!items.some(t=>t.members))return fitTableGroups(o,items);
    const frame=o.parentKey&&!ringFor(o)?interiorBox(o):{x:0,y:0,w:o.w,h:o.h};
    const width=frame.w-20, height=frame.h-40;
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
        return {...t,x:Math.round(frame.x+10+(i%cols+.5)*dx),y:Math.round(frame.y+frame.h-7-(rows-Math.floor(i/cols)-.5)*dy),size,w,d};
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
        if(o.standKey||scene.find(g=>g.o===o)?.tierPlan)return say(document.documentElement.lang==='ar'?'اختر قسم طاولات على سطح مسطّح.':'Choose a flat table section.');
        const g=build(o),items=tableSpecs(o,g);
        const num=Math.max(0,...items.map(t=>t.num))+1;
        const spec={num,shape:o.pattern==='rect'?'RECTANGLE':o.pattern==='square'?'SQUARE':'CIRCLE',
            count:table(o)?o.chairs:6,size:12,w:64,d:o.pattern==='rect'?40:64};
        if(items.length&&items.every(t=>t.count===0))spec.count=0;
        spec.sale=defaultSale(spec.count);
        if(!spec.count)spec.sale.guestCapacity=items[0]?.sale?.guestCapacity??spec.sale.guestCapacity;
        if(scene.reduce((n,z)=>n+z.chairs.length,spec.count)>seatLimit())throw Error(tooManySeats());
        let plan;
        if(repack&&table(o)&&!items.some(t=>t.members)){
            plan=fitPackedTables(o,[...items,spec]);
        }else if(repack){
            return commitGroup(o,packGroups(o,[...items,spec]),num);
        }else{
            // Prefer the clicked position, then look for a gap before growing.
            plan=fitAddition(o,trial=>{
                const base=build(trial);
                const trySpot=(x,y)=>{
                    const part={...spec,x:Math.round(x),y:Math.round(y)};
                    try{addGroups(trial,{path:base.path,tables:base.tables.slice(),chairs:base.chairs.slice()},[part]);}
                    catch(err){if(spaceError.test(err.message))return null;throw err;}
                    return {...trial,manual:[...tableSpecs(trial,base),part]};
                };
                if(at){
                    const exact=trySpot(at.x*trial.w/o.w,at.y*trial.h/o.h);
                    if(exact)return exact;
                }
                const step=Math.max(12,Math.ceil(Math.sqrt(trial.w*trial.h/2500)));
                for(let y=86;y<trial.h-50;y+=step)for(let x=56;x<trial.w-50;x+=step){
                    const found=trySpot(x,y);
                    if(found)return found;
                }
                throw Error('Enlarge the section before adding another table.');
            },[64,128,192,256,384,512].flatMap(d=>[[o.w+d,o.h],[o.w,o.h+d],[o.w+d,o.h+d]]));
        }
        applyAddition(o,plan,()=>picked=num);
    }catch(err){say(window.AdminLanguage?.t(err.message)??err.message);}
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

        }
        g.tables.push({...t,label,source});
        for(const s of chairs)g.chairs.push({...s,rowLabel:label});
    }
    numberStudioTables(g,o.numbering);
    // Rebuilt rows may start at a different corner than imported polar order.
    // Match by chair number before restoring the original identity and label.
    for(const spec of o.manual||[]){
        if(spec.members||!spec.original?.length)continue;
        const seats=g.chairs.filter(s=>s.tableNum===spec.num);
        const old=new Map(spec.original.filter(s=>s.source).map(s=>[s.source.seatNumber,s.source]));
        for(const s of seats){
            if(old.has(s.c)){s.source=old.get(s.c);old.delete(s.c);}
        }
        const remaining=[...old.values()];
        for(const s of seats)if(!s.source&&remaining.length)s.source=remaining.shift();
    }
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
const canEditSeats=o=>o?.kind==='section'&&!o.unassigned&&o.surfaceUse!=='EMPTY'&&o.source?.bookingMode!=='GENERAL_ADMISSION';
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
    if(moved.length){
        checkPlacement(g,moved);
        const issue=zoneIssue({...g,o},o.zones,moved);
        if(issue)throw Error(issue);
    }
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
// of their own. A surface hosts one or more sections, and a section belongs to one surface.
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
// A split should not silently replace an explicit zero fee with the event service's default.
function splitFee(o,g,keys){
    const fees=new Map(standZones(o).map(z=>[z.key,z.source?.serviceFeePerTicket??1]));
    const selected=new Set(g.chairs.filter(s=>keys.has(chairKey(s))).map(s=>fees.get(s.zoneKey??sectionSlot(o))));
    return selected.size>1?null:[...selected][0];
}
// Store only explicit outlines, relative to the surface so they follow moves,
// resizing, rotation and undo. Section.points on the wire is in hall pixels.
let drawingSection=null;
function zonePath(o,z){
    return z.points.map(p=>({x:p.x*o.w,y:p.y*o.h}));
}
function zoneWorld(o,z){
    return zonePath(o,z).map(p=>precisePoint(o,p.x,p.y));
}
function zoneOverlay(z,points,active){
    const focus=active&&chairMode==='pricing'&&z.key===zoneTarget;
    return '<polygon data-section-boundary="'+esc(z.key)+'" pointer-events="none" points="'+points+
        '" stroke="'+(focus?'#ff7900':z.color)+'" fill="'+z.color+'" fill-opacity="'+(focus?.13:.06)+
        '" vector-effect="non-scaling-stroke" stroke-width="'+(focus?2.5:1.7)+'" stroke-dasharray="6 3"/>';
}
function seatWorld(o,s){
    // Apply the same rounding as exportDraft before testing the rotated corners.
    const centre=precisePoint(o,s.x+s.w/2,s.y+s.h/2);
    return footprint({x:Math.round(centre.x-s.w/2),y:Math.round(centre.y-s.h/2),w:s.w,h:s.h,
        rotation:o.angle+(s.layoutRotation??s.rotation??0)});
}
function zoneIssue(g,zones=g.o.zones,chairs=g.chairs){
    if(!zones?.some(z=>z.points?.length))return;
    // Skip distant chairs and boundaries before doing exact polygon checks.
    const bounds=points=>{
        const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
        return {points,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)};
    };
    const overlaps=(a,b)=>a.x1>b.x0&&a.x0<b.x1&&a.y1>b.y0&&a.y0<b.y1&&StudioBoundaries.overlaps(a.points,b.points);
    const stand=g.path.map(p=>precisePoint(g.o,p.x,p.y));
    const paths=[],seats=chairs.map(s=>bounds(seatWorld(g.o,s)));
    for(const z of zones){
        if(!z.points?.length)continue;
        const area=bounds(zoneWorld(g.o,z));
        if(!StudioBoundaries.contains(stand,area.points))return 'Keep the section boundary inside the surface.';
        if(paths.some(other=>overlaps(area,other)))return 'Section boundaries cannot overlap.';
        paths.push(area);
        for(const [i,s] of chairs.entries()){
            if(s.zoneKey===z.key){
                if(!StudioBoundaries.contains(area.points,seats[i].points))return 'Include every assigned chair in full.';
            }else if(overlaps(area,seats[i]))return 'Keep chairs from other sections outside the boundary.';
        }
    }
}
// Only an unsaved draft of the hall page can still bring a section with seats on two surfaces. Saving refuses it.
function sharedZone(o,z){
    return objects.some(other=>other!==o&&other.zones?.some(v=>v.key===z.key));
}
function zoneControls(o,z){
    if(!o.standKey)return '';
    if(!z||!o.zones.some(v=>v.key===z.key))return '<p>Select a section below to draw its boundary.</p>';
    if(sharedZone(o,z))return '<p>This section also has seats on another surface. Assign the seats here to a new section.</p>';
    const custom=z.points?.length;
    return '<button class="border seat-action" id="drawZone">'+icon('polygon')+
        (custom?'Redraw section boundary':'Draw section boundary')+'</button>'+
        (custom?'<button id="resetZone" class="seat-action">Reset boundary</button>':
            '<p>'+(o.zones.length===1?'The section uses the entire surface.':'Automatic boundary based on assigned chairs.')+'</p>');
}
function endZoneSketch(){
    drawingSection=null;tool='select';poly=[];
}
function finishZone(){
    const o=current(),g=scene.find(s=>s.o===o);
    if(!StudioBoundaries.simple(poly))return say('Use 3 to 2,000 distinct corners without crossing edges.');
    const points=poly.map(p=>{
        const v=localDelta(o,p.x-o.x-o.w/2,p.y-o.y-o.h/2);
        return {x:.5+v.x/o.w,y:.5+v.y/o.h};
    });
    const zones=o.zones.map(z=>z.key===drawingSection?{...z,points}:z);
    const error=zoneIssue(g,zones);
    if(error)return say(error);
    endZoneSketch();
    change(()=>o.zones=zones);
}
function zonePanel(o,g){
    const zones=standZones(o),count=focusChair?.keys.length||0;
    const zone=zones.find(z=>z.key===zoneTarget);
    const mixedFees=!zone&&count>0&&splitFee(o,g,new Set(focusChair.keys))===null;
    const fields='<div class="row"><label>Section name<input id="zoneName" maxlength="120" value="'+esc(zone?.name??newZoneName)+'"></label>'+
        '<label>Colour<input id="zoneColor" type="color" value="'+(zone?.color||newZoneColor)+'"></label></div>';
    const names=HallSectionIdentity.captions(zones.map(z=>({id:sectionIds[z.key]??z.source?.id,name:z.name})));
    const groupName=z=>esc(names[zones.indexOf(z)]);
    const axis=(value,title)=>'<button data-zone-axis="'+value+'" aria-pressed="'+(zoneAxis===value)+'" class="'+(zoneAxis===value?'active':'')+'">'+title+'</button>';
    return '<section class="zone-picker"><h3>Assign seats to sections</h3><p>Select seats on the map, then choose a section or create one.</p>'+
        '<div class="layouts">'+axis('column','Columns')+axis('row','Rows')+axis('seat','Individual')+'<button id="zoneAll">Select all</button></div>'+
        '<div class="row zone-count"><strong>'+count+' selected</strong><button id="clearSeats">Clear</button></div>'+
        '<label>Assign to section<select id="zoneTarget"><option value="">+ New section</option>'+
        zones.map(z=>'<option translate="no" value="'+z.key+'" '+(z.key===zoneTarget?'selected':'')+'>'+groupName(z)+'</option>').join('')+'</select></label>'+
        (zone?'':fields)+zoneControls(o,zone)+
        (mixedFees?'<label>Different service fees · choose one per ticket<input id="splitFee" type="number" min="0" max="999999999.99" step="0.01" required></label>':'')+
        '<button class="primary seat-action" id="assignZone" '+(!count?'disabled':'')+'>Assign '+count+' seat'+(count===1?'':'s')+'</button>'+
        (zone?'<details><summary>Edit section name and colour</summary>'+fields+
            '<button class="border seat-action" id="editZone">Apply changes</button></details>':'')+
        '<h4>On this stand</h4>'+zones.map(z=>'<button data-zone="'+z.key+'" title="Select all seats here in this section"><i class="dot" style="background:'+z.color+'"></i>'+
        '<span translate="no">'+groupName(z)+'</span><b>'+g.chairs.filter(s=>(s.zoneKey??sectionSlot(o))===z.key).length+'</b></button>').join('')+
        '<p>Select a section to highlight its seats.</p></section>';
}
function pickZoneSeats(g,seat){
    // Levels and column order come from the stand's local geometry, so a
    // rotated or renumbered bank still selects the same physical chairs.
    const rows=surfaceLevels(g).map(l=>l.blocks.flatMap(b=>b.members).sort((a,b)=>a.u-b.u).map(p=>p.seat));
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
    if(assign&&!keys.size)return say('Select at least one seat.');
    const existing=standZones(o).find(z=>z.key===zoneTarget);
    if(!assign&&!existing)return;
    const name=$('zoneName').value.trim(),color=$('zoneColor').value;
    if(!(existing&&assign)&&(!name||name.length>120||!/^#[\da-f]{6}$/i.test(color)))return say('Choose a section name and colour.');
    let fee=existing?undefined:splitFee(o,g,keys);
    if(fee===null){
        const field=$('splitFee');
        if(!field?.value||!field.checkValidity())return say('Enter one service fee per ticket for this new section.');
        fee=field.valueAsNumber;
    }
    const assigned=g.chairs.map(s=>assign&&keys.has(chairKey(s))?existing?.key??'':s.zoneKey??sectionSlot(o));
    const reset=new Set();
    if(assign){
        // A shared section cannot retain an outline local to its previous stand.
        if(existing?.points?.length&&sharedZone(o,existing))reset.add(existing.key);
        for(const z of o.zones||[]){
            if(!z.points?.length||!assigned.includes(z.key))continue;
            if(g.chairs.some((s,i)=>keys.has(chairKey(s))&&s.zoneKey!==assigned[i]&&
                (s.zoneKey===z.key||assigned[i]===z.key)))reset.add(z.key);
        }
        if(reset.size&&!confirmStudio('This change requires resetting the affected section boundaries. Keep the new seat assignments and let the system redraw those boundaries?'))return;
    }
    const dropped=standZones(o).filter(z=>!assigned.includes(z.key)&&
        !scene.some(other=>other!==g&&other.chairs.some(s=>s.zoneKey===z.key)));
    if(dropped.length&&!confirmStudio('This removes the last seats of '+dropped.map(z=>z.name).join(', ')+
        '. These sections will be removed. Continue?'))return;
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
        for(const other of objects)if(other.zones?.length){
            other.zones=other.zones.map(z=>{
                const updated=z.key===zone.key?zone:z;
                return reset.has(z.key)?{...updated,points:undefined}:updated;
            });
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
    if(drawingSection)return '<h4 translate="no">'+esc(o.zones.find(z=>z.key===drawingSection).name)+'</h4>'+
        '<p>Draw around the highlighted chairs. Click the first corner or press Enter to finish.</p>'+
        '<button class="primary seat-action" id="finishZone">Use boundary</button>'+
        '<div class="layouts"><button id="undoZone">Undo corner</button><button id="cancelZone">Cancel drawing</button></div>';
    const button=(id,title)=>'<button data-chair-mode="'+id+'" class="'+(chairMode===id?'active':'')+'" aria-pressed="'+(chairMode===id)+'">'+title+'</button>';
    const free=g.chairs.filter(s=>s.tableNum==null);
    const rows=[...new Set(free.map(s=>s.rowLabel))];
    const stand=!o.parentKey&&(o.standKey||g.tierPlan?.mode==='TIERED')&&free.length&&!g.tables.length;
    let html='<div class="layouts seat-modes">'+button('section',stand?'Surface':'Section')+button('row','Move row')+
        (free.length?button('column','Move column'):'')+button('seat','Single chair')+button('add','+ Chair')+
        (free.length?button('multi','Multi-select')+button('numbers','Number seats'):'')+
        (stand&&!o.parentKey?button('pricing','Assign seats'):'')+
        (previewAssignment&&g.chairs.length?button('assignment','Preview auto assignment'):'')+'</div>';
    if(chairMode==='section')return fold('seating','Edit seating',html);
    html='<h4>Edit seating</h4>'+html;
    if(chairMode==='pricing')return html+zonePanel(o,g);
    if(chairMode==='assignment'&&trial)return html+'<h3 translate="no">'+esc(g.caption||o.name)+'</h3>'+
        (o.standKey?'<label>Section on this stand<select id="trialZone">'+o.zones.map(z=>
            '<option translate="no" value="'+z.key+'" '+(z.key===trial.zoneKey?'selected':'')+'>'+esc(z.name)+'</option>').join('')+'</select></label>':'')+
        trial.panel(esc);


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
        if(zones.length>1)html+='<label>Section<select id="numberZone"><option value="">All seats on this stand</option>'+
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
    if(scene.reduce((n,z)=>n+z.chairs.length,0)>=seatLimit())return say('This hall already has '+seatLimit().toLocaleString('en')+' seats.');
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
    // Freehand legacy sections have no structural surface to resize.
    if(!o.parentKey&&!o.standKey&&!o.flatKey){
        try{checkPlacement(g,[s]);}catch(err){return say(err.message);}
    }
    try{
        const plan=fitAddition(o,trial=>{
            const base=build(trial);
            const cx=(s.x+size/2)*trial.w/o.w,cy=(s.y+h/2)*trial.h/o.h;
            const trySpot=(x,y)=>{
                const seat={...s,x:Math.round(x-size/2),y:Math.round(y-h/2)};
                try{checkPlacement(base,[seat]);}catch{return null;}
                const candidate={...trial,extraSeats:[...(trial.extraSeats||[]),seat]};
                build(candidate);
                return candidate;
            };
            const exact=trySpot(cx,cy);
            if(exact)return exact;
            for(let r=1;r<=6;r++)for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){
                if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
                const near=trySpot(cx+dx*(size+2),cy+dy*(h+2));
                if(near)return near;
            }
            throw Error('Keep the whole chair inside this section.');
        },[1,2,4,8].flatMap(k=>[[o.w+k*(size+3),o.h],[o.w,o.h+k*(h+3)],[o.w+k*(size+3),o.h+k*(h+3)]]));
        applyAddition(o,plan,()=>{chairMode='seat';focusChair={key:extraKey,row:chairRow(s)};});
    }catch(err){say(window.AdminLanguage?.t(err.message)??err.message);}
}
function beginChairEdit(e,o,p){
    if(chairMode==='add')return placeChair(o,p);
    const index=e.target.closest('[data-chair]')?.dataset.chair;
    const g=scene.find(g=>g.o===o);
    const s=g.chairs[index];
    if(!s)return say('Pick a chair or switch to Section.');
    if(chairMode==='pricing')return pickZoneSeats(g,s);
    if(chairMode==='assignment')return trial.seats.has(chairKey(s))?trial.clickSeat(chairKey(s)):say('Pick a chair in this section.');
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
    const exact=!o.angle&&o.points&&(o.tiering?.setting==='OUTDOOR'||o.surfaceType==='CURVED_TIERED'||o.kind==='stage');
    // Rounding cut endpoints separately from the outer corners can move a
    // zone outside its surface after rotation. Use one precise transform.
    const precise=o.parentKey||childrenOf(o).length||o.admissionZones||o.zones?.some(z=>z.points?.length);
    const result={path,points:path.map(p=>precise?precisePoint(o,p.x,p.y):
        exact?{x:o.x+p.x,y:o.y+p.y}:rotate(o,p.x,p.y)),chairs:[],tables:[]};
    if(o.kind==='section'&&o.admissionZones){
        const sx=o.w/(o.admissionWidth||o.w),sy=o.h/(o.admissionHeight||o.h);
        result.admissionZones=o.admissionZones.map(z=>({...z,points:z.points.map(p=>({x:p.x*sx,y:p.y*sy}))}));
    }
    if(o.kind!=='section'||seatless(o))return result;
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
        const frame=(o.parentKey||o.standKey&&o.surfaceType==='FLAT')&&o.points?interiorBox(o):{x:0,y:0,w:o.w,h:o.h};
        const freeHeight=frame.h-(o.reserve||0);
        const rise=o.pattern==='arc'?Math.abs(o.bend)*freeHeight/380:0;
        const bank=o.pattern==='straight'&&localTreads(o);
        const treads=bank&&bank.centres.length===o.rows?bank:null;
        const dy=treads?treads.pitch:(freeHeight-44-rise)/o.rows;
        for(let r=0;r<o.rows;r++){
            const n=o.pattern==='fan'?Math.ceil(o.count*(.55+.45*(r+1)/o.rows)):o.count;
            const dx=(frame.w-28)/o.count;
            const cy=treads?treads.centres[r]:frame.y+34+dy*(r+.5);
            const edge=treads?Math.floor(2*Math.min(cy,o.h-cy)-2):21;
            const size=Math.min(21,edge,Math.floor(Math.min(dx,dy)*.73));
            if(size<5)throw Error('Enlarge this section or reduce the seat count.');
            let number=0;
            for(let c=0;c<n;c++){
                const u=(2*c+1)/n-1;
                const x=frame.x+frame.w/2+u*n*dx/2-size/2,y=cy+rise*(o.bend<0?u*u:1-u*u)-size/2;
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
function surfaceHint(){
    if(tool==='area')return 'Drag inside the surface to draw a section.';
    if(tool!=='stand')return null;
    if(!standDefaults.mode)return 'Choose a surface shape first.';
    return standDefaults.mode==='CURVED_TIERED'?'Click to place the arc at the selected size.':null;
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
function rotatable(o){
    if(o?.kind==='stage')return true;
    return o?.kind==='section'&&!o.unassigned&&o.surfaceType!=='CURVED_TIERED'&&
        parentOf(o)?.surfaceType!=='CURVED_TIERED';
}
function rotationControls(o){
    const ar=document.documentElement?.lang==='ar';
    return '<div class="row"><label>'+(ar?'زاوية الدوران (°)':'Rotation (°)')+
        '<input type="number" dir="ltr" id="turnAngle" min="-180" max="180" step="1" required value="'+o.angle+'"></label>'+
        '<label>'+(ar?'ض يسار · ث يمين':'Q left · E right')+
        '<input type="range" dir="ltr" id="turnSlider" min="-180" max="180" value="'+o.angle+'"></label></div>';
}
function rotationHandle(o){
    if(!rotatable(o)||tool!=='select'||picked!=null||chairMode!=='section')return '';
    const top=precisePoint(o,o.w/2,0),bottom=precisePoint(o,o.w/2,o.h);
    const clearance=p=>Math.min(p.x,W-p.x,p.y,H-p.y);
    const flip=clearance(top)*scale<42&&clearance(bottom)>clearance(top);
    const p=flip?bottom:top;
    return '<g data-object="'+o.id+'" transform="translate('+p.x+' '+p.y+') rotate('+(o.angle+(flip?180:0))+') scale('+1/scale+')">'+
        '<path d="M0 0V-21" stroke="#6248df" stroke-width="2" pointer-events="none"/>'+
        '<circle cy="-32" r="12" fill="#6248df" stroke="white" stroke-width="2" data-turn="1" style="cursor:grab"/>'+
        '<path d="M5 -34a5.5 5.5 0 1 0 0 5 M5 -38v5H0" fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round" pointer-events="none"/></g>';
}
function startTurn(o){
    const cx=o.x+o.w/2,cy=o.y+o.h/2;
    const members=[o,...childrenOf(o)].map(item=>({
        item,angle:item.angle,dx:item.x+item.w/2-cx,dy:item.y+item.h/2-cy
    }));
    return {type:'turn',before:snapshot(),cx,cy,members,angle:o.angle};
}
function turnTo(d,angle){
    const delta=degrees(angle-d.angle);
    for(const {item,dx,dy,angle:a} of d.members){
        const v=localDelta({angle:-delta},dx,dy);
        item.x=d.cx+v.x-item.w/2;
        item.y=d.cy+v.y-item.h/2;
        item.angle=degrees(a+delta);
    }
    // Keep the group together at a room edge and let automatic room sizing
    // adjust the canvas on commit. A child must stay on its own surface.
    const root=d.members[0].item;
    if(!root.parentKey){
        const points=localOutline(root).map(p=>precisePoint(root,p.x,p.y));
        const correction=(axis,limit)=>{
            const values=points.map(p=>p[axis]);
            const min=Math.min(...values),max=Math.max(...values);
            return min<0?-min:!autoRoom&&max>limit?limit-max:0;
        };
        const dx=correction('x',W),dy=correction('y',H);
        for(const {item} of d.members){item.x+=dx;item.y+=dy;}
    }
    turnPreview=true;
    try{draw();}finally{turnPreview=false;}
    if(editing3)preview3.repaint();
}
function finishTurn(d){
    if(problem){
        const msg=problem;
        ({objects,selected,W,H,autoRoom}=JSON.parse(d.before));
        refresh();
        say(window.AdminLanguage?.t(msg)??msg);
        return;
    }
    remember(d.before);
    refresh();
}
function setTurn(o,angle){
    if(!rotatable(o)||!Number.isInteger(angle)||Math.abs(angle)>180)return refresh();
    const d=startTurn(o);
    turnTo(d,angle);
    finishTurn(d);
}
function pointerBearing(d,p){
    return Math.atan2(p.y-d.cy,p.x-d.cx)*180/Math.PI;
}
let sliderTurn,turnPreview=false;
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
        if(g.o.parentKey){
            const parent=scene.find(p=>p.o===parentOf(g.o));
            if(parent?.levels?.length){
                // Match the physical stair below each chair, independently of the row label.
                const {o,radial,levels}=parent;
                const angle=(o.tiering.angle||0)*Math.PI/180;
                for(const seat of g.chairs){
                    const p=precisePoint(g.o,seat.x+seat.w/2,seat.y+seat.h/2);
                    const local=localDelta(o,p.x-o.x-o.w/2,p.y-o.y-o.h/2);
                    const f=radial?(Math.hypot(p.x-radial.cx,p.y-radial.cy)-radial.inner)/(radial.outer-radial.inner):
                        .5+Math.cos(angle)*local.y/o.h-Math.sin(angle)*local.x/o.w;
                    seat.elevation=levels[Math.min(levels.length-1,Math.max(0,Math.floor(f*levels.length)))].height;
                }
            }
        }
        else if(seatless(g.o)&&g.o.tiering.mode==='TIERED'){
            const {tiering:t,rows}=g.o;
            const heights=Object.fromEntries(Array.from({length:rows},(_,i)=>[i+1,t.heights?.[i+1]??t.base+t.rise*i]));
            if(Object.values(heights).some((h,i)=>h>300||i&&h<=heights[i])){
                problem=g.o.name+' · Heights must increase from front to back and stay within 300 px.';g.invalid=true;
            }else {
                g.partitioned=childrenOf(g.o).length>0;
                layoutSeatingTiers(g,{...t,mode:'TERRACE',heights});
            }
        }else if(g.o.tiering?.mode==='TERRACE'||canEditSeats(g.o)&&(g.o.tiering?.mode==='TIERED'||legacyArena&&g.o.imported)){
            layoutSeatingTiers(g,g.o.tiering,legacyArena);
            if(g.levels?.some((l,i)=>l.height>300||i&&l.height<=g.levels[i-1].height)){
                problem=g.o.name+' · Heights must increase from front to back and stay within 300 px.';g.invalid=true;
            }
        }
        if(g.o.parentKey){
            const parent=scene.find(p=>p.o===parentOf(g.o));
            if(!parent||!StudioBoundaries.contains(parent.points,g.points)){
                problem='Keep the section boundary inside the surface.';g.invalid=true;
            }
        }
        const issue=zoneIssue(g);
        if(issue){problem=issue;g.invalid=true;}
        const conflict=numberingError(g);
        if(conflict){problem=g.o.name+' · '+conflict;g.invalid=true;}
        if(!(autoRoom&&(drag?.type==='move'||turnPreview))&&g.points.some(p=>p.x<0||p.y<0||p.x>W||p.y>H)||g.o.kind==='gate'&&(g.o.x<0||g.o.y<0)){
            problem=(g.o.kind==='gate'?gateLabel(g.o)||gateTitle(g.o):g.o.name)+' is outside the room.';g.invalid=true;
        }
        for(const other of scene.slice(0,i)){
            if(g.o.unassigned||other.o.unassigned||g.o.source?.objectType||other.o.source?.objectType)continue;
            // A stage may sit on a structural floor. Check it against the
            // individual zones on that floor, not the room-sized outline.
            const besideStage=g.o.kind==='stage'?other:other.o.kind==='stage'?g:null;
            if(besideStage?.o.surfaceType==='FLAT'&&besideStage.o.standKey&&
                !besideStage.o.parentKey&&besideStage.o.surfaceUse==='EMPTY')continue;
            if(g.o.parentKey||other.o.parentKey){
                if(besideStage&&StudioBoundaries.overlaps(g.points,other.points)){
                    // Builder sections include empty space around the stage runway.
                    if(sharedRoom&&besideStage.o.imported&&besideStage.chairs.length){
                        const stage=besideStage===g?other:g;
                        const occupied=[...besideStage.chairs,...besideStage.tables].some(s=>
                            StudioBoundaries.overlaps(stage.points,seatWorld(besideStage.o,{...s,h:s.h??s.d})));
                        if(!occupied)continue;
                    }
                    problem=besideStage.o.name+' overlaps '+planName(besideStage===g?other.o:g.o);g.invalid=other.invalid=true;
                }
                if(g.o.parentKey&&g.o.parentKey===other.o.parentKey&&StudioBoundaries.overlaps(g.points,other.points)){
                    problem='Section boundaries cannot overlap.';g.invalid=other.invalid=true;
                }
                continue;
            }
            if(g.o.imported&&other.o.imported&&(!g.o.source.points?.length||!other.o.source.points?.length))continue;
            if(g.o.standKey&&other.o.standKey?StudioBoundaries.overlaps(g.points,other.points):
                crossZone(g.points,other.points)||insideZone(g.points,other.points[0])||insideZone(other.points,g.points[0])){
                problem=planName(g.o)+' overlaps '+planName(other.o);g.invalid=other.invalid=true;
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
    const countedGA=new Set();
    let seats=0,tables=0,sections=new Set(zones.flatMap(g=>g.chairs.map(s=>s.zoneKey)).filter(Boolean)).size,general=0;
    for(const {o,path,chairs,tables:groups,invalid,caption,levels,radial,admissionZones} of scene){
        const active=o.id===selected,ink=invalid?'#cd3852':o.color;
        const {w,h}=o;
        html+='<g data-object="'+o.id+'" transform="translate('+o.x+' '+o.y+') rotate('+o.angle+' '+w/2+' '+h/2+')">';
        if(o.kind==='section'){
            seats+=chairs.length;tables+=groups.length;
            const repeated=o.sharedOutline&&countedGA.has(sectionSlot(o));
            if(o.sharedOutline)countedGA.add(sectionSlot(o));
            if(!repeated&&!o.unassigned&&(!o.standKey||o.surfaceUse==='GENERAL_ADMISSION'||o.parentKey&&o.surfaceUse==='EMPTY'))sections+=admissionZones?.length||1;
            html+='<polygon '+(o.unassigned?'pointer-events="none" ':'')+'points="'+pts(path)+'" fill="'+ink+'" fill-opacity=".085" stroke="'+ink+'" stroke-width="'+(active?3:1.3)+'"/>';
            for(const z of o.zones||[])if(z.points?.length)html+=zoneOverlay(z,pts(zonePath(o,z)),active);
            const capacity=o.source?.bookingMode==='GENERAL_ADMISSION'?o.source.capacity||0:0;
            if(!repeated)general+=capacity;
            const inventory=o.sharedOutline?'':sectionInventory(o,chairs);
            const levelsText=levels?levels.length+' tiers':'';
            const label=[caption||o.name, levelsText && (window.AdminLanguage?.t(levelsText) ?? levelsText),
                window.AdminLanguage?.t(inventory) ?? inventory].filter(Boolean).join(' · ');
            if((capacity||seatless(o))&&levels&&!radial){
                for(let i=1;i<levels.length;i++){
                    const edge=path.slice(0,path.length/2).map((a,j)=>{
                        const b=path.at(-1-j);
                        return {x:a.x+(b.x-a.x)*i/levels.length,y:a.y+(b.y-a.y)*i/levels.length};
                    });
                    html+='<polyline points="'+pts(edge)+'" fill="none" stroke="'+ink+'" stroke-opacity=".45" stroke-width="2"/>';
                }
            }
            if(radial&&(capacity||seatless(o))){
                const a=radial.sweep/2,depth=(radial.outer-radial.inner)/levels.length;
                const lines=levels.map((_,i)=>{
                    const r=radial.inner+(i+.5)*depth,dx=r*Math.sin(a),y=radial.cy-o.y-r*Math.cos(a),x=radial.cx-o.x;
                    return 'M'+(x-dx)+' '+y+'A'+r+' '+r+' 0 0 1 '+(x+dx)+' '+y;
                });
                const treads='<path d="'+lines.join(' ')+'" fill="none" stroke-width="'+depth*.62+'" stroke-opacity=".64"';
                if(admissionZones){
                    admissionZones.forEach((zone,index)=>{
                        const id='ga-rim-'+o.id+'-'+index;
                        html+='<clipPath id="'+id+'"><polygon points="'+pts(zone.points)+'"/></clipPath>'+
                            treads+' stroke="'+zone.color+'" clip-path="url(#'+id+')"/>';
                    });
                }else html+=treads+' stroke="'+ink+'"/>';
            }
            const width=Math.max(1,w-16),fit=label.length*12>width?' textLength="'+width+'" lengthAdjust="spacingAndGlyphs"':'';
            const number=stadiumDesign&&!o.parentKey&&!childrenOf(o).length&&StadiumBuilder.blockKey(o.standKey)&&/\d+$/.exec(caption||o.name)?.[0];
            if(number)html+='<title>'+esc(label)+'</title>';
            else if(admissionZones)html+=admissionOverlay(o,admissionZones,active);
            else if(radial){
                // Follow the outside of the bank instead of covering its last row.
                const gap=Math.min(26,...zones.filter(z=>z.radial?.inner>radial.outer).map(z=>z.radial.inner-radial.outer));
                const size=Math.min(15,gap*.64),r=radial.outer+gap*.24,a=radial.sweep/2;
                const x=radial.cx-o.x,y=radial.cy-o.y-r*Math.cos(a),dx=r*Math.sin(a),id='arc-caption-'+o.id;
                if(size>=7){
                    html+='<path id="'+id+'" d="M'+(x-dx)+' '+y+' A'+r+' '+r+' 0 0 1 '+(x+dx)+' '+y+'" fill="none"/>'+
                        '<text pointer-events="none" font-weight="600" fill="'+ink+'" font-size="'+size+'" text-anchor="middle"'+fit+'>'+
                        '<textPath href="#'+id+'" startOffset="50%">'+esc(label)+'</textPath></text>';
                }
            }else if(chairs.length&&localTreads(o)){
                const y=Math.floor(Math.min(...chairs.map(s=>s.y))-2);
                if(y>=4)html+='<text x="'+w/2+'" y="'+Math.min(y,20)+'" fill="'+ink+'" font-size="'+Math.max(10,Math.min(15,y))+'" stroke="white" stroke-width="2" paint-order="stroke" text-anchor="middle"'+fit+'>'+esc(label)+'</text>';
                else html+='<title>'+esc(label)+'</title>';
            }else if(!childrenOf(o).length&&(chairMode==='section'||capacity))html+='<text x="'+w/2+'" y="24" fill="'+ink+'" font-size="20" text-anchor="middle"'+fit+'>'+esc(label)+'</text>';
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
            if(number&&(!active||chairMode==='section'))html+=blockNumber(o,path,number,invalid?ink:'#25283a');
        }else if(isPitch(o)){
            html+=pitchMarkup(w,h,planName(o));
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
            if(o.surfaceType!=='CURVED_TIERED')for(const [i,[x,y]] of [[0,0],[w,0],[w,h],[0,h]].entries())html+='<rect style="cursor:'+(i%2?'nesw':'nwse')+'-resize" data-handle="'+i+'" x="'+(x-8)+'" y="'+(y-8)+'" width="16" height="16" rx="3" fill="white" stroke="#6248df" stroke-width="3"/>';
        }
        html+='</g>';
    }
    if(poly.length)html+='<polyline points="'+pts(poly)+'" fill="#7965dd30" stroke="#6948d8" stroke-width="4"/>'+poly.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="7" fill="#6248df"/>').join('');
    if(drag?.type==='new')html+='<polygon points="'+pts(placementPreview())+'" stroke="#6747da" stroke-width="3" fill="#6747da20"/>';
    guides=editingGuides();
    map.innerHTML=html+guideOverlay(p=>p,scale)+rotationHandle(current());
    $('stats').innerHTML='<button id="roomSize" title="Resize room">'+W+' × '+H+'</button><em>·</em><b>'+sections+'</b> sections <em>·</em> <b>'+tables+'</b> tables <em>·</em> <b>'+seats+'</b> seats'+(general?'<em>·</em><b>'+general+'</b> GA':'');
    $('scale').textContent=Math.round(zoom*100)+'%';
    $('hint').textContent=problem||surfaceHint()||guideHint()||(tool==='polygon'?'Click corners · Enter to finish · Esc to cancel':tool==='select'?'Drag to move · Scroll to zoom':tool==='pan'?'Drag the canvas':tool==='gate'?gateHint():'Drag a rectangle to place');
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
const standDefaults={rows:5,count:18,mode:'TIERED',setting:'INDOOR',angle:0,base:8,rise:8,
    surfaceUse:'EMPTY',capacity:100,radius:150,depth:24,sweep:140};
function seatless(o){
    return !!o?.standKey&&['EMPTY','GENERAL_ADMISSION'].includes(o.surfaceUse);
}
function surfaceLevels(g){
    if(g.levels)return g.levels;
    // Flat geometry has no tier plan. Keep its row membership and local left-to-right order.
    const rows=new Map();
    for(const seat of g.chairs){
        if(!rows.has(seat.rowLabel))rows.set(seat.rowLabel,[]);
        rows.get(seat.rowLabel).push({seat,u:seat.x+seat.w/2,v:seat.y+seat.h/2});
    }
    return [...rows.values()].map(members=>({seats:members.length,
        blocks:[{members:members.sort((a,b)=>a.u-b.u)}],depth:members.reduce((n,p)=>n+p.v,0)/members.length}))
        .sort((a,b)=>a.depth-b.depth);
}
// Choose an interior label span even on a curved bank or a concave outline.
function zoneLabelSpan(points){
    const ys=points.map(p=>p.y),top=Math.min(...ys),height=Math.max(...ys)-top;
    let best=null;
    for(const ratio of [.5,.35,.65,.2,.8]){
        const y=top+height*ratio,xs=[];
        points.forEach((a,i)=>{
            const b=points[(i+1)%points.length];
            if((a.y>y)!==(b.y>y))xs.push(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y));
        });
        xs.sort((a,b)=>a-b);
        for(let i=0;i+1<xs.length;i+=2){
            const width=xs[i+1]-xs[i];
            if(!best||width>best.width*1.2)best={x:(xs[i]+xs[i+1])/2,y,width,height};
        }
    }
    return best;
}
function admissionOverlay(o,zones,active){
    let html='';
    for(const z of zones){
        const label=z.name+' · '+z.capacity;
        html+='<polygon points="'+pts(z.points)+'" stroke="'+z.color+'" stroke-width="2" fill="'+z.color+'" fill-opacity=".23"><title>'+esc(label)+'</title></polygon>';
        const span=zoneLabelSpan(z.points);
        if(!span)continue;
        const size=Math.min(19,span.height*.48),width=Math.max(1,span.width-16);
        const fit=label.length*size*.58>width?' textLength="'+width+'" lengthAdjust="spacingAndGlyphs"':'';
        html+='<text translate="no" x="'+span.x+'" y="'+(span.y+size*.35)+'" font-weight="600" text-anchor="middle" pointer-events="none" fill="#263249" stroke="#fff" stroke-width="4" paint-order="stroke" font-size="'+size+'"'+fit+'>'+esc(label)+'</text>';
    }
    if(active&&tool==='select'&&o.admissionAxis){
        const alongX=o.admissionAxis==='x',axis=o.admissionAxis;
        const ring=radialBand(outline(o).map(([u,v])=>({x:u*o.w,y:v*o.h})));
        o.admissionCuts.forEach((cut,i)=>{
            let x,y;
            if(ring){
                const r=alongX?(ring.inner+ring.outer)/2:ring.outer-(ring.outer-ring.inner)*cut;
                const theta=alongX?(cut-.5)*ring.sweep:0;
                x=ring.cx+r*Math.sin(theta);y=ring.cy-r*Math.cos(theta);
            }else{
                const pos=cut*(alongX?o.w:o.h);
                const edge=zones[i].points.filter(p=>Math.abs(p[axis]-pos)<1e-5);
                if(edge.length<2)return;
                x=(edge[0].x+edge[1].x)/2;y=(edge[0].y+edge[1].y)/2;
            }
            html+='<circle data-divider="'+i+'" cx="'+x+'" cy="'+y+'" r="'+Math.min(14,8/scale)+'" fill="#6044dc" stroke="white" stroke-width="2" style="cursor:'+(alongX?'ew':'ns')+'-resize"><title>Drag divider</title></circle>';
        });
    }
    return html;
}
function sharedMembers(o){
    return o.sharedOutline?objects.filter(b=>b.sharedOutline&&sectionSlot(b)===sectionSlot(o)):[o];
}
function admissionControls(o){
    const zones=o.admissionZones;
    if(!zones)return '<label>Section name<input data-field="admissionName" required maxlength="120" value="'+esc(o.admissionName)+'"></label>'+
        '<label>Capacity<input id="surfaceCapacity" type="number" min="1" max="10000000" required value="'+o.source.capacity+'"></label>'+
        (o.sharedOutline?'<p>'+(document.documentElement?.lang==='ar'?'سعة مشتركة لكل بلوكات القسم':'Shared capacity across all blocks of this section')+'</p>':'<button id="splitAdmission" class="border">Split admission area</button>');
    const option=(key,title)=>'<option value="'+key+'" '+(key===o.admissionAxis?'selected':'')+'>'+title+'</option>';
    const controls='<div class="row"><label>Split direction<select id="admissionAxis">'+
        (o.admissionAxis?'':'<option selected disabled>Custom</option>')+option('x','Side by side')+option('y','Front to back')+
        '</select></label><label>Sections<input id="admissionCount" type="number" required min="2" max="100" value="'+zones.length+'"></label></div>';
    const field=(i,k)=>' data-ga-index="'+i+'" data-ga-field="'+k+'" required';
    return controls+'<div class="zone-picker"><div class="row zone-count"><span>Total capacity</span><b>'+o.source.capacity+'</b></div>'+
        zones.map((z,i)=>'<div class="row"><label>Section name<input type="text"'+field(i,'name')+' maxlength="120" value="'+esc(z.name)+'"></label>'+
            '<label>Color<input type="color"'+field(i,'color')+' value="'+z.color+'"></label></div>'+
            '<div class="row ga-quantities"><label>Capacity<input type="number" min="1" max="10000000"'+field(i,'capacity')+' value="'+z.capacity+'"></label>'+
            (o.admissionCuts?.[i]!=null?'<label>Divider (%)<input type="number" min="0.01" max="99.99" step="0.01"'+field(i,'cut')+' value="'+Number((100*o.admissionCuts[i]).toFixed(2))+'"></label>':'')+
            '</div>').join('')+'</div><p>Prices are set per section in the event.</p><button id="mergeAdmission" class="border">Merge into one section</button>';
}
function syncAdmission(o,zones){
    const first=zones[0];
    o.admissionZones=zones;
    o.admissionName=first.name;
    o.color=first.color;
    o.sectionSlot=first.sectionSlot;
    o.source={...o.source,capacity:zones.reduce((sum,z)=>sum+z.capacity,0)};
}
function splitAdmission(o,axis,count,cuts){
    const old=o.admissionZones||[],total=o.source.capacity;
    if(!Number.isInteger(count)||count<2||count>100||count>total){say('Each section must have at least one admission.');return refresh();}
    if(old.length&&count!==old.length&&!confirmStudio('Changing the section count redistributes capacity evenly and removes any surplus sections. Continue?'))return refresh();
    if(old.length&&!o.admissionAxis&&!confirmStudio('Replace the custom boundaries with straight dividers?'))return refresh();
    cuts??=Array.from({length:count-1},(_,i)=>(i+1)/count);
    const path=scene.find(g=>g.o===o).path;
    let pieces;
    try{pieces=studioSplitAdmission(path,axis,cuts);}
    catch(error){say(error.message);refresh();return;}
    change(()=>{
        // Older terraces store their footprint on the GA section. Promote it
        // only when the admin actually splits it, keeping the original slot.
        if(!o.standKey){
            const raised=o.tiering?.mode==='TERRACE';
            const curved=raised&&scene.find(g=>g.o===o).radial;
            const tiering=raised?{...o.tiering,mode:'TIERED'}:{mode:'FLAT'};
            Object.assign(o,{standKey:newStandKey(),surfaceUse:'GENERAL_ADMISSION',
                surfaceType:curved?'CURVED_TIERED':raised?'TIERED':'FLAT',tiering,
                rows:raised?Object.keys(tiering.heights).length:1,zones:[],admissionName:o.name});
        }
        const zones=pieces.map((points,i)=>{
            const existing=old[i],slot=i?'s'+next:sectionSlot(o);
            if(i&&!existing)next++;
            const source=i?{currency:o.source.currency,serviceFeePerTicket:o.source.serviceFeePerTicket}:o.source;
            return {...(existing||{source,sectionSlot:slot,name:i?(o.name.slice(0,114)+' '+(i+1)):o.admissionName,
                color:i?colors[(Math.max(0,colors.indexOf(o.color))+i)%colors.length]:o.color}),
                points,capacity:count===old.length?existing.capacity:Math.floor(total/count)+(i<total%count?1:0)};
        });
        syncAdmission(o,zones);
        Object.assign(o,{admissionAxis:axis,admissionCuts:cuts,admissionWidth:o.w,admissionHeight:o.h});
    });
}
function setAdmissionCut(o,i,value){
    const cuts=[...o.admissionCuts];cuts[i]=value;
    if(!(value>(cuts[i-1]??0)&&value<(cuts[i+1]??1)))throw Error('Keep dividers in ascending order.');
    const pieces=studioSplitAdmission(scene.find(g=>g.o===o).path,o.admissionAxis,cuts);
    o.admissionZones=o.admissionZones.map((z,j)=>({...z,points:pieces[j]}));
    Object.assign(o,{admissionCuts:cuts,admissionWidth:o.w,admissionHeight:o.h});
}
function editAdmission(o,input){
    if(!input.checkValidity()||!input.value.trim())return refresh();
    if(input.id==='admissionAxis')return splitAdmission(o,input.value,o.admissionZones.length);
    if(input.id==='admissionCount')return splitAdmission(o,o.admissionAxis||'x',Number(input.value));
    const field=input.dataset.gaField,i=Number(input.dataset.gaIndex);
    try{
        change(()=>{
            if(field==='cut')return setAdmissionCut(o,i,Number(input.value)/100);
            const value=field==='capacity'?Number(input.value):input.value.trim();
            syncAdmission(o,o.admissionZones.map((z,j)=>i===j?{...z,[field]:value}:z));
        });
    }catch(error){say(error.message);refresh();}
}
function surfaceControls(o,g){
    const use=o?.surfaceUse||'SEATED';
    const t=o?.tiering||standDefaults;
    const shape=o?.surfaceType||t.mode;
    const select=(id,title,values,active)=>'<label>'+title+'<select id="'+id+'">'+Object.entries(values)
        .map(([value,text])=>'<option value="'+value+'" '+(active===value?'selected':'')+'>'+text+'</option>').join('')+'</select></label>';
    if(o&&use==='EMPTY')return emptyControls(o);
    if(g?.radial||shape==='CURVED_TIERED')
        return (o?.surfaceUse==='GENERAL_ADMISSION'?admissionControls(o):'')+
            '<p>Use the amphitheatre builder to adjust the curved surface and ticket type.</p>';
    let html=select('surfaceUse','Surface content',{SEATED:'Numbered seats',GENERAL_ADMISSION:'General admission',EMPTY:'Empty surface'},o?use:standDefaults.surfaceUse);
    if(o&&use!=='SEATED')html+=peerControls(o);
    html+=select('surfaceType','Surface shape',{TIERED:'Tiered',FLAT:'Flat'},shape);
    if((o?use:standDefaults.surfaceUse)==='GENERAL_ADMISSION'){
        html+=o?admissionControls(o):'<label>Capacity<input id="surfaceCapacity" type="number" min="1" max="10000000" required value="'+standDefaults.capacity+'"></label>';
    }
    if((o?use:standDefaults.surfaceUse)==='EMPTY')html+='<p>No tickets are sold on this surface. Add a section later.</p>';
    if(o&&use==='SEATED')html+='<button class="border" data-stand="false">Detach to floor</button>';
    return html;
}
// ---- The stands of a stadium. They start as general admission, and the admin gives numbered seats to the stands that need them.
// Numbered seats take the places that the building has, never a plain grid.
let readyStadium=null;
const loadReadyStadium=()=>readyStadium??=fetch('/js/amman-stadium.json?v=4').then(response=>{
    if(!response.ok)throw Error('Template unavailable');
    return response.json();
}).catch(error=>{readyStadium=null;throw error;});
/** The same layout with as many places, and none of them numbered. */
function standing(layout){
    const places=new Map();
    for(const s of layout.seats)places.set(s.sectionKey,(places.get(s.sectionKey)??0)+1);
    return {...layout,seats:[],sections:layout.sections.map(({tiering,...s})=>({...s,bookingMode:'GENERAL_ADMISSION',capacity:places.get(s.clientKey)}))};
}
const stadiumStand=o=>!!o?.standKey&&!o.parentKey&&!o.sharedOutline&&(roomFinish==='stadium'||roomFinish==='built'&&!!stadiumDesign&&!!StadiumBuilder.blockKey(o.standKey));
const standUse=o=>o.surfaceUse||'SEATED';
const standClass=o=>/^(.+) #\d+$/.exec(o.zones?.[0]?.name??o.admissionName??'')?.[1];
/** The stands that would change if they sold the same as this one: those of its class, or all of them. */
function stadiumPeers(o,whole){
    const own=standClass(o);
    return !stadiumStand(o)||!whole&&!own?[]:objects.filter(p=>p!==o&&stadiumStand(p)&&!['EMPTY',standUse(o)].includes(standUse(p))&&
        (whole||standClass(p)===own)&&!(p.admissionZones?.length>1)&&!sharesSection(p)&&!childrenOf(p).length);
}
function peerControls(o){
    const same=stadiumPeers(o,false).length,all=stadiumPeers(o,true).length,what=standUse(o)==='SEATED'?'Numbered seats':'General admission';
    const button=(scope,text)=>'<button type="button" class="border stadium-peers" data-peers="'+scope+'">'+what+' for '+text+'</button>';
    return (same?button('class','all of '+esc(standClass(o))):'')+(all>same?button('all','the whole stadium'):'');
}
/** These stands as their own stadium fills them with seats, by key. A stand that was drawn or reshaped by hand is not among them. */
async function ownStands(list){
    let layout;
    if(roomFinish==='built'){
        const design=StadiumBuilder.follow(stadiumDesign,Object.fromEntries(list.map(o=>[StadiumBuilder.blockKey(o.standKey),'seats'])));
        layout=StadiumBuilder.build(await import('/viewer/v1/plugins/custom-stadium-v1.js'),design);
    }else layout=await loadReadyStadium();
    const wanted=new Map(list.map(o=>[o.standKey,o])),near=(a,b,by)=>Math.abs(a-b)<by;
    const {model}=studioFromHall({...layout,stagePoints:[],stands:layout.stands.filter(s=>wanted.has(s.key)),
        sections:layout.sections.filter(s=>wanted.has(s.surfaceKey)),seats:layout.seats.filter(s=>wanted.has(s.standKey))});
    return new Map(model.objects.filter(own=>{
        const o=wanted.get(own.standKey);
        return own.loose?.length&&near(o.w,own.w,.5)&&near(o.h,own.h,.5)&&o.points?.length===own.points.length&&
            o.points.every(([u,v],i)=>near(u,own.points[i][0],.002)&&near(v,own.points[i][1],.002));
    }).map(own=>[own.standKey,own]));
}
async function changeStands(list,use){
    const numbered=use==='SEATED';
    let own=new Map();
    if(numbered)try{own=await ownStands(list);}
    catch(error){console.error(error);say('Could not load the seats of this stadium. Try again.');return refresh();}
    if(!list.length||!list.every(o=>objects.includes(o)&&stadiumStand(o)))return refresh();      // the drawing changed in the meantime
    if(numbered&&list.length===1&&!own.size){applySurfaceUse(list[0],use);return refresh();}
    if(list.some(sharesSection)){say(keepOneSection);return refresh();}
    const ready=numbered?list.filter(o=>own.has(o.standKey)):list;
    if(!ready.length){say('These stands have a shape of their own. Change them one by one.');return refresh();}
    const chairs=o=>scene.find(g=>g.o===o)?.chairs.length??0;
    const places=o=>numbered?own.get(o.standKey).loose.length:chairs(o)||standDefaults.capacity,total=ready.reduce((n,o)=>n+places(o),0);
    if(numbered&&scene.reduce((n,g)=>n+(ready.includes(g.o)?0:g.chairs.length),total)>seatLimit()){say(tooManySeats());return refresh();}
    // Nothing gets lost when a stand that sells its ordinary number of places receives its seats.
    if(!(numbered&&ready.every(o=>!(o.admissionZones?.length>1)&&o.source?.capacity===places(o)))&&!confirmStudio(replaceContent))return refresh();
    const filled=ready.map(o=>{
        const content=surfaceContent(o,use);
        if(!numbered){
            content.source.capacity=places(o);
            return {...content,rows:Object.keys(o.tiering?.heights??{}).length||content.rows};
        }
        const {rows,count,surfaceType,tiering,loose}=own.get(o.standKey);
        return {...content,rows,count,surfaceType,tiering,imported:true,manual:[],
            loose:loose.map(s=>({...s,zoneKey:content.zones[0].key,source:{...s.source,slotKey:o.standKey+':'+s.label}}))};
    });
    change(()=>ready.forEach((o,i)=>Object.assign(o,filled[i])));
    if(!objects.includes(ready[0]))return;               // refused, and the notice says why
    const left=list.length-ready.length;
    say((numbered?'Numbered seats':'General admission')+' ready · '+total.toLocaleString('en')+' places. '+
        (left?left+' stands with a shape of their own did not change.':'Review before saving.'));
    if(numbered)phoneNotice();
}
/** A phone gets the whole map in one message. Too many numbered seats leave it with the flat map. */
function phoneNotice(){
    let layout;
    try{layout=exportDraft();}catch{return;}             // the drawing has another problem, which saving will tell
    if(StadiumBuilder.messageSize(layout)>StadiumBuilder.MESSAGE)
        say('Too many numbered seats for the 3D map on a phone. Keep some blocks general admission.',12000);
}
const keepOneSection='Keep one independent section on this stand before changing its content.';
const replaceContent='Replace this surface content? Current seats or admission capacity will be removed from the draft.';
/** Several sections on one stand, or one section that goes on over other stands. */
function sharesSection(o){
    const key=o.zones?.[0]?.key;
    return o.zones?.length>1||key!=null&&objects.some(p=>p!==o&&p.zones?.some(z=>z.key===key));
}
/** What changes on a surface with other content: a plain grid of numbered seats, general admission or nothing. */
function surfaceContent(o,use){
    const g=scene.find(g=>g.o===o),zone=o.zones?.[0];
    const levels=g?surfaceLevels(g):[];
    const steps=levels.length||o.rows||1;
    const source=zone?.source||o.source||{};
    const slot=zone?.key||sectionSlot(o);
    const name=o.admissionName||zone?.name||o.name;
    const count=Math.min(100,Math.max(1,...levels.map(l=>l.seats),o.count||1));
    const content={surfaceUse:use,rows:steps,count,sectionSlot:slot,admissionName:name,
        admissionZones:undefined,admissionAxis:undefined,admissionCuts:undefined,
        source:{...source,points:o.source?.points,bookingMode:use==='SEATED'?'SEATED':'GENERAL_ADMISSION',
            capacity:use==='GENERAL_ADMISSION'?standDefaults.capacity:use==='EMPTY'?0:undefined},
        loose:[],manual:undefined,chairEdits:{},extraSeats:[],imported:false,pattern:'straight',reserve:0};
    content.zones=use==='SEATED'?[{key:slot,name,color:o.color,source:content.source}]:[];
    return content;
}
function applySurfaceUse(o,use){
    const previous=o.surfaceUse||'SEATED';
    if(previous===use)return;
    const g=scene.find(g=>g.o===o);
    const candidate={...o,...surfaceContent(o,use)};
    const {rows:steps,count}=candidate;
    if(g&&previous==='SEATED'&&sharesSection(o))return say(keepOneSection);
    if(use!=='SEATED'&&steps>30)return say('An empty or general admission surface needs 1–30 levels.');
    if(g&&previous!=='EMPTY'&&!confirmStudio(replaceContent))return;
    if(use==='SEATED'){
        if(scene.reduce((n,s)=>n+(s===g?0:s.chairs.length),0)+steps*count>seatLimit())return say(tooManySeats());
        try{if(build(candidate).chairs.length!==steps*count)return say('This grid does not fit the outline. Try fewer seats or a rectangular stand.');}catch(error){return say(error.message);}
    }
    if(g)change(()=>Object.assign(o,candidate));
    else Object.assign(o,candidate);
}
function changeSurface(o,id,value){
    if(id==='surfaceCapacity'){
        const capacity=Number(value);
        if(Number.isInteger(capacity)&&capacity>=1&&capacity<=10000000){
            if(o)return change(()=>{
                for(const block of sharedMembers(o))block.source.capacity=capacity;
            });
            standDefaults.capacity=capacity;
        }
    }else if(id==='surfaceUse'){
        if(o&&value!=='EMPTY'&&stadiumStand(o))return changeStands([o],value);
        if(o)applySurfaceUse(o,value);
        else if(standDefaults.rows>30&&value!=='SEATED')say('An empty or general admission surface needs 1–30 levels.');
        else standDefaults.surfaceUse=value;
    }else if(o){
        const g=scene.find(s=>s.o===o);
        const levels=g.levels?.length||o.rows;
        change(()=>{
            o.rows=levels;o.surfaceType=value;
            if(value==='FLAT'){o.raisedPlan=o.tiering;o.tiering={mode:'FLAT'};}
            else o.tiering=o.raisedPlan||{...standPlan(standDefaults),mode:'TIERED'};
        });
    }else standDefaults.mode=value;
    refresh();
}
const standPlan=({mode,setting,angle,base,rise,heights})=>({mode,setting,angle,base,rise,heights:{...heights}});
function exportTiering(o){
    if(o.standKey&&o.tiering.mode==='FLAT')return {...o.tiering};
    if(o.standKey&&o.tiering.mode==='TIERED')return {...o.tiering,angle:degrees(o.tiering.angle+o.angle)};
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
    const surface=o?.standKey||!o;
    const controls=surface?surfaceControls(o,g):'';
    const empty=o?seatless(o):standDefaults.surfaceUse!=='SEATED';
    if(empty){
        const t=o?.tiering||standDefaults;
        if(o?.surfaceUse==='EMPTY'&&o.surfaceType==='CURVED_TIERED')return controls;
        if(g?.radial||o?.surfaceType==='CURVED_TIERED')return controls+'<button class="border" id="editAmphitheatre">Edit amphitheatre</button>';
        if(t.mode==='FLAT')return controls;
        const input=(field,label,n,min,max)=>'<label>'+label+'<input data-stand-field="'+field+'" type="number" value="'+n+'" min="'+min+'" max="'+max+'" required></label>';
        return controls+input('rows','Levels',o?.rows||t.rows,1,30)+'<div class="row">'+
            input('base','First level (px)',t.base,0,200)+input('rise','Step rise (px)',t.rise,1,40)+'</div>';
    }
    if(venueType!=='AMPHITHEATER'&&o?.tiering?.mode==='TERRACE'&&o.tiering.setting==='INDOOR'&&(o.auditoriumRole||o.points?.length>4))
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
    const title=surface?controls:
        '<label>Seating height</label><div class="layouts">'+mode(false,'Flat')+mode(true,'Stand')+'</div>';
    if(!raised){
        if(!surface)return title;
        const levels=g?surfaceLevels(g):[];
        const flat=o?.imported?{rows:levels.length,count:Math.max(1,...levels.map(l=>l.seats))}:o||standDefaults;
        return title+'<div class="row"><label>Rows<input data-stand-field="rows" type="number" value="'+flat.rows+'" min="1" max="60" required></label>'+
            '<label>Seats / row<input data-stand-field="count" type="number" value="'+flat.count+'" min="1" max="100" required></label></div>'+
            (o?.imported?'<button class="border" id="resizeStand">Resize rows</button>':'');
    }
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
    const levels=surfaceLevels(g);
    if(!levels?.length||!Number.isInteger(rows)||rows<1||rows>60||!Number.isInteger(count)||count<1||count>100)
        return say('Use 1–60 levels and 1–100 seats per level.');
    if(scene.reduce((n,s)=>n+(s===g?0:s.chairs.length),0)+rows*count>seatLimit())return say(tooManySeats());
    const flat=o.surfaceType==='FLAT';
    const t=flat?{mode:'FLAT'}:editableStand(g),angle=t.angle||0;
    try{
        const sizes=[1.15,1.4,1.8,2.5,3,4,6,8,12].flatMap(k=>[[o.w*k,o.h],[o.w,o.h*k],[o.w*k,o.h*k]]);
        const plan=fitAddition(o,trial=>{
            const layout=trial.w===o.w&&trial.h===o.h?g:build(trial);
            if(layout!==g&&!flat){layout.o=trial;layoutSeatingTiers(layout,t);}
            return resizedRows(trial,layout,rows,count,t,angle,layout===g?levels:surfaceLevels(layout));
        },sizes);
        applyAddition(o,plan);
    }catch(error){say(window.AdminLanguage?.t(error.message)??error.message);}
}
function resizedRows(o,g,rows,count,t,angle,levels){
    const shape=g.path.map(p=>localDelta({angle},p.x,p.y));
    const minY=Math.min(...shape.map(p=>p.y)),maxY=Math.max(...shape.map(p=>p.y));
    const pitch=(maxY-minY-12)/rows;
    const loose=[],labels=new Set(scene.flatMap(s=>s.chairs.map(c=>seatLabel(s.o,s,c).toUpperCase())));
    const rowNames=new Set(g.chairs.map(s=>s.rowLabel));
    let uid=0;
    for(let i=0;i<rows;i++){
        const blocks=levels[Math.min(i,levels.length-1)].blocks;
        if(count<blocks.length)throw Error('Keep at least one seat per block.');
        for(const [j,{members}] of blocks.entries()){
            const n=Math.floor(count/blocks.length)+(j<count%blocks.length?1:0);
            const first=members[0],last=members.at(-1);
            const pad=first.seat.w/2;
            const step=(last.u-first.u+2*pad)/n;
            const size=Math.floor(Math.min(first.seat.w,pitch*.78,step*.96));
            if(size<5)throw Error('Enlarge the stand or choose fewer seats.');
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
                    if(rowLabel.length>8||label.length>16)throw Error('Use a shorter row label.');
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
    catch(err){throw Error('This grid does not fit the outline. Try fewer seats or a rectangular stand.');}
    return {...o,...patch};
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
    if(seatless(o))return change(()=>Object.assign(o.tiering,update));
    if(!canEditSeats(o)||g.tables.length)return;
    const tiering=update.mode==='FLAT'?{mode:'FLAT'}:{...editableStand(g),...update};
    if(tiering.mode==='FLAT'&&o.standKey&&(o.zones.length>1||
        objects.some(other=>other!==o&&other.zones?.some(z=>z.key===o.zones[0].key))))
        return say('Keep one independent section on this stand before flattening it.');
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
    if(field==='rows'&&seatless(o)){
        if(!Number.isInteger(n)||n<1||n>30)return refresh();
        return change(()=>{
            o.rows=n;
            for(const key in o.tiering.heights)if(+key>n)delete o.tiering.heights[key];
        });
    }
    if(field==='rows'||field==='count'){
        if(!o)return setStand(null,{[field]:n});
        if(o.imported)return; // Resize only on explicit confirmation.
        if(scene.reduce((total,g)=>total+(g.o===o?0:g.chairs.length),0)+n*(field==='rows'?o.count:o.rows)>seatLimit()){
            say(tooManySeats());refresh();return;
        }
        if(o.pattern==='straight'&&!o.imported)return changeSeatQuantity(o,field,n);
        return change(()=>o[field]=n);
    }
    setStand(o,{[field]:n});
}
let inspectorContext;
function fold(key,title,body){
    if(!body)return '';
    return '<details class="studio-fold" data-fold="'+key+'"><summary>'+title+'</summary>'+body+'</details>';
}
function refresh(){
    numberPreview=null;
    draw();
    updatePreview();
    document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===tool));
    const o=current();
    const panel=chairPanel(o,scene.find(g=>g.o===o));
    let content=chairMode==='section'?'':panel||'';
    if(tool==='stand'){
        content='<h4>Create a surface</h4>'+shapeOptions();
    }else if(tool==='gate'){
        content+=gatePicker();
    }else if(editingRoom){
        const hints={
            roman:'Roman Theatre needs a stage and concentric curved tiers. Other layouts use the standard hall.',
            ballroom:'Requires tables on a flat floor without general admission. Other layouts use the standard hall.',
            custom:'Show the layout without enclosing walls.'
        };
        content+=architecturePanel()+(hints[roomFinish]?'<p>'+hints[roomFinish]+'</p>':'');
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
        tableDimensions(o,t,scene.find(g=>g.o===o))+
        labelPanel(o,scene.find(g=>g.o===o))+
        '<div class="layouts"><button id="addOne">+ Table</button><button id="delete" class="danger">Remove table</button></div>';
    }else if(o){
        const prop=(key,label,min,max,type='number')=>'<label>'+label+'<input data-field="'+key+'" type="'+type+'" value="'+esc(o.kind==='gate'&&key==='name'?gateLabel(o):o[key])+'" min="'+min+'" max="'+max+'" maxlength="26"></label>';
        const row=(...parts)=>'<div class="row">'+parts.join('')+'</div>';
        content+='<div class="row"><h3>'+(o.standKey&&!o.parentKey?'Surface':{section:'Section',gate:gateTitle(o),stage:'Stage'}[o.kind])+'</h3><div class="space"></div><button id="copy" title="Duplicate">'+icon('copy')+'</button><button id="delete" class="danger" title="Remove">'+icon('trash')+'</button></div>'+prop('name',o.kind==='gate'?'Label (optional)':o.standKey&&!o.parentKey?'Surface name':'Name',0,0,'text');
        if(o.parentKey)content='<button class="border" id="upSurface">↰ '+esc(parentOf(o)?.name)+'</button>'+content;
        if(o.kind==='gate'){
            content+=row(prop('w','Width (px)',20,600),prop('h','Depth (px)',20,600));
            content+='<button id="anotherGate" class="border">+ Add entrance piece</button>';
        }
        if(o.kind==='section'){
            if(o.parentKey||!o.standKey||o.surfaceUse==='GENERAL_ADMISSION'&&!o.admissionZones)content+='<div class="swatches">'+colors.map(c=>'<button title="'+c+'" data-color="'+c+'" style="background:'+c+';color:'+c+'" class="'+(c===o.color?'chosen':'')+'"></button>').join('')+'</div>';
            const group=scene.find(g=>g.o===o);
            const stand=o.standKey||['TIERED','TERRACE'].includes((group.tierPlan||o.tiering)?.mode);
            if(o.flatKey&&!o.parentKey)content+=prop('flatName','Surface name',0,0,'text');
            if(standUse(o)==='SEATED')content+=peerControls(o);     // its other settings are folded
            content+=panel;
            const controls=o.parentKey?(o.surfaceUse==='EMPTY'?emptyControls(o):o.surfaceUse==='GENERAL_ADMISSION'?
                '<label>Capacity<input id="surfaceCapacity" type="number" min="1" max="10000000" required value="'+o.source.capacity+'"></label>':''):
                childrenOf(o).length?partitionPanel(o):standControls(o,group);
            content+=panel?fold('structure','Surface settings',controls):controls;
            if(!o.standKey&&o.source?.bookingMode==='GENERAL_ADMISSION'&&o.points?.length>=3&&
                !group.tables.length&&!group.chairs.length&&o.source.capacity>=2)
                content+='<button id="splitAdmission" class="border">Split admission area</button>';
            if(!stand&&o.source?.bookingMode!=='GENERAL_ADMISSION')content+='<div class="layouts"><button class="active" id="addOne">+ Table</button><button id="packOne">Add & arrange</button></div><p>Drag a tabletop with its chairs. Add &amp; arrange reflows this section.</p>';
            content+=fold('numbering','Table numbering',numberingPanel(o,group));
            if(o.manual&&!o.imported&&!o.flatKey)content+='<button class="border" id="resetGrid">Reset to generated seating</button>';
            if(!stand&&!o.manual&&!o.imported){
            content+='<label>Seating layout</label><div class="layouts">'+Object.entries({straight:'Rows',arc:'Curved',fan:'Fan',round:'Round',rect:'Rectangle',square:'Square'}).map(([k,v])=>'<button class="'+(k===o.pattern?'active':'')+'" data-pattern="'+k+'">'+icon(['round','rect','square'].includes(k)?'tables':'seats')+v+'</button>').join('')+'</div>';
            content+=row(prop('rows','Rows',1,20),table(o)?prop('cols','Tables / row',1,12):prop('count','Seats / row',1,60));
            if(table(o))content+=prop('chairs','Chairs / table',2,16);
            if(o.pattern==='arc')content+=prop('bend','Curvature',-100,100,'range');
            }
        }
        if(o.kind==='stage')content+='<p>Drag an orange dot to stretch one edge. White corners resize the whole stage.</p><div class="layouts">'+['runway','flat','bow'].map((k,i)=>'<button data-pattern="'+k+'" class="'+(k===o.pattern&&!o.points?'active':'')+'">'+['Runway','Rectangle','Curved'][i]+'</button>').join('')+'</div>';
        let outline='';
        if(!childrenOf(o).length&&o.kind!=='gate'&&o.surfaceType!=='CURVED_TIERED')outline+='<button id="shape" class="border" style="margin-top:12px;width:100%">'+icon('polygon')+'Redraw outline</button>';
        if(rotatable(o))content+=rotationControls(o);
        else if(o.kind!=='section')outline+=prop('angle','Rotation · '+o.angle+'°',-180,180,'range');
        content+=o.kind==='section'?fold('outline','Outline and rotation',outline):outline;
    }else{
        const built=roomFinish==='built'&&!!stadiumDesign,build=canBuildStadium()&&(built||!objects.length),ready=!build&&objects.some(stadiumStand);
        content+='<button class="border" id="roomEdit">Resize room</button>'+(!build?
            ready?'<h3>Your stadium</h3><p>To sell numbered seats in a stand, click it and change its surface content.</p>':
            '<h3>Pick an object</h3><p>Choose Surface, draw its shape and then add a section.</p>':
            (built?'<h3>Your stadium</h3><p>Change its shape, sides and blocks in the builder. To edit one block, click it.</p>':
                '<h3>Build a stadium</h3><p>Choose its shape, sides and blocks. You can edit it here afterwards.</p>')+
            '<button type="button" class="primary surface-add" id="openStadium">'+(built?'Edit this stadium':'Build your own stadium')+'</button>');
    }
    const inspector=$('inspector');
    const context=[selected,picked,tool,editingRoom,chairMode].join(':');
    const openFolds=inspectorContext===context?
        Array.from(inspector.querySelectorAll?.('details[data-fold][open]')||[],el=>el.dataset.fold):[];
    if(inspectorContext!==context)window.showStudioProperties?.();
    inspectorContext=context;
    const draft=addingTo===o?.id&&inspector.dataset?.contentOwner===String(o?.id)
        ?Array.from(inspector.querySelectorAll?.('[id^="content"]:is(input,select)')||[],el=>[el.id,el.value]):[];
    inspector.innerHTML=content;
    if(inspector.dataset)inspector.dataset.contentOwner=String(o?.id);
    for(const [id,value] of draft){
        if(!$(id))continue;
        $(id).value=value;
        if(id==='contentKind')$('contentOptions').innerHTML=contentOptions(o,value);
    }
    for(const el of inspector.querySelectorAll?.('details[data-fold]')||[])el.open=openFolds.includes(el.dataset.fold);
    if(content.includes('id="seatPreview"'))previewNumbers();
    if(o?.parentKey||childrenOf(o).length)$('copy')?.remove();
    if(o?.imported){
        for(const id of ['copy','resetGrid','packOne'])$(id)?.remove();
        if(o.source?.bookingMode==='GENERAL_ADMISSION'||o.unassigned)$('addOne')?.remove();
    }
    const layerButton=g=>{
        const name=g.o.kind==='gate'?gateLabel(g.o):isPitch(g.o)?'':g.caption||g.o.name;
        const label=isPitch(g.o)?'Pitch':name?'<span translate="no">'+esc(name)+'</span>':g.o.kind==='gate'?esc(gateTitle(g.o)):'';
        return '<button data-layer="'+g.o.id+'" class="'+(g.o.id===selected?'active':'')+'"><span class="dot" style="background:'+g.o.color+'"></span>'+label+'<span class="space"></span><span class="muted">'+(g.o.kind==='section'?esc(sectionInventory(g.o,g.chairs)):'')+'</span></button>';
    };
    const surfaces=scene.filter(g=>!g.o.parentKey&&(g.o.standKey||g.o.flatKey));
    const floor=scene.filter(g=>!g.o.standKey&&!g.o.flatKey&&g.o.kind==='section');
    const other=scene.filter(g=>g.o.kind!=='section');
    $('layers').innerHTML=(surfaces.length?'<h4>Surfaces</h4>'+surfaces.map(g=>layerButton(g)+'<div class="child-layers">'+scene.filter(c=>c.o.parentKey===g.o.standKey&&c.o.parentKey).map(layerButton).join('')+'</div>').join(''):'')+
        (floor.length?'<h4>Main floor</h4>'+floor.map(layerButton).join(''):'')+
        (other.length?'<h4>Layers</h4>'+other.map(layerButton).join(''):'')||
        '<p>Choose Surface, draw its shape and then add a section.</p>';
}

$('layers').onclick=e=>{const b=e.target.closest('[data-layer]');if(b){
    const id=Number(b.dataset.layer);
    selected=isPitch(objects.find(o=>o.id===id))?null:id; // The builder draws the pitch.
    choose('select');
}};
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
    if(childrenOf(current()).length)return say('Remove the sections before deleting the surface.');
    if(current())change(()=>{objects=objects.filter(o=>o.id!==selected);selected=null;});}
let redraw=false;
$('inspector').onclick=e=>{
    const b=e.target.closest('button'),o=current();if(!b)return;
    if(b.dataset.architecture){
        if(b.dataset.architecture==='stadium'&&!objects.length)return loadStadium();
        if(b.dataset.architecture==='built'&&(roomFinish==='built'||!stadiumInPlace()))return configureStadium();
        finishStyle.value=b.dataset.architecture;
        finishStyle.dispatchEvent(new Event('change'));
        return;
    }
    if(b.id==='openStadium')return configureStadium();
    if(b.dataset.footprint){standDefaults.outline=b.dataset.footprint;return refresh();}
    if(b.dataset.areaShape&&sectionForm){
        sectionForm.shape=b.dataset.areaShape;
        $('inspector').querySelectorAll('[data-area-shape]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
        return;
    }
    if(o&&(b.id==='sectionStart'||b.id==='sectionGrid')){
        sectionForm={id:o.id,grid:b.id==='sectionGrid',shape:'RECTANGLE'};
        if(!sectionForm.grid&&!ringFor(o))tool='area';
        return refresh();
    }
    if(b.id==='areaCancel')return choose('select');
    if(b.id==='areaApply')return partition(o);
    if(b.id==='upSurface'||b.dataset.child){
        selected=b.dataset.child?Number(b.dataset.child):parentOf(o)?.id;return choose('select');
    }
    if(b.dataset.geometry){standDefaults.mode=b.dataset.geometry;return refresh();}
    if(o&&b.id==='addContent'&&!childrenOf(o).length){sectionForm=null;addingTo=o.id;return refresh();}
    if(o&&b.id==='cancelContent'){addingTo=null;return refresh();}
    if(o&&b.id==='createContent')return createContent(o);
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
    if(b.dataset.peers)return changeStands(stadiumPeers(o,b.dataset.peers==='all'),standUse(o));
    if(b.id==='splitAdmission')return splitAdmission(o,'x',Math.min(3,o.source.capacity));
    if(b.id==='mergeAdmission'){
        if(o.source.capacity>10000000)return say('Reduce total capacity to 10,000,000 before merging.');
        if(!confirmStudio('Keep the first section and combine all capacities? The other sections will be removed.'))return;
        return change(()=>{delete o.admissionZones;delete o.admissionAxis;delete o.admissionCuts;});
    }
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
    if(b.id==='drawZone'||b.id==='resetZone'){
        const z=o.zones?.find(v=>v.key===zoneTarget);
        if(!z||sharedZone(o,z))return;
        if(b.id==='resetZone')return change(()=>delete z.points);
        const g=scene.find(s=>s.o===o);
        focusChair={keys:g.chairs.filter(s=>s.zoneKey===z.key).map(chairKey)};
        drawingSection=z.key;tool='polygon';poly=[];
        return refresh();
    }
    if(b.id==='finishZone')return finish();
    if(b.id==='cancelZone'){endZoneSketch();return refresh();}
    if(b.id==='undoZone'){poly.pop();return refresh();}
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
    if(b.id==='applyDimensions'||b.id==='matchDimensions')return editTableDimensions(o,b.id==='matchDimensions');
    if(b.id==='addOne'||b.id==='packOne')return addTableHere(o,b.id==='packOne');
    if(b.id==='delete')return remove();
    if(b.id==='shape'){
        if(o.admissionZones&&!o.admissionAxis)return say('Merge or repartition custom zones before redrawing the surface.');
        choose('polygon');redraw=true;return;
    }
    change(()=>{
        if(b.id==='copy'){
            if(o.imported||o.parentKey||childrenOf(o).length)return;
            const copy=structuredClone(o);copy.x+=35;copy.y+=35;copy.id=next++;
            if(copy.kind==='gate'&&copy.source){
                const {objectType,shape,objectHeight,layoutZ}=copy.source;
                const label=gateLabel(o);
                copy.name=label?label+' copy':objectType;
                copy.source={objectType,shape,objectHeight,layoutZ,slotKey:'gate:'+copy.id,label:label?copy.name:null};
            }else{
                if(!seatless(o))delete copy.source;else copy.source={bookingMode:'GENERAL_ADMISSION',capacity:o.source.capacity};
                if(copy.kind!=='section')copy.name+=' copy';
            }
            if(copy.kind==='section'){
                delete copy.sectionSlot;
                const remap=new Map();
                if(copy.standKey){
                    copy.standKey=newStandKey();
                    if(copy.admissionZones){
                        syncAdmission(copy,copy.admissionZones.map((z,i)=>({...z,sectionSlot:i?'s'+next++:'s'+copy.id,
                            source:{currency:z.source?.currency,serviceFeePerTicket:z.source?.serviceFeePerTicket}})));
                    }
                    copy.zones=copy.zones.map(z=>{
                        const key='s'+next++;
                        remap.set(z.key,key);
                        return {key,name:z.name,color:z.color,points:z.points};
                    });
                }
                if(copy.flatKey)copy.flatKey=newStandKey();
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
        if(b.dataset.color){o.color=b.dataset.color;if(o.parentKey&&o.zones?.length===1)o.zones[0].color=o.color;}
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
    if(e.target.id==='turnSlider'){
        sliderTurn??=startTurn(current());
        turnTo(sliderTurn,Number(e.target.value));
        $('turnAngle').value=current().angle;
        return;
    }
    if(e.target.id==='contentCount')updateSeatTotal();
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
    if(e.target.id==='turnAngle')return setTurn(current(),e.target.valueAsNumber);
    if(e.target.id==='turnSlider'){
        const d=sliderTurn;sliderTurn=null;
        if(d)return finishTurn(d);
        return setTurn(current(),Number(e.target.value));
    }
    if(e.target.id==='splitFee')return;
    const t=e.target,o=current();
    if(t.id==='contentKind'&&o){$('contentOptions').innerHTML=contentOptions(o,t.value);return;}
    if(t.id?.startsWith('content'))return;
    if(t.dataset.gaField||t.id==='admissionAxis'||t.id==='admissionCount')return editAdmission(o,t);
    if(['surfaceUse','surfaceType','surfaceCapacity'].includes(t.id))return changeSurface(o,t.id,t.value);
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
    if(t.id==='tableType'&&picked!=null){
        $('tableDepth').disabled=t.value!=='RECTANGLE';
        if($('chairArrangement'))$('chairArrangement').disabled=t.value==='CIRCLE';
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
    if(['rows','count'].includes(t.dataset.field)&&o.pattern==='straight'&&!o.imported)
        return changeSeatQuantity(o,t.dataset.field,Number(t.value));
    change(()=>{
        o[t.dataset.field]=t.type==='text'?t.value.trim():Number(t.value);
        if(t.dataset.field==='admissionName'&&o.sharedOutline)
            for(const block of sharedMembers(o))block.admissionName=t.value.trim();
        if(o.parentKey&&t.dataset.field==='name'){
            o.admissionName=o.name;
            if(o.zones?.length===1)o.zones[0].name=o.name;
        }
    });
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
            o.tiering=standDefaults.mode==='CURVED_TIERED'
                ?{...standPlan(standDefaults),mode:'TIERED',angle:standDefaults.setting==='OUTDOOR'?180:0}
                :standPlan(standDefaults);
            separateStand(o);
            o.rows=standDefaults.rows;
            o.count=standDefaults.count;
            o.surfaceType=standDefaults.mode;
            if(o.surfaceType==='FLAT'&&o.tiering?.mode!=='FLAT')o.tiering={mode:'FLAT'};
            if(standDefaults.surfaceUse!=='SEATED')applySurfaceUse(o,standDefaults.surfaceUse);
        }
    }
    selected=o.id;
}
function finish(){
    if(drawingSection)return finishZone();
    if(poly.length<3)return say('Choose at least three corners.');
    const xs=poly.map(p=>p.x),ys=poly.map(p=>p.y);
    const bounds=box({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)});
    if(bounds.w<50||bounds.h<50)return say('Draw a larger outline.');
    const points=poly.map(p=>[(p.x-bounds.x)/bounds.w,(p.y-bounds.y)/bounds.h]);
    try{zoneBoundary({outline:'custom',sketch:points,name:'Outline'},0,0,bounds.w,bounds.h);}
    catch(err){return say(err.message);}
    const o=redraw&&current();
    let pieces;
    if(o?.admissionZones){
        const path=points.map(([u,v])=>({x:u*bounds.w,y:v*bounds.h}));
        try{pieces=studioSplitAdmission(path,o.admissionAxis,o.admissionCuts);}
        catch(error){return say(error.message);}
    }
    change(()=>{
        if(pieces){
            o.admissionZones=o.admissionZones.map((z,i)=>({...z,points:pieces[i]}));
            o.admissionWidth=bounds.w;o.admissionHeight=bounds.h;
        }
        if(o){
            Object.assign(o,bounds,{points,angle:0});
            if(o.parentKey)o.source={...o.source,shapeKind:'FREEFORM'};
        }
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
    if(tool==='stand'&&!standDefaults.mode)return say(window.AdminLanguage?.t('Choose a surface shape first.')??'Choose a surface shape first.');
    if(tool==='polygon'){
        if(poly.length>=3&&Math.hypot(p.x-poly[0].x,p.y-poly[0].y)<(drawingSection?5:15)/scale)finish();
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
    if(e.target.dataset?.turn&&rotatable(current())){
        drag=startTurn(current());
        drag.bearing=pointerBearing(drag,p);
        return;
    }
    if(e.target.dataset?.divider!=null){
        drag={type:'divider',index:Number(e.target.dataset.divider),before};return;
    }
    const target=e.target.closest('[data-table]');
    if(target&&!e.shiftKey){
        const o=current(),g=scene.find(s=>s.o===o);
        picked=Number(target.dataset.table);
        const manual=tableSpecs(o,g),orig=manual.find(s=>s.num===picked);
        drag={type:'table',start:p,before,manual,orig,parent:selected};
        refresh();return;
    }
    drag={type:'move',edge:e.target.dataset.edge,start:p,orig:{...current()},before,handle:e.target.dataset.handle};
    if(drag.handle!=null&&current().kind==='section'){
        const affected=new Set([current(),...childrenOf(current())]);
        drag.originals=new Map(JSON.parse(before).objects.map(o=>[o.id,o]));
        drag.inventory=new Map(scene.filter(g=>affected.has(g.o)).map(g=>[g.o.id,[g.chairs.length,g.tables.length]]));
    }
    refresh();
};
map.onpointermove=e=>{if(drag)moveEdit(e,point(e));};
// Always scale from the pointer-down snapshot so repeated moves never compound rounding.
function resizeContents(o,old){
    const sx=o.w/old.w,sy=o.h/old.h,k=Math.min(1,sx,sy);
    const seat=s=>{
        const w=Math.max(4,Math.round(s.w*k)),h=Math.max(4,Math.round(s.h*k));
        return {...s,x:(s.x+s.w/2)*sx-w/2,y:(s.y+s.h/2)*sy-h/2,w,h};
    };
    for(const key of ['loose','extraSeats'])if(old[key])o[key]=old[key].map(seat);
    if(old.chairEdits)o.chairEdits=Object.fromEntries(Object.entries(old.chairEdits).map(([key,e])=>
        [key,{...e,...(e.dx||e.dy?{dx:(e.dx||0)*sx,dy:(e.dy||0)*sy}:{})}]));
    if(old.manual)o.manual=old.manual.map(t=>{
        const next={...t,x:t.x*sx,y:t.y*sy,w:Math.floor(t.w*k),d:Math.floor(t.d*k)};
        if(t.size)next.size=Math.max(6,Math.floor(t.size*k));
        if(t.offsets)next.offsets=t.offsets.map(s=>({...s,x:s.x*k,y:s.y*k,w:Math.round(s.w*k),h:Math.round(s.h*k)}));
        if(t.members)next.members=t.members.map(s=>({...s,x:s.x*k,y:s.y*k,w:Math.round(s.w*k),h:Math.round(s.h*k)}));
        return next;
    });
}
function badResize(d){
    if(!d.inventory)return false;
    return scene.some(g=>{
        const counts=d.inventory.get(g.o.id);
        if(!counts)return false;
        return g.invalid||counts[0]!==g.chairs.length||counts[1]!==g.tables.length||
            g.tables.some(t=>Math.min(t.w,t.d)<20||!StudioBoundaries.contains(g.path,footprint(t)))||
            g.chairs.some(s=>Math.min(s.w,s.h)<4||!StudioBoundaries.contains(g.path,footprint(s)));
    });
}
function moveEdit(e,p){
    const d=drag;
    if(d.type==='turn'){
        const step=e.shiftKey?15:1;
        turnTo(d,Math.round((d.angle+pointerBearing(d,p)-d.bearing)/step)*step);
        for(const id of ['turnAngle','turnSlider'])if($(id))$(id).value=current().angle;
        return;
    }
    if(d.type==='pan')pan={x:d.prev.x+(e.clientX-d.x)/scale,y:d.prev.y+(e.clientY-d.y)/scale};
    if(d.type==='new')d.end=p;
    if(d.type==='divider'){
        const o=current(),delta=localDelta(o,p.x-o.x-o.w/2,p.y-o.y-o.h/2);
        const ring=radialBand(scene.find(g=>g.o===o).path);
        const x=delta.x+o.w/2,y=delta.y+o.h/2;
        const cut=ring?(o.admissionAxis==='x'?.5+Math.atan2(x-ring.cx,ring.cy-y)/ring.sweep:
            (ring.outer-Math.hypot(x-ring.cx,y-ring.cy))/(ring.outer-ring.inner)):(o.admissionAxis==='x'?x/o.w:y/o.h);
        try{setAdmissionCut(o,d.index,Math.round(cut*10000)/10000);}
        catch{/* Keep the last valid position when crossing another divider. */}
    }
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
        if(a.surfaceType==='CURVED_TIERED'&&(d.edge!=null||d.handle!=null))return;
        if(d.edge!=null){
            const next=stretchEdge(a,Number(d.edge),localDelta(a,dx,dy));
            if(next){if(!next.points)delete o.points;Object.assign(o,next);}
        }else if(d.handle==null){
            o.x=Math.round(a.x+dx);o.y=Math.round(a.y+dy);
            if(!e.altKey){
                const snap=venueGuides(o,objects,W,H,true);
                o.x+=snap.dx;o.y+=snap.dy;
            }
            if(childrenOf(o).length){
                const originals=JSON.parse(d.before).objects;
                for(const child of childrenOf(o)){
                    const old=originals.find(c=>c.id===child.id);
                    child.x=old.x+o.x-a.x;child.y=old.y+o.y-a.y;
                }
            }
        }
        else{
            const angle=a.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
            const u=[0,3].includes(+d.handle)?-1:1,v=+d.handle<2?-1:1;
            const resize=(value,min)=>o.kind==='gate'?Math.max(20,Math.min(600,Math.round(value))):Math.max(min,Math.round(value));
            o.w=resize(a.w+u*(dx*c+dy*s),60);o.h=resize(a.h+v*(dy*c-dx*s),40);
            const children=childrenOf(o);
            if(children.length||d.inventory&&ringFor(a)){
                const k=Math.max(60/a.w,40/a.h,(a.w*o.w+a.h*o.h)/(a.w*a.w+a.h*a.h));
                o.w=a.w*k;o.h=a.h*k;
            }
            const x=u*(o.w-a.w)/2,y=v*(o.h-a.h)/2;
            o.x=Math.round(a.x+(a.w-o.w)/2+x*c-y*s);o.y=Math.round(a.y+(a.h-o.h)/2+x*s+y*c);
            if(d.inventory){
                resizeContents(o,d.originals.get(o.id));
                const k=o.w/a.w;
                for(const child of children){
                    const old=d.originals.get(child.id);
                    Object.assign(child,{x:o.x+(old.x-a.x)*k,y:o.y+(old.y-a.y)*k,w:old.w*k,h:old.h*k});
                    resizeContents(child,old);
                }
            }
        }
    }
    draw();
};
map.onpointerup=()=>{
    if(!drag)return;
    const d=drag;drag=null;
    if(d.type==='turn')return finishTurn(d);
    if(d.type==='new'&&tool==='area')return partition(current(),box(d.start,d.end));
    if(d.type==='move'&&(scene.some(g=>g.o.parentKey&&g.invalid)||badResize(d))){
        ({objects,selected,W,H,autoRoom}=JSON.parse(d.before));say(problem||'This size cannot fit all the furniture. Try a larger outline.');refresh();return;
    }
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
                if(!standDefaults.mode)return say(window.AdminLanguage?.t('Choose a surface shape first.')??'Choose a surface shape first.');
                const {rows,count,base,rise}=standDefaults;
                const hasSeats=standDefaults.surfaceUse==='SEATED';
                if(standDefaults.mode!=='FLAT'&&base+rise*(rows-1)>300||hasSeats&&scene.reduce((n,g)=>n+g.chairs.length,0)+rows*count>seatLimit())
                    return say('Keep the top level within 300 px and the hall within '+seatLimit().toLocaleString('en')+' seats.');
                if(b.w<5&&b.h<5)Object.assign(b,{w:count*28+28,h:rows*32+44});
                if(hasSeats?b.w<count*7+28||b.h<rows*7+44:b.w<60||b.h<40)return say('Drag a larger area or reduce the number of seats.');
            }else if(b.w<50||b.h<35)Object.assign(b,kind==='stage'?{w:400,h:120}:{w:340,h:230});
            if(tool==='stand'&&standDefaults.mode==='CURVED_TIERED')placeArc(b);
            else if(tool==='stand'&&standDefaults.mode==='FLAT'&&standDefaults.outline&&standDefaults.outline!=='RECTANGLE')
                insert(fitShape(b,standDefaults.outline),'section','straight',presetPath(standDefaults.outline));
            else insert(b,kind,tool==='tables'?'round':tool==='stage'?'flat':tool==='section'?'arc':'straight');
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
    if(e.target.matches('input,select,textarea')||e.target.isContentEditable||($('view').open&&!editing3))return;
    if(!drag&&!sliderTurn&&tool==='select'&&chairMode==='section'&&picked==null&&rotatable(current())&&
        !e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing){
        const key=e.key.toLowerCase();
        const dir=key==='ض'||key==='q'||e.code==='KeyQ'?-1:key==='ث'||key==='e'||e.code==='KeyE'?1:0;
        if(dir){
            e.preventDefault();
            return setTurn(current(),degrees(current().angle+dir*(e.shiftKey?1:5)));
        }
    }
    if(editing3&&e.key==='Escape')e.preventDefault();
    if(e.key==='Escape'){map.onpointercancel();choose('select');}
    if(tool==='polygon'&&e.key==='Enter'){e.preventDefault();finish();}
    if(drawingSection&&['Delete','Backspace'].includes(e.key)){e.preventDefault();poly.pop();return refresh();}
    if(e.key==='Delete')remove();
    if(e.ctrlKey&&['z','y'].includes(e.key)){e.preventDefault();$(e.key==='z'?'undo':'redo').click();}
});

let sectionIds={};
function exportDraft(slots){
    if(drawingSection)throw Error('Finish or cancel the section boundary before saving.');
    if(problem)throw Error(problem);
    if(sharedRoom&&architectures[roomFinish]!=='CUSTOM_HALL')throw Error('غيّر شكل القاعة من مصمّم القاعة 3D.');
    const seats=[],layoutObjects=[],sections=[],stands=[],soldZones=new Set();
    let stagePoints=[],baseRow=0;
    for(const g of scene)for(const s of g.chairs)if(s.source)baseRow=Math.max(baseRow,s.source.rowIndex);
    for(const {o,chairs,tables,points,levels,radial,admissionZones} of scene){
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
            if(o.parentKey&&o.surfaceUse==='EMPTY'){
                slots?.sections.push(clientKey);
                sections.push({name:o.name,clientKey,surfaceKey:o.parentKey,bookingMode:'EMPTY',
                    shapeKind:o.source.shapeKind||'POLYGON',points,color:o.color});
                continue;
            }
            if(!o.name?.trim()||tables.length||!chairs.length&&!seatless(o))throw Error('Give every stand a name and numbered seats.');
            const type=radial?'CURVED_TIERED':o.surfaceType||'TIERED';
            if(!o.parentKey)stands.push({key:o.standKey,name:o.name,points,tiering:exportTiering(o),type,
                ...(o.surfaceUse==='EMPTY'&&!childrenOf(o).length?{empty:true}:{}),
                steps:type==='FLAT'?0:seatless(o)?o.rows:levels?.length||o.rows});
            if(seatless(o)){
                if(o.surfaceUse==='GENERAL_ADMISSION'){
                    const areas=admissionZones||[{name:o.admissionName,sectionSlot:clientKey,capacity:o.source.capacity,source:o.source,color:o.color}];
                    for(const zone of areas){
                        if(!zone.name?.trim())throw Error('Give each section a name.');
                        if(o.sharedOutline&&sharedMembers(o).length>1)
                            throw Error(document.documentElement.lang==='ar'?'أنشئ قسمًا مستقلًا لكل سطح.':'Create a separate section on each surface.');
                        slots?.sections.push(zone.sectionSlot);
                        sections.push({name:zone.name,clientKey:zone.sectionSlot,bookingMode:'GENERAL_ADMISSION',shapeKind:o.parentKey?o.source.shapeKind:'POLYGON',
                            surfaceKey:o.standKey,capacity:zone.capacity,currency:zone.source?.currency,
                            ...(type==='CURVED_TIERED'&&!o.parentKey?{tiering:{...exportTiering(o),mode:'TERRACE',
                                heights:Object.fromEntries(Array.from({length:o.rows},(_,i)=>[i+1,o.tiering.heights?.[i+1]??o.tiering.base+o.tiering.rise*i]))}}:{}),
                            serviceFeePerTicket:zone.source?.serviceFeePerTicket,color:zone.color,
                            ...(o.sharedOutline?{additionalSurfaceKeys:[]}:{}),
                            points:o.sharedOutline&&sharedMembers(o).length>1?o.sharedOutline:(admissionZones?zone.points.map(p=>precisePoint(o,p.x,p.y)):points)});
                    }
                }
                continue;
            }
            for(const z of o.zones){
                if(soldZones.has(z.key)||!chairs.some(s=>s.zoneKey===z.key))continue;
                if(!z.name?.trim())throw Error('Give each section a name.');
                soldZones.add(z.key);slots?.sections.push(z.key);
                const shared=scene.some(g=>g.o!==o&&g.chairs.some(s=>s.zoneKey===z.key));
                if(shared)throw Error(document.documentElement.lang==='ar'?'أنشئ قسمًا مستقلًا لكل سطح.':'Create a separate section on each surface.');
                sections.push({name:z.name,clientKey:z.key,bookingMode:'SEATED',shapeKind:o.parentKey?o.source.shapeKind:'POLYGON',
                    surfaceKey:o.standKey,
                    currency:z.source?.currency,serviceFeePerTicket:z.source?.serviceFeePerTicket,
                    tiering:{mode:'FLAT'},color:z.color,points:o.parentKey?points:!shared&&z.points?.length?zoneWorld(o,z):[]});
            }
        }else if(!o.unassigned){
            if(!o.name?.trim())throw Error('Give each section a name.');
            slots?.sections.push(clientKey);
            const src=o.source||{};
            if(o.flatKey&&!o.parentKey)stands.push({key:o.flatKey,name:o.flatName||o.name,points,type:'FLAT',steps:0,tiering:{mode:'FLAT'}});
            sections.push({name:o.name,clientKey,surfaceKey:o.flatKey||'',bookingMode:src.bookingMode||'SEATED',shapeKind:src.shapeKind||'POLYGON',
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
            if(!sale&&!t.source)throw Error(document.documentElement.lang==='ar'?'اربط الطاولة بقسم قبل الحفظ.':'Link the table to a section before saving.');
            if(sale){
                const count=chairs.filter(c=>c.tableNum===t.num).length;
                Object.assign(layoutObjects.at(-1),sale,{sectionKey:clientKey,guestCapacity:count||sale.guestCapacity});
            }
        }
        const keptNumbers=new Set(tables.filter(t=>t.keepLabel).map(t=>t.num));
        const importedRows=new Map(chairs.filter(c=>c.source&&keptNumbers.has(c.tableNum))
            .map(c=>[c.tableNum,c.source.rowLabel]));
        for(const seat of chairs){
            const rowLabel=keptNumbers.has(seat.tableNum)?
                seat.source?.rowLabel??importedRows.get(seat.tableNum)??keys.get(seat.tableNum):keys.get(seat.tableNum);
            const s=seat.keepLabel?{...seat,rowLabel:seat.source.rowLabel,label:seat.source.label}:
                rowLabel?{...seat,rowLabel,label:rowLabel+'-'+seat.display}:seat;
            if(!rows.has(s.rowLabel))rows.set(s.rowLabel,s.source?.rowIndex??++baseRow);
            slots?.seats.push(s.source?.slotKey||clientKey+':'+chairKey(seat));
            seats.push({...item(s.x,s.y,s.w,s.h,s.layoutRotation??s.rotation),layoutHeight:s.h,label:s.customLabel||s.label,rowLabel:s.rowLabel,
                rowIndex:s.source?.rowIndex??rows.get(s.rowLabel),seatNumber:s.number??s.c,...physicalOrder(s),
                ...(sales.has(seat.tableNum)?{tableKey:sales.get(seat.tableNum).tableKey}:{}),
                ...(o.standKey?{standKey:o.standKey,sectionName:s.zoneName,sectionKey:s.zoneKey}:
                    {...(o.flatKey?{standKey:o.flatKey}:s.source?.standKey?{standKey:''}:{}),sectionName:o.unassigned?s.source?.sectionName||null:o.name,sectionKey:clientKey})});
        }
    }
    if(new Set(seats.map(s=>s.label.toUpperCase())).size!==seats.length)throw Error('Use distinct full seat labels.');
    if(seats.length>seatLimit()||layoutObjects.length>1000||sections.length>500)throw Error('Use up to '+seatLimit().toLocaleString('en')+' seats, 500 sections and 1,000 objects.');
    return {schema:'event-ticketing.hall-layout',schemaVersion:1,layoutWidth:W,layoutHeight:H,venueStyle:venueStyle(),architectureTemplate:architectures[roomFinish],stagePoints,sections,seats,layoutObjects,stands,
        ...(roomFinish==='built'&&stadiumDesign?{stadiumDesign}:{})};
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
    slot.append($('panelSwitch'),$('inspector'),$('layers'));
    preview3.editing(enabled?editBridge:null);
    if(enabled){choose('room');}
    else {choose('select');editStatus(preview3.tips?.()||cameraHelp);}
}
$('editMode3').onclick=()=>setEditMode(!editing3);
$('editTools3').onclick=e=>{
    if(drag)return;
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.action)chooseTool(b.dataset.action);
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
            for(const z of o.zones||[])if(z.points?.length)html+=zoneOverlay(z,coords(zoneWorld(o,z),h),active);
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
                    const face=t.outline||zoneRect(-t.width/2,-t.depth/2,t.width,t.depth)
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
            if(active&&picked==null&&activeTool&&chairMode==='section'&&o.surfaceType!=='CURVED_TIERED'){
                html+=stageHandles(o,points.map(p=>project(p,h)),6);
                for(const [i,[x,y]] of [[0,0],[o.w,0],[o.w,o.h],[0,o.h]].entries()){
                    const p=project(rotate(o,x,y),h);
                    html+='<circle data-handle="'+i+'" cx="'+p.x+'" cy="'+p.y+'" r="6" fill="white" stroke="'+color+'" stroke-width="2"/>';
                }
            }
            html+='</g>';
        }
        if(drag?.type==='new'){
            const preview=placementPreview();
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
        editStatus(issue||surfaceHint()||guideHint()||(tool==='polygon'?'Mark corners on the floor, then finish the outline.':activeTool?
            'Drag furniture to move · Drag empty space to orbit · Right-drag or Shift + drag to pan · Scroll to zoom':
            tool==='gate'?gateHint():'Drag on the floor to place an object.'),!!issue);
    }
};
async function loadStadium(){
    if(venueType!=='STADIUM')return;
    const ar=document.documentElement?.lang==='ar';
    const warn=()=>say(ar?'افتح تصميمًا فارغًا لاستخدام قالب الستاد.':'Open an empty layout to use the stadium template.');
    if(objects.length)return warn();
    try{
        const layout=standing(await loadReadyStadium()),{model}=studioFromHall(layout);
        if(objects.length)return warn();
        const before=snapshot();
        ({objects,W,H,autoRoom}=model);
        next=Math.max(next,model.next);
        selected=null;zoom=1;pan={x:0,y:0};
        finishStyle.value=roomFinish='stadium';
        remember(before,false);
        choose('select');
        say('Stadium ready · '+layout.sections.reduce((n,s)=>n+s.capacity,0).toLocaleString('en')+' places. Review before saving.');
    }catch(err){
        console.error(err);
        say(ar?'تعذّر تحميل قالب الستاد.':'Could not load stadium template.');
    }
}
$('stadium').onclick=loadStadium;
async function stadiumPreview(host,dialog){
    const {prepareVenue}=await import('/viewer/v1/studio-camera.js');
    const draft=exportDraft();
    const layout=draft.stadiumDesign?StadiumBuilder.scene(draft):{...draft,rendererKey:'stadium',rendererVersion:1,
        seats:draft.seats.map((s,i)=>({...s,seatId:i+1}))};
    const open=await prepareVenue(layout);
    if(!dialog.open)return;
    const ar=document.documentElement.lang==='ar';
    const message=text=>$('help3').textContent=text;
    const pick=$('focus3'),panel=document.createElement('div');
    panel.className='stadiumFields';
    dialog.classList.add('stadium-preview');
    const field=(label,type)=>{
        const l=document.createElement('label'),input=document.createElement('input');
        l.textContent=label;input.type=type;l.append(input);panel.append(l);return input;
    };
    const title=field(ar?'اسم القسم':'Section name','text'),count=field(ar?'السعة':'Capacity','number');
    title.maxLength=80;count.min=1;count.max=10000000;
    const apply=document.createElement('button'),hint=document.createElement('span');
    apply.textContent=ar?'تطبيق على المخطط':'Apply to plan';
    panel.append(apply,hint);dialog.querySelector('.cameraBar').after(panel);
    const sections=new Map(layout.sections.map(s=>[s.clientKey,s]));
    pick.replaceChildren(...layout.sections.map(s=>new Option(s.name,s.clientKey)));
    const available=layout.seats.map(s=>s.seatId);
    let preview;
    function select(key,id){
        const sec=sections.get(key);
        if(!sec)return;
        pick.value=key;title.value=sec.name;
        const numbered=sec.bookingMode==='SEATED',seats=layout.seats.filter(s=>s.sectionKey===key);
        count.disabled=numbered;
        count.value=numbered?seats.length:sec.capacity;
        const total=numbered?new Set(seats.map(s=>s.standKey)).size:1+(sec.additionalSurfaceKeys?.length||0);
        hint.textContent=(ar?'عدد البلوكات ':'Blocks ')+total+(id?' · '+layout.seats[id-1].label:'')+(ar?' · معاينة فقط':' · Preview only');
        preview.state({available,selected:id?[id]:[],admissions:numbered?{}:{[key]:1}});
    }
    function draw(){
        preview?.dispose();host.replaceChildren();
        preview=open(host,layout,{toggle(id){select(layout.seats[id-1]?.sectionKey,id);},
            isAdmission:key=>sections.get(key)?.bookingMode==='GENERAL_ADMISSION',
            chooseAdmission:key=>select(key),announce:message,rendered(){},failed(){message('3D preview unavailable.');}});
        preview.state({available,selected:[]});
    }
    draw();
    pick.onchange=()=>select(pick.value);
    select(pick.value);
    apply.onclick=()=>{
        const key=pick.value,sec=sections.get(key),name=title.value.trim(),capacity=count.valueAsNumber;
        if(!name){title.focus();return;}
        if(!count.disabled&&(!count.reportValidity()||!Number.isInteger(capacity)))return;
        change(()=>{
            for(const o of objects){
                if(o.surfaceUse==='GENERAL_ADMISSION'&&sectionSlot(o)===key){
                    o.admissionName=name;o.source={...o.source,capacity};
                    if(o.parentKey)o.name=name;
                }
                for(const z of o.admissionZones||[])if(z.sectionSlot===key){z.name=name;z.capacity=capacity;}
                for(const z of o.zones||[])if(z.key===key){z.name=name;if(o.parentKey&&o.zones.length===1)o.name=name;}
            }
        });
        sec.name=name;if(!count.disabled)sec.capacity=capacity;
        pick.selectedOptions[0].text=name;
        draw();select(key);
        hint.textContent=ar?'تم تعديل المخطط محليًا. احفظه من المحرّر.':'Plan updated. Save in the editor.';
    };
    $('in3').onclick=()=>preview.camera('zoomIn');
    $('out3').onclick=()=>preview.camera('zoomOut');
    preview3={dispose(){
        preview.dispose();panel.remove();dialog.classList.remove('stadium-preview');
        pick.onchange=null;pick.replaceChildren();$('in3').onclick=$('out3').onclick=null;
    }};
}
$('preview').onclick=async()=>{
    const dialog=$('view'),host=$('scene3');
    $('editMode3').disabled=true;
    dialog.showModal();
    const wholeStadium=roomFinish==='stadium'||roomFinish==='built'&&!!stadiumDesign;
    if(!wholeStadium)loadPosters();
    host.textContent='Preparing venue…';
    try{
        if(wholeStadium)return await stadiumPreview(host,dialog);
        const {openVenue}=await import('./js/studio-camera.js?v=arch3');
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
    finishStyle.value=roomFinish=Object.keys(architectures).find(k=>architectures[k]===bridge.architectureTemplate)
        ?? (hallStyle.startsWith('ROMAN-')?'roman':hallStyle.startsWith('AUDITORIUM-')?'auditorium':'classic');
    sharedRoom=bridge.architectureTemplate==='CUSTOM_HALL';
    if(sharedRoom){
        architectures.model_CUSTOM_HALL='CUSTOM_HALL';
        roomFinish='model_CUSTOM_HALL';
        finishStyle.disabled=true;
    }
    venueType=bridge.hallType||null;
    syncArchitectureOptions();
    if(bridge.architectureCatalog){
        if(bridge.architectureTemplate&&!Object.values(architectures).includes(bridge.architectureTemplate)
            &&/^[A-Z][A-Z0-9_]{0,31}$/.test(bridge.architectureTemplate)){
            roomFinish='model_'+bridge.architectureTemplate;
            architectures[roomFinish]=bridge.architectureTemplate;
        }
        bridge.architectureCatalog().then(installCatalog).catch(()=>say('Template catalog unavailable'));
    }
    if(bridge.model){
        ({objects,W,H,autoRoom,next}=structuredClone(bridge.model));
        stadiumDesign=roomFinish==='built'&&bridge.stadiumDesign?structuredClone(bridge.stadiumDesign):null;
        if(stadiumDesign)lockStadium();
        sectionIds=bridge.sectionIds||{};
        if(bridge.hallType==='AMPHITHEATER'&&!objects.length){
            standDefaults.setting='OUTDOOR';standDefaults.mode=null;
            tool='stand';
        }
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
