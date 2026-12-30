import {inventoryNames,writeLinked} from './hall-shared.js';
import {sceneFinishes} from './hall-finishes.js';
// All geometry here is in metres until the final conversion to layout pixels.
// Coordinates are transformed once for the room, inventory and mobile scene together.
export function hallPayload({hall, state, ring, line, stage, walk, entries, spots, height, names, colors, layout}) {
    const loaded=entries.filter(e=>e.linked);
    for(const e of entries){
        if(e.arrangeTables&&state.info[e.key]?.qty>e.limit)
            throw Error('القسم «'+e.name+'» يتّسع لـ '+e.limit+' طاولة فقط. عدّل العدد أو اضغط «ملء القسم».');
    }
    entries=entries.filter(e=>!e.linked);
    const scale = 24;
    const prior = hall.hallDesign;
    const candidates = [];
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
        // An unpartitioned bare surface needs no section. Preserve each
        // subdivision of a partitioned surface, even when still vacant.
        for (const e of list) if(e.kind!=='void'||list.length>1)candidates.push(e);
        const side = zone === 'left' || zone === 'right';
        const curved=first.spec?first.spec.type==='curved':state.rows!=='line';
        const margin = curved ? .04 : 0;
        const lo = first.start-margin, hi = last.end+margin;
        const limits = side ? () => [first.range(lo)[0],last.range(hi)[1]] : first.range;
        edges.set(zone, boundary(first,lo,hi,limits,curved,!first.spec&&state.rows === 'ring').map(p=>first.surface?first.surface(p):p));
        for (const e of list) e.boundary = boundary(e,e.start,e.end,e.lim,curved,false).map(p=>e.map?e.map(p):p);
    }
    const outline = line.map(p=>[p.x,p.z]);
    for(const [zone,polygon] of edges)edges.set(zone,clipRoom(polygon,outline));
    const placed = candidates.flatMap(e=>splitSection(e,edges.get(e.zone),outline,state.info[e.key]));
    // Drop only disconnected offcuts without a section or inventory.
    // Never reindex the other pieces, as sections already refer to their keys.
    const used=new Set(placed.map(e=>e.surfaceKey));
    const points = [...loaded.flatMap(e=>e.linked.slot.outline.map(e.surface)),...outline,...shape,...[...edges.values()].flat(2),...placed.flatMap(e=>e.boundary)];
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
    scene.treadFrames={};
    for (const [zone,list] of bands) {
        const first=list[0],flat=first.spec?first.spec.type==='flat':zone==='floor';
        const angle=degrees((first.spec?first.spec.angle*Math.PI/180:stage.r)-(state.precision?.shapes?.[zone]?.turn||0)*Math.PI/180+(zone==='left'?-Math.PI/2:zone==='right'?Math.PI/2:0));
        const tiering=flat?{mode:'FLAT'}:{mode:'TIERED',setting:'INDOOR',angle,
            base:Math.round(first.y0*scale),rise:Math.round(first.rise*scale)};
        if(first.spec?.structure||zone==='balc'){
            tiering.structure=first.spec?.structure??'SUSPENDED';
            tiering.base=Math.round(first.y0*scale);
        }
        edges.get(zone).forEach((ring,i)=>{
            const key=surfaceId(zone,i);
            if(edges.get(zone).length>1&&area(ring)<1&&!used.has(key)
                &&edges.get(zone).some(p=>area(p)>=1))return;
            if(!flat){
                const frame=treadFrame(first,ring[0],angle,scale);
                if(frame)scene.treadFrames[key]=frame;
            }
            stands.push({key,name:partName(names[zone],i),type:flat?'FLAT':(first.spec?first.spec.type==='curved':state.rows!=='line')?'CURVED_TIERED':'TIERED',
                points:ring.map(xy),steps:flat?0:first.rows,tiering,
                empty:!placed.some(e=>e.surfaceKey===key&&!['void','off'].includes(e.kind))});
        });
    }
    const inventory=inventoryNames(hall,[...loaded,...placed]);
    const labels=new Set();
    const usedNames=new Set();
    for (const e of placed) {
        const {key,name,zone,surfaceKey,sourceKey}=e, kind=e.kind==='void'?'off':e.kind;
        if (usedNames.has(name)) throw Error('اسم القسم مكرّر. غيّر اسم «'+name+'».');
        if (!e.count && kind!=='off') throw Error('المساحة لا تكفي لمحتوى «'+name+'». غيّر التوزيع أو اختر قسمًا فارغًا.');
        usedNames.add(name);
        const bookingMode=kind==='ga'?'GENERAL_ADMISSION':kind==='off'?'EMPTY':'SEATED';
        sections.push({id:null,name,clientKey:key,surfaceKey,bookingMode,points:e.boundary.map(xy),
            capacity:kind==='ga'?e.count:null,shapeKind:'POLYGON',color:state.info[sourceKey]?.color||'#'+colors[kind][1].toString(16).padStart(6,'0'),
            serviceFeePerTicket:0});
        if(bookingMode!=='SEATED')continue;
        const prefix=e.spec?zone.toUpperCase()+'-'+(e.column+1):(zone==='right'?'RT':zone[0].toUpperCase())+e.band.toString(36).toUpperCase()+e.column.toString(36).toUpperCase();
        const code=e.part?prefix+'P'+(e.part+1):prefix;
        const rowCode=inventory.section(code,kind==='table'?'T':'R');
        const guests=state.info[sourceKey]?.guests||8;
        const diameter=e.tableWidth??30;
        const keys=e.tablePlaces.map(([x,,z],j)=>{
            const tableKey=inventory.table('ht-'+key+'-'+(j+1)),p=xy([x,z]);
            const policy=state.info[sourceKey]?.policy||'seat';
            layoutObjects.push({objectType:'TABLE',tableKey,shape:'CIRCLE',
                sectionKey:key,label:code+'T'+(j+1),layoutX:Math.round(p.x-diameter/2),layoutY:Math.round(p.y-diameter/2),
                layoutZ:0,layoutWidth:diameter,layoutDepth:diameter,objectHeight:18,rotationDegrees:0,guestCapacity:guests,
                sellingMode:policy==='seat'?'INDIVIDUAL_SEATS':'WHOLE_TABLE',ticketMode:policy==='table'?'PER_TABLE':'PER_SEAT'});
            return tableKey;
        });
        let number=0,last=-1;
        e.places.forEach(([x,,z,angle],i)=>{
            const p=xy([x,z]),row=kind==='table'?Math.floor(i/guests):e.rowNumbers[i];
            if(last!==row){last=row;number=0}
            const rowLabel=rowCode(row);
            number=kind!=='table'&&e.live?e.live[i].col+1:number+1;
            const label=e.live?.[i].label||rowLabel+'-'+number;
            if(labels.has(label.toUpperCase()))throw Error('رقم المقعد مكرّر '+label);
            labels.add(label.toUpperCase());
            const rowIndex=e.band*16+row+1;
            // Preserve the original 8px and 11px footprints at 44cm and 52cm.
            const size=kind==='num'?Math.round(((state.info[sourceKey]?.widthCm??44)-20)/3):8;
            seats.push({label,rowLabel,rowIndex,seatNumber:number,
                layoutX:Math.round(p.x-size/2),layoutY:Math.round(p.y-size/2),layoutWidth:size,layoutHeight:size,
                rotationDegrees:degrees(angle-Math.PI),sectionName:name,sectionKey:key,standKey:surfaceKey,tableKey:keys[row]||''});
        });
    }
    if(keep)writeLinked({stands,sections,seats,layoutObjects,scene},loaded,state,layout,xy,inventory);
    if(stands.length>500)throw Error('الحد الأعلى 500 سطح بعد تقسيم المساحات عند الجدران.');
    if(new Set(sections.map(s=>s.name.trim())).size!==sections.length)throw Error('اسم القسم مكرّر.');
    if(seats.length>5000)throw Error('الحد الأعلى 5,000 مقعد. قلّل عدد الصفوف أو المقاعد.');
    const {shape:roomShape,w,l,h,look,stage:stageSettings,items}=state;
    const options={shape:roomShape,w,l,h,look,stage:stageSettings,items};
    if(state.finishes)scene.finishes=sceneFinishes(state.finishes,xy,[...loaded,...placed]);
    scene.chairShapes=Object.fromEntries([...loaded,...placed].filter(e=>e.kind==='num'&&state.info[e.sourceKey??e.key]?.chairShape)
        .map(e=>[e.name,state.info[e.sourceKey??e.key].chairShape]));
    return {layoutWidth,layoutHeight,stands,sections,seats,layoutObjects,stagePoints:shape.map(xy),
        architectureTemplate:'CUSTOM_HALL',venueStyle:({theatre:'NIGHT-GOLD',expo:'GOLD-SILVER'})[state.look]||'GOLD-GOLD',
        hallDesign:{version:2,revision:prior?.revision??0,state:options,ring,scene}};
}

