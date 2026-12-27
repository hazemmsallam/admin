// The layout response is the source of geometry and inventory for both editors.
// Convert pixels to metres for the scene only. Keep identities, axes and table membership.
import {bounds,emptyEdits,inside,wrap} from './hall-precision.js';
const unit=24, rad=Math.PI/180;
const centre=(o,depth)=>[o.layoutX+o.layoutWidth/2,o.layoutY+depth/2];
const box=p=>{const {x,z,w,h}=bounds(p);return [x+w/2,z+h/2]};
const belongs=(s,o)=>o.sectionId===s.id;
const policy=t=>t.sellingMode==='INDIVIDUAL_SEATS'?'seat':t.ticketMode==='PER_TABLE'?'table':'group';
const kind=(s,tables)=>!s?'void':s.bookingMode==='EMPTY'?'off':s.bookingMode==='GENERAL_ADMISSION'?'ga':tables.length?'table':'num';

export function readLayout(hall){
    const design=hall.hallDesign;
    const w=hall.layoutWidth/unit,l=hall.layoutHeight/unit;
    const ring=design?.ring||[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>({x:i*w/2,z:j*l/2,b:0}));
    const origin=design?[ring[0].x-design.scene.outline[0].x/unit,ring[0].z-design.scene.outline[0].y/unit]:[-w/2,-l/2];
    const point=([x,y])=>[origin[0]+x/unit,origin[1]+y/unit];
    const poly=points=>points.map(p=>point([p.x,p.y]));
    const state={shape:'rect',w,l,h:7,stage:{form:'none',w:13,u:0,v:-1},items:[],look:'classic',
        ...design?.state,rows:'line',per:6,cols:1,floor:false,rear:false,side:false,balc:false,
        manual:true,linked:{},kindOf:{},info:{},base:{},locks:{},precision:emptyEdits(),textures:design?.scene.textures||{},
        surfaces:{},lastSurface:0,keepStage:true};
    const blocks=[],tables=hall.layoutObjects.filter(t=>t.tableKey);
    const placed=new Set(),usedSeats=new Set(),usedTables=new Set();
    for(const stand of hall.stands){
        const zone='p'+(blocks.length+1);
        state.linked[zone]=stand.name;
        const id=/^hall-s(\d+)$/.exec(stand.key);
        if(id)state.lastSurface=Math.max(state.lastSurface,+id[1]);
        const outline=poly(stand.points),sections=hall.sections.filter(s=>s.surfaceKey===stand.key);
        const slots=(sections.length?sections:[null]).map((s,i)=>{
            const key=zone+'-0-'+i;
            const seats=s?hall.seats.filter(c=>belongs(s,c)):[];
            const objects=s?tables.filter(t=>belongs(s,t)):[];
            seats.sort((a,b)=>a.rowIndex-b.rowIndex||a.seatNumber-b.seatNumber||a.id-b.id);
            if(s)placed.add(s.id);
            for(const seat of seats)usedSeats.add(seat.id);
            for(const t of objects)usedTables.add(t.tableKey);
            const mode=kind(s,objects);
            state.kindOf[key]=mode;
            state.info[key]={name:s?.name,color:s?.color,chairShape:design?.scene.chairShapes?.[s?.name]||'round',
                widthCm:seats.length?Math.min(60,Math.max(38,seats[0].layoutWidth*3+20)):44,
                ...(objects.length?{policy:policy(objects[0]),guests:objects[0].guestCapacity}:{}),
                ...(mode==='ga'?{qty:s.capacity}:{})};
            return {key,zone,column:i,outline,stand,source:s,mode,seats,objects,
                polygon:s?.points?.length?poly(s.points):outline};
        });
        blocks.push({stand,zone,slots,outline});
    }
    if(placed.size!==hall.sections.length||usedSeats.size!==hall.seats.length||usedTables.size!==tables.length){
        throw Error('يوجد محتوى غير مرتبط بسطح وقسم. راجع الربط في محرّر V2 قبل فتح البلدر.');
    }
    return {origin,point,state,ring,blocks,stage:poly(hall.stagePoints||[]),
        other:hall.layoutObjects.filter(t=>!t.tableKey)};
}

