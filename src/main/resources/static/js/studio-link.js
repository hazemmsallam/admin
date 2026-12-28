// Normalize optional 3D settings for V2, imported JSON and cache comparison.
// AUTO is an explicit reset on save. Old layouts have no tiering field at all.
function studioTiering(value, at='Section', hasSurface=false){
    if(value==null)return undefined;
    const {mode,angle,rise,base}=value;
    const mount=value.structure==null?{}:{structure:value.structure};
    if(value.structure!=null&&(!['SOLID','SUSPENDED'].includes(value.structure)||
        !Number.isInteger(base)||base<(value.structure==='SUSPENDED'?12:0)||base>200))
        throw Error(at+' has invalid surface structure or elevation.');
    if(mode==='FLAT'&&value.structure)return {mode,base,...mount};
    if(mode==='FLAT'||mode==='AUTO')return {mode};
    const setting=value.setting??'INDOOR',levels=value.heights??{};
    const inRange=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
    if(!['TIERED','TERRACE'].includes(mode)||!['INDOOR','OUTDOOR'].includes(setting)||
        !inRange(angle,-180,180)||!inRange(rise,1,40)||!inRange(base,0,200)||
        typeof levels!=='object'||Array.isArray(levels))
        throw Error(at+' has invalid tier settings.');
    const heights={};
    for(const [level,height] of Object.entries(levels)){
        if(!inRange(Number(level),1,5000)||String(Number(level))!==level||!inRange(height,0,300))
            throw Error(at+' has an invalid tier height or level.');
        heights[level]=height;
    }
    if(mode==='TERRACE'){
        const n=Object.keys(heights).length;
        if((!hasSurface&&(setting==='INDOOR'?angle!==0:Math.abs(angle)!==180))||n<1||n>30||
            Object.keys(heights).some((key,i)=>+key!==i+1||i>0&&heights[key]<=heights[i]))
            throw Error(at+' needs 1–30 ascending terrace levels.');
    }
    return {mode,setting,angle,rise,base,heights,...mount};
}

// An older file does not specify a change. Only an explicit 0/0 removes
// a saved physical override when the seat already belongs to the hall.
function studioAssignment({assignmentBlock,assignmentPosition},at='Seat'){
    if(assignmentBlock==null&&assignmentPosition==null)return {};
    const valid=n=>Number.isInteger(n)&&n>=1&&n<=5000;
    if((assignmentBlock===0&&assignmentPosition===0)||(valid(assignmentBlock)&&valid(assignmentPosition)))
        return {assignmentBlock,assignmentPosition};
    throw Error(at+' needs an assignment block and position from 1 to 5,000 or two zeros to reset.');
}

// Split the original footprint in local coordinates. Both neighbours reuse the
// same divider vertices, including fractional intersections on sloped edges.
function studioSplitAdmission(path,axis,cuts){
    if(!['x','y'].includes(axis)||!Array.isArray(cuts)||!cuts.length||
        cuts.some((n,i)=>!Number.isFinite(n)||n<=(cuts[i-1]??0)||n>=1))
        throw Error('Keep all dividers in order inside the surface.');
    const ring=typeof radialBand==='function'&&radialBand(path);
    if(ring&&axis==='y'){
        // Follow the curve between the two original rims. Keep exit notches
        // only on the outer edge and preserve the exact footprint at both ends.
        const {cx,cy,inner,outer}=ring;
        const middle=path.findIndex(p=>Math.abs(Math.hypot(p.x-cx,p.y-cy)-inner)<.01);
        const rims=cuts.map(n=>{
            const r=outer-(outer-inner)*n;
            if(outer-r<=4&&ring.aisleCount)throw Error('Move the divider clear of the exits.');
            return path.slice(middle).reverse().map(p=>({x:cx+(p.x-cx)*r/inner,y:cy+(p.y-cy)*r/inner}));
        });
        rims.unshift(path.slice(0,middle));
        rims.push(path.slice(middle).reverse());
        return rims.slice(1).map((rim,i)=>rims[i].concat(rim.slice().reverse()));
    }
    const coordinates=path.map(p=>p[axis]),start=Math.min(...coordinates),span=Math.max(...coordinates)-start;
    const zones=[];
    let remaining=path;
    for(const fraction of cuts){
        const a=ring?(fraction-.5)*ring.sweep:0;
        const side=p=>ring?(p.x-ring.cx)*Math.cos(a)+(p.y-ring.cy)*Math.sin(a):p[axis]-start-span*fraction;
        const left=[],right=[];
        let crossings=0;
        for(let i=0;i<remaining.length;i++){
            const p=remaining[i],q=remaining[(i+1)%remaining.length],u=side(p),v=side(q);
            if(u<=1e-8)left.push(p);
            if(u>=-1e-8)right.push(p);
            if((u< -1e-8&&v>1e-8)||(u>1e-8&&v< -1e-8)){
                const t=u/(u-v),meet={x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)};
                left.push(meet);right.push(meet);crossings++;
            }
        }
        if(crossings>2||left.length<3||right.length<3)
            throw Error('This divider creates a disconnected area. Move it or change direction.');
        zones.push(left);
        remaining=right;
    }
    return [...zones,remaining];
}