// Capture the original row origin before wall clipping. Offsets relative
// to the first vertex follow translation and rotation in either editor.
function treadFrame(e,anchor,angle,scale){
    const map=d=>e.surface?e.surface(e.at(0,d)):e.at(0,d);
    const [x,y]=map(e.start),[bx,by]=map(e.end);
    const step=Math.hypot(bx-x,by-y)/e.rows;
    if(!(step*scale>=1))return null;
    const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
    const heading=Math.atan2(x-bx,by-y),delta=heading-r;
    // A skewed control cage no longer represents a rigid bank of rows.
    if(Math.cos(delta)<Math.cos(.501*Math.PI/180))return null;
    const inner=e.radius?(e.radius+e.start)*step*e.rows/(e.end-e.start):0;
    const u=x+inner*Math.sin(heading)-anchor[0],v=y-inner*Math.cos(heading)-anchor[1];
    return {dx:(u*c+v*s)*scale,dy:(v*c-u*s)*scale,inner:inner*scale,pitch:step*scale,
        turn:Math.atan2(Math.sin(delta),Math.cos(delta))};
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

const eps=1e-7;
const cross=([x,y],[u,v])=>x*v-y*u;
const sub=([x,y],[u,v])=>[x-u,y-v];
function contains(p,path){
    let inside=false;
    for(let i=0;i<path.length;i++){
        const a=path[i],b=path[(i+1)%path.length],v=sub(b,a),r=sub(p,a);
        if(Math.abs(cross(v,r))<eps&&r[0]*(p[0]-b[0])+r[1]*(p[1]-b[1])<=eps)return true;
        if((a[1]>p[1])!==(b[1]>p[1])&&r[0]<v[0]*r[1]/v[1])inside=!inside;
    }
    return inside;
}

// Intersect two simple outlines by splitting each edge wherever it crosses
// the other boundary. Keep only the pieces shared by both interiors.
function clipRoom(subject,room){
    const segments=new Map();
    const key=([x,y])=>Math.round(x/eps)+','+Math.round(y/eps);
    const winding=p=>Math.sign(p.reduce((sum,a,i)=>sum+cross(a,p[(i+1)%p.length]),0));
    const wall=winding(room)===winding(subject)?room:[...room].reverse();
    function collect(path,other){
        for(let i=0;i<path.length;i++){
            const a=path[i],d=sub(path[(i+1)%path.length],a);
            const at=t=>[a[0]+t*d[0],a[1]+t*d[1]];
            const cuts=[0,1],axis=Math.abs(d[0])>Math.abs(d[1])?0:1;
            if(Math.abs(d[axis])<eps)continue;
            const cut=t=>{if(t>eps&&t<1-eps)cuts.push(t)};
            for(let j=0;j<other.length;j++){
                const b=other[j],v=sub(other[(j+1)%other.length],b),r=sub(b,a),det=cross(d,v);
                if(Math.abs(det)<eps){
                    if(Math.abs(cross(r,d))<eps){cut(r[axis]/d[axis]);cut((r[axis]+v[axis])/d[axis])}
                }else{
                    const u=cross(r,d)/det;
                    if(u>=-eps&&u<=1+eps)cut(cross(r,v)/det);
                }
            }
            cuts.sort((a,b)=>a-b);
            for(let j=1;j<cuts.length;j++){
                const p=at(cuts[j-1]),q=at(cuts[j]),mid=at((cuts[j]+cuts[j-1])/2);
                if(key(p)===key(q)||!contains(mid,other))continue;
                const id=key(p)+'/'+key(q),reverse=key(q)+'/'+key(p);
                if(!segments.delete(reverse))segments.set(id,[p,q]);
            }
        }
    }
    collect(subject,wall);collect(wall,subject);
    const next=new Map([...segments.values()].map(([p,q])=>[key(p),q]));
    const invalid=()=>Error('تعذّر تحديد حدود المساحة داخل القاعة. عدّل التقسيم أو أبعاد القاعة.');
    if(next.size!==segments.size)throw invalid();
    const rings=[];
    while(next.size){
        const start=next.keys().next().value,polygon=[];
        let id=start;
        while(next.has(id)){
            const q=next.get(id);
            next.delete(id);polygon.push(q);id=key(q);
        }
        if(id!==start)throw invalid();
        // The backend requires a simple polygon of at least one square pixel.
        if(polygon.length<3||area(polygon)*24*24<1)continue;
        polygon.unshift(polygon.pop());
        rings.push(polygon);
    }
    if(!rings.length)throw invalid();
    return rings;
}

const surfaceId=(zone,i)=>'hall-'+zone+(i?'-'+(i+1):'');
const partName=(name,i)=>i?name+' · '+(i+1):name;
function area(path){
    return Math.abs(path.reduce((sum,[x,z],i)=>{
        const [u,v]=path[(i+1)%path.length];
        return sum+x*v-z*u;
    },0))/2;
}

// Divide an integer capacity by usable area. Assign the remainder once.
function capacities(parts,total){
    const weights=parts.map(area),sum=weights.reduce((n,a)=>n+a,0);
    const exact=weights.map(a=>a*total/sum),counts=exact.map(Math.floor);
    const remaining=total-counts.reduce((a,b)=>a+b,0);
    const order=parts.map((_,i)=>i).sort((a,b)=>(exact[b]-counts[b])-(exact[a]-counts[a]));
    for(const i of order.slice(0,remaining))counts[i]++;
    return counts;
}

// This applies only to generated inventory. Saved identities go through writeLinked.
function splitSection(e,surfaces,room,cfg){
    const parts=clipRoom(e.boundary,room);
    const admission=e.kind==='ga'?capacities(parts,e.count):null;
    const split=parts.length>1;
    const owner=([x,,z])=>{
        const i=parts.findIndex(p=>contains([x,z],p));
        if(i<0)throw Error('موقع خارج حدود القسم «'+e.name+'».');
        return i;
    };
    const seats=split&&(e.kind==='num'||e.kind==='table')?e.places.map(owner):[];
    const tables=split?e.tablePlaces.map(owner):[];
    if(e.kind==='table'&&seats.some((part,i)=>part!==tables[Math.floor(i/(cfg?.guests||8))]))
        throw Error('حدود القاعة تفصل الطاولة عن كراسيها في «'+e.name+'».');
    return parts.flatMap((boundary,i)=>{
        const index=surfaces.length===1?0:surfaces.findIndex(path=>boundary.every(p=>contains(p,path)));
        if(index<0)throw Error('القسم «'+e.name+'» يتجاوز حدود السطح.');
        const part={...e,boundary,sourceKey:e.key,surfaceKey:surfaceId(e.zone,index),
            part:i,key:i?e.key+'-p'+(i+1):e.key,name:partName(e.name,i)};
        if(split&&admission)part.count=admission[i];
        if(split&&(e.kind==='num'||e.kind==='table')){
            const keep=(_,j)=>seats[j]===i;
            part.places=e.places.filter(keep);
            part.live=e.live?.filter(keep);
            part.rowNumbers=e.rowNumbers.filter(keep);
            part.tablePlaces=e.tablePlaces.filter((_,j)=>tables[j]===i);
            part.count=part.places.length;
        }
        // Do not invent a sellable zone on an unoccupied offcut.
        if(split&&!part.count&&!['off','void'].includes(e.kind))return [];
        return [part];
    });
}