function profile(stand,outline){
    const tier=stand.tiering||{},flat=stand.type==='FLAT',rows=flat?1:Math.max(1,stand.steps);
    const y0=flat?0:(tier.base||0)/unit,rise=flat?0:(tier.rise||0)/unit;
    const angle=(tier.angle||0)*rad;
    const depth=([x,z])=>z*Math.cos(angle)-x*Math.sin(angle);
    const values=outline.map(depth),start=Math.min(...values),step=(Math.max(...values)-start)/rows;
    const level=p=>Math.max(0,Math.min(rows-1,Math.floor((depth(p)-start)/step)));
    return {flat,rows,y0,rise,depth,start,step,level,angle};
}
function grid(polygon,pitch,depth,margin){
    const {x,z,w,h}=bounds(polygon),cols=Math.floor(w/pitch),rows=Math.floor(h/depth),result=[];
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
        const u=x+w/2+(col-(cols-1)/2)*pitch,v=z+h/2+(row-(rows-1)/2)*depth;
        if(![[-1,-1],[1,-1],[1,1],[-1,1]].every(([a,b])=>inside([u+a*margin,v+b*margin],polygon)))continue;
        result.push({p:[u,v],row,col});
    }
    return result;
}
export function layoutEntries(layout,state){
    const entries=[];
    for(const block of layout.blocks){
        const {stand,outline,zone}=block;
        if(!state.linked?.[zone])continue;
        const prof=profile(stand,outline);
        for(const slot of block.slots){
            const {key,column,polygon,source,mode}=slot, cfg=state.info[key]||{};
            const type=state.kindOf[key]||'void',name=cfg.name||('قسم '+zone.slice(1)+'-'+(column+1));
            const places=[],tablePlaces=[],rowNumbers=[],gridCols=[],centres=[],originalSeats=[],originalTables=[];
            const height=p=>.05+prof.y0+prof.rise*prof.level(p);
            const same=type===mode&&!cfg.redistribute;
            let limit=0;
            if(type==='num'||type==='table'){
                if(same){
                    const byKey=new Map();
                    for(const t of slot.objects){
                        const [x,z]=layout.point(centre(t,t.layoutDepth));
                        const p=[x,.05,z,-t.rotationDegrees*rad];
                        byKey.set(t.tableKey,p);tablePlaces.push(p);originalTables.push(t);
                    }
                    for(const s of slot.seats){
                        const [x,z]=layout.point(centre(s,s.layoutHeight));
                        const size=cfg.resize?cfg.widthCm/44:(s.layoutWidth*3+20)/44;
                        places.push([x,height([x,z]),z,Math.PI-s.rotationDegrees*rad,size]);
                        rowNumbers.push(s.rowIndex-1);gridCols.push(s.seatNumber-1);
                        centres.push(byKey.get(s.tableKey));originalSeats.push(s);
                    }
                    limit=type==='table'?tablePlaces.length:places.length;
                }else{
                    const table=type==='table',pitch=table?2.6:(cfg.pitchCm||55)/100;
                    const candidates=grid(polygon,pitch,table?2.6:.95,table?1.21:.2);
                    limit=candidates.length;
                    for(const {p,row,col} of candidates.slice(0,cfg.qty||limit)){
                        const [x,z]=p;
                        if(table){
                            const n=cfg.guests||8,index=tablePlaces.length;
                            const tablePos=[x,.05,z,0];tablePlaces.push(tablePos);
                            for(let j=0;j<n;j++){
                                const a=j*2*Math.PI/n;
                                places.push([x+Math.sin(a)*1.02,.05,z+Math.cos(a)*1.02,a+Math.PI]);
                                rowNumbers.push(index);gridCols.push(j);centres.push(tablePos);
                            }
                        }else{
                            places.push([x,height(p),z,Math.PI-prof.angle,(cfg.widthCm||44)/44]);
                            rowNumbers.push(row);gridCols.push(col);
                        }
                    }
                }
            }
            if(type==='ga'){
                const dots=grid(polygon,1,1,.12);
                limit=Math.max(1,source?.capacity||0,dots.length*2);
                for(const {p} of dots.slice(0,cfg.qty||limit))places.push([p[0],height(p),p[1],0]);
            }
            const anchor=box(outline);
            entries.push({key,zone,column,name,band:0,kind:type,limit,tabs:tablePlaces.length,
                count:type==='ga'?cfg.qty||limit:places.length,places,tablePlaces,rowNumbers,gridCols,
                at:()=>anchor,lim:()=>[0,1],range:()=>[0,1],start:0,end:1,
                flat:prof.flat,rows:prof.rows,y0:prof.y0,rise:prof.rise,
                linked:{slot,prof,centres,originalSeats,originalTables,same},signature:JSON.stringify([type,name,places])});
        }
    }
    return entries;
}

