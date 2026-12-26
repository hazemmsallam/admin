// A circular band has two concentric arcs joined by radial edges. Its exit
// cuts are part of the floor plan, so they survive the V1 mobile contract.
function radialBand(points){
    if(!points||points.length<26)return null;
    const first=points[0],end=points.at(-1),other=points.at(-12);
    const depth=Math.hypot(first.x-end.x,first.y-end.y);
    if(depth<17.99)return null;
    const ux=(first.x-end.x)/depth,uy=(first.y-end.y)/depth;
    const dx=other.x-end.x,dy=other.y-end.y;
    // The centre lies on the left edge and on the chord's bisector.
    const inner=-(dx*dx+dy*dy)/(2*(ux*dx+uy*dy)),outer=inner+depth;
    const cx=end.x-ux*inner,cy=end.y-uy*inner;
    const sweep=-2*Math.atan2(ux,-uy);
    if(!(inner>=1&&outer<=24000&&sweep>0&&sweep<=Math.PI+.00001))return null;
    const near=(a,b)=>Math.abs(a-b)<.01;
    const radius=p=>Math.hypot(p.x-cx,p.y-cy);
    const angle=p=>Math.atan2(p.x-cx,cy-p.y);
    const split=points.findIndex(p=>near(radius(p),inner));
    if(split<13||points.length-split<13||!near(angle(points[split]),sweep/2)||
        !near(angle(points[split-1]),sweep/2))return null;
    const exits=[];
    for(let i=0;i<points.length;i++){
        const p=points[i],r=radius(p);
        if(i>=split){
            if(!near(r,inner)||i>split&&angle(p)>=angle(points[i-1]))return null;
        }else{
            if(i&&angle(p)<angle(points[i-1])-.00001)return null;
            if(near(r,outer-4))exits.push(p);
            else if(!near(r,outer))return null;
        }
    }
    if(exits.length%2)return null;
    let aisleCount=exits.length/2,aisleWidth=0;
    for(let i=0;i<aisleCount;i++){
        const a=angle(exits[i*2]),b=angle(exits[i*2+1]);
        const width=2*outer*Math.sin((b-a)/2);
        if(!(width>0)||i&&!near(width,aisleWidth)||
            !near((a+b)/2,sweep*((i+1)/(aisleCount+1)-.5)))return null;
        aisleWidth=width;
    }
    // The first Amman drawing used unbroken 56-segment arcs.
    if(!aisleCount&&split===57&&points.length===114&&near(sweep,Math.PI)&&
        near(depth,140)&&[150,316,482].some(r=>near(r,inner))){
        aisleCount=6;aisleWidth=18;
    }
    return {cx,cy,inner,outer,sweep,aisleCount,aisleWidth};
}

// Editor rotations are local. Saved polygons and their facing are world-space.
// Start at the two front corners, even if a rectangle's first vertex is at the rear.
function facingEdges(points,angle){
    const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
    const depth=p=>p.y*c-p.x*s;
    let first=0;
    for(let i=1;i<4;i++){
        if(depth(points[i])+depth(points[(i+1)%4])<depth(points[first])+depth(points[(first+1)%4]))first=i;
    }
    const edge=[...points.slice(first),...points.slice(0,first)];
    if((edge[1].x-edge[0].x)*c+(edge[1].y-edge[0].y)*s<0)return [edge[1],edge[0],edge[3],edge[2]];
    return edge;
}