// Recover editable dividers only if they reproduce every vertex. Unrecognised
// outlines (e.g. aisles or a rotated import) stay intact as custom polygons.
function studioAdmissionDividers(o){
    const path=o.points.map(([u,v])=>({x:u*o.w,y:v*o.h}));
    const ring=typeof radialBand==='function'&&radialBand(path);
    for(const axis of ['x','y']){
        const coordinate=p=>!ring?p[axis]/(axis==='x'?o.w:o.h):
            axis==='x' ? .5+Math.atan2(p.x-ring.cx,ring.cy-p.y)/ring.sweep:
            (ring.outer-Math.hypot(p.x-ring.cx,p.y-ring.cy))/(ring.outer-ring.inner);
        const ordered=o.admissionZones.map(zone=>({zone,end:Math.max(...zone.points.map(coordinate))}))
            .sort((a,b)=>a.end-b.end);
        const cuts=ordered.slice(0,-1).map(item=>item.end);
        let result;
        try{result=studioSplitAdmission(path,axis,cuts);}catch{continue;}
        if(result.every((polygon,i)=>{
            const actual=ordered[i].zone.points;
            return polygon.length===actual.length&&polygon.every((p,k)=>Math.hypot(p.x-actual[k].x,p.y-actual[k].y)<1e-6);
        })){
            o.admissionAxis=axis;o.admissionCuts=cuts;o.admissionZones=ordered.map(item=>item.zone);
            return;
        }
    }
}

