// Portable layouts go through the same validation and draft lifecycle as Import JSON.
function venueStage(stage,mid,half,h,sketch){
    const arc=(steps,full)=>Array.from({length:steps},(_,n)=>{
        const a=n*Math.PI*(full?2/steps:1/(steps-1));
        return [Math.round(half*Math.cos(a)),Math.round((full?94:106)+60*Math.sin(a))];
    });
    let path;
    if(stage==='custom'){
        if(!sketch || sketch.length<3)throw Error('Draw at least three stage corners.');
        path=sketch.map(([x,y])=>[Math.round((2*x-1)*half),Math.round(18+150*y)]);
        const side=([ax,ay],[bx,by],[cx,cy])=>(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        let area=0;
        const n=path.length;
        for(let i=0;i<n;i++){
            const a=path[i],b=path[(i+1)%n];
            area+=side([0,0],a,b);
            for(let j=i+2;j<n;j++){
                if(i===0 && j===n-1)continue;
                const c=path[j],d=path[(j+1)%n];
                const overlaps=[0,1].every(k=>Math.max(Math.min(a[k],b[k]),Math.min(c[k],d[k]))<=
                    Math.min(Math.max(a[k],b[k]),Math.max(c[k],d[k])));
                if(overlaps && side(a,b,c)*side(a,b,d)<=0 && side(c,d,a)*side(c,d,b)<=0)
                    throw Error('Stage edges cross. Undo a corner.');
            }
        }
        if(Math.abs(area)<2 || new Set(path.map(String)).size!==n)throw Error('Use distinct stage corners with an enclosed area.');
    }else if(stage==='oval') path=arc(48,true);
    else if(stage==='bow') path=[[-half,32],[half,32],...arc(25,false)];
    else path=[[-half,32],[half,32],[half,152],
        ...(stage==='runway'?[[52,152],[52,190+Math.round(h*.58)],[-52,190+Math.round(h*.58)],[-52,152]]:[]),
        [-half,152]];
    return path.map(([x,y])=>({x:x+mid,y}));
}
function zonePrefix(index){
    let code='';
    for(let n=index+1;n>0;n=Math.floor((n-1)/26))code=String.fromCharCode(65+(n-1)%26)+code;
    return code;
}
function insideZone(poly,p){
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const a=poly[i],b=poly[j];
        if((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
    }
    return hit;
}
function edgesMeet(a,b,c,d){
    const side=(u,v,p)=>(v.x-u.x)*(p.y-u.y)-(v.y-u.y)*(p.x-u.x);
    return ['x','y'].every(k=>Math.max(Math.min(a[k],b[k]),Math.min(c[k],d[k]))<=
        Math.min(Math.max(a[k],b[k]),Math.max(c[k],d[k]))) &&
        side(a,b,c)*side(a,b,d)<=0 && side(c,d,a)*side(c,d,b)<=0;
}
function crossZone(a,b){
    return a.some((p,i)=>b.some((q,j)=>edgesMeet(p,a[(i+1)%a.length],q,b[(j+1)%b.length])));
}
function zoneRect(x,y,w,h){
    return [{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
}
function zoneBoundary(z,x,y,w,h){
    const outlines={
        left:[[0,0],[1,.2],[1,1],[0,1]],
        right:[[0,.2],[1,0],[1,1],[0,1]],
        fan:[[.18,0],[.82,0],[1,1],[0,1]],
        custom:z.sketch
    };
    if(!z.outline||z.outline==='box')return zoneRect(x,y,w,h);
    const pts=outlines[z.outline].map(([u,v])=>({x:x+Math.round(w*u),y:y+Math.round(h*v)}));
    const n=pts.length;
    if(n<3||new Set(pts.map(p=>p.x+','+p.y)).size!==n)throw Error(z.name+': draw at least 3 distinct corners.');
    for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
        if(i===0&&j===n-1)continue;
        if(edgesMeet(pts[i],pts[(i+1)%n],pts[j],pts[(j+1)%n]))throw Error(z.name+': outline crosses itself.');
    }
    return pts;
}
function checkVenue(d){
    const areas=[{name:'Stage',points:d.stagePoints}];
    d.sections.forEach((s,i)=>{
        areas.push(s);
        const gate=d.layoutObjects.filter(o=>o.objectType==='GATE')[i];
        if(gate)areas.push({name:s.name+' entrance',points:zoneRect(gate.layoutX-74,gate.layoutY,240,96)});
    });
    for(const [i,a] of areas.entries()){
        if(a.points.some(p=>p.x<0||p.y<0||p.x>d.layoutWidth||p.y>d.layoutHeight))
            throw Error(a.name+' is outside the hall. Move it back or reset positions.');
        for(let j=0;j<i;j++){
            const b=areas[j];
            if(crossZone(a.points,b.points)||insideZone(a.points,b.points[0])||insideZone(b.points,a.points[0]))
                throw Error(a.name+' overlaps '+b.name+'. Move it before applying.');
        }
    }
}
function designVenue(options, generate) {
    const { preset, rows, cols, chairs, aisle } = options;
    const pattern = options.pattern || {concert:'RECTANGLE', wedding:'CIRCLE', dinner:'SQUARE', conference:'straight'}[preset];
    const zones=options.zones ?? [{name:options.zoneA,color:options.toneA},{name:options.zoneB,color:options.toneB}];
    const names=zones.map(z=>z.name.trim());
    if(!names.every(Boolean))throw Error('Every section needs a name.');
    const across=Math.min(options.across??2,zones.length);
    if(!Number.isInteger(across)||across<1||zones.length>500)throw Error('Check the section count.');
    const rowCounts=zones.map(z=>z.rows??rows);
    if(rowCounts.some(n=>!Number.isInteger(n)||n<1||n>12))throw Error('Use 1–12 rows per section.');
    const blocks=zones.map((z,i)=>{
        const shape=z.pattern||pattern;
        const theatre=['straight','arc','wave','chevron','fan'].includes(shape);
        if(!theatre&&!['RECTANGLE','SQUARE','CIRCLE'].includes(shape))throw Error('Choose a seating pattern.');
        const perRow=z.perRow||options.perRow||cols*6;
        const columns=z.cols||cols;
        const bend=['arc','wave','chevron'].includes(shape)?(options.bend??70)/100:0;
        const rise=Math.round(Math.abs(bend)*Math.min(300,perRow*14));
        const width=shape==='RECTANGLE'?204:156,depth=shape==='RECTANGLE'?84:width;
        return {pattern:shape,shape,theatre,perRow,cols:columns,chairs:z.chairs||chairs,bend,rise,width,depth,
            span:theatre?Math.max(216,perRow*36):columns*(width+100),
            height:theatre?rowCounts[i]*48+rise:rowCounts[i]*(depth+100)};
    });
    const heights=blocks.map(b=>b.height);
    const cellWidth=Math.max(...blocks.map(b=>b.span));
    const margin=options.margin||0;
    const bands=[];
    let nextTop=194+margin;
    for(let first=0;first<zones.length;first+=across){
        const chunk=heights.slice(first,first+across);
        bands.push({top:nextTop,count:chunk.length});
        nextTop+=Math.max(...chunk)+166;
    }
    const layoutWidth=cellWidth*across+(across-1)*aisle+120+2*margin;
    const middle = layoutWidth / 2, edge = Math.min(320, middle - 40);
    const stage=options.stage || (preset==='concert'?'runway':'flat');
    const stagePoints=venueStage(stage,middle,edge,Math.min(...heights.slice(0,across)),options.sketch);
    // A central block must start beyond the runway when there is no central aisle.
    const shift=across%2 ? Math.max(0,...stagePoints.map(p=>p.y+32-194)) : 0;
    const layoutHeight=nextTop+shift+margin;
    if(layoutWidth>12000||layoutHeight>12000)throw Error('Layout exceeds 12,000 px. Adjust sections across or reduce the block size.');
    if(blocks.reduce((sum,b,i)=>sum+(b.theatre?0:b.cols*rowCounts[i]),0)+4*zones.length>1000)
        throw Error('Reduce the table count to fit 1,000 layout objects.');
    let baseRow=0;
    const seats = [], layoutObjects = [], sections = [];
    function object(objectType,label,x,y,layoutWidth,layoutDepth,shape='RECTANGLE'){
        layoutObjects.push({objectType,label,layoutWidth,layoutDepth,shape,
            layoutX:x,layoutY:y,rotationDegrees:0,layoutZ:0,objectHeight:objectType==='TABLE'?40:12});
    }
    names.forEach((name,i) => {
        const band=bands[Math.floor(i/across)], column=i%across;
        const {pattern,shape,theatre,perRow,cols,chairs,bend,rise,width,depth,span:w}=blocks[i];
        const z=zones[i];
        const left=Math.round(margin+60+((across-band.count)/2+column)*(cellWidth+aisle)+(cellWidth-w)/2)+(z.dx||0);
        const top=band.top+shift+(z.dy||0),key='zone'+i,rows=rowCounts[i],h=heights[i];
        const points=zoneBoundary(z,left,top,w,h);
        function fits(x,y,bw,bh){
            if(!z.outline||z.outline==='box')return true;
            const rect=zoneRect(x,y,bw,bh);
            return insideZone(points,rect[0])&&!crossZone(points,rect);
        }
        sections.push({name,clientKey:key,points,shapeKind:'POLYGON',bookingMode:'SEATED',
            color:zones[i].color});
        const prefix=zonePrefix(i);
        function seat(s){
            seats.push({label:s.label,rowLabel:s.rowLabel,rowIndex:s.r,seatNumber:s.c,
                layoutX:s.x,layoutY:s.y,layoutWidth:s.w,layoutHeight:s.h,rotationDegrees:0,
                sectionKey:key,sectionName:name});
        }
        if(theatre){
            for(let r=0;r<rows;r++){
                const rowLabel=prefix+(r+1);
                const count=pattern==='fan' ? Math.max(1,perRow-Math.round(perRow*.45*(rows-1-r)/Math.max(1,rows-1))) : perRow;
                let number=0;
                for(let n=0;n<count;n++){
                    const u=Math.abs((column*count+n)*2/Math.max(1,band.count*count-1)-1);
                    const curve=pattern==='arc' ? 1-u*u : pattern==='wave' ? (1+Math.cos(2*Math.PI*u))/2 : 1-u;
                    const offset=Math.round(rise*(bend<0?1-curve:curve));
                    const x=left+Math.round((w-count*36)/2)+6+n*36, y=top+12+r*48+offset;
                    if(!fits(x,y,24,24))continue;
                    const key=rowLabel+':'+n;
                    const hidden=options.mask?.has(key);
                    options.targets?.push({key,x:x+12,y:y+12,hidden});
                    if(hidden)continue;
                    number++;
                    seat({x,y,w:24,h:24,label:rowLabel+'-'+number,rowLabel,r:baseRow+r+1,c:number});
                }
            }
        }else{
            const group=generate({rows,columns:cols,chairs,size:24,width,depth,shape,
                prefix,first:1,start:1,gapX:32,gapY:32,angle:0,x:left+16,y:top+16},
                {key,name},baseRow,new Set());
            // Keep a table and all its chairs together at custom boundaries.
            const included=new Set(group.tables.filter(t=>fits(t.x,t.y,t.w,t.d)).map(t=>t.label));
            for(const s of group.seats)if(!fits(s.x,s.y,s.w,s.h))included.delete(s.rowLabel);
            for(const t of group.tables)if(included.has(t.label))object('TABLE',t.label,t.x,t.y,t.w,t.d,t.shape);
            group.seats.filter(s=>included.has(s.rowLabel)).forEach(seat);
        }
        baseRow+=theatre?rows:rows*cols;
        if(seats.length>5000)throw Error('Reduce the number of rows or chairs to fit 5,000 seats.');
        const cx=left+w/2, y=top+h+32;
        object('GATE','',cx-46,y,92,40);
        object('ENTRANCE',name,cx-100,y+54,200,42);
        for(const x of [cx-120,cx+46]) object('GATE_LINE','',x,y+10,74,20);
    });
    return {schema:'event-ticketing.hall-layout',schemaVersion:1,layoutWidth,layoutHeight,
        seats,layoutObjects,sections,stagePoints};
}

function portableVenue(layout){
    const draft=JSON.parse(JSON.stringify(layout));
    delete draft.sourceHallId;
    for(const item of [...draft.seats,...draft.sections,...draft.layoutObjects]) delete item.id;
    return draft;
}

// Fit the floor to the committed world outlines, never to the camera projection.
function roomBounds(points){
    if(!points.length)return null;
    function axis(key,min){
        let lo=Infinity,hi=-Infinity;
        for(const p of points){lo=Math.min(lo,p[key]);hi=Math.max(hi,p[key]);}
        const span=Math.ceil(hi)-Math.floor(lo);
        if(!Number.isFinite(span)||span>12000)throw Error('Layout exceeds the 12,000 px room limit.');
        const size=Math.min(12000,Math.max(min,span+80));
        return [size,Math.floor((size-span)/2)-Math.floor(lo)];
    }
    const [width,dx]=axis('x',320),[height,dy]=axis('y',240);
    return {width,height,dx,dy};
}
// Compare oriented bounds in the moving object's frame, not in screen space.
function venueGuides(active,others,width,height,snap=false){
    const rad=active.angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
    const center=o=>({x:o.x+o.w/2,y:o.y+o.h/2});
    const origin=center(active);
    const local=p=>[(p.x-origin.x)*c+(p.y-origin.y)*s,(p.y-origin.y)*c-(p.x-origin.x)*s];
    const world=([u,v])=>({x:origin.x+u*c-v*s,y:origin.y+u*s+v*c});
    const corners=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>local({x,y}));
    const peers=others.filter(o=>o!==active).map(o=>{
        const pos=local(center(o));
        const diff=Math.abs(o.angle-active.angle)%180;
        return {pos,angle:Math.min(diff,180-diff),size:[o.w,o.h],name:o.name,
            distance:Math.hypot(...pos),kind:o.kind};
    }).sort((a,b)=>a.distance-b.distance);
    const nearest=peers.find(p=>p.kind===active.kind)||peers[0];
    const lines=[],shift=[0,0];
    for(const axis of [0,1]){
        const half=[active.w,active.h][axis]/2;
        const along=1-axis,extent=[active.w,active.h][along]/2;
        const min=Math.min(-extent,...corners.map(p=>p[along]));
        const max=Math.max(extent,...corners.map(p=>p[along]));
        const candidates=[-1,0,1].map(side=>{
            const at=side*half;
            let best=null;
            for(const p of peers){
                if(p.angle!==0)continue;
                const delta=p.pos[axis]+side*p.size[axis]/2-at;
                if(!best||Math.abs(delta)<Math.abs(best.delta))best={delta,peer:p};
            }
            if(!side && active.kind!=='table'){
                const delta=local({x:width/2,y:height/2})[axis];
                if(!best||Math.abs(delta)<Math.abs(best.delta))best={delta};
            }
            return {side,at,best};
        });
        if(snap){
            const closest=candidates.map(v=>v.best).filter(Boolean).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0];
            if(closest&&Math.abs(closest.delta)<=4)shift[axis]=closest.delta;
        }
        for(const {side,at,best} of candidates){
            const point=t=>world(axis?[t,at]:[at,t]);
            const aligned=!!best&&Math.abs(best.delta)<.001;
            lines.push({a:point(min),b:point(max),middle:side===0,aligned});
        }
    }
    const target=world(shift);
    // Dimension the open space to the first parallel neighbour in each direction.
    // Distances stay in layout units even when the camera is tilted.
    const gaps=[];
    for(const axis of [0,1])for(const sign of [-1,1]){
        const cross=1-axis;
        const half=[active.w/2,active.h/2];
        let best;
        for(const p of peers){
            if(p.angle!==0||p.pos[axis]*sign<=0)continue;
            if(active.kind==='section'&&p.kind!=='section')continue;
            const gap=sign*p.pos[axis]-half[axis]-p.size[axis]/2;
            if(gap<-.001||best&&gap>=best.gap)continue;
            const lo=Math.max(-half[cross],p.pos[cross]-p.size[cross]/2);
            const hi=Math.min(half[cross],p.pos[cross]+p.size[cross]/2);
            if(hi<=lo)continue;
            const line=t=>world(axis?[(lo+hi)/2,t]:[t,(lo+hi)/2]);
            const offset=[-1,0,1].map(side=>({
                ref:side===0?'Center':axis?(side<0?'Left':'Right'):(side<0?'Top':'Bottom'),
                delta:p.pos[cross]+side*(p.size[cross]/2-half[cross])
            })).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0];
            const start=sign*half[axis];
            best={a:line(start),b:line(start+sign*gap),gap:Math.max(0,gap),...offset,name:p.name};
        }
        if(best)gaps.push(best);
    }
    return {lines,gaps,nearest,dx:target.x-origin.x,dy:target.y-origin.y};
}
if(typeof module!=='undefined') module.exports={designVenue,portableVenue,checkVenue,roomBounds,venueGuides};
// Keep the original option captions when new sections are added in Arabic.
const venuePatterns = typeof document !== 'undefined' && document.forms?.namedItem('venueForm')?.elements.pattern.cloneNode(true);
if(typeof window!=='undefined') window.openVenueDesigner=function(current, apply){
    const uiText = text => window.AdminLanguage?.t(text) ?? text;
    const el=id=>document.getElementById(id);
    const dialog=el('venueStudio'), form=el('venueForm'), controls=form.elements;
    const preset=controls.preset, options=el('venueOptions'), note=el('venueNote');
    const canvas=dialog.querySelector('.studioStage canvas'), ctx=canvas.getContext('2d');
    const sketchPad=el('stageSketch').querySelector('canvas'), pen=sketchPad.getContext('2d');
    const sketch=[],mask=new Set();
    let targets=[],stroke=null,drag=null;
    const tool=el('zoneTool');
    function world(e){
        const b=canvas.getBoundingClientRect(),scale=Math.min(b.width/1400,b.height/880);
        const y=((e.clientY-b.top-b.height/2)/scale+440-142)*draft.layoutHeight/692;
        return {x:draft.layoutWidth/2+(e.clientX-b.left-b.width/2)/scale*draft.layoutWidth/1100/(.83+.36*y/draft.layoutHeight),y};
    }
    function drawSketch(){
        pen.clearRect(0,0,540,180);
        pen.beginPath();
        for(const [x,y] of sketch) pen.lineTo(x*540,y*180);
        pen.closePath();
        pen.fillStyle='#846447';pen.fill();pen.strokeStyle='#ffdc9d';pen.lineWidth=3;pen.stroke();
        for(const [x,y] of sketch){pen.fillStyle='white';pen.fillRect(x*540-4,y*180-4,8,8);}
        render();
    }
    sketchPad.onpointerdown=e=>{
        if(sketch.length>=512)return;
        const b=sketchPad.getBoundingClientRect();
        sketch.push([(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height]);drawSketch();
    };
    el('stageBack').onclick=()=>{sketch.pop();drawSketch();};
    el('stageClear').onclick=()=>{sketch.length=0;drawSketch();};
    el('maskReset').onclick=()=>{mask.clear();render();};
    function brush(e){
        if(!targets.length)return;
        const b=canvas.getBoundingClientRect(),scale=Math.min(b.width/canvas.width,b.height/canvas.height);
        const x=(e.clientX-b.left-b.width/2)/scale+canvas.width/2;
        const y=(e.clientY-b.top-b.height/2)/scale+canvas.height/2;
        let nearest=null,dist=Infinity;
        for(const t of targets){
            const d=Math.hypot(t.px-x,t.py-y);
            if(d<dist && d<=t.radius){nearest=t;dist=d;}
        }
        if(!nearest)return;
        if(stroke===null)stroke=!nearest.hidden;
        if(stroke===nearest.hidden)return;
        if(stroke)mask.add(nearest.key);else mask.delete(nearest.key);
        render();
    }
    canvas.onpointerdown=e=>{
        if(options.disabled||!draft)return;
        if(tool.value==='move'){
            const point=world(e);
            const i=draft.sections.findIndex(z=>insideZone(z.points,point));
            if(i<0)return;
            const entry=entries[i];
            drag={point,entry,x:Number(entry.dx.value),y:Number(entry.dy.value)};
            canvas.setPointerCapture(e.pointerId);
        }else if(targets.length){canvas.setPointerCapture(e.pointerId);stroke=null;brush(e);}
    };
    canvas.onpointermove=e=>{
        if(!canvas.hasPointerCapture(e.pointerId))return;
        if(!drag){brush(e);return;}
        if(!draft)return;
        const pos=world(e);
        drag.entry.dx.value=Math.round(drag.x+pos.x-drag.point.x);
        drag.entry.dy.value=Math.round(drag.y+pos.y-drag.point.y);
        render();
    };
    canvas.onlostpointercapture=()=>{stroke=null;drag=null;};
    tool.onchange=render;
    el('resetPositions').onclick=()=>{
        for(const z of entries)z.dx.value=z.dy.value='0';
        render();
    };

    const room=new Image(), storeKey='venueDesigner.templates.v1';
    let library=[], draft;
    try { library=JSON.parse(localStorage.getItem(storeKey)||'[]'); } catch { library=[]; }
    if(!Array.isArray(library)) library=[];
    function menu(){
        el('venueLibrary').replaceChildren(...library.map((entry,i)=>Object.assign(new Option(entry.name,'local'+i), {translate:false})));
    }
    function save(next){
        try { localStorage.setItem(storeKey,JSON.stringify(next)); }
        catch { note.textContent='Browser storage unavailable or full. Use Export JSON instead.';return false; }
        library=next;
        menu();
        return true;
    }
    function custom(){return preset.value.startsWith('local');}
    function index(){return Number(preset.value.slice(5));}
    function source(){return custom()?library[index()].layout:current;}
    const zoneList=el('zoneList'), entries=[];
    const palette=['#b73749','#3374ae','#469557','#945bba','#d58429','#188795'];
    function resizeZones(){
        if(!controls.zoneCount.validity.valid)return;
        const count=Number(controls.zoneCount.value);
        while(zoneList.childElementCount>count)zoneList.lastElementChild.remove();
        for(let i=zoneList.childElementCount;i<count;i++){
            if(!entries[i]){
                const code=zonePrefix(i);
                const item=document.createElement('div');
                item.style.cssText='display:grid;grid-template-columns:1fr 54px 58px;gap:6px;margin-bottom:6px';
                item.innerHTML='<label>Section '+code+'<input maxlength="32" required></label>'+
                    '<label>Colour<input type="color" aria-label="Colour '+code+'"></label>'+
                    '<label>Rows<input type="number" min="1" max="12" aria-label="Rows '+code+'"></label>';
                const [name,color,rows]=item.querySelectorAll('input');
                name.value=['VIP','Premium'][i]||'Class '+code;
                color.value=palette[i%palette.length];
                const details=document.createElement('details');
                details.style.gridColumn='1/-1';
                details.innerHTML='<summary style="cursor:pointer;font-size:13px">Layout & position</summary>'+
                    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">'+
                    '<label style="grid-column:1/-1">Seating '+code+'<select><option value="">Use default</option>'+venuePatterns.innerHTML+'</select></label>'+
                    '<label style="grid-column:1/-1">Boundary '+code+'<select><option value="box">Rectangle</option><option value="left">Left wing</option><option value="right">Right wing</option><option value="fan">Fan</option><option value="custom">Draw outline</option></select></label>'+
                    '<div hidden style="grid-column:1/-1"><small>Tap corners in order. Only whole tables and chairs inside the outline are kept.</small><canvas width="500" height="260" style="width:100%;display:block;background:#272e3e;touch-action:none;cursor:crosshair"></canvas><button type="button" class="btn secondary small">Undo corner</button><button type="button" class="btn secondary small">Clear</button></div>'+
                    '<label>Seats / row<input type="number" min="1" max="60"></label><label>Columns<input type="number" min="1" max="10"></label>'+
                    '<label>Chairs / table<input type="number" min="2" max="12"></label>'+
                    '<label>Offset X<input type="number" value="0" data-offset></label><label>Offset Y<input type="number" value="0" data-offset></label></div>';
                item.append(details);
                const [pattern,outline]=details.querySelectorAll('select');
                const [perRow,cols,chairs,dx,dy]=details.querySelectorAll('input');
                const pad=details.querySelector('canvas'),sketch=[];
                const draw=()=>{
                    const p=pad.getContext('2d');
                    p.clearRect(0,0,500,260);p.beginPath();
                    for(const [u,v] of sketch)p.lineTo(u*500,v*260);
                    p.closePath();p.fillStyle=color.value;p.fill();p.strokeStyle='white';p.stroke();
                    for(const [u,v] of sketch)p.fillRect(u*500-4,v*260-4,8,8);
                    render();
                };
                pad.onpointerdown=e=>{
                    if(sketch.length>=128)return;
                    const b=pad.getBoundingClientRect();
                    sketch.push([(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height]);draw();
                };
                const [undo,clear]=details.querySelectorAll('button');
                undo.onclick=()=>{sketch.pop();draw();};
                clear.onclick=()=>{sketch.length=0;draw();};
                entries.push({item,name,color,rows,pattern,outline,perRow,cols,chairs,dx,dy,sketch,pad,details});
            }
            zoneList.append(entries[i].item);
        }
        for(const entry of entries)entry.rows.placeholder=controls.rows.value;
    }
    function changePreset(){
        const starter=preset.value!=='current'&&!custom();
        options.disabled=options.hidden=!starter;
        if(starter){
            controls.pattern.value={concert:'RECTANGLE',wedding:'CIRCLE',dinner:'SQUARE',conference:'straight'}[preset.value];
            controls.stage.value=preset.value==='concert'?'runway':'flat';
        }
        mask.clear();
        el('venueRemove').hidden=!custom();
        const [tone,trim]=(source().venueStyle||'GOLD-GOLD').split('-');
        controls.room.value=tone;
        controls.trim.value=trim;
        render();
    }
    function render(){
        draft=null;
        targets=[];
        const pattern=controls.pattern.value;
        const active=entries.slice(0,zoneList.childElementCount);
        const patterns=active.map(z=>z.pattern.value||pattern);
        const isRows=p=>['straight','arc','chevron','wave','fan'].includes(p);
        const seatsOnly=!options.disabled && patterns.some(isRows);
        active.forEach((z,i)=>{
            const rowMode=isRows(patterns[i]);
            z.pad.parentElement.hidden=z.outline.value!=='custom';
            z.perRow.parentElement.hidden=z.perRow.disabled=!rowMode;
            z.cols.parentElement.hidden=z.cols.disabled=z.chairs.parentElement.hidden=z.chairs.disabled=rowMode;
            z.perRow.placeholder=controls.perRow.value;
            z.cols.placeholder=controls.cols.value;
            z.chairs.placeholder=controls.chairs.value;
            z.details.querySelector('summary').textContent=z.pattern.value?venuePatterns.options[z.pattern.selectedIndex-1].text+' · Position':'Layout & position';
        });
        el('tableColumns').hidden=el('venueChairCount').hidden=patterns.every(isRows);
        el('rowSeats').hidden=!seatsOnly;
        el('bendControl').hidden=!patterns.some(p=>['arc','chevron','wave'].includes(p));
        el('stageSketch').hidden=controls.stage.value!=='custom';
        el('maskTools').hidden=!seatsOnly||tool.value==='move';
        el('moveBar').hidden=options.disabled;
        canvas.classList.toggle('maskable',!options.disabled);
        canvas.style.cursor=options.disabled?'default':tool.value==='move'?'move':'crosshair';
        const applyButton=el('venueApply');
        applyButton.disabled=el('venueStore').disabled=true;
        ctx.clearRect(0,0,canvas.width,canvas.height);
        el('venueCounts').textContent='';
        try {
            if(!form.checkValidity())throw Error('Check the highlighted fields and allowed ranges.');
            const params=Object.fromEntries(new FormData(form));
            params.across=Number(params.across);
            params.margin=Number(params.margin);
            params.zones=active.map(z=>({
                name:z.name.value,color:z.color.value,rows:Number(z.rows.value)||undefined,
                pattern:z.pattern.value,outline:z.outline.value,sketch:z.sketch,
                cols:Number(z.cols.value),perRow:Number(z.perRow.value),chairs:Number(z.chairs.value),
                dx:Number(z.dx.value),dy:Number(z.dy.value)
            }));
            for(const key of ['rows','cols','aisle','chairs','perRow','bend']) params[key]=Number(params[key]);
            draft=options.disabled?{...source()}:designVenue({...params,sketch,mask,targets},planTables);
            draft.venueStyle=params.room+'-'+params.trim;
            if(!options.disabled && draft.sections.some(z=>!draft.seats.some(s=>s.sectionKey===z.clientKey))){
                paint(draft);
                throw Error('Each section must fit a chair or a complete table group. Adjust its boundary or restore seats.');
            }
            if(!draft.seats.length) throw Error('Choose a starter layout or add seats in the editor.');
            const tables=draft.layoutObjects.filter(t=>t.objectType==='TABLE');
            el('venueCounts').textContent=draft.sections.length+' sections   ·   '+tables.length+' tables   ·   '+draft.seats.length+' seats';
            paint(draft);
            if(!options.disabled)checkVenue(draft);
            note.textContent='Perspective preview · The mobile app uses its own camera. Set the event display to 3D to show the room.';
            applyButton.textContent=preset.value==='current'?'Apply finishes':'Use this layout';
            applyButton.disabled=el('venueStore').disabled=false;
        }catch(error){note.textContent=error.message;}
    }
    const front=new Image(), rear=new Image(), textures=new Map();
    function chairSprite(image,color){
        const key=image.src+color+controls.trim.value;
        if(textures.has(key))return textures.get(key);
        const sprite=document.createElement('canvas');
        sprite.width=96;sprite.height=144;
        const brush=sprite.getContext('2d');
        if(controls.trim.value==='SILVER')brush.filter='grayscale(1)';
        brush.drawImage(image,0,0,96,144);
        brush.globalCompositeOperation='source-atop';
        brush.fillStyle=color;brush.globalAlpha=.62;
        brush.fillRect(0,0,96,144);
        if(textures.size>=64)textures.clear();
        textures.set(key,sprite);
        return sprite;
    }
    function paint(d){
        const W=d.layoutWidth,H=d.layoutHeight, sx=1100/W, sy=692/H;
        if(room.naturalWidth){
            ctx.save();
            ctx.filter=controls.room.value==='NIGHT'?'hue-rotate(185deg) brightness(.72)':controls.room.value==='ROSE'?'hue-rotate(-38deg)':'none';
            ctx.drawImage(room,0,0,1400,920);
            ctx.restore();
        }
        function screen(x,y){return [700+(x-W/2)*sx*(.83+.36*y/H),142+y*sy];}
        function polygon(points,color){
            ctx.beginPath();
            points.forEach(({x,y})=>ctx.lineTo(...screen(x,y)));
            ctx.closePath();ctx.fillStyle=color;ctx.fill();
        }
        const colors=new Map();
        for(const s of d.sections){
            colors.set(s.clientKey,s.color);
            if(!options.disabled&&tool.value==='move'){
                polygon(s.points,s.color+'30');
                ctx.strokeStyle=s.color;ctx.lineWidth=3;ctx.stroke();
            }
            if(s.bookingMode==='GENERAL_ADMISSION')polygon(s.points,s.color||'#755546');
        }
        if(d.stagePoints?.length)polygon(d.stagePoints,'#46394b');
        else polygon([{x:W*.28,y:0},{x:W*.72,y:0},{x:W*.72,y:H*.09},{x:W*.28,y:H*.09}],'#46394b');
        for(const t of targets){
            [t.px,t.py]=screen(t.x,t.y);
            t.radius=Math.min(18*sx,24*sy);
            if(t.hidden){
                ctx.beginPath();ctx.arc(t.px,t.py,t.radius*.48,0,2*Math.PI);
                ctx.strokeStyle='#ffffff90';ctx.lineWidth=1.5;ctx.stroke();
            }
        }
        const centers=new Map(d.layoutObjects.filter(t=>t.objectType==='TABLE')
            .map(t=>[t.label,t.layoutY+t.layoutDepth/2]));
        const objects=[...d.layoutObjects,...d.seats].sort((a,b)=>a.layoutY-b.layoutY);
        for(const o of objects){
            const seat=o.seatNumber!=null, depth=seat?o.layoutHeight:o.layoutDepth;
            const y=o.layoutY+depth/2;
            const w=o.layoutWidth*sx*(.83+.36*y/H), h=depth*sy;
            ctx.save();
            ctx.translate(...screen(o.layoutX+o.layoutWidth/2,y));
            ctx.rotate(o.rotationDegrees*Math.PI/180);
            ctx.fillStyle=seat?(colors.get(o.sectionKey)||'#936994'):o.objectType==='TABLE'?'#ebd4b4':'#573e2b';
            if(seat && front.naturalWidth && rear.naturalWidth){
                const facing=(centers.get(o.rowLabel)??Infinity)>y;
                const image=chairSprite(facing?front:rear,ctx.fillStyle);
                const span=w*(facing?1.33:1.06);
                ctx.drawImage(image,-span/2,-w*(facing?1.05:.72),span,w*1.76);
                ctx.restore();
                continue;
            }
            ctx.beginPath();
            if(seat||o.shape==='CIRCLE')ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
            else ctx.rect(-w/2,-h/2,w,h);
            ctx.fill();
            ctx.lineWidth=Math.min(2,w*.12);
            ctx.strokeStyle=seat&&controls.trim.value==='SILVER'?'#edf1ff':'#dbae64';
            ctx.stroke();
            if(!seat && (o.label||o.objectType==='GATE')){
                ctx.textAlign='center';ctx.textBaseline='middle';
                ctx.font='bold '+Math.min(21,Math.max(10,h*.54))+'px sans-serif';
                ctx.fillStyle=o.objectType==='TABLE'?'#372013':'#fff';
                ctx.fillText(o.label||'↑',0,0,w*.95);
            }
            ctx.restore();
        }
    }
    pen.clearRect(0,0,540,180);
    zoneList.replaceChildren();form.reset();resizeZones();menu();
    front.onload=rear.onload=room.onload=()=>{if(dialog.open)render();};
    front.src=new URL('chair.png',new URL(dialog.dataset.room,location.href)).href;
    rear.src=new URL('back.png',front.src).href;
    room.src=dialog.dataset.room;
    form.oninput=e=>{if(e.target===preset)changePreset();else {
        if(['zoneCount','rows'].includes(e.target.name))resizeZones();
        if(['pattern','perRow','rows'].includes(e.target.name)||zoneList.contains(e.target)&&e.target.type==='number'&&!e.target.hasAttribute('data-offset'))mask.clear();
        render();
    }};
    el('venueClose').onclick=()=>dialog.close();
    el('venueStore').onclick=()=>{
        if(!draft)return;
        const name=prompt(uiText('Template name'))?.trim();
        if(!name)return;
        if(library.some(t=>t.name===name)){note.textContent='This name is in use. Choose another name.';return;}
        const original=preset.value;
        if(save([...library,{name,layout:portableVenue(draft)}])){
            preset.value=original;
            note.textContent='Template saved in this browser.';
        }
    };
    el('venueRemove').onclick=()=>{
        const i=index();
        if(confirm(uiText('Delete this browser template?'))&&save(library.filter((_,n)=>n!==i))){
            preset.value='current';changePreset();
        }
    };
    form.onsubmit=e=>{
        e.preventDefault();
        if(el('venueApply').disabled)return;
        try { if(apply(draft,preset.value==='current'))dialog.close(); }
        catch(error){note.textContent=error.message;}
    };
    dialog.showModal();changePreset();
};