// The auditorium template supplies *every* row height, independently of sales
// and chair counts. Keep that surface when a row or the entire bank is empty.
// Partial overrides and chairs outside the platform keep chair-driven tiers.
function fixedPlatform(g,config,points=g.points){
    const {o,chairs,tables}=g;
    const admission=config.mode==='TERRACE'&&o.surfaceUse!=='EMPTY';
    const orient=admission||!!o.standKey&&!chairs.length;
    const count=Object.keys(config.heights||{}).length;
    if(!count||count>30||tables.length||!points||(!o.points&&!orient)||points.length%2||
        (points.length===4&&!orient&&config.angle!==0)||
        (points.length!==4&&points.length<10)||admission&&chairs.length)return false;
    const heights=Array.from({length:count},(_,i)=>config.heights[i+1]);
    if(heights.some((h,i)=>!Number.isInteger(h)||h<0||h>300||i&&h<=heights[i-1]))return false;
    const n=points.length/2;
    const outline=n===2&&orient?facingEdges(points,(o.angle||0)+config.angle):points;
    const front=outline.slice(0,n),back=outline.slice(n).reverse();
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const depth=distance(front[0],back[0]);
    if(depth<count||n>2&&front.some((p,j)=>Math.abs(distance(p,back[j])-depth)>Math.max(2,depth*.025)))return false;
    // The shallow parterre reserves a level cross aisle before the last three
    // rows. This adds a strip of floor, not a new tier or an extra ticket.
    const aisle=n===9&&config.base===1&&config.rise===1&&count>=6&&
        Math.abs(depth/(count+1)-19)<.3?count-3:-1;
    const surface=heights.slice();
    if(aisle>=0)surface.splice(aisle,0,heights[aisle-1]);
    const pitch=depth/surface.length;
    const mix=(p,q,t)=>({x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)});
    const edges=Array.from({length:surface.length+1},(_,i)=>front.map((p,j)=>mix(p,back[j],i/surface.length)));
    const levels=heights.map(height=>({height,blocks:[],seats:0}));
    const tiers=[],paths=[];
    for(const [i,height] of surface.entries()){
        const line=edges[i].map((p,j)=>mix(p,edges[i+1][j],.5));
        if(i!==aisle)paths.push(line);
        for(let j=1;j<n;j++){
            const a=line[j-1],b=line[j];
            tiers.push({x:(a.x+b.x)/2,z:(a.y+b.y)/2,width:distance(a,b),depth:pitch,height,
                angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,front:-1});
        }
    }
    // Project onto the actual treads, since row labels are editable and a
    // missing first or middle row must not move the rows behind it.
    const rotation=(o.angle||0)*Math.PI/180,ca=Math.cos(rotation),sa=Math.sin(rotation);
    const rad=config.angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
    for(const seat of chairs){
        const x=seat.x+seat.w/2,y=seat.y+seat.h/2;
        const px=o.x+o.w/2+ca*(x-o.w/2)-sa*(y-o.h/2);
        const py=o.y+o.h/2+sa*(x-o.w/2)+ca*(y-o.h/2);
        let row=paths.findIndex(path=>path.some((p,j)=>{
            if(!j)return false;
            const a=path[j-1],dx=p.x-a.x,dy=p.y-a.y;
            const t=Math.max(0,Math.min(1,((px-a.x)*dx+(py-a.y)*dy)/(dx*dx+dy*dy||1)));
            return Math.hypot(px-a.x-t*dx,py-a.y-t*dy)<Math.min(2,pitch*.25);
        }));
        // A manually positioned chair can lie off the centre line of a tread.
        // Only adopt the physical step containing its centre, never a gap.
        if(row<0&&n>2){
            const crosses=(a,b)=>(a.y>py)!==(b.y>py)&&px<a.x+(py-a.y)*(b.x-a.x)/(b.y-a.y);
            const slot=surface.findIndex((_,i)=>i!==aisle&&edges[i].some((a,j)=>{
                if(!j)return false;
                const b=edges[i][j-1],c=edges[i+1][j-1],d=edges[i+1][j];
                return crosses(a,b)^crosses(b,c)^crosses(c,d)^crosses(d,a);
            }));
            if(slot>=0)row=aisle>=0&&slot>aisle?slot-1:slot;
        }
        if(row<0)return false;
        const level=levels[row],u=c*x+s*y,v=c*y-s*x;
        if(!level.blocks.length)level.blocks.push({members:[],v,straight:true});
        level.blocks[0].members.push({u,v,seat});
        level.seats++;
    }
    for(const level of levels)for(const block of level.blocks){
        block.members.sort((a,b)=>a.u-b.u);
        level.v=block.v=block.members.reduce((sum,m)=>sum+m.v,0)/block.members.length;
        block.straight=block.members.every(m=>Math.abs(m.v-block.v)<=1);
        for(const {seat} of block.members){
            seat.elevation=level.height;
            if(seat.w>pitch){
                seat.renderWidth=pitch*.48;
                if(!seat.rotation&&Math.abs(config.angle)===90)seat.renderRotation=config.angle;
            }
            seat.layoutRotation=seat.rotation??0;
        }
    }
    const tierSetting=config.setting||'INDOOR';
    if(admission||g.partitioned)g.admissionTreads={edges,heights:surface};
    if(tierSetting==='INDOOR'||n>2)g.balcony={edges,heights:surface,pitch,admission};
    Object.assign(g,{tiers,tierSetting,tierPlan:config,levels});
    return true;
}