// Exact source coordinates are retained until a user transforms an object.
export function writeLinked(out,entries,state,layout,xy){
    const visited=new Set(),labels=new Set(out.seats.map(s=>s.label.toUpperCase()));
    const deg=a=>wrap(Math.round(a/rad));
    const project=(p,w,d)=>{const q=xy([p[0],p[2]]);return {layoutX:Math.round(q.x-w/2),layoutY:Math.round(q.y-d/2)}};
    // Returning from metres to pixels can change the low bits even for a no-op save.
    const vertices=(polygon,source)=>polygon.map((p,i)=>{
        const q=xy(p),old=source?.[i];
        return old&&Math.abs(q.x-old.x)<1e-8&&Math.abs(q.y-old.y)<1e-8?{...old}:q;
    });
    for(const e of entries){
        const {slot,same,originalSeats,originalTables}=e.linked;
        const {stand,source,outline}=slot;
        const cfg=state.info[e.key]||{},sectionKey=e.key;
        if(!visited.has(stand.key)){
            visited.add(stand.key);
            const turn=state.precision.shapes[e.zone]?.turn||0,tiering={...stand.tiering};
            if(turn&&!e.flat)tiering.angle=wrap((tiering.angle||0)+turn);
            out.stands.push({...stand,tiering,name:state.linked[e.zone],
                points:vertices(outline.map(e.surface),stand.points),
                empty:entries.every(a=>a.zone!==e.zone||['void','off'].includes(a.kind))});
        }
        if(e.kind==='void')continue;
        const mode=e.kind==='ga'?'GENERAL_ADMISSION':e.kind==='off'?'EMPTY':'SEATED';
        if(mode==='SEATED'&&!e.count&&!e.tabs)throw Error('لا توجد مساحة كافية في «'+e.name+'».');
        const section={...source,id:mode===source?.bookingMode?source.id:null,clientKey:sectionKey,
            name:e.name,surfaceKey:stand.key,bookingMode:mode,capacity:e.kind==='ga'?e.count:null,
            points:vertices(e.polygon,source?.points),shapeKind:e.changed?'POLYGON':source?.shapeKind||'POLYGON',color:cfg.color||'#378add'};
        out.sections.push(section);
        if(mode!=='SEATED')continue;
        const prefix='P'+e.zone.slice(1)+'-'+(e.column+1);
        const keys=e.tablePlaces.map((p,i)=>{
            const old=originalTables[i],w=old?.layoutWidth||30,d=old?.layoutDepth||30;
            const t={objectType:'TABLE',shape:'CIRCLE',label:prefix+'T'+(i+1),layoutZ:0,objectHeight:18,
                layoutWidth:w,layoutDepth:d,guestCapacity:cfg.guests||8,tableKey:'ht-'+e.key+'-'+(i+1),...old,
                sectionKey,...project(p,w,d),rotationDegrees:deg(-p[3])};
            if(!old||cfg.changePolicy){
                t.sellingMode=(cfg.policy||'seat')==='seat'?'INDIVIDUAL_SEATS':'WHOLE_TABLE';
                t.ticketMode=cfg.policy==='table'?'PER_TABLE':'PER_SEAT';
            }
            out.layoutObjects.push(t);
            return t.tableKey;
        });
        for(const seat of e.live){
            const old=originalSeats[seat.index],p=seat.p;
            const width=cfg.resize||!old?Math.round(((cfg.widthCm||44)-20)/3):old.layoutWidth;
            const h=old&&!cfg.resize?old.layoutHeight:width;
            const rowLabel=old?.rowLabel||prefix+(e.kind==='table'?'T':'R')+(seat.row+1);
            const number=old?.seatNumber||seat.grid+1;
            const label=seat.label||old?.label||rowLabel+'-'+number;
            if(labels.has(label.toUpperCase()))throw Error('رقم المقعد مكرّر '+label);
            labels.add(label.toUpperCase());
            out.seats.push({...old,label,rowLabel,rowIndex:old?.rowIndex||seat.row+1,seatNumber:number,
                layoutWidth:width,layoutHeight:h,...project(p,width,h),
                rotationDegrees:old&&Math.abs(p[3]-(Math.PI-old.rotationDegrees*rad))<1e-8?old.rotationDegrees:deg(Math.PI-p[3]),
                sectionName:e.name,sectionKey,standKey:stand.key,tableKey:same?old?.tableKey||'':keys[seat.row]||''});
        }
    }
    for(const o of layout.other){
        const [x,z]=layout.point(centre(o,o.layoutDepth));
        out.layoutObjects.push({...o,...project([x,0,z],o.layoutWidth,o.layoutDepth)});
    }
}

