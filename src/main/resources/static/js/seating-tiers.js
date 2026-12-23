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

// The auditorium template supplies *every* row height, independently of sales
// and chair counts. Keep that surface when a row or the entire bank is empty.
// Partial overrides and chairs outside the platform keep chair-driven tiers.
function indoorPlatform(g,config){
    const {o,points,chairs,tables}=g;
    const admission=config.mode==='TERRACE';
    const count=Object.keys(config.heights||{}).length;
    if(!count||count>30||tables.length||!points||!o.points||points.length%2||
        (points.length===4&&config.angle!==0)||
        (points.length!==4&&points.length<10)||admission&&(chairs.length||config.angle!==0))return false;
    const heights=Array.from({length:count},(_,i)=>config.heights[i+1]);
    if(heights.some((h,i)=>!Number.isInteger(h)||h<0||h>300||i&&h<=heights[i-1]))return false;
    const n=points.length/2,front=points.slice(0,n),back=points.slice(n).reverse();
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
    const balcony={edges,heights:surface,pitch,admission};
    Object.assign(g,{tiers,balcony,tierSetting:'INDOOR',tierPlan:config,levels});
    return true;
}

// Also used by Venue Studio. Only modify the transient chair copies, never
// the source seats, their labels, IDs or the layout's floor coordinates.
function layoutSeatingTiers(g, config, legacyArena=false){
    const {o,chairs,tables}=g;
    if(config?.setting==='INDOOR'&&(config.mode==='TERRACE'||config.mode==='TIERED')&&indoorPlatform(g,config))return;
    if(config?.mode==='TERRACE'){
        const radial=!o.angle&&radialBand(g.points);
        const count=Object.keys(config.heights||{}).length;
        if(chairs.length||tables.length||!count||count>30)return;
        const levels=Array.from({length:count},(_,i)=>({height:config.heights[i+1],blocks:[],seats:0}));
        if(levels.some(({height:h},i)=>!Number.isInteger(h)||h<0||h>300||i&&h<=levels[i-1].height))return;
        if(radial&&config.setting==='OUTDOOR'){
            Object.assign(g,{radial,tierSetting:'OUTDOOR',tierPlan:config,levels});
        }
        return;
    }
    if(!chairs.length||tables.length||config?.mode==='FLAT')return;
    const legacy=config?.mode!=='TIERED';
    if(legacy&&(!legacyArena||!o.points))return;
    const facing=legacy?Math.abs(chairs[0].rotation):config.angle;
    if(legacy&&facing!==0&&facing!==180)return;
    const angle=(o.angle||0)+facing;
    const band=!legacy&&!o.angle&&config.setting==='OUTDOOR'&&radialBand(g.points);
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
    function platform(u,v,width,depth,height){
        const dx=c*u-s*v-o.w/2,dy=s*u+c*v-o.h/2;
        tiers.push({x:o.x+o.w/2+ca*dx-sa*dy,z:o.y+o.h/2+sa*dx+ca*dy,
            width,depth,height,front,angle:front===1?0:angle});
    }
    for(const [i,level] of levels.entries()){
        const height=config.heights?.[i+1]??(config.base+i*config.rise);
        level.height=height;
        for(const {v,members,straight} of level.blocks){
            const size=Math.max(...members.map(p=>p.seat.h));
            const depth=legacy?pitch:Math.max(size,pitch||size*1.4);
            const gaps=members.slice(1).map((m,j)=>m.u-members[j].u).sort((a,b)=>a-b);
            const normalGap=gaps[Math.floor((gaps.length-1)/2)]||size;
            let left;
            for(const [j,{seat,u,v:y}] of members.entries()){
                seat.elevation=height;
                if(band){
                    tiers.push({x:o.x+seat.x+seat.w/2,z:o.y+seat.y+seat.h/2,
                        width:seat.w*1.18,depth,height,angle:seat.rotation,front:-1});
                    continue;
                }
                if(!legacy){
                    seat.layoutRotation=seat.rotation??0;
                    seat.rotation=facing;
                }
                // Curved or hand-adjusted rows follow the chairs. Leave aisles
                // open even when both sides share one row label.
                left??=u-seat.w/2;
                const next=members[j+1];
                if(!straight||!next||next.u-u>Math.max(seat.w*2.6,normalGap*1.75)){
                    const right=u+seat.w/2;
                    platform((left+right)/2,straight?v:y,right-left+(legacy?pitch*.4:seat.w*.24),depth,height);
                    left=undefined;
                }
            }
        }
    }
    Object.assign(g,{tiers,tierSetting:config.setting||'INDOOR',tierPlan:config,levels});
    if(!legacy&&g.tierSetting==='INDOOR'&&o.points&&levels.length>0){
        g.balcony=curvedRows(g);
        if(g.balcony)for(const seat of chairs)seat.rotation=seat.layoutRotation;
    }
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