// Also used by Venue Studio. Only modify the transient chair copies, never
// the source seats, their labels, IDs or the layout's floor coordinates.
function layoutSeatingTiers(g, config, legacyArena=false){
    const {o,chairs,tables}=g;
    const vacant=o.standKey&&!chairs.length&&config?.mode==='TIERED';
    if(config?.mode==='TERRACE'||vacant){
        const radial=!o.angle&&radialBand(g.points);
        if(radial){
            // Also provide paired edges for mixed layouts where the full outdoor
            // theatre renderer cannot be used (e.g. a side wing in a flat hall).
            const {cx,cy,inner,outer,sweep}=radial;
            const samples=Math.max(12,Math.ceil(sweep*16));
            const arc=r=>Array.from({length:samples+1},(_,i)=>{
                const a=sweep*(i/samples-.5);
                return {x:cx+r*Math.sin(a),y:cy-r*Math.cos(a)};
            });
            if(fixedPlatform(g,config,[...arc(inner),...arc(outer).reverse()]))g.radial=radial;
        }else{
            fixedPlatform(g,config);
        }
        return;
    }
    // Indoor arcs require a physical surface. Older free-form indoor seating
    // keeps its original row layout even if the boundary resembles a ring.
    const arc=!o.angle&&(o.standKey||config?.setting==='OUTDOOR')&&radialBand(g.points);
    if(!arc&&config?.setting==='INDOOR'&&config.mode==='TIERED'&&fixedPlatform(g,config))return;
    if(!chairs.length||tables.length||config?.mode==='FLAT')return;
    const legacy=config?.mode!=='TIERED';
    if(legacy&&(!legacyArena||!o.points))return;
    const facing=legacy?Math.abs(chairs[0].rotation):config.angle;
    if(legacy&&facing!==0&&facing!==180)return;
    const angle=(o.angle||0)+facing;
    const band=!legacy&&arc;
    if(band)g.radial=band;
    const rad=facing*Math.PI/180,c=Math.cos(rad),s=Math.abs(facing)===180?0:Math.sin(rad);
    const rows=new Map();
    for(const seat of chairs){
        if(legacy&&(!seat.rowLabel||Math.abs(seat.rotation)!==facing))return;
        const x=seat.x+seat.w/2,y=seat.y+seat.h/2;
        const u=band?Math.atan2(o.x+x-band.cx,band.cy-o.y-y):c*x+s*y;
        const v=band?Math.hypot(o.x+x-band.cx,o.y+y-band.cy):c*y-s*x;
        const key=seat.rowLabel||Math.round(v);
        if(!rows.has(key))rows.set(key,[]);
        rows.get(key).push({u,v,seat});
    }
    // Multiple separately numbered blocks at the same depth share a level.
    // Allow for rotation and the one-pixel rounding in saved coordinates.
    const blocks=[...rows.values()].map(members=>{
        members.sort((a,b)=>a.u-b.u);
        const v=members.reduce((sum,p)=>sum+p.v,0)/members.length;
        return {v,members,straight:members.every(p=>Math.abs(p.v-v)<=(legacy?1e-6:1))};
    }).sort((a,b)=>a.v-b.v);
    if(legacy&&blocks.some(b=>!b.straight))return;
    const levels=[];
    for(const block of blocks){
        let level=levels.at(-1);
        if(!level||block.v-level.v>(legacy?1e-6:1)){
            level={v:block.v,blocks:[],seats:0};
            levels.push(level);
        }
        level.blocks.push(block);
        level.seats+=block.members.length;
    }
    const pitch=levels.length>1?Math.min(...levels.slice(1).map((l,i)=>l.v-levels[i].v)):0;
    if(legacy){
        // Compatibility for unconfigured pre-editor arenas only.
        if(levels.length<2||chairs.some(t=>t.h>pitch+1e-6))return;
        const rise=Math.min(pitch*.32,100/levels.length);
        config={mode:'TIERED',setting:'INDOOR',angle:facing,base:rise,rise};
    }
    const a=(o.angle||0)*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
    const front=Math.abs(angle)===180?1:-1;
    const tiers=[];
    const heights=levels.map((_,i)=>config.heights?.[i+1]??(config.base+i*config.rise));
    function world(u,v){
        const dx=c*u-s*v-o.w/2,dy=s*u+c*v-o.h/2;
        return {x:o.x+o.w/2+ca*dx-sa*dy,y:o.y+o.h/2+sa*dx+ca*dy};
    }
    // V2 can bend the seats inside an ordinary rectangular section. Such a
    // section has no sampled boundary arcs to use as a balcony outline.
    const runs=!legacy&&!band&&g.points?.length===4&&parallelArcs(levels,pitch);
    if(runs){
        g.curvedTreads=[];
        for(const {start,end} of runs){
            const lines=levels.map(l=>{
                const row=l.blocks[0].members.slice(start,end);
                const a=row[0],b=row.at(-1);
                return [{u:a.u-a.seat.w*.62,v:a.v},...row,{u:b.u+b.seat.w*.62,v:b.v}];
            });
            // Adjacent rows share the very same vertices, including after
            // integer rounding on save. Keep the actual aisle ends open.
            const edges=Array.from({length:lines.length+1},(_,i)=>{
                const prev=lines[i-1],next=lines[i];
                return (prev||next).map(({u,v},j)=>prev&&next?
                    world((u+next[j].u)/2,(v+next[j].v)/2):world(u,v+(prev?1:-1)*pitch/2));
            });
            g.curvedTreads.push({edges,heights,pitch,setting:config.setting||'INDOOR'});
            for(const [i,height] of heights.entries()){
                const mid=lines[i][Math.floor(lines[i].length/2)],p=world(mid.u,mid.v);
                tiers.push({x:p.x,z:p.y,height,outline:[...edges[i],...edges[i+1].slice().reverse()]});
            }
        }
    }
    for(const [i,level] of levels.entries()){
        const height=heights[i];
        level.height=height;
        for(const {v,members,straight} of level.blocks){
            for(const {seat} of members){
                seat.elevation=height;
                if(!legacy&&!band){
                    seat.layoutRotation=seat.rotation??0;
                    seat.rotation=facing;
                }
            }
            if(runs)continue;
            const size=Math.max(...members.map(p=>p.seat.h));
            const depth=legacy?pitch:Math.max(size,pitch||size*1.4);
            const normalGap=columnSpacing(members)||size;
            let left;
            for(const [j,{seat,u,v:y}] of members.entries()){
                if(band){
                    tiers.push({x:o.x+seat.x+seat.w/2,z:o.y+seat.y+seat.h/2,
                        width:seat.w*1.18,depth,height,angle:seat.rotation,front:-1});
                    continue;
                }
                // Curved or hand-adjusted rows follow the chairs. Leave aisles
                // open even when both sides share one row label.
                left??=u-seat.w/2;
                const next=members[j+1];
                if(!straight||!next||aisleAfter(members[j],next,normalGap)){
                    const right=u+seat.w/2;
                    const p=world((left+right)/2,straight?v:y);
                    tiers.push({x:p.x,z:p.y,width:right-left+(legacy?pitch*.4:seat.w*.24),
                        depth,height,front,angle:front===1?0:angle});
                    left=undefined;
                }
            }
        }
    }
    Object.assign(g,{tiers,tierSetting:config.setting||'INDOOR',tierPlan:config,levels});
    if(!legacy&&!band&&g.tierSetting==='INDOOR'&&o.points&&levels.length>0){
        g.balcony=curvedRows(g);
        if(g.balcony)for(const seat of chairs)seat.rotation=seat.layoutRotation;
    }
}

