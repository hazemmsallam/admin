// Parametric indoor theatre. Emit ordinary V1 polygons, numbered chairs and tiers.
// Neither the renderer nor booking needs a special case for the venue or event.
const AuditoriumBuilder = (() => {
    'use strict';
    const rad = Math.PI / 180;
    const point = (x,y) => ({x: Math.round(x), y: Math.round(y)});
    const range = (n,fn) => Array.from({length:n}, (_,i)=>fn(i));
    const sum = a => a.reduce((n,v)=>n+v,0);
    const defaultFloor = [85,153,233,153,85];
    const defaultRear = [180,102,180];
    const defaultWing = [50,64,100,80];

    function defaults() {
        return {seats:1767, floorBlocks:5, aisle:32, wingCount:2, wingBend:50,
            wingShare:33, rearShare:26, boxSeats:8, terraceCapacity:180, terraceSteps:12};
    }

    function validate(c) {
        const rules = [
            ['seats',60,5000,'Numbered seats'], ['aisle',20,60,'Aisle width'],
            ['wingCount',0,3,'Wing arrangement'], ['wingBend',0,65,'Wing bend'],
            ['wingShare',10,45,'Wing share'], ['rearShare',0,45,'Rear share'],
            ['boxSeats',0,16,'Box seats'], ['terraceCapacity',0,10000,'Standing capacity'],
            ['terraceSteps',1,24,'Standing steps']
        ];
        for (const [key,min,max,title] of rules) {
            if (!Number.isInteger(c[key]) || c[key]<min || c[key]>max)
                throw Error(title+' must be a whole number from '+min+' to '+max+'.');
        }
        if (![3,5].includes(c.floorBlocks)) throw Error('Choose 3 or 5 floor blocks.');
        if (c.rearShare && c.rearShare<10) throw Error('Choose 10–45% for rear seats, or 0 to remove them.');
    }

    // Largest remainders keep the exact requested total, including odd numbers.
    function distribute(total,weights) {
        const scale = total/sum(weights);
        const counts = weights.map(w=>Math.max(1,Math.floor(w*scale)));
        const order = range(weights.length,i=>i).sort((a,b)=>
            (weights[b]*scale-counts[b])-(weights[a]*scale-counts[a]));
        let diff=total-sum(counts);
        if (diff<0) {
            for (const i of order.reverse()) {
                const remove=Math.min(-diff,counts[i]-1);
                counts[i]-=remove;
                diff+=remove;
            }
            if (diff) throw Error('Increase the seat count or reduce the number of blocks.');
        } else for (let i=0;i<diff;i++) counts[order[i]]++;
        return counts;
    }
    function byRow(total,rows,weight=()=>1) {
        return distribute(total,range(rows,weight));
    }
    function letter(i) {
        return (i>=26?letter(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26);
    }

    // Both boundaries use corresponding samples. The 3D viewer interpolates
    // between them to build one continuous tread at each physical row.
    function strip(xy,depth=1) {
        return [...range(9,i=>point(...xy(i/8,0))),...range(9,i=>point(...xy(1-i/8,depth)))];
    }
    function build(c, previous) {
        if(c.banks)return buildPalace(c.banks,previous);
        validate(c);
        const sides = [[],[1],[1,-1],[-1]][c.wingCount];
        const balance = c.seats-c.boxSeats;
        // The reference shares are rounded in the UI. Keep the actual row
        // counts and labels when reproducing the original Culture Palace.
        const reference = sum(defaultFloor)+sum(defaultRear)+2*sum(defaultWing);
        const share = (percent,places) => balance===reference && percent===Math.round(100*places/reference)
            ? places : Math.round(balance*percent/100);
        const wingSeats = sides.length ? share(c.wingShare,2*sum(defaultWing)) : 0;
        const rearSeats = Math.min(share(c.rearShare,sum(defaultRear)),balance-wingSeats-c.floorBlocks);
        const floorSeats = balance-wingSeats-rearSeats;
        const sections=[],seats=[];
        function section(code,name,color,points,angle,base,rise) {
            const s={clientKey:code,name,color,points,shapeKind:'POLYGON',bookingMode:'SEATED',
                serviceFeePerTicket:0,capacity:null,tiering:{mode:'TIERED',setting:'INDOOR',angle,base,rise}};
            sections.push(s);
            return s;
        }
        function row(s,i,n,at,w=12) {
            const rowLabel=s.clientKey+'-'+letter(i);
            for(let j=0;j<n;j++){
                const [x,y,angle]=at((j+.5)/n,j);
                seats.push({sectionKey:s.clientKey,sectionName:s.name,layoutX:Math.round(x)-w/2,layoutY:Math.round(y)-w/2,
                    layoutWidth:w,layoutHeight:w,rotationDegrees:Math.round(angle)||0,
                    rowIndex:i+1,rowLabel,seatNumber:j+1,label:rowLabel+'-'+String(j+1).padStart(2,'0')});
            }
        }

        // Work around x = 0 until the actual extents of both wings are known.
        const half=(c.floorBlocks-1)/2;
        const weights=defaultFloor.slice(2-half,3+half);
        const bays=distribute(floorSeats,weights);
        const rows=Math.min(...bays,Math.round(17*Math.sqrt(floorSeats/sum(weights))));
        const counts=bays.map((n,k)=>byRow(n,rows,i=>{
            const band=Math.floor((i+.5)*17/rows);
            return k!==half?1:band<3?12:band<8?13:band<11?14:15;
        }));
        const widthAt=(distance,t)=>{
            if(distance>half) return 0;
            const largest=Math.max(...counts[half-distance],...counts[half+distance]);
            const nominal=[186,132,80][distance], flare=[44,11,13][distance];
            const width=distance ? Math.max(46,14*largest+6,nominal*Math.min(1,rows/17)) :
                Math.max(70,...counts[half].map((n,i)=>13.65*n+8-flare*i/rows),nominal*Math.min(1,rows/17));
            return Math.ceil(width)+flare*t;
        };
        function edges(bay,t) {
            const a=widthAt(0,t)/2,b=widthAt(1,t),gap=c.aisle+6*t;
            const l=a+gap;
            const [x,y]=[[ -a,a ],[l,l+b],[l+b+gap,l+b+gap+widthAt(2,t)]][Math.abs(bay)];
            return bay<0?[-y,-x]:[x,y];
        }
        const front=edges(half,0)[1],back=edges(half,1)[1];
        const aisleRows=rows>=6?1:0, slots=rows+aisleRows;
        const depth=Math.max(160,Math.round(slots*340/18));
        const curvature=Math.min(.00039,54/front**2);
        const floorY=299;
        for (let bay=-half;bay<=half;bay++) {
            const [a,b]=edges(bay,0),[d,e]=edges(bay,1);
            function xy(f,t) {
                const x=a+(b-a)*f,dx=d+(e-d)*f-x;
                return [x+dx*t,floorY-curvature*x*x+t*Math.sqrt(depth*depth-dx*dx),Math.atan(-2*curvature*x)/rad];
            }
            const s=section('P'+(bay+3),'Parterre '+(bay+3),['#9e335d','#8d2a51','#7d2347'][Math.abs(bay)],
                strip(xy),-bay*7,1,1);
            counts[bay+half].forEach((n,i)=>{
                const slot=i+(i>=rows-3?aisleRows:0);
                const [l,r]=edges(bay,(i+.5)/rows);
                row(s,i,n,f=>xy((4+f*(r-l-8))/(r-l),(slot+.5)/slots));
            });
        }
        const stageHalf=Math.round(Math.max(175,Math.min(600,front*298/369)));
        const stagePoints=[point(-stageHalf,45),point(stageHalf,45),point(stageHalf,210),point(stageHalf-48,210),
            ...range(17,i=>point((stageHalf-88)*(1-i/8),251-19*(1-i/8)**2)),point(48-stageHalf,210),point(-stageHalf,210)];

        // Three raised rear banks with a shorter centre below the private box.
        const rear = rearSeats ? distribute(rearSeats,defaultRear).map((total,i)=>{
            const n=Math.min(total,Math.max(1,Math.round((i===1?6:10)*Math.sqrt(total/defaultRear[i]))));
            return byRow(total,n);
        }) : [];
        const outer=rearSeats?Math.max(60,14*Math.max(...rear[0],...rear[2])+8):0;
        const centre=Math.max(60,18*c.boxSeats+20,rearSeats?14*Math.max(...rear[1])+2:0);
        const mid=(outer+centre)/2+c.aisle+4;
        const rearEdge=rearSeats ? mid+outer/2 : c.boxSeats?centre/2:0;
        const rearY=floorY+depth+91;
        const slope=Math.min(.00036,63/Math.max(1,rearEdge**2));
        const rearBase=Math.max(22,rows+5);
        const rise=Math.min(9,Math.floor(145/Math.max(1,...rear.map(b=>b.length))));
        rear.forEach((bank,i)=>{
            const bay=i-1;
            const xy=(f,t)=>{
                const x=bay*mid+(bay?outer:centre)*(f-.5);
                return [x,rearY+22*t-slope*x*x,Math.atan(-2*slope*x)/rad];
            };
            const s=section(['RL','RC','RR'][i],['Rear Left','Rear Centre','Rear Right'][i],'#88224b',
                strip(xy,bank.length),-bay*11,rearBase,rise);
            bank.forEach((n,j)=>row(s,j,n,f=>xy(.009+.982*f,j+.5)));
        });
        const boxY=rearY+(rear[1]?.length||0)*22+24;
        const boxHeight=rearBase+((rear[1]?.length||0)+1)*rise+4;
        if(c.boxSeats){
            const s=section('BOX','Centre Box','#671d38',strip((f,t)=>[centre*(f-.5),boxY+t*46]),0,boxHeight,rise);
            row(s,0,c.boxSeats,(f,i)=>[c.boxSeats===8?[-96,-73,-34,-11,11,34,73,96][i]*
                Math.min(1,centre/240):centre*.9*(f-.5),boxY+23,0],14);
        }

        // Split each wing along a landing. Straight approaches flow into a
        // tangent arc; moving the end never rotates the entire wing.
        const bend=c.wingBend*rad,tail=14;
        const inward=65*(1-Math.cos(bend))+tail*Math.sin(bend);
        const axis=Math.ceil(Math.max(stageHalf+50,front+64,back+Math.max(37,inward+3),rearEdge+Math.max(48,inward+14)));
        const sideTotals=sides.length?distribute(wingSeats,sides.map(()=>1)):[];
        let lastWingY=0;
        sides.forEach((sign,index)=>{
            const total=sideTotals[index],code=sign===1?'L':'R';
            const parts=distribute(total,total>=4?defaultWing:defaultWing.slice(0,2));
            const ranks=[];
            let offset=0;
            for (let i=0;i<parts.length;i+=2) {
                const levels=Math.min(parts[i],parts[i+1],Math.max(1,Math.round((i?5:4)*Math.sqrt(
                    (parts[i]+parts[i+1])/(defaultWing[i]+defaultWing[i+1])))));
                const curved=byRow(parts[i],levels,j=>(i?18:11)+j);
                ranks.push({offset,levels,curved,straight:byRow(parts[i+1],levels)});
                offset+=levels*25+c.aisle+13;
            }
            const step=Math.min(12,Math.floor(180/sum(ranks.map(r=>r.levels))));
            const length=Math.max(120,Math.round(depth*.747),...ranks.flatMap(r=>r.straight.map(n=>n*15.75)));
            const lead=Math.ceil(Math.max(64,depth*.279,...ranks.flatMap(r=>r.curved.map((n,i)=>
                n*14.25-(65+r.offset+25*(i+.5))*bend-tail))));
            const start=258+length+c.aisle+10;
            const samples=Math.max(1,Math.ceil(13.5*bend));
            for (const [tier,r] of ranks.entries()) for (const frontBank of [false,true]) {
                const approach= Math.min(44,length*.175);
                const run=R=>frontBank?length:lead+(65+R)*bend+tail;
                function along(R,d) {
                    const x=-axis-R,radius=65+R;
                    if(frontBank)return [x+approach*d/length,start-c.aisle-10-d,90];
                    if(d<=lead)return [x,start+d,90];
                    const a=Math.min(bend,(d-lead)/radius),extra=Math.max(0,d-lead-radius*bend);
                    return [x+radius*(1-Math.cos(a))+extra*Math.sin(a),start+lead+radius*Math.sin(a)+extra*Math.cos(a),90-a/rad];
                }
                function boundary(R,reverse) {
                    const distances=frontBank||!bend?range(17,i=>run(R)*i/16):
                        [0,lead/2,...range(samples+1,i=>lead+(65+R)*bend*i/samples),run(R)-tail/2,run(R)];
                    const path=distances.map(d=>{
                        const [x,y]=along(R,d);
                        lastWingY=Math.max(lastWingY,y);
                        return point(sign*Math.round(x),y);
                    });
                    return frontBank===reverse?path.reverse():path;
                }
                const base=tier?Math.max(120,58+(ranks[0].levels+1)*step):58;
                const s=section(code+(tier+1)+(frontBank?'F':'B'),'Balcony '+code+(tier+1)+(frontBank?' Front':' Rear'),
                    tier?'#83224e':'#a32d5d',[...boundary(r.offset,false),...boundary(r.offset+r.levels*25,true)],
                    sign*(frontBank?90:78),base,step);
                (frontBank?r.straight:r.curved).forEach((n,i)=>{
                    const R=r.offset+25*(i+.5);
                    row(s,i,n,f=>{
                        const [x,y,angle]=along(R,run(R)*((sign===1)===frontBank?1-f:f));
                        return [sign*Math.round(x),y,sign*angle];
                    });
                });
            }
        });
        const rearLevels=Math.max(0,...rear.map(a=>a.length));
        const endY=Math.max(floorY+depth,rearSeats?rearY+22*rearLevels:0,c.boxSeats?boxY+46:0);
        if (c.terraceCapacity) {
            const top=Math.max(c.boxSeats?boxHeight:0,rearBase+rise*Math.max(0,rearLevels-1));
            const base=Math.min(200,Math.max(116,top+13)),step=Math.min(8,Math.floor((300-base)/c.terraceSteps));
            const w=Math.max(130,rearEdge,Math.floor(.9*back)),y=endY+c.aisle-12;
            const bottom=y+c.terraceSteps*19;
            const ga=section('GA','Upper Terrace','#347f79',[point(-w,y),point(w,y),point(w,bottom),point(-w,bottom)],0,base,step);
            ga.bookingMode='GENERAL_ADMISSION';
            ga.capacity=c.terraceCapacity;
            ga.tiering.mode='TERRACE';
            ga.tiering.heights=Object.fromEntries(range(c.terraceSteps,i=>[i+1,base+i*step]));
        }

        const points=stagePoints.concat(...sections.map(s=>s.points));
        const centreX=Math.max(...points.map(p=>Math.abs(p.x)))+42;
        const height=Math.ceil(Math.max(lastWingY,...points.map(p=>p.y)))+92;
        for (const p of points) p.x+=centreX;
        for (const seat of seats) seat.layoutX+=centreX;
        return {schema:'event-ticketing.hall-layout',schemaVersion:1,layoutWidth:centreX*2,layoutHeight:height,
            venueStyle:'AUDITORIUM-GOLD',stagePoints,sections,seats,layoutObjects:[]};
    }
    // Each bank has a permanent outline and row centres. Keep the older
    // proportional generator for custom buildings, independent of this preset.
    function palaceBanks(template=build(defaults())) {
        return template.sections.map(section=>{
            const {clientKey:key,tiering:t}=section;
            const chairs=template.seats.filter(s=>s.sectionKey===key);
            const rows=[];
            if(section.bookingMode==='GENERAL_ADMISSION'){
                const [a,b,,d]=section.points;
                const width=b.x-a.x,depth=d.y-a.y,n=Object.keys(t.heights).length;
                // Leave the central aisle clear even if a row has an odd count.
                const run=width*.48-5;
                for(let i=0;i<n;i++){
                    const weight=2*Math.floor(run/16);
                    rows.push({weight,max:2*Math.floor(run/8),place(count,j){
                        const left=Math.floor(count/2)+(i%2===0?count%2:0);
                        const step=Math.min(19,run/Math.ceil(count/2));
                        const x=a.x+width*(j<left?.48:.52)+step*(j-left+.5);
                        return [x,a.y+depth*(i+.5)/n,0,Math.min(12,2*Math.floor(step*.4))];
                    }});
                }
            }else{
                for(const seat of chairs){
                    (rows[seat.rowIndex-1]??=[]).push(seat);
                }
                for(const [i,seats] of rows.entries())rows[i]=guide(seats);
            }
            const mode=section.bookingMode,count=section.capacity??chairs.length;
            return {key,name:section.name,color:section.color,rows,mode,count,
                max:Math.min(5000,sum(rows.map(r=>r.max)))};
        });
    }

    // Arc length, rather than the chord between row ends, keeps extra chairs
    // on the curved portion of each wing. Original counts round-trip exactly.
    function guide(seats) {
        const line=seats.map(s=>[s.layoutX+s.layoutWidth/2,s.layoutY+s.layoutHeight/2,s.rotationDegrees]);
        const distances=[0];
        for(let i=1;i<line.length;i++)distances.push(distances[i-1]+
            Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
        const length=distances.at(-1),weight=seats.length;
        const max=Math.max(weight,1+Math.floor(length/8));
        function place(count,j) {
            if(count===weight)return [...line[j],seats[j].layoutWidth];
            const d=count===1?length/2:length*j/(count-1);
            let k=1;
            while(k<weight-1&&distances[k]<d)k++;
            const fraction=(d-distances[k-1])/(distances[k]-distances[k-1]);
            const size=count<=weight?seats[0].layoutWidth:Math.min(seats[0].layoutWidth,2*Math.floor(.4*length/(count-1)));
            return [...line[k-1].map((v,i)=>v+(line[k][i]-v)*fraction),size];
        }
        return {weight,max,place};
    }

    function bankRows(rows,total) {
        if(total<=rows.length)return rows.map((_,i)=>Number(i<total));
        const counts=rows.map(r=>r.weight),initial=sum(counts),direction=Math.sign(total-initial);
        // Alter one row at a time, giving longer rows proportionally more
        // changes. Keep every row occupied until there are fewer chairs than rows.
        for(let left=Math.abs(total-initial);left>0;left--){
            let best=-1,ratio=Infinity;
            for(const [i,row] of rows.entries()){
                if(direction>0?counts[i]>=row.max:counts[i]===1)continue;
                const cost=(Math.abs(counts[i]-row.weight)+.5)/row.weight;
                if(cost<ratio){ratio=cost;best=i;}
            }
            if(best<0)throw Error('Not enough row space in this section.');
            counts[best]+=direction;
        }
        return counts;
    }

    // Carry forward the actual V2 chairs, including manual additions and moves.
    // Check the complete footprint as well as the sales mode and quantity.
    // A reset to a different outline must not inherit old coordinates.
    function unchangedBank(previous,section,count) {
        const g=previous?.fixed&&previous.roles.get(section.clientKey);
        if(!g||g.o.angle||g.tables?.length||!count||g.chairs.length!==count||
            g.o.source?.bookingMode!=='SEATED'||section.bookingMode!=='SEATED'||
            g.points.length!==section.points.length||!g.points.every((p,i)=>
                p.x===section.points[i].x&&p.y===section.points[i].y))return null;
        const rows=new Map(g.chairs.filter(s=>s.source?.rowIndex).map(s=>[s.rowLabel,s.source.rowIndex]));
        let last=Math.max(0,...rows.values());
        return g.chairs.map(s=>{
            if(!rows.has(s.rowLabel))rows.set(s.rowLabel,++last);
            return {sectionKey:section.clientKey,sectionName:section.name,
                layoutX:Math.round(g.o.x+s.x),layoutY:Math.round(g.o.y+s.y),layoutWidth:s.w,layoutHeight:s.h,
                rotationDegrees:s.layoutRotation??s.rotation??0,rowIndex:s.source?.rowIndex??rows.get(s.rowLabel),
                rowLabel:s.rowLabel,seatNumber:s.number??s.c,label:s.customLabel||s.label};
        });
    }

    // Both editors use the same row guides, including the rear cross aisle.
    function placeBank(bank,count,dx,dy) {
        const {key,rows,name}=bank;
        const counts=bankRows(rows,count),seats=[];
        rows.forEach((row,i)=>{
            const rowLabel=key+'-'+letter(i);
            for(let j=0;j<counts[i];j++){
                const [x,y,angle,w]=row.place(counts[i],j);
                seats.push({sectionKey:key,sectionName:name,
                    layoutX:Math.round(x)+dx-w/2,layoutY:Math.round(y)+dy-w/2,
                    layoutWidth:w,layoutHeight:w,rotationDegrees:Math.round(angle)||0,
                    rowIndex:i+1,rowLabel,seatNumber:j+1,label:rowLabel+'-'+String(j+1).padStart(2,'0')});
            }
        });
        return seats;
    }

    function buildPalace(config,previous) {
        const draft=build(defaults()),banks=palaceBanks(draft);
        draft.seats=[];
        for(const [index,{key,rows,max}] of banks.entries()){
            const section=draft.sections[index],t=section.tiering;
            const {mode,count,dx=0,dy=0}=config[key]||{};
            const ga=mode==='GENERAL_ADMISSION',empty=mode==='EMPTY';
            if(!(ga||empty||mode==='SEATED')||!Number.isInteger(count)||
                (empty?count!==0:count<1||count>(ga?10000:max)))
                throw Error(section.name+' needs a whole number from 1 to '+(ga?10000:max)+'.');
            if(!Number.isInteger(dx)||!Number.isInteger(dy))throw Error('Invalid section position.');
            for(const p of section.points){p.x+=dx;p.y+=dy;}
            // Existing API: terraces sell by quantity. An empty platform is a
            // seated section with no inventory, never a zero-capacity GA sale.
            section.bookingMode=ga?'GENERAL_ADMISSION':'SEATED';
            section.capacity=ga?count:null;
            t.mode=ga?'TERRACE':'TIERED';
            if(ga)t.angle=0;
            t.heights=Object.fromEntries(rows.map((_,i)=>[i+1,t.base+i*t.rise]));
            if(ga||empty)continue;
            const keep=unchangedBank(previous,section,count);
            if(keep){draft.seats.push(...keep);continue;}
            draft.seats.push(...placeBank(banks[index],count,dx,dy));
        }
        if(draft.seats.length>5000)throw Error('Use up to 5,000 numbered seats.');
        return draft;
    }

    function offsetForBank(outline,points){
        if(!outline||outline.length!==points.length)return null;
        const dx=outline[0].x-points[0].x,dy=outline[0].y-points[0].y;
        return points.every((p,i)=>p.x+dx===outline[i].x&&p.y+dy===outline[i].y)?{dx,dy}:null;
    }

    // Legacy section editor. Match a complete outline and its facing, never
    // labels, numeric IDs or the number of remaining chairs in the section.
    function fitSection(section,count){
        const t=section.tiering;
        if(section.mode!=='SEATED'||t?.mode!=='TIERED'||t.setting!=='INDOOR')return null;
        const template=build(defaults());
        const matches=template.sections.filter(s=>s.tiering.angle===t.angle&&
            offsetForBank(section.points,s.points));
        if(matches.length!==1)return null;
        const source=matches[0],{dx,dy}=offsetForBank(section.points,source.points);
        const bank=palaceBanks(template).find(b=>b.key===source.clientKey);
        if(!Number.isInteger(count)||count<1||count>bank.max)return {max:bank.max};
        const heights=Object.fromEntries(bank.rows.map((_,i)=>[i+1,t.heights?.[i+1]??(t.base+i*t.rise)]));
        if(Object.keys(t.heights||{}).some(k=>!(k in heights))||
            Object.values(heights).some((h,i)=>!Number.isInteger(h)||h<0||h>300||i&&h<=heights[i]))return null;
        return {heights,max:bank.max,seats:placeBank(bank,count,dx,dy)};
    }

    // Legacy terraces keep the sale mode on the tiering. An independent
    // surface keeps its physical profile even when admission is by quantity.
    const isAdmission=o=>o.surfaceUse==='GENERAL_ADMISSION'||o.tiering?.mode==='TERRACE';

    // A switched or empty bank no longer has a row label to identify it.
    // Match complete outlines, allowing small translations of the whole bank.
    // Reject incomplete or ambiguous structures instead of relying on names.
    function recoverPalace(groups) {
        const template=build(defaults());
        if(groups.length!==template.sections.length)return null;
        const roles=new Map(),banks={};
        let changed=false;
        for(const {key,count,mode} of palaceBanks(template)){
            const {points}=template.sections.find(s=>s.clientKey===key);
            const matches=groups.filter(g=>{
                if(g.o.tiering?.setting!=='INDOOR')return false;
                const offset=offsetForBank(g.points,points);
                return offset&&Math.abs(offset.dx)<=35&&Math.abs(offset.dy)<=35;
            });
            if(matches.length!==1)return null;
            const [g]=matches,ga=isAdmission(g.o);
            const bank=banks[key]={mode:ga?'GENERAL_ADMISSION':g.chairs.length?'SEATED':'EMPTY',
                count:ga?g.o.source.capacity:g.chairs.length,dx:g.points[0].x-points[0].x,dy:g.points[0].y-points[0].y};
            if(bank.dx||bank.dy||bank.count!==count||bank.mode!==mode)changed=true;
            roles.set(key,g);
        }
        if(new Set(roles.values()).size!==groups.length)return null;
        return {config:changed?{...defaults(),banks}:defaults(),roles,fixed:true};
    }

    // The studio keeps config with the stage in its undo stack and per-hall
    // cache. On a fresh browser identify a saved layout from the drawing.
    // Unknown rooms never acquire another hall's saved section/seat IDs.
    function recover(groups) {
        const banks=groups.filter(g=>g.o.kind==='section');
        const saved=groups.find(g=>g.o.kind==='stage')?.o.auditoriumConfig;
        // A single capacity field cannot represent multiple admission zones.
        if(banks.some(g=>g.o.admissionZones?.length))return null;
        const fixed=recoverPalace(banks);
        if(fixed)return fixed;
        const roles=new Map();
        for (const g of banks) {
            if (saved && !g.o.auditoriumRole) continue;
            const role=g.o.auditoriumRole || (isAdmission(g.o)?'GA':g.chairs[0]?.rowLabel?.split('-')[0]);
            if (!role || roles.has(role) || !/^(P[1-5]|R[LCR]|[LR][12][FB]|BOX|GA)$/.test(role)) return null;
            if (!saved && (g.o.tiering?.setting!=='INDOOR' || g.chairs.some(s=>!s.rowLabel?.startsWith(role+'-')))) return null;
            roles.set(role,g);
        }
        if (saved) return {config:saved,roles};
        if (!roles.has('P3') || !roles.has('P4')) return null;
        const config=defaults();
        const count=regex=>[...roles].reduce((n,[role,g])=>n+(regex.test(role)?g.chairs.length:0),0);
        config.seats=count(/./);
        config.boxSeats=count(/^BOX$/);
        config.floorBlocks=roles.has('P1')?5:3;
        config.aisle=roles.get('P4').points[0].x-roles.get('P3').points[8]?.x;
        const total=config.seats-config.boxSeats;
        const left=roles.has('L1B'),right=roles.has('R1B');
        config.wingCount=left?(right?2:1):(right?3:0);
        if(config.wingCount)config.wingShare=Math.max(10,Math.min(45,Math.round(100*count(/^[LR][12]/)/total)));
        config.rearShare=roles.has('RL')?Math.max(10,Math.min(45,Math.round(100*count(/^R[LCR]$/)/total))):0;
        const ga=roles.get('GA')?.o;
        config.terraceCapacity=ga?.source.capacity??0;
        if(ga)config.terraceSteps=ga.standKey?ga.rows:Object.keys(ga.tiering.heights).length;
        const wing=roles.get(left?'L1B':'R1B');
        if(wing){
            // The end of the outer edge is one full row depth from the inner
            // edge, along the terminal normal of the turn.
            const a=wing.points[0],b=wing.points.at(-1);
            config.wingBend=Math.round(Math.atan2(Math.abs(a.y-b.y),Math.abs(a.x-b.x))/rad);
        }
        try{
            for(const diff of (wing?[0,-1,1,-2,2]:[0])){
                const candidate={...config,wingBend:config.wingBend+diff};
                if(candidate.wingBend<0||candidate.wingBend>65)continue;
                const draft=build(candidate);
                if(draft.sections.length===roles.size && draft.sections.every(s=>{
                    const points=roles.get(s.clientKey)?.points;
                    return points?.length===s.points.length&&points.every((p,i)=>
                        p.x===s.points[i].x&&p.y===s.points[i].y);
                }))return {config:candidate,roles};
            }
        }catch{ /* Manual layouts still work as explicit replacements. */ }
        return null;
    }

    function bind(model,config,previous,nextId) {
        for (const o of model.objects) {
            const fresh=nextId();
            o.id=fresh;
            if(o.kind==='stage') {
                o.auditoriumConfig={...config};
                continue;
            }
            const key=o.auditoriumRole=o.source.clientKey;
            const old=previous?.roles.get(key);
            if(old) {
                o.id=old.o.id;
                if(old.o.seatNumbering)o.seatNumbering={...old.o.seatNumbering};
                o.name=old.o.name;
                o.color=old.o.color;
                o.source.serviceFeePerTicket=old.o.source?.serviceFeePerTicket??0;
            }
            const keep=config.banks&&unchangedBank(previous,o.source,o.loose.length);
            if(keep){
                o.loose=keep.map((seat,i)=>{
                    const s=old.chairs[i];
                    const slotKey=s.source?.slotKey||'aud:'+fresh+':'+(s.extraKey||i);
                    const source={...s.source,...seat,slotKey};
                    return {source,x:s.x,y:s.y,w:s.w,h:s.h,rotation:seat.rotationDegrees,
                        label:seat.label,rowLabel:seat.rowLabel,c:seat.seatNumber,
                        assignmentBlock:s.assignmentBlock??source.assignmentBlock,
                        assignmentPosition:s.assignmentPosition??source.assignmentPosition};
                });
                continue;
            }
            const prior=new Map(old?.chairs.map(s=>[s.rowLabel+':'+s.c,s]));
            for(const s of o.loose) {
                const slot=s.rowLabel+':'+s.c;
                const match=prior.get(slot);
                s.source.slotKey=match?.source?.slotKey||'aud:'+fresh+':'+slot;
                if(match){
                    s.label=s.source.label=match.customLabel||match.label;
                    if(match.assignmentBlock!=null||match.source?.assignmentBlock!=null){
                        s.assignmentBlock=match.assignmentBlock??match.source.assignmentBlock;
                        s.assignmentPosition=match.assignmentPosition??match.source.assignmentPosition;
                    }
                    if(match.number!=null)s.number=s.source.seatNumber=match.number;
                    s.source.rowIndex=match.source?.rowIndex??s.source.rowIndex;
                }
            }
        }
    }
    return {defaults,build,recover,bind,palaceBanks,fitSection};
})();
if (typeof module!=='undefined' && module.exports) module.exports=AuditoriumBuilder;