// Load explicit geometry, not a best-guess grid. Original slots survive moves and renames.
function studioFromHall(layout){
    const objects=[],slots={sections:[],layoutObjects:[],seats:[]};
    let next=0;
    function make(kind,name,x,y,w,h,extra={}){
        const o={kind,name,x,y,w,h,id:next++,angle:0,color:'#475268',pattern:'flat',rows:1,cols:1,count:1,chairs:6,bend:0,...extra};
        objects.push(o);
        return o;
    }
    function polygon(kind,name,points,extra){
        const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
        const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(1,Math.max(...xs)-x),h=Math.max(1,Math.max(...ys)-y);
        return make(kind,name,x,y,w,h,{...extra,points:points.map(p=>[(p.x-x)/w,(p.y-y)/h])});
    }
    if(layout.stagePoints?.length)polygon('stage','Stage',layout.stagePoints,{color:'#30364c'});
    const groups=layout.sections.map((section,i)=>({section,i,seats:[],tables:[]}));
    const stands=new Map();
    for(const stand of layout.stands||[]){
        if(!stand.key||stands.has(stand.key)||!Array.isArray(stand.points)||stand.points.length<3||(stand.type==='FLAT'?stand.tiering?.mode!=='FLAT':stand.tiering?.mode!=='TIERED'))
            throw Error('A stand needs a unique key, outline and seating levels.');
        stands.set(stand.key,{stand,seats:[],sections:new Set()});
    }
    // Restore physical parents independently from the child editor objects.
    // Old price-zone stands keep their specialised row and divider controls.
    const lookup=studioSectionLookup(layout.sections);
    const tableOwners=new Set(layout.layoutObjects.filter(t=>t.tableKey).map(t=>lookup.owner(t)));
    for(const [key,node] of stands){
        const owners=groups.filter(g=>g.section.surfaceKey===key);
        if(owners.length===1&&owners[0].section.additionalSurfaceKeys?.length)continue;
        const independent=layout.architectureTemplate==='CUSTOM_HALL'&&owners.every(g=>g.section.points?.length>=3)||owners.some(({section:s})=>s.bookingMode==='EMPTY'||
            s.shapeKind&&s.shapeKind!=='POLYGON'&&s.points?.length>=3&&
                studioSectionShape(s)!==studioSectionShape(node.stand))||
            new Set(owners.map(g=>g.section.bookingMode)).size>1||
            owners.length===1&&owners[0].section.bookingMode==='GENERAL_ADMISSION'&&owners[0].section.points?.length>=3&&
                studioSectionShape(owners[0].section)!==studioSectionShape(node.stand)||
            owners.some(g=>tableOwners.has(g.section)&&(owners.length>1||
                studioSectionShape(g.section)!==studioSectionShape(node.stand)));
        if(!independent)continue;
        for(const group of owners){
            if(!(group.section.points?.length>=3))throw Error('Each section needs an outline.');
            group.parent=node.stand;
        }
    }
    // GA has no seats to discover its parent from. Resolve by surface key, never by name.
    for(const group of groups){
        const {surfaceKey,bookingMode}=group.section;
        if(!surfaceKey||group.parent)continue;
        const node=stands.get(surfaceKey);
        if(!node)throw Error('The section references an unknown surface.');
        if(bookingMode==='GENERAL_ADMISSION'){
            (node.admission??=[]).push(group);
            for(const key of group.section.additionalSurfaceKeys??[]){
                const block=stands.get(key);
                if(!block||block.admission)throw Error('Invalid shared block.');
                block.admission=[group];
            }
            group.onStand=true;
        }
    }
    // Restore table geometry only when its section owns the entire flat surface.
    for(const [key,node] of stands){
        if(node.stand.type!=='FLAT'||layout.architectureTemplate==='CUSTOM_HALL')continue;
        const owners=groups.filter(g=>g.section.surfaceKey===key);
        if(owners.length!==1||owners[0].section.bookingMode!=='SEATED'||
            studioSectionShape(owners[0].section)!==studioSectionShape(node.stand))continue;
        if(tableOwners.has(owners[0].section))owners[0].flatKey=key;
    }
    const loose={seats:[],tables:[]};
    const bySection=new Map(groups.map(g=>[g.section,g]));
    layout.seats.forEach((seat,i)=>{
        const group=bySection.get(lookup.owner(seat));
        const item={...seat,slotKey:'old-seat:'+i};
        const standKey=seat.standKey||group?.section.surfaceKey;
        if(standKey&&!group?.parent&&standKey!==group?.flatKey){
            const stand=stands.get(standKey);
            if(!stand||stand.admission||group?.section.bookingMode!=='SEATED'||seat.tableKey)
                throw Error('Seat '+seat.label+' needs a stand and a seated sales section.');
            stand.sections.add(group);
            stand.seats.push({item,group});
            group.onStand=true;
        }else (group||loose).seats.push(item);
        slots.seats.push('old-seat:'+i);
    });
    function contains(points,x,y){
        let hit=false;
        for(let i=0,j=points.length-1;i<points.length;j=i++){
            const a=points[i],b=points[j];
            if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit;
        }
        return hit;
    }
    layout.layoutObjects.forEach((t,i)=>{
        const slotKey='old-object:'+i;
        slots.layoutObjects.push(slotKey);
        if(t.objectType!=='TABLE'){
            make('gate',t.label||t.objectType,t.layoutX,t.layoutY,t.layoutWidth,t.layoutDepth,
                {angle:t.rotationDegrees,source:{...t,slotKey}});
            return;
        }
        const x=t.layoutX+t.layoutWidth/2,y=t.layoutY+t.layoutDepth/2;
        if(t.tableKey){
            const owner=bySection.get(lookup.owner(t));
            if(!owner)throw Error('Table '+t.label+' has no matching section.');
            owner.tables.push({...t,slotKey});
            return;
        }
        // Drawn tables are floor geometry. A sales outline on a stand never owns a table.
        const group=groups.find(g=>!g.onStand&&contains(g.section.points||[],x,y));
        const matching=[...groups,loose].filter(g=>t.label&&g.seats.some(s=>s.rowLabel===t.label));
        (group||(matching.length===1?matching[0]:loose)).tables.push({...t,slotKey});
    });
    if(loose.tables.length||loose.seats.length)groups.push(loose);
    // Reunite the whole stand before computing elevations. A sales polygon
    // can cover part of this surface; the seat keys remain authoritative.
    for(const {stand,seats,sections,admission} of stands.values()){
        if(groups.some(g=>g.flatKey===stand.key))continue;
        const o=polygon('section',stand.name,stand.points,{
            standKey:stand.key,tiering:studioTiering(stand.tiering),source:{points:stand.points,bookingMode:'SEATED'},
            imported:true,pattern:'straight',manual:[],zones:[],loose:[]
        });
        o.surfaceType=stand.type||'TIERED';
        if(!seats.length){
            if(stand.type!=='FLAT'&&(!Number.isInteger(stand.steps)||stand.steps<1||stand.steps>30))
                throw Error('An empty or general admission surface needs 1–30 levels.');
            o.rows=stand.steps||1;
            o.count=10;
            o.surfaceUse=admission?'GENERAL_ADMISSION':'EMPTY';
            if(admission?.length>1){
                o.admissionWidth=o.w;o.admissionHeight=o.h;
                o.admissionZones=admission.map(({section:s,i},j)=>{
                    if(!(s.points?.length>=3))throw Error('Every admission zone needs an outline.');
                    const sectionSlot='s'+(j?next++:o.id);
                    slots.sections[i]=sectionSlot;
                    return {source:s,name:s.name,sectionSlot,color:/^#[0-9a-f]{6}$/i.test(s.color)?s.color:'#64748b',capacity:s.capacity,
                        points:s.points.map(p=>({x:p.x-o.x,y:p.y-o.y}))};
                });
                studioAdmissionDividers(o);
                const first=o.admissionZones[0];
                o.sectionSlot=first.sectionSlot;o.color=first.color;o.admissionName=first.name;
                o.source={...first.source,points:stand.points,capacity:o.admissionZones.reduce((n,z)=>n+z.capacity,0)};
                continue;
            }
            const s=admission?.[0].section;
            if(s){
                o.sectionSlot=slots.sections[admission[0].i]??='s'+o.id;
                if(s.additionalSurfaceKeys?.length)o.sharedOutline=s.points;
                o.color=s.color||'#64748b';
                o.admissionName=s.name;
            }
            o.source={...s,bookingMode:'GENERAL_ADMISSION',capacity:s?.capacity??0,points:stand.points};
            continue;
        }
        for(const group of [...sections].sort((a,b)=>a.i-b.i)){
            const s=group.section;
            if(!group.zone){
                const key='s'+(o.zones.length?next++:o.id);
                slots.sections[group.i]=key;
                group.zone={key,name:s.name,color:/^#[0-9a-f]{6}$/i.test(s.color)?s.color:'#64748b',source:s};
                // Store custom geometry in the stand's local frame, preserving the
                // original server points for identity. Whole-stand zones follow it
                // implicitly, and a shared fare has no single coordinate frame.
                if(s.surfaceKey===stand.key&&s.points?.length>=3){
                    const full=s.points.length===stand.points.length&&s.points.every((p,i)=>
                        p.x===stand.points[i].x&&p.y===stand.points[i].y);
                    if(!full)group.zone.points=s.points.map(p=>({x:(p.x-o.x)/o.w,y:(p.y-o.y)/o.h}));
                }
            }
            o.zones.push(group.zone);
        }
        o.color=o.zones[0].color;
        for(const {item:s,group} of seats)o.loose.push({source:s,label:s.label,rowLabel:s.rowLabel,c:s.seatNumber,
            zoneKey:group.zone.key,x:s.layoutX-o.x,y:s.layoutY-o.y,w:s.layoutWidth,h:s.layoutHeight,rotation:s.rotationDegrees});
    }
    for(const group of groups){
        const {section,seats,tables}=group;
        if(group.onStand){
            if(tables.length||seats.length)throw Error('Keep loose seats and tables in their own section outside stands.');
            continue;
        }
        const corners=[...seats,...tables].flatMap(t=>[{x:t.layoutX,y:t.layoutY},
            {x:t.layoutX+t.layoutWidth,y:t.layoutY+(t.layoutHeight??t.layoutDepth)}]);
        const bounded=section?.points?.length>=3;
        const points=bounded?section.points:corners.length?corners:[{x:0,y:0},{x:layout.layoutWidth,y:layout.layoutHeight}];
        const o=polygon('section',section?.name||'Unassigned',points,{
            color:/^#[0-9a-f]{6}$/i.test(section?.color)?section.color:'#64748b',
            imported:true,unassigned:!section,source:section,flatKey:group.flatKey,flatName:stands.get(group.flatKey)?.stand.name,manual:[],loose:[],pattern:'rect'
        });
        if(!group.parent&&section?.tiering!=null&&(section.tiering.mode==='AUTO'||(section.bookingMode==='GENERAL_ADMISSION')===(section.tiering.mode==='TERRACE')))
            o.tiering=studioTiering(section.tiering);
        if(!bounded)delete o.points;
        if(section)slots.sections[group.i]='s'+o.id;
        if(group.parent){
            const parent=group.parent;
            o.parentKey=parent.key;
            o.surfaceType=parent.type;
            o.tiering=studioTiering(parent.tiering);
            o.rows=parent.steps||1;
            if(tables.length)o.flatKey=parent.key;
            else{
                o.standKey=parent.key;
                o.admissionName=o.name;
                o.surfaceUse=section.bookingMode;
                o.zones=section.bookingMode==='SEATED'?[{key:'s'+o.id,name:o.name,color:o.color,source:section}]:[];
            }
        }
        const linked=new Map(),configured=new Map();
        for(const [i,t] of tables.entries()){
            const spec={num:i+1,source:t,shape:t.shape,x:t.layoutX+t.layoutWidth/2-o.x,y:t.layoutY+t.layoutDepth/2-o.y,
                w:t.layoutWidth,d:t.layoutDepth,size:12,count:0,members:[]};
            o.manual.push(spec);
            if(t.tableKey){
                spec.sale={tableKey:t.tableKey,sellingMode:t.sellingMode,ticketMode:t.ticketMode,guestCapacity:t.guestCapacity};
                configured.set(t.tableKey,spec);
            }else if(t.label)linked.set(t.label,linked.has(t.label)?null:spec);
        }
        // Older maps display "9" on the table and use e.g. "B9" for the row.
        // Never infer across sections or where more than one row shares that suffix.
        const aliases=new Map();
        if(section)for(const row of new Set(seats.map(s=>s.rowLabel))){
            const number=/^[^0-9]+([0-9]+)$/.exec(row)?.[1];
            if(number&&linked.has(number))aliases.set(number,aliases.has(number)?null:row);
        }
        for(const [number,row] of aliases){
            if(row&&!linked.has(row)&&!seats.some(s=>s.rowLabel===number))linked.set(row,linked.get(number));
        }
        for(const seat of seats){
            const spec=seat.tableKey?configured.get(seat.tableKey):linked.get(seat.rowLabel);
            if(seat.tableKey&&!spec)throw Error('Seat '+seat.label+' has no matching table in this section.');
            const s={source:seat,label:seat.label,rowLabel:seat.rowLabel,c:seat.seatNumber,
                x:seat.layoutX-o.x,y:seat.layoutY-o.y,w:seat.layoutWidth,h:seat.layoutHeight,rotation:seat.rotationDegrees};
            if(spec){
                s.x-=spec.x;s.y-=spec.y;
                spec.members.push(s);spec.size=s.w;spec.count++;
            }else o.loose.push(s);
        }
        for(const spec of o.manual){
            const bearing=s=>(Math.atan2(s.x+s.w/2,-s.y-s.h/2)+2*Math.PI)%(2*Math.PI);
            spec.members.sort((a,b)=>bearing(a)-bearing(b));
        }
    }
    return {model:{objects,W:layout.layoutWidth,H:layout.layoutHeight,autoRoom:false,next},index:studioIndex(layout,slots)};
}

// Names are presentation only. A saved ID or an unsaved client key identifies
// a section even if its name, geometry and neighbours have all changed.
function studioSectionShape(section){
    if(!section.points?.length)return null;
    return JSON.stringify(section.points.map(p=>Array.isArray(p)?[p[0],p[1]]:[p.x,p.y]));
}

function studioSectionLookup(sections){
    const ids=new Map(),keys=new Map(),names=new Map(),shapes=new Map();
    function collect(map,key,item){
        if(key!=null&&key!=='')map.set(key,map.has(key)?null:item);
    }
    for(const section of sections){
        collect(ids,section.id,section);
        collect(keys,section.clientKey,section);
        collect(names,section.name,section);
        collect(shapes,studioSectionShape(section),section);
    }
    function owner(seat){
        if(seat.sectionId!=null)return ids.get(seat.sectionId);
        if(seat.sectionKey)return keys.get(seat.sectionKey);
        // Legacy files may have only a name. Never pick the first of two matches.
        return names.get(seat.sectionName);
    }
    function resolve(ref,savedIds){
        if(typeof ref==='string')return names.get(ref); // old stored indexes
        const id=ref.id??savedIds?.get(ref.key);
        if(id!=null)return ids.get(id);
        if(ref.key&&keys.has(ref.key))return keys.get(ref.key);
        if(ref.shape&&shapes.has(ref.shape))return shapes.get(ref.shape);
        return names.get(ref.name);
    }
    return {owner,resolve};
}

// Only the save round-trip can legitimately assign new server IDs. A reusable
// browser model must additionally agree on IDs and the owner of every seat.
function studioSignature(layout,ignoreIds=false) {
    const sorted = values => values.map(v => JSON.stringify(v)).sort();
    const geometry = s => [s.layoutX,s.layoutY,s.layoutWidth,s.rotationDegrees];
    const lookup=studioSectionLookup(layout.sections);
    const key=s=>!s||ignoreIds?null:s.id??s.clientKey??null;
    return JSON.stringify([layout.layoutWidth,layout.layoutHeight,studioSectionShape({points:layout.stagePoints}),
        sorted(layout.sections.map(s=>{
            const signature=[key(s),s.name,s.bookingMode,s.capacity,s.shapeKind,s.color,studioSectionShape(s)];
            if(s.surfaceKey)signature.push(['surface',s.surfaceKey,...(s.additionalSurfaceKeys??[]).slice().sort()]);
            if(layout.stands?.length||s.tiering?.mode==='TIERED')signature.push(['fee',s.serviceFeePerTicket??1]);
            // Keep old signatures intact when the section uses legacy auto detection.
            if(!s.surfaceKey&&s.tiering&&s.tiering.mode!=='AUTO'&&(s.bookingMode==='GENERAL_ADMISSION')===(s.tiering.mode==='TERRACE'))
                signature.push(studioTiering(s.tiering));
            return signature;
        })),
        sorted(layout.seats.map(s=>{
            const signature=[s.label,s.rowLabel,s.rowIndex,s.seatNumber,s.sectionName,key(lookup.owner(s)),s.layoutHeight,...geometry(s)];
            // Keep pre-override caches valid for auto seats, including a saved reset.
            if(s.assignmentBlock||s.assignmentPosition)signature.push(s.assignmentBlock,s.assignmentPosition);
            if(s.tableKey)signature.push(s.tableKey);
            if(s.standKey)signature.push(['stand',s.standKey]);
            return signature;
        })),
        sorted(layout.layoutObjects.map(t=>[t.objectType,t.shape,t.label,t.layoutDepth,t.layoutZ,t.objectHeight,...geometry(t),
            ...(t.tableKey?[t.tableKey,key(lookup.owner(t)),t.guestCapacity,t.sellingMode,t.ticketMode]:[])])),
        ...(layout.stands?.length?[sorted(layout.stands.map(s=>[s.key,s.name,studioSectionShape(s),studioTiering(s.tiering),s.type,s.steps]))]:[])]);
}

function studioItemKey(list,item){
    if(list==='sections')return {id:item.id,key:item.clientKey,name:item.name,shape:studioSectionShape(item)};
    if(list==='layoutObjects')return item.tableKey?'table:'+item.tableKey:JSON.stringify([item.objectType,item.label,item.layoutX,item.layoutY]);
    return item.label;
}

// Rebind physical slots after the API assigns IDs to newly-created sections.
// If the legacy response is ambiguous, discard the cached model, never guess.
function studioRekey(index,current,savedIds){
    const lookup=studioSectionLookup(current.sections);
    const mapped={},seen=new Set();
    for(const [slot,ref] of Object.entries(index.sections)){
        const section=lookup.resolve(ref,savedIds);
        if(section?.id==null||seen.has(section.id))throw Error('Reopen V2 from the saved hall.');
        seen.add(section.id);
        mapped[slot]=studioItemKey('sections',section);
    }
    index.sections=mapped;
}

function linkStudioIds(previous, current, draft, slots) {
    draft.sourceHallId=current.sourceHallId;
    const lookup=studioSectionLookup(current.sections),seen=new Set();
    draft.sections.forEach((item,i)=>{
        const ref=previous.sections[slots.sections[i]];
        if(ref==null)return;
        const old=lookup.resolve(ref);
        if(!old||seen.has(old))throw Error('Ambiguous section reference. Reopen V2 from this hall.');
        seen.add(old);
        item.id=old.id;
        item.currency=old.currency;
        // V2 edits booking mode and capacity only for amphitheatre bands.
        const terrace=item.bookingMode==='GENERAL_ADMISSION'&&(item.tiering?.mode==='TERRACE'||
            old.bookingMode==='GENERAL_ADMISSION'&&item.tiering?.mode==='AUTO');
        const numbered=old.tiering?.mode==='TERRACE'&&item.bookingMode==='SEATED'&&item.tiering?.mode==='TIERED';
        if(!terrace&&!numbered&&!item.surfaceKey){
            if(old.capacity!==undefined)item.capacity=old.capacity;
            if(old.bookingMode)item.bookingMode=old.bookingMode;
        }
        item.serviceFeePerTicket=old.serviceFeePerTicket;
    });
    for(const list of ['seats','layoutObjects']){
        const byKey=new Map(current[list].map(item=>[studioItemKey(list,item),item]));
        if(byKey.size!==current[list].length)throw Error('Ambiguous layout labels. Use the original editor.');
        draft[list].forEach((item,i)=>{
            const old=byKey.get(previous[list][slots[list][i]]);
            if(old)item.id=old.id;
        });
    }
}
function studioIndex(draft,slots){
    const index={};
    for(const list of ['sections','seats','layoutObjects']){
        index[list]=Object.fromEntries(draft[list].map((item,i)=>[slots[list][i],
            studioItemKey(list,item)]));
        if(Object.keys(index[list]).length!==draft[list].length)throw Error('Duplicate physical slot.');
    }
    return index;
}
if(typeof module!=='undefined')module.exports={studioFromHall,studioSignature,linkStudioIds,studioIndex,studioRekey,studioTiering,studioAssignment,studioSplitAdmission};