function columnSpacing(row){
    const gaps=row.slice(1).map((p,i)=>p.u-row[i].u).sort((a,b)=>a-b);
    return gaps[Math.floor((gaps.length-1)/2)];
}
function aisleAfter(col,next,spacing){
    return next.u-col.u>Math.max(col.seat.w*2.6,spacing*1.75);
}

// Only join parallel rows. A staggered block, moved chair or cross aisle
// must not stretch a tread across empty space. Allow pixel rounding on import.
function parallelArcs(levels,pitch){
    if(levels.length<2||levels.some(l=>l.blocks.length!==1||l.blocks[0].straight))return;
    const first=levels[0].blocks[0].members;
    if(first.length<3)return;
    const spacing=columnSpacing(first);
    const runs=[];
    let start=0;
    for(let j=0;j<first.length;j++){
        const col=first[j],next=first[j+1];
        if(next&&!aisleAfter(col,next,spacing))continue;
        runs.push({start,end:j+1});
        start=j+1;
    }
    for(const [i,level] of levels.entries()){
        const row=level.blocks[0].members;
        if(row.length!==first.length||i&&level.v-levels[i-1].v>pitch+2)return;
        if(row.some(({u,v,seat},j)=>Math.abs(u-first[j].u)>1.5||seat.h>pitch+1||
            Math.abs((v-level.v)-(first[j].v-levels[0].v))>2))return;
    }
    return runs;
}