// Clip each triangle against the risers. Concave section boundaries stay intact.
export function savedGeometry(T,polygon,prof,color,edge){
    const {depth,start,step,rows,rise,y0}=prof;
    const triangles=T.ShapeUtils.triangulateShape(polygon.map(([x,z])=>new T.Vector2(x,z)),[]);
    const pos=[],col=[];
    function triangle(a,b,c,tone){
        pos.push(...a,...b,...c);
        for(let i=0;i<3;i++)col.push(tone.r,tone.g,tone.b);
    }
    function clip(points,limit,sign){
        const result=[];
        points.forEach((p,i)=>{
            const q=points[(i+1)%points.length],a=(depth(p)-limit)*sign,b=(depth(q)-limit)*sign;
            if(a>=0)result.push(p);
            if((a<0)!==(b<0)){
                const f=a/(a-b);
                result.push([p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])]);
            }
        });
        return result;
    }
    for(let row=0;row<rows;row++){
        const a=start+row*step,b=a+step,y=.05+y0+row*rise;
        const at=([x,z],h=y)=>[x,h,z];
        for(const tri of triangles){
            const q=tri.map(i=>polygon[i]),p=rows===1?q:clip(clip(q,a,1),b,-1);
            for(let i=1;i+1<p.length;i++)triangle(at(p[0]),at(p[i]),at(p[i+1]),color);
            if(!rise)continue;
            for(let i=0;i<p.length;i++){
                const u=p[i],v=p[(i+1)%p.length];
                if(Math.abs(depth(u)-a)>.0001||Math.abs(depth(v)-a)>.0001)continue;
                const low=row?y-rise:0;
                triangle(at(u),at(v),at(u,low),edge);triangle(at(v),at(v,low),at(u,low),edge);
            }
        }
        if(!rise)continue;
        for(let i=0;i<polygon.length;i++){
            const p=polygon[i],q=polygon[(i+1)%polygon.length],d=depth(p),s=depth(q)-d;
            if(!s&&(d<a||d>b))continue;
            const point=t=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];
            const left=s?Math.max(0,Math.min((a-d)/s,(b-d)/s)):0;
            const right=s?Math.min(1,Math.max((a-d)/s,(b-d)/s)):1;
            if(right<=left)continue;
            const u=point(left),v=point(right);
            triangle(at(u),at(v),at(u,0),edge);triangle(at(v),at(v,0),at(u,0),edge);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.computeVertexNormals();
    return g;
}
