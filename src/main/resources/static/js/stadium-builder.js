// Turns the choices of the stadium builder into an ordinary V1 layout: stands, sections and the numbered seats that were chosen.
// The geometry comes from the 3D file of the same building, so every seat stands on a step that is drawn.
const StadiumBuilder=(()=>{
    'use strict';
    const TEMPLATE='CUSTOM_STADIUM',RENDERER='custom-stadium',STYLE='GOLD-SILVER',PREFIX='stadium-';
    const MAX_SEATS=25000,MAX_TOP=300,MARGIN=6;
    // A phone receives the whole map in one message. Four adverts can join it later.
    const MESSAGE=4*1024*1024,ADVERTS=4*85000+2000;
    const names={n:['Main','الرئيسية'],e:['Right','اليمين'],s:['Opposite','المقابلة'],w:['Left','اليسار'],corner:['Corner','الزاوية'],vip:['VIP','المنصة']};
    // Orange is left out: the map paints a chosen block or seat with it.
    const colours={n:'#3f6fa9',e:'#7a5bb0',s:'#5b8f3c',w:'#2f8f8a',corner:'#b8668c',vip:'#b02f3a'};
    const side=(blocks,tiers,rows,roof=false)=>({blocks,tiers,rows,roof});
    const all=kind=>Object.fromEntries(['n','e','s','w','ne','es','ws','nw'].map(k=>[k,kind]));
    const many=(keys,value)=>Object.fromEntries(keys.map(k=>[k,value]));
    // Ready stadiums to start from. Each one is only a set of choices. All of them start as general admission:
    // numbered seats are for the admin to choose, for one block or for many.
    const podium=['n-0-2','n-0-3','n-0-4','n-1-2','n-1-3','n-1-4'];
    const presets={
        // Amman: its classes have names and colours of their own, and reach a block further than the sides do.
        amman:{shape:'oval',track:true,sides:{n:side(7,3,8,true),e:side(12,3,8),s:side(4,2,8),w:side(12,3,8)},kinds:all('ga'),
            blocks:{...many(['n-2-2','n-2-3','n-2-4','w-1-0','w-1-1'],'none'),
                ...many(Array.from({length:11},(_,i)=>['e-2-'+(i+1),'w-2-'+i]).flat(),'none')},
            widths:many([...podium,'n-2-2','n-2-3','n-2-4','e-0-1','w-0-10'],'narrow'),cuts:{'n-0-3':'half'},
            colors:{n:'#5b8f3c',e:'#3f6fa9',s:'#2f8f8a',w:'#d08a2e'},
            names:{n:['First Class','الدرجة الأولى'],e:['Third Class North','الدرجة الثالثة - شمال'],
                s:['Third Class South','الدرجة الثالثة - جنوب'],w:['Second Class','الدرجة الثانية']},
            classes:{...many(podium,'vip'),...many(['e-0-0','e-1-0','e-2-0','w-0-11','w-1-11','w-2-11'],'n'),...many(['e-0-11','e-1-11','w-0-0','w-0-1'],'s')},flat:true},
        olympic:{shape:'oval',track:true,sides:{n:side(7,2,10,true),e:side(9,1,10),s:side(7,2,10),w:side(9,1,10)},
            kinds:all('ga'),blocks:{},widths:{},cuts:{}},
        four:{shape:'four',track:false,sides:{n:side(8,2,11,true),e:side(6,1,14,true),s:side(8,2,11,true),w:side(6,1,14,true)},
            kinds:all('ga'),blocks:{},widths:{},cuts:{}},
        bowl:{shape:'round',track:false,sides:{n:side(8,2,10,true),e:side(5,2,10,true),s:side(8,2,10,true),w:side(5,2,10,true)},
            kinds:all('ga'),blocks:{},widths:{},cuts:{}},
        horseshoe:{shape:'oval',track:true,sides:{n:side(8,2,10,true),e:side(9,0,10),s:side(8,2,10),w:side(10,2,10)},
            kinds:all('ga'),blocks:{},widths:{},cuts:{}},
        small:{shape:'four',track:false,sides:{n:side(6,1,8,true),e:side(4,0,5),s:side(6,1,5),w:side(4,0,5)},
            kinds:all('ga'),blocks:{},widths:{},cuts:{}}
    };
    const preset=key=>({version:1,...structuredClone(presets[key]??presets.olympic)});
    // What a class looks like besides its colour: its name, the blocks it has beside other sides, and one colour on all tiers.
    // `standing` belongs to stadiums from before the ready ones started as general admission: they marked such blocks in the name.
    // The drawing itself keeps this in its sections, so it is read from there and not saved with the design.
    const LOOK=['names','classes','flat','standing'];
    /** A design within its limits. */
    const tidy=(geometry,design)=>({...geometry.tidy(design),...Object.fromEntries(['colors',...LOOK].filter(k=>design?.[k]).map(k=>[k,structuredClone(design[k])]))});
    const colourOf=(design,key)=>/^#[0-9a-f]{6}$/i.test(design.colors?.[key])?design.colors[key].toLowerCase():colours[key];
    const sideOf=key=>names[key]?key:'corner';
    const text=/^(.+?)(?: GA)? \((.+?)(?: - وقوف)?\) #\d+$/,marked=/ GA \(.+ - وقوف\) #\d+$/;
    /** The look of the classes in a drawing. `list` tells the key, the name and the colour of every block. */
    function look(design,list){
        const seen=[],count={},own={},classes={},same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
        for(const {key,name,color} of list){
            const [,...words]=text.exec(name??'')??[],[side,tier]=key.split('-'),id=words.join('/');
            if(!words.length)continue;
            if(words[0]==='VIP'){                   // its name says so, whatever it sells
                if((design.blocks?.[key]??design.kinds?.[side])!=='vip')classes[key]='vip';
                continue;
            }
            const of=count[sideOf(side)]??={};
            (of[id]??={words,n:0}).n++;
            seen.push({key,words,color:color?.toLowerCase(),tier:+tier,side:sideOf(side)});
        }
        for(const [k,of] of Object.entries(count)){
            const {words}=Object.values(of).reduce((a,b)=>b.n>a.n?b:a);
            if(!same(words,names[k]))own[k]=words;
        }
        const called=k=>own[k]??names[k];
        let votes=0,upper=0;
        for(const b of seen){
            let k=b.side;
            if(!same(b.words,called(k))){
                k=Object.keys(names).find(c=>same(b.words,called(c)));
                if(!k)continue;
                classes[b.key]=k;
            }
            if(b.tier){upper++;votes+=b.color===colourOf(design,k)?1:-1;}
        }
        const named=Object.keys(own).length>0;
        return {...(named?{names:own}:{}),...(Object.keys(classes).length?{classes}:{}),...((upper?votes>0:named)?{flat:true}:{}),...(list.some(b=>marked.test(b.name??''))?{standing:true}:{})};
    }

    const letter=i=>String.fromCharCode(65+i);
    const degrees=(nx,nz)=>Math.round(Math.atan2(-nx,nz)*180/Math.PI)||0;
    /** The upper tiers carry a lighter shade of the colour of their side. */
    function shade(hex,tier){
        const mix=tier*.16;
        return '#'+[1,3,5].map(i=>{const v=parseInt(hex.slice(i,i+2),16);return Math.round(v+(255-v)*mix).toString(16).padStart(2,'0');}).join('');
    }
    function describe(block,design){
        const {tier:{t},kind,number}=block,own=kind==='vip'?'vip':design.classes?.[block.key]??sideOf(block.run.side);
        const [en,ar]=design.names?.[own]??names[own],mark=kind==='ga'&&design.standing;
        return {name:en+(mark?' GA':'')+' ('+ar+(mark?' - وقوف':'')+') #'+number,color:shade(colourOf(design,own),own==='vip'||design.flat?0:t)};
    }
    const standKey=block=>PREFIX+block.key;
    const blockKey=key=>key?.startsWith(PREFIX)?key.slice(PREFIX.length):null;

    /** Places of a design without building the layout, for the live totals. */
    function count(geometry,design){
        const {blocks}=geometry.plan(design),sum={blocks:0,seats:0,vip:0,ga:0,of:{}};
        for(const block of blocks){
            if(block.kind==='none')continue;
            const n=geometry.places(block,block.kind==='vip'?geometry.WIDE:geometry.PITCH).length;
            sum.blocks++;sum.of[block.key]=n;
            if(block.kind==='ga')sum.ga+=n;
            else{sum.seats+=n;if(block.kind==='vip')sum.vip+=n;}
        }
        return sum;
    }
    function build(geometry,choices){
        const design=tidy(geometry,choices),saved=Object.fromEntries(Object.entries(design).filter(([k])=>!LOOK.includes(k)));
        const {blocks,runs}=geometry.plan(design),S=geometry.SCALE,used=blocks.filter(b=>b.kind!=='none');
        if(!used.length)throw Error('Add at least one block.');
        const outlines=new Map(used.map(b=>[b,geometry.outline(b)]));
        const ground=[{x:-60,z:-42},{x:60,z:42},...[...outlines.values()].flat()];
        const least=k=>Math.ceil(MARGIN-Math.min(...ground.map(p=>p[k]))),most=k=>Math.ceil(MARGIN+Math.max(...ground.map(p=>p[k])));
        const X=least('x')*S,Z=least('z')*S,at=(x,z)=>({x:Math.round((X+x*S)*1000)/1000,y:Math.round((Z+z*S)*1000)/1000});
        // Saved heights stop at 300 units. Squeeze a taller stadium evenly; its own 3D file knows the real steps.
        const top=Math.max(...runs.flatMap(r=>r.tiers.map(t=>t.y+(t.rows-1)*t.rise)))*S,fit=Math.min(1,MAX_TOP/top);
        const stands=[],sections=[],seats=[];
        for(const [order,block] of used.entries()){
            const {tier,run,kind,number}=block,points=outlines.get(block).map(p=>at(p.x,p.z)),{name,color}=describe(block,design);
            const steps=geometry.rowsOf(block),heights=Array.from({length:steps},(_,i)=>Math.min(MAX_TOP,Math.round((tier.y+i*tier.rise)*S*fit)));
            const [,,nx,nz]=run.at((block.from+block.to)/2,tier.d),key=standKey(block),sectionKey='zone-'+block.key;
            stands.push({key,name:name.replace(' #',' · '),points,type:'TIERED',steps,
                tiering:{mode:'TIERED',setting:'OUTDOOR',angle:degrees(nx,nz),base:Math.min(200,heights[0]),rise:Math.max(1,Math.round(tier.rise*S*fit)),
                    heights:Object.fromEntries(heights.map((h,i)=>[i+1,h]))}});
            const vip=kind==='vip',list=geometry.places(block,vip?geometry.WIDE:geometry.PITCH),size=vip?10:6;
            sections.push({clientKey:sectionKey,name,bookingMode:kind==='ga'?'GENERAL_ADMISSION':'SEATED',color,points:points.map(p=>({...p})),
                surfaceKey:key,shapeKind:'POLYGON',serviceFeePerTicket:0,...(kind==='ga'?{capacity:list.length}:{tiering:{mode:'FLAT'}})});
            if(kind!=='ga')for(const p of list){
                const rowLabel=number+'-'+letter(p.row);
                seats.push({label:rowLabel+'-'+p.n,rowLabel,rowIndex:order*20+p.row+1,seatNumber:p.n,
                    layoutX:Math.round(X+p.x*S-size/2),layoutY:Math.round(Z+p.z*S-size/2),layoutWidth:size,layoutHeight:size,
                    rotationDegrees:degrees(p.nx,p.nz),sectionName:name,sectionKey,standKey:key});
            }
        }
        if(seats.length>MAX_SEATS)throw Error('Use up to '+MAX_SEATS.toLocaleString('en')+' numbered seats.');
        return {schema:'event-ticketing.hall-layout',schemaVersion:1,layoutWidth:X+most('x')*S,layoutHeight:Z+most('z')*S,
            venueStyle:STYLE,architectureTemplate:TEMPLATE,
            stagePoints:[[-52.5,-34],[52.5,-34],[52.5,34],[-52.5,34]].map(([x,z])=>at(x,z)),
            stands,sections,layoutObjects:[],seats,stadiumDesign:saved};
    }
    /** A layout block by block, measured from its pitch, so that two layouts can be compared. */
    function survey(layout){
        const {x:X,y:Y}=layout.stagePoints[0],blocks=new Map(),from=v=>Math.round(v*1000);
        layout.stands.forEach((stand,i)=>blocks.set(stand.key,{stand,section:layout.sections[i],seats:new Map(),tails:new Map(),
            form:[layout.sections[i].bookingMode,Object.values(stand.tiering.heights),...stand.points.map(p=>[from(p.x-X),from(p.y-Y)])]}));
        for(const s of layout.seats){
            const b=blocks.get(s.standKey),tail=s.label.slice(s.label.indexOf('-')+1);     // the row and the place: A-12
            b.tails.set(tail,s);b.seats.set(from(s.layoutX-X)+'/'+from(s.layoutY-Y),tail);
            if(b.seats.size===1)b.form.push(s.layoutWidth);
        }
        for(const b of blocks.values())b.form=JSON.stringify(b.form);
        return blocks;
    }
    /** The design after edits by hand. `sells` tells what blocks sell now: seats, ga or none. */
    function follow(design,sells){
        const blocks={...design.blocks};
        for(const [key,has] of Object.entries(sells)){
            const had=blocks[key]??design.kinds[key.split('-')[0]];
            if(has&&has!==had&&!(has==='seats'&&had==='vip'))blocks[key]=has;
        }
        return {...design,blocks};
    }
    /**
     * A rebuilt stadium as objects of the studio. A block that did not change stays exactly as it is in the drawing.
     * A changed block keeps its identity, its own name and colour, its fee and every place that still exists.
     * Everything that was drawn beside the stadium moves along with the pitch. The objects given are not touched.
     */
    function merge({geometry,model,layout,previous,objects,take}){
        const pitch=list=>list.find(o=>o.kind==='stage'),isBlock=o=>!!blockKey(o.standKey)&&!o.parentKey;
        const now=survey(layout),was=previous?survey(build(geometry,previous)):new Map(),to=pitch(model.objects),from=previous?pitch(objects):null;
        const dx=from?to.x-from.x:0,dy=from?to.y-from.y:0,moved=o=>({...o,x:o.x+dx,y:o.y+dy});
        const old=new Map(from?objects.filter(isBlock).map(o=>[o.standKey,o]):[]);
        const own=(value,before,after)=>value===before||value==null?after:value;             // what nobody changed follows the design
        const result=[{...to,id:from?from.id:take()}];
        for(const o of model.objects){
            if(!isBlock(o))continue;
            const after=now.get(o.standKey),before=was.get(o.standKey),prior=before&&old.get(o.standKey);
            const tailOf=s=>before.seats.get(Math.round((prior.x+s.x-from.x)*1000)+'/'+Math.round((prior.y+s.y-from.y)*1000));
            const zoned=(z,source)=>({...z,name:own(z.name,before.section.name,after.section.name),color:own(z.color,before.section.color,after.section.color),...(source?{source}:{})});
            if(prior&&before.form===after.form){
                const kept=moved(prior);
                kept.name=own(prior.name,before.stand.name,after.stand.name);
                kept.color=own(prior.color,before.section.color,after.section.color);
                if(prior.admissionName!=null)kept.admissionName=own(prior.admissionName,before.section.name,after.section.name);
                if(prior.zones)kept.zones=prior.zones.map(z=>zoned(z));
                if(prior.admissionZones)kept.admissionZones=prior.admissionZones.map(z=>zoned(z));
                if(prior.loose)kept.loose=prior.loose.map(s=>{     // the number of the block is a part of every label
                    const seat=after.tails.get(tailOf(s)),first=before.tails.get(tailOf(s));
                    if(!seat||s.label!==first.label)return s;
                    const {label,rowLabel,rowIndex}=seat;
                    return {...s,label,rowLabel,source:{...s.source,label,rowLabel,rowIndex}};
                });
                result.push(kept);
                continue;
            }
            const fresh={...o,id:prior?prior.id:take()};
            const zone=prior?.zones?.[0],slot=zone?.key??prior?.sectionSlot??'s'+fresh.id;
            if(prior){
                if(objects.some(c=>c.parentKey===prior.standKey||c!==prior&&c.zones?.some(z=>z.key===slot))||prior.zones?.length>1||prior.admissionZones?.length>1||prior.sharedOutline)
                    throw Error(prior.name+': merge its sections in the editor before changing this block.');
                fresh.name=own(prior.name,before.stand.name,after.stand.name);
            }
            const sale=zoned.bind(null,{name:zone?.name??prior?.admissionName,color:zone?.color??prior?.color});
            const label=prior?sale():{name:after.section.name,color:after.section.color};
            const paid=zone?.source??prior?.source,source={...after.section,...(paid?{serviceFeePerTicket:paid.serviceFeePerTicket??0,currency:paid.currency}:{})};
            fresh.color=label.color;
            if(o.surfaceUse==='GENERAL_ADMISSION'){
                fresh.sectionSlot=slot;fresh.admissionName=label.name;
                fresh.source={...o.source,...source,points:o.source.points};
            }else{
                const places=new Map(prior?.loose?.map(s=>[tailOf(s),s.source.slotKey]));
                delete fresh.sectionSlot;
                fresh.zones=[{...o.zones[0],...label,key:slot,source}];
                fresh.loose=o.loose.map(s=>{
                    const tail=s.label.slice(s.label.indexOf('-')+1);
                    return {...s,zoneKey:slot,source:{...s.source,slotKey:places.get(tail)??o.standKey+':'+tail}};
                });
            }
            result.push(fresh);
        }
        if(from){
            const left=new Set(result.map(o=>o.standKey));
            for(const o of objects)if(o!==from&&!isBlock(o)&&(!blockKey(o.parentKey)||left.has(o.parentKey)))result.push(moved(o));
        }
        return result;
    }
    /** What a phone hands to its 3D page for this layout. Ids are stand-ins until the layout is saved. */
    function message(layout){
        const id=1000000,ids=new Map(layout.sections.map((s,i)=>[s.clientKey,'section:'+(100000+i)]));
        const seats=layout.seats.map((s,i)=>({seatId:id+i,label:s.label,rowLabel:s.rowLabel,sectionName:s.sectionName,sectionKey:ids.get(s.sectionKey),
            layoutX:s.layoutX,layoutY:s.layoutY,layoutWidth:s.layoutWidth,layoutHeight:s.layoutHeight,rotationDegrees:s.rotationDegrees}));
        // The server leaves out the stands that are one general admission area.
        const members=new Map(layout.stands.map(s=>[s.key,[]])),admission=layout.sections.filter(s=>s.bookingMode==='GENERAL_ADMISSION'),open=new Set(admission.map(s=>s.surfaceKey));
        layout.seats.forEach((s,i)=>members.get(s.standKey)?.push(id+i));
        const viewerData={sections:Object.fromEntries(layout.sections.filter(s=>s.tiering).map(s=>[ids.get(s.clientKey),s.tiering])),
            stands:layout.stands.filter(s=>!open.has(s.key)).map(s=>({...s,seatIds:members.get(s.key)})),
            architectureTemplate:layout.architectureTemplate,baseStyle:layout.venueStyle,rendererKey:RENDERER,rendererVersion:1,stadiumDesign:layout.stadiumDesign};
        return {layout:{supportsStadiumVideo:true,venueStyle:layout.venueStyle,layoutWidth:layout.layoutWidth,layoutHeight:layout.layoutHeight,
            stagePoints:layout.stagePoints,sections:layout.sections.map(s=>({clientKey:ids.get(s.clientKey),name:s.name,color:s.color,points:s.points})),seats,
            layoutObjects:[{objectType:'SEATING_TIERS',shape:'RECTANGLE',viewerData,label:'',layoutX:0,layoutY:0,layoutZ:0,layoutWidth:0,layoutDepth:0,objectHeight:0,rotationDegrees:0}]},
            available:seats.map(s=>s.seatId),selected:[],...(admission.length?{admissions:Object.fromEntries(admission.map(s=>[ids.get(s.clientKey),0]))}:{})};
    }
    /** The same layout for the 3D view inside the studio, where nothing has been saved yet. */
    const scene=layout=>({...layout,rendererKey:RENDERER,rendererVersion:1,seats:layout.seats.map((s,i)=>({...s,seatId:i+1})),
        sections:layout.sections.map((s,i)=>i?s:{...s,stadiumDesign:layout.stadiumDesign})});
    /** Characters of that message, with room for four adverts. */
    const messageSize=layout=>ADVERTS+JSON.stringify(message(layout)).length;
    return {TEMPLATE,RENDERER,MAX_SEATS,MESSAGE,names,colours,presets,preset,tidy,look,count,build,follow,merge,scene,message,messageSize,describe,standKey,blockKey};
})();
if(typeof module!=='undefined')module.exports=StadiumBuilder;
