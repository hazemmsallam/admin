import {writeLinked} from './hall-shared.js';
// All geometry here is in metres until the final conversion to layout pixels.
// Coordinates are transformed once for the room, inventory and mobile scene together.
export function hallPayload({hall, state, ring, line, stage, walk, entries, spots, height, names, colors, layout}) {
    const loaded=entries.filter(e=>e.linked);
    entries=entries.filter(e=>!e.linked);
    const scale = 24;
    const prior = hall.hallDesign;
    const placed = entries.filter(e => e.kind !== 'void');
    const shape = state.keepStage ? layout.stage : stageBoundary(stage, walk);
    const bands = new Map();
    for (const e of entries) {
        if (!bands.has(e.zone)) bands.set(e.zone, []);
        bands.get(e.zone).push(e);
    }
    const enabled = Object.keys(names).filter(z => ['left','right'].includes(z)
        ? state.side && state.rows === 'line' : state[z]||state.surfaces?.[z]);
    for (const z of enabled) {
        if (!bands.has(z)) throw Error('لا توجد مساحة كافية للسطح «'+names[z]+'». عدّل الأبعاد أو أزل السطح.');
    }
    const edges = new Map();
    for (const [zone, list] of bands) {
        const first = list[0], last = list.at(-1);
        const side = zone === 'left' || zone === 'right';
        const curved=first.spec?first.spec.type==='curved':state.rows!=='line';
        const margin = curved ? .04 : 0;
        const lo = first.start-margin, hi = last.end+margin;
        const limits = side ? () => [first.range(lo)[0],last.range(hi)[1]] : first.range;
        edges.set(zone, boundary(first,lo,hi,limits,curved,!first.spec&&state.rows === 'ring').map(p=>first.surface?first.surface(p):p));
        for (const e of list) e.boundary = boundary(e,e.start,e.end,e.lim,curved,false).map(p=>e.map?e.map(p):p);
    }
    const outline = line.map(p=>[p.x,p.z]);
    const points = [...loaded.flatMap(e=>e.linked.slot.outline.map(e.surface)),...outline,...shape,...[...edges.values()].flat(),...placed.flatMap(e=>e.boundary)];
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const keep=state.linked&&layout;
    const x0=keep?Math.min(layout.origin[0],Math.min(...xs)):Math.min(...xs)-2;
    const y0=keep?Math.min(layout.origin[1],Math.min(...ys)):Math.min(...ys)-2;
    const layoutWidth=Math.max(320,keep?hall.layoutWidth:0,Math.ceil((Math.max(...xs)-x0+(keep?0:2))*scale-1e-7));
    const layoutHeight=Math.max(240,keep?hall.layoutHeight:0,Math.ceil((Math.max(...ys)-y0+(keep?0:2))*scale-1e-7));
    const round=n=>Math.abs(n-Math.round(n))<1e-8?Math.round(n):n;
    const xy=([x,y])=>({x:round((x-x0)*scale),y:round((y-y0)*scale)});
    const degrees = angle => Math.round(Math.atan2(-Math.sin(angle),Math.cos(angle))*180/Math.PI);
    const scene={textures:state.textures||{},look:state.look,height,outline:outline.map(xy),props:spots.map((p,i)=>({
        ...xy([p.x,p.z]),type:state.items[i].type,r:p.r,s:state.items[i].s,on:!!p.on,half:p.half||0
    }))};
    const stands=[],sections=[],seats=[],layoutObjects=[];
    for (const [zone,list] of bands) {
        const first=list[0],flat=first.spec?first.spec.type==='flat':zone==='floor';
        const angle=degrees((first.spec?first.spec.angle*Math.PI/180:stage.r)-(state.precision?.shapes?.[zone]?.turn||0)*Math.PI/180+(zone==='left'?Math.PI/2:zone==='right'?-Math.PI/2:0));
        const tiering=flat?{mode:'FLAT'}:{mode:'TIERED',setting:'INDOOR',angle,
            base:Math.round(first.y0*scale),rise:Math.round(first.rise*scale)};
        stands.push({key:'hall-'+zone,name:names[zone],type:flat?'FLAT':(first.spec?first.spec.type==='curved':state.rows!=='line')?'CURVED_TIERED':'TIERED',
            points:edges.get(zone).map(xy),steps:flat?0:first.rows,tiering,empty:list.every(e=>['void','off'].includes(e.kind))});
    }
    const labels=new Set();
    const usedNames=new Set();
    for (const e of placed) {
        const {key,name,kind,zone}=e, surfaceKey='hall-'+zone;
        if (usedNames.has(name)) throw Error('اسم القسم مكرّر. غيّر اسم «'+name+'».');
        if (!e.count && kind!=='off') throw Error('المساحة لا تكفي لمحتوى «'+name+'». غيّر التوزيع أو اختر قسمًا فارغًا.');
        usedNames.add(name);
        const bookingMode=kind==='ga'?'GENERAL_ADMISSION':kind==='off'?'EMPTY':'SEATED';
        sections.push({id:null,name,clientKey:key,surfaceKey,bookingMode,points:e.boundary.map(xy),
            capacity:kind==='ga'?e.count:null,shapeKind:'POLYGON',color:state.info[key]?.color||'#'+colors[kind][1].toString(16).padStart(6,'0'),
            serviceFeePerTicket:0});
        if(bookingMode!=='SEATED')continue;
        const code=e.spec?zone.toUpperCase()+'-'+(e.column+1):zone[0].toUpperCase()+e.band.toString(36).toUpperCase()+e.column.toString(36).toUpperCase();
        const guests=state.info[key]?.guests||8;
        const keys=e.tablePlaces.map(([x,,z],j)=>{
            const tableKey='ht-'+key+'-'+(j+1),p=xy([x,z]);
            const policy=state.info[key]?.policy||'seat';
            layoutObjects.push({objectType:'TABLE',tableKey,shape:'CIRCLE',
                sectionKey:key,label:code+'T'+(j+1),layoutX:Math.round(p.x-15),layoutY:Math.round(p.y-15),
                layoutZ:0,layoutWidth:30,layoutDepth:30,objectHeight:18,rotationDegrees:0,guestCapacity:guests,
                sellingMode:policy==='seat'?'INDIVIDUAL_SEATS':'WHOLE_TABLE',ticketMode:policy==='table'?'PER_TABLE':'PER_SEAT'});
            return tableKey;
        });
        let number=0,last=-1;
        e.places.forEach(([x,,z,angle],i)=>{
            const p=xy([x,z]),row=kind==='table'?Math.floor(i/guests):e.rowNumbers[i];
            if(last!==row){last=row;number=0}
            const rowLabel=code+(kind==='table'?'T':'R')+(row+1);
            number=kind!=='table'&&e.live?e.live[i].col+1:number+1;
            const label=e.live?.[i].label||rowLabel+'-'+number;
            if(labels.has(label.toUpperCase()))throw Error('رقم المقعد مكرّر '+label);
            labels.add(label.toUpperCase());
            const rowIndex=e.band*16+row+1;
            // Preserve the original 8px and 11px footprints at 44cm and 52cm.
            const size=kind==='num'?Math.round(((state.info[key]?.widthCm??44)-20)/3):8;
            seats.push({label,rowLabel,rowIndex,seatNumber:number,
                layoutX:Math.round(p.x-size/2),layoutY:Math.round(p.y-size/2),layoutWidth:size,layoutHeight:size,
                rotationDegrees:degrees(angle-Math.PI),sectionName:name,sectionKey:key,standKey:surfaceKey,tableKey:keys[row]||''});
        });
    }
    if(keep)writeLinked({stands,sections,seats,layoutObjects},loaded,state,layout,xy);
    if(new Set(sections.map(s=>s.name.trim())).size!==sections.length)throw Error('اسم القسم مكرّر.');
    if(seats.length>5000)throw Error('الحد الأعلى 5,000 مقعد. قلّل عدد الصفوف أو المقاعد.');
    const {shape:roomShape,w,l,h,look,stage:stageSettings,items}=state;
    const options={shape:roomShape,w,l,h,look,stage:stageSettings,items};
    scene.chairShapes=Object.fromEntries([...loaded,...placed].filter(e=>e.kind==='num'&&state.info[e.key]?.chairShape)
        .map(e=>[e.name,state.info[e.key].chairShape]));
    return {layoutWidth,layoutHeight,stands,sections,seats,layoutObjects,stagePoints:shape.map(xy),
        architectureTemplate:'CUSTOM_HALL',venueStyle:({theatre:'NIGHT-GOLD',expo:'GOLD-SILVER'})[state.look]||'GOLD-GOLD',
        hallDesign:{version:2,revision:prior?.revision??0,state:options,ring,scene}};
}

