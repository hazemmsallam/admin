import {bounds,inside,nearEdge} from './hall-precision.js';

// Keep the physical diameter on the same integer pixel grid as VenueTable.
// All other geometry in the builder is in metres.
export const tableDefaults={diameterCm:125,tableGapCm:10,rowGapCm:10,guests:8};
export const compactTables={diameterCm:90,tableGapCm:0,rowGapCm:0};
export function tableSize(cfg={}){
    const guests=cfg.guests??tableDefaults.guests;
    const widthPx=Math.round((cfg.diameterCm??tableDefaults.diameterCm)*24/100);
    // Two adjacent 44 cm chairs must clear one another at their inner corners.
    const halfAngle=Math.PI/guests;
    const orbit=Math.max(widthPx/48+.34,.21+(.22*Math.cos(halfAngle)+.03)/Math.sin(halfAngle));
    // Include chair backs, their outer corners and the maximum xy rounding on save.
    const radius=Math.hypot(orbit+.245,.22)+.03;
    return {guests,widthPx,orbit,radius,
        pitch:radius*2+(cfg.tableGapCm??tableDefaults.tableGapCm)/100,
        depth:radius*2+(cfg.rowGapCm??tableDefaults.rowGapCm)/100};
}

function frame(polygon){
    const [[x,z],[u,v]]=polygon;
    const angle=Math.atan2(v-z,u-x),c=Math.cos(angle),s=Math.sin(angle);
    return {angle,local:([x,z])=>[x*c+z*s,z*c-x*s],world:(x,z)=>[x*c-z*s,z*c+x*s]};
}

// The control cage samples even straight edges at 65 cm intervals. Keep
// the samples for editing, but test each straight run only once per candidate.
function corners(polygon){
    return polygon.filter(([x,z],i)=>{
        const [a,b]=polygon[(i+polygon.length-1)%polygon.length];
        const [u,v]=polygon[(i+1)%polygon.length];
        return (x-a)*(u-x)+(z-b)*(v-z)<=0||Math.abs((x-a)*(v-z)-(z-b)*(u-x))>1e-9;
    });
}

// V2 stores the actual table geometry, not a grid recipe. Suggest the observed
// clearances on an explicit refill. A single row cannot tell us its row spacing.
export function savedTableSettings(objects,polygon){
    if(!objects.length)return {};
    const first=objects[0];
    if(!objects.every(t=>t.shape==='CIRCLE'&&t.layoutWidth===first.layoutWidth&&t.guestCapacity===first.guestCapacity))return {};
    const cfg={diameterCm:Math.max(90,Math.min(240,Math.round(first.layoutWidth*100/24)))};
    if(!(first.guestCapacity>=4&&first.guestCapacity<=10))return cfg;
    const {local}=frame(polygon);
    const centres=objects.map(t=>local([t.layoutX/24,t.layoutY/24]));
    const {radius}=tableSize({...cfg,guests:first.guestCapacity});
    for(const [axis,key] of ['tableGapCm','rowGapCm'].entries()){
        const coordinates=centres.map(p=>p[axis]).sort((a,b)=>a-b);
        const lines=[];
        for(const n of coordinates){
            if(!lines.length||n-lines.at(-1)>.07)lines.push(n);
        }
        if(lines.length<2)continue;
        // An obstacle can leave a line empty. Do not count the missing line
        // as extra spacing between its neighbours.
        const pitch=Math.min(...lines.slice(1).map((v,i)=>v-lines[i]));
        const cm=Math.round((pitch-2*radius)*100);
        if(cm>=-6&&cm<=300)cfg[key]=Math.max(0,cm);
    }
    return cfg;
}

// Try the centred grid first, then shift it within any leftover room to avoid
// walls and obstacles. Never compress the requested pitch to fit another table.
function starts(span,radius,step){
    if(span+1e-8<2*radius)return [];
    const extra=Math.max(0,span-2*radius);
    const slack=extra-Math.floor((extra+1e-8)/step)*step;
    const offsets=[slack/2,0,slack,slack/4,slack*.75];
    if(extra>=step)offsets.push((slack+step)/2);
    return [...new Set(offsets.map(n=>Math.max(0,n)))];
}
// A smaller manual count should still be centred if the chosen group fits.
function subset(grid,qty,box,fits){
    if(!qty||qty>=grid.length)return grid;
    const cx=box.x+box.w/2,cz=box.z+box.h/2;
    const distance=([u,v])=>(u-cx)**2+(v-cz)**2;
    const chosen=grid.sort((a,b)=>distance(a)-distance(b)).slice(0,qty)
        .sort(([u,v],[a,b])=>v-b||u-a);
    const {x,z,w,h}=bounds(chosen);
    const centred=chosen.map(([u,v])=>[u+cx-x-w/2,v+cz-z-h/2]);
    return centred.every(p=>fits(...p))?centred:chosen;
}
export function tablePlanner(cfg,clear,height){
    const {guests,widthPx,orbit,radius,pitch,depth}=tableSize(cfg);
    return polygon=>{
        const {angle,local,world}=frame(polygon);
        const outline=corners(polygon);
        const box=bounds(polygon.map(local)),{x,z,w,h}=box;
        const xs=starts(w,radius,pitch),zs=starts(h,radius,depth);
        const offsets=Array.from({length:guests},(_,j)=>{
            const a=j*2*Math.PI/guests-angle;
            return [Math.sin(a)*orbit,Math.cos(a)*orbit,a+Math.PI];
        });
        const fits=(u,v)=>{
            const p=world(u,v);
            if(!inside(p,outline)||nearEdge(p,outline,radius-1e-8)||!clear(...p,radius,0,true))return false;
            return offsets.every(([dx,dz])=>clear(p[0]+dx,p[1]+dz,.22));
        };
        const maximum=Math.floor((w-2*radius+1e-8)/pitch+1)*Math.floor((h-2*radius+1e-8)/depth+1);
        let best=[];
        search:for(const dz of zs)for(const dx of xs){
            const grid=[];
            for(let v=z+radius+dz;v<=z+h-radius+1e-8;v+=depth){
                for(let u=x+radius+dx;u<=x+w-radius+1e-8;u+=pitch){
                    if(fits(u,v))grid.push([u,v]);
                }
            }
            if(grid.length>best.length)best=grid;
            if(best.length===maximum)break search;
        }
        const limit=best.length;
        const tablePlaces=[],places=[],rowNumbers=[],gridCols=[];
        for(const [u,v] of subset(best,cfg.qty,box,fits)){
            const [tx,tz]=world(u,v),row=tablePlaces.length;
            tablePlaces.push([tx,height,tz,0]);
            for(const [j,[dx,dz,a]] of offsets.entries()){
                places.push([tx+dx,height,tz+dz,a,1]);
                rowNumbers.push(row);gridCols.push(j);
            }
        }
        return {limit,tablePlaces,places,rowNumbers,gridCols,tabs:tablePlaces.length,count:places.length,
            tableWidth:widthPx,tableRadius:radius};
    };
}
