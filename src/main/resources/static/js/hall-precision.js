// Keep logical seat addresses independent from their printed ticket numbers.
export const emptyEdits = () => ({shapes:{},chairs:{},numbers:{}});
export const identity = () => ({dx:0,dz:0,turn:0,sx:1,sz:1,taper:0});
export const wrap = a => ((a+180)%360+360)%360-180;
export function bounds(points) {
    let x=Infinity,z=Infinity,r=-Infinity,b=-Infinity;
    for(const [u,v] of points){x=Math.min(x,u);z=Math.min(z,v);r=Math.max(r,u);b=Math.max(b,v)}
    return {x,z,w:r-x,h:b-z};
}
function transform(t,points) {
    const {x,z,w,h}=bounds(points),cx=x+w/2,cz=z+h/2;
    if(!t){
        const unchanged=([u,v])=>[u,v];
        unchanged.handles=[[x,z],[x+w,z],[x+w,z+h],[x,z+h]];
        return unchanged;
    }
    const a=t.turn*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const map=([u,v])=>{
        let dx=(u-cx)*t.sx*(1+t.taper*(v-cz)/Math.max(.01,h)*.02), dz=(v-cz)*t.sz;
        if(t.corners){
            // Bilinear control cage, clockwise from the top left in plan view.
            const f=(u-x)/(w||1),g=(v-z)/(h||1);
            const weights=[(1-f)*(1-g),f*(1-g),f*g,(1-f)*g];
            for(let i=0;i<4;i++){
                dx+=weights[i]*t.corners[i].x;
                dz+=weights[i]*t.corners[i].z;
            }
        }
        return [cx+t.dx+dx*c-dz*s,cz+t.dz+dx*s+dz*c];
    };
    map.handles=[[x,z],[x+w,z],[x+w,z+h],[x,z+h]].map(map);
    return map;
}
function border(e){
    const edge=(d,reverse)=>{
        const [l,r]=e.lim(d),n=Math.max(1,Math.ceil((r-l)/.65));
        return Array.from({length:n+1},(_,i)=>e.at(l+(r-l)*(reverse?n-i:i)/n,d));
    };
    return [...edge(e.start,false),...edge(e.end,true)];
}
export function prepare(entries){
    for(const e of entries){
        e.raw=e.linked?.slot.polygon||border(e);
        const cols=new Map();
        e.original=e.places.map((p,i)=>{
            const row=e.rowNumbers[i]??0,col=cols.get(row)??0;
            cols.set(row,col+1);
            return {p,row,col,grid:e.gridCols?.[i]??col,id:e.key+':'+row+':'+col};
        });
        e.originalTables=e.tablePlaces;
    }
}
export function project(entries,edits){
    const surfaces=new Map();
    for(const e of entries){
        if(!surfaces.has(e.zone)){
            const points=e.linked?.slot.outline||entries.filter(a=>a.zone===e.zone).flatMap(a=>a.raw);
            surfaces.set(e.zone,transform(edits.shapes[e.zone],points));
        }
    }
    return entries.map(e=>{
        const surface=surfaces.get(e.zone),local=transform(edits.shapes[e.key],e.raw.map(surface));
        const map=p=>local(surface(p));
        const turn=(edits.shapes[e.zone]?.turn||0)+(edits.shapes[e.key]?.turn||0);
        const shape={map,surface,turn,handles:local.handles,polygon:e.raw.map(map),
            changed:!!(edits.shapes[e.zone]||edits.shapes[e.key])};
        // Repack only generated tables, after both control cages are applied.
        // A saved table and its members retain their identities and relative positions.
        if(e.arrangeTables){
            const plan=e.arrangeTables(shape.polygon);
            const live=plan.places.map((p,index)=>{
                const row=plan.rowNumbers[index],col=plan.gridCols[index];
                return {p,index,row,col,grid:col,id:e.key+':'+row+':'+col};
            });
            return {...e,...shape,...plan,live,all:live};
        }
        const position=([x,y,z,a,size],change,center)=>{
            let [u,v]=map([x,z]);
            if(center){ // Move the whole table but keep each chair on its circle.
                const [cx,,cz]=center,[tx,tz]=map([cx,cz]),r=turn*Math.PI/180;
                u=tx+(x-cx)*Math.cos(r)-(z-cz)*Math.sin(r);
                v=tz+(x-cx)*Math.sin(r)+(z-cz)*Math.cos(r);
            }
            return [u+(change?.dx||0),y,v+(change?.dz||0),a-(turn+(change?.turn||0))*Math.PI/180,size??1];
        };
        const chairs=e.kind==='num', numbering=chairs&&edits.numbers[e.key];
        const all=e.original.map(({p,row,col,grid,id},i)=>{
            const delta=chairs&&edits.chairs[id];
            const table=e.linked?e.linked.centres[i]:e.originalTables.length?e.originalTables[Math.floor(i*e.originalTables.length/e.original.length)]:null;
            return {id,row,col,grid,index:i,label:e.linked?.originalSeats[i]?.label,removed:!!delta?.removed,p:position(p,delta,table)};
        });
        const live=all.filter(s=>!s.removed);
        if(numbering){
            const {prefix,first,right,back,vertical}=numbering;
            [...live].sort((a,b)=>{
                const r=(a.row-b.row)*(back?-1:1),c=(a.grid-b.grid)*(right?-1:1);
                return vertical?c||r:r||c;
            }).forEach((s,i)=>{s.label=prefix+'-'+(first+i)});
        }
        return {...e,...shape,all,live,places:live.map(s=>s.p),
            rowNumbers:live.map(s=>s.row),tablePlaces:e.originalTables.map(p=>position(p)),
            count:chairs?live.length:e.count};
    });
}
export function inside([x,z],polygon) {
    let yes=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
        const [a,b]=polygon[i],[c,d]=polygon[j];
        if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)yes=!yes;
    }
    return yes;
}
export function nearEdge([x,z],poly,tolerance){
    return poly.some(([a,b],i)=>{
        const [c,d]=poly[(i+1)%poly.length],u=c-a,v=d-b;
        const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
        return Math.hypot(x-a-u*t,z-b-v*t)<tolerance;
    });
}
function overlaps(a,b){
    const penetrates=(p,q)=>p.some((v,i)=>{
        const next=p[(i+1)%p.length],opposite=p[p.length-1-i];
        return [v,next,opposite].some(w=>{
            const mid=[(v[0]+w[0])/2,(v[1]+w[1])/2];
            return (w!==opposite||inside(mid,p))&&inside(mid,q)&&!nearEdge(mid,q,.001);
        });
    });
    if(penetrates(a,b)||penetrates(b,a))return true;
    const side=([x,z],[u,v],[c,d])=>(u-x)*(d-z)-(v-z)*(c-x);
    return a.some((p,i)=>{
        const q=a[(i+1)%a.length];
        return b.some((u,j)=>{
            const v=b[(j+1)%b.length];
            return side(p,q,u)*side(p,q,v)<-1e-9 && side(u,v,p)*side(u,v,q)<-1e-9;
        });
    });
}
function validateSurfaces(entries,outline){
    const groups=new Map(), previous=[];
    for(const e of entries){
        if(!groups.has(e.zone))groups.set(e.zone,[]);
        groups.get(e.zone).push(e);
    }
    for(const group of groups.values()){
        const first=group[0];
        const poly=first.linked?first.linked.slot.outline.map(first.surface):first.spec?border({...first,lim:first.range}).map(first.surface):null;
        const polys=poly?[poly]:group.map(e=>e.polygon);
        const box=bounds(polys.flat());
        if(poly&&outline&&poly.some(p=>!inside(p,outline)&&!nearEdge(p,outline,.02)))
            throw Error('السطح «'+(first.spec?.name||first.linked?.slot.stand.name||first.name)+'» يتجاوز حدود القاعة.');
        for(const other of previous){
            if(!poly&&!other.custom||first.linked&&!first.changed&&other.fixed)continue;
            const b=other.box;
            if(box.x>=b.x+b.w||b.x>=box.x+box.w||box.z>=b.z+b.h||b.z>=box.z+box.h)continue;
            if(polys.some(p=>other.polys.some(q=>overlaps(p,q))))
                throw Error('تداخل بين سطحين. حرّك السطح «'+(first.spec?.name||other.custom?.name||first.name)+'» أو عدّل أبعاده.');
        }
        previous.push({box,polys,custom:first.spec||first.linked?.slot.stand,fixed:first.linked&&!first.changed});
    }
}
export function validateEdits(entries,edits,clear,outline){
    if(entries.some(e=>e.spec||e.linked))validateSurfaces(entries,outline);
    const buckets=new Map(), labels=new Set();
    for(const e of entries){
        for(const corners of [e.surface.handles,e.handles]){
            if(corners.some(([x,z],i)=>{
                const [u,v]=corners[(i+1)%4],[r,s]=corners[(i+2)%4];
                return (u-x)*(s-z)-(v-z)*(r-x)<=.01;
            }))throw Error('أعد الزاوية للخارج حتى لا تنطوي حدود المساحة.');
        }
        if(e.kind==='void')continue;
        if(edits.shapes[e.key]){
            const band=entries.filter(a=>a.zone===e.zone),first=band[0],last=band.at(-1);
            const parent=e.linked?e.linked.slot.outline.map(e.surface):border({...first,end:last.end,lim:d=>[first.range(d)[0],last.range(d)[1]]}).map(e.surface);
            if(e.polygon.some(p=>!inside(p,parent)&&!nearEdge(p,parent,.02)))
                throw Error('القسم «'+e.name+'» يتجاوز حدود السطح.');
            for(const other of band){
                if(other!==e&&other.kind!=='void'&&overlaps(e.polygon,other.polygon))
                    throw Error('القسم «'+e.name+'» يتداخل مع «'+other.name+'».');
            }
        }
        if(e.kind==='num'&&!e.count)throw Error('اترك مقعدًا واحدًا على الأقل أو حوّل القسم إلى فارغ.');
        if(e.kind==='ga'){
            // The dots illustrate the crowd. They have no seat identity.
            if(e.live.length&&!e.live.some(({p})=>clear(p[0],p[2],.22)))
                throw Error('لا توجد مساحة خالية للدخول العام في «'+e.name+'».');
            continue;
        }
        // Layout centres are stored at integer pixel offsets (24 px per metre).
        // Only a round trip of the same inventory can introduce this uncertainty.
        const rounding=e.linked?.same&&!e.changed&&!e.linked.resized ? .5/24 : 0;
        if(e.kind==='table'&&e.tablePlaces.some(([x,,z],i)=>{
            const old=e.linked?.originalTables[i];
            const radius=e.tableRadius??(old?Math.max(old.layoutWidth,old.layoutDepth)/48:1.5);
            return !clear(x,z,radius,rounding,true);
        }))
            throw Error('طاولة قريبة من عائق في «'+e.name+'».');
        for(const s of e.live){
            if(s.label){
                const id=s.label.toUpperCase();
                if(labels.has(id))throw Error('رقم مكرر '+s.label+'، اختر بادئة أو بداية مختلفة.');
                labels.add(id);
            }
            const [x,,z,,size]=s.p,changed=!!e.spec||e.changed||!!(e.linked&&!e.linked.same)||!!edits.chairs[s.id];
            if(!clear(x,z,.22*size,changed?0:rounding)||!inside([x,z],e.polygon))
                throw Error('موقع خارج القسم أو قريب من عائق في «'+e.name+'».');
            const u=Math.floor(x),v=Math.floor(z);
            for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
                for(const q of buckets.get(i+':'+j)||[]){
                    if((changed||q.changed)&&Math.hypot(x-q.x,z-q.z)<.222*(size+q.size))
                        throw Error('تداخل مقاعد في «'+e.name+'». حرّك التحديد أو وسّع المساحة.');
                }
            }
            const k=u+':'+v;
            if(!buckets.has(k))buckets.set(k,[]);
            buckets.get(k).push({x,z,size,changed});
        }
    }
}