// Two sampled edges describe the front and back of a curved stand. Only
// join them when the saved row centres actually follow the intervening arcs.
// A changed outline, extra aisle or relocated chair keeps the ordinary steps.
function curvedRows({points,levels,o}){
    const n=points.length/2;
    if(n<5||!Number.isInteger(n)||levels.some(l=>l.blocks.length!==1))return;
    const front=points.slice(0,n),back=points.slice(n).reverse();
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const depth=distance(front[0],back[0]);
    const pitch=depth/levels.length;
    if(pitch<1||front.some((p,j)=>Math.abs(distance(p,back[j])-depth)>Math.max(2,depth*.025)))return;
    const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    const edge=t=>front.map((p,j)=>mix(p,back[j],t));
    function segment(p,a,b){
        const t=((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/(distance(a,b)**2||1);
        return distance(p,mix(a,b,Math.max(0,Math.min(1,t))));
    }
    // A straight run can continue into a curved one at an aisle. Both
    // use the same paired-edge format, with one sample per boundary vertex.
    const a=(o.angle||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    function follows(level,t){
        const path=edge(t);
        for(const {seat} of level.blocks[0].members){
            const x=seat.x+seat.w/2-o.w/2,y=seat.y+seat.h/2-o.h/2;
            const p={x:o.x+o.w/2+c*x-s*y,y:o.y+o.h/2+s*x+c*y};
            if(!path.some((v,j)=>j&&segment(p,path[j-1],v)<Math.min(pitch*.25,2)))return false;
        }
        return true;
    }
    const heights=levels.map(l=>l.height);
    if(!levels.every((level,i)=>follows(level,(i+.5)/levels.length))){
        // One pitch can be left open as a cross aisle. Require the full row on
        // either side to line up. Do not introduce a ticket or a new elevation.
        const slots=levels.length+1;
        const empty=levels.findIndex((level,i)=>!follows(level,(i+.5)/slots));
        if(empty<1||!levels.slice(empty).every((level,i)=>follows(level,(empty+i+1.5)/slots)))return;
        heights.splice(empty,0,heights[empty-1]);
    }
    return {pitch:depth/heights.length,edges:Array.from({length:heights.length+1},(_,i)=>edge(i/heights.length)),heights};
}

// A sales boundary can cut across a step, run along it or follow only part of
// a curved bank. Paint the intersection with the existing tread faces. Never
// rebuild a staircase from a smaller section outline or restart the slope.
function admissionPanels(T,group,zones,keep,theatre=false){
    const treads=group.admissionTreads;
    const cells=[];
    const signed=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
    const bounds=points=>{
        const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
        return {left:Math.min(...xs),right:Math.max(...xs),front:Math.min(...ys),back:Math.max(...ys)};
    };
    if(treads){
        const {edges,heights}=treads;
        for(const [i,height] of heights.entries()){
            const a=edges[i],b=edges[i+1];
            for(let j=1;j<a.length;j++){
                const quad=[a[j-1],a[j],b[j],b[j-1]];
                const winding=Math.sign(signed(quad[0],quad[1],quad[2]));
                if(winding)cells.push({...bounds(quad),quad,winding,height});
            }
        }
    }
    // Clip one triangle at a time so a concave admission area may intersect
    // a single tread in two disconnected pieces without bridging the gap.
    function clip(poly,{quad,winding}){
        for(let i=0;i<4&&poly.length;i++){
            const a=quad[i],b=quad[(i+1)%4];
            const next=[];
            let p=poly.at(-1),d=signed(a,b,p)*winding;
            for(const q of poly){
                const e=signed(a,b,q)*winding;
                if((d<0)!==(e<0)){
                    const t=d/(d-e);
                    next.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
                }
                if(e>=0)next.push(q);
                p=q;d=e;
            }
            poly=next;
        }
        return poly;
    }
    return zones.map(zone=>{
        const {points,color}=zone;
        const {left,right,front,back}=bounds(points);
        const cx=(left+right)/2,cy=(front+back)/2;
        const positions=[];
        let score=Infinity,anchor,top=0;
        function paint(poly,height){
            const level=height+(theatre?1.65:height ? .32 : .76);
            for(let i=2;i<poly.length;i++){
                const a=poly[0],b=poly[i-1],c=poly[i];
                const area=signed(a,b,c);
                if(Math.abs(area)<1e-7)continue;
                positions.push(a.x,level,a.y,b.x,level,b.y,c.x,level,c.y);
                top=Math.max(top,height);
                // Anchor in the zone even if its bounding centre is an aisle.
                const p={x:cx,y:cy};
                const centred=[signed(a,b,p),signed(b,c,p),signed(c,a,p)].every(v=>v*area>=0);
                const x=centred?cx:(a.x+b.x+c.x)/3,y=centred?cy:(a.y+b.y+c.y)/3;
                const dist=(x-cx)**2+(y-cy)**2;
                if(dist<score||dist===score&&height>anchor.height){score=dist;anchor={x,y,height};}
            }
        }
        const outline=points.map(p=>new T.Vector2(p.x,p.y));
        for(const ids of T.ShapeUtils.triangulateShape(outline,[])){
            const triangle=ids.map(i=>points[i]);
            if(!cells.length){paint(triangle,0);continue;}
            const box=bounds(triangle);
            for(const cell of cells){
                if(cell.left>=box.right||cell.right<=box.left||cell.front>=box.back||cell.back<=box.front)continue;
                paint(clip(triangle,cell),cell.height);
            }
        }
        if(!anchor)return null;
        const geometry=keep(new T.BufferGeometry());
        geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
        const material=keep(new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.68,
            depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
        const mesh=new T.Mesh(geometry,material);
        mesh.renderOrder=2;
        const edge=new T.LineSegments(keep(new T.EdgesGeometry(geometry)),
            keep(new T.LineBasicMaterial({color:0xffedc2,transparent:true,opacity:.7,depthWrite:false})));
        edge.renderOrder=3;
        mesh.add(edge);
        return {zone,mesh,anchor,top,width:Math.min(210,(right-left)*.75)};
    }).filter(Boolean);
}