// Leave a narrow seam on a complete ring. Each surface has a single simple polygon.
function boundary(e,lo,hi,limits,curved,surface) {
    const edge=(d,side)=>{
        const [a,b]=limits(d);
        const seam=surface ? .04 : 0;
        return side?b-seam:a+seam;
    };
    const arc=(d,reverse)=>{
        const a=edge(d,0),b=edge(d,1),steps=curved?Math.max(3,Math.ceil((b-a)/.65)):1;
        return Array.from({length:steps+1},(_,j)=>e.at(a+(b-a)*(reverse?steps-j:j)/steps,d));
    };
    // Half a seat of margin is already included in the first and last centre.
    return [...arc(lo,false),...arc(hi,true)];
}

export function stageBoundary(s,walk) {
    if(s.form==='none')return [];
    const w=s.wide/2,b=s.back,f=s.front;
    const arc=(n,start,span)=>Array.from({length:n},(_,j)=>{
        const a=start+j*span;return [w*Math.sin(a),w*Math.cos(a)];
    });
    const points=s.form==='disc'?arc(64,0,Math.PI/32):s.form==='half'
        ?[[-w,-b],[w,-b],...arc(33,Math.PI/2,-Math.PI/32)]
        :[[-w,-b],[w,-b],[w,f],...(walk?[[1.3,f],[1.3,f+walk],[-1.3,f+walk],[-1.3,f]]:[]),[-w,f]];
    return points.map(([x,z])=>[s.x+x*Math.cos(s.r)+z*Math.sin(s.r),s.z-x*Math.sin(s.r)+z*Math.cos(s.r)]);
}
