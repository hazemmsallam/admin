// Classic script, loaded after stadium-builder.js in Venue Studio.
// The stadium builder: a model of blocks to click on, and the choices of the stadium, of a side and of a block.
function openStadiumDialog({initial,keeps,replaces,onApply}){
    const dialog=document.createElement('dialog'),translate=text=>window.AdminLanguage?.t(text)??text;
    const arabic=()=>document.documentElement.lang==='ar',format=n=>n.toLocaleString('en');
    dialog.id='stadiumDialog';
    dialog.setAttribute('aria-labelledby','stadiumHeading');
    const svg=(path,box='0 0 20 20')=>'<svg viewBox="'+box+'" aria-hidden="true"><path d="'+path+'"/></svg>';
    const button=(attributes,label,picture='')=>'<button type="button" '+attributes+' aria-pressed="false">'+picture+'<span>'+label+'</span></button>';
    const range=(name,label,[min,max])=>'<label>'+label+'<output translate="no"></output><input type="range" name="'+name+'" min="'+min+'" max="'+max+'" step="1"></label>';
    const shapes={
        oval:['Oval','M14 4H34A12 12 0 0 1 34 28H14A12 12 0 0 1 14 4ZM15 10H33A6 6 0 0 1 33 22H15A6 6 0 0 1 15 10Z'],
        round:['Rounded rectangle','M9 3H39Q45 3 45 9V23Q45 29 39 29H9Q3 29 3 23V9Q3 3 9 3ZM12 9H36Q38 9 38 11V21Q38 23 36 23H12Q10 23 10 21V11Q10 9 12 9Z'],
        four:['Separate stands','M11 3H37V8H11ZM11 24H37V29H11ZM3 9H8V23H3ZM40 9H45V23H40ZM12 11H36V21H12Z']
    };
    const presets={amman:'Amman International Stadium',olympic:'With a running track',four:'Four stands',bowl:'Closed on all sides',horseshoe:'Open at one end',small:'Small ground'};
    const sides={n:'Main stand',e:'Right stand',s:'Opposite stand',w:'Left stand'},corner='Corner';
    const kinds={
        seats:['Numbered seats','M5 11V5q0-2 2-2h6q2 0 2 2v6M3.5 11h13v4h-13zM5.5 15v2.5m9-2.5v2.5'],
        vip:['VIP seats','M3 6l3.6 3L10 3.6 13.4 9 17 6l-1.6 8.5H4.6z'],
        ga:['General admission','M7 7.4a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM3.6 16.5V12q0-2.6 3.4-2.6t3.4 2.6v4.5M13.4 8.4a1.7 1.7 0 1 0 0-3.4M12.6 10.3q3.9-.4 3.9 2.6v3.6'],
        none:['Nothing here','M4 4h12v12H4zM4 16 16 4']
    };
    const widths={narrow:'Narrow',normal:'Normal',wide:'Wide'};
    const cuts={
        full:['Full block','M4 3H20V17H4Z'],up:['Narrow at the top','M8 3H16L20 17H4Z'],
        down:['Narrow at the pitch','M4 3H20L16 17H8Z'],half:['Lower rows only','M4 10H20V17H4ZM4 3H20V10']
    };
    const scopes={block:'One block',tier:'Its tier',side:'The whole side',all:'The whole stadium'};
    dialog.innerHTML=`
        <form novalidate autocomplete="off">
            <div class="std-head">
                <h2 id="stadiumHeading" autofocus tabindex="-1">Stadium Builder</h2>
                <button type="button" data-do="undo" title="Undo (Ctrl Z)" aria-label="Undo">${svg('M8 4L3 9l5 5M3 9h9q5 0 5 6')}</button>
                <button type="button" data-do="redo" title="Redo (Ctrl Y)" aria-label="Redo">${svg('M12 4l5 5-5 5m5-5H8q-5 0-5 6')}</button>
                <button type="button" data-do="close" aria-label="Close builder">${svg('m5 5 10 10M15 5 5 15')}</button>
            </div>
            <div class="std-body">
                <div class="std-stage">
                    <div class="std-summary" role="status" aria-atomic="true">
                        <div>Total capacity<b data-sum="all" translate="no"></b></div>
                        <div>Numbered seats<b data-sum="seats" translate="no"></b></div>
                        <div>General admission<b data-sum="ga" translate="no"></b></div>
                        <div>Blocks<b data-sum="blocks" translate="no"></b></div>
                    </div>
                    <div class="std-view">
                        <div class="std-tabs">
                            <button type="button" data-view="model" aria-pressed="true">Build</button>
                            <button type="button" data-view="real" aria-pressed="false">Final look</button>
                            <div class="std-camera">
                                <button type="button" data-camera="out" aria-label="Zoom out">−</button>
                                <button type="button" data-camera="in" aria-label="Zoom in">+</button>
                                <button type="button" data-camera="fit">Fit</button>
                                <button type="button" data-camera="top">Top</button>
                                <button type="button" data-camera="inside" hidden>Inside</button>
                            </div>
                        </div>
                        <div class="std-scene"><div data-host="model"></div><div data-host="real" hidden></div>
                            <p class="std-hover" hidden></p><p class="std-wait" role="status">Preparing 3D…</p></div>
                    </div>
                    <div class="std-block" aria-label="Selected block" role="group">
                        <div class="std-chosen">
                            <button type="button" data-step="-1" aria-label="Previous block">${svg('M12.5 4.5 7 10l5.5 5.5')}</button>
                            <p class="std-name" aria-live="polite"></p>
                            <button type="button" data-step="1" aria-label="Next block">${svg('M7.5 4.5 13 10l-5.5 5.5')}</button>
                            <div class="std-choice" role="group" aria-label="A click selects">${Object.entries(scopes).map(([k,label])=>button('data-scope="'+k+'"',label)).join('')}</div>
                        </div>
                        <div class="std-kinds" role="group" aria-label="What it sells">${Object.entries(kinds).map(([k,[label,path]])=>button('data-kind="'+k+'"',label,svg(path))).join('')}</div>
                        <div class="std-forms">
                            <div class="std-choice" role="group" aria-label="Block width">${Object.entries(widths).map(([k,label])=>button('data-width="'+k+'"',label)).join('')}</div>
                            <div class="std-choice std-cuts" role="group" aria-label="Block shape">${Object.entries(cuts).map(([k,[label,path]])=>button('data-cut="'+k+'" title="'+label+'"',label,svg(path,'0 0 24 20'))).join('')}</div>
                        </div>
                    </div>
                </div>
                <div class="std-settings">
                    <fieldset>
                        <legend>Start from a ready stadium</legend>
                        <div class="std-presets">${Object.entries(presets).map(([k,label])=>'<button type="button" data-preset="'+k+'"><i></i><span>'+label+'</span></button>').join('')}</div>
                        <p class="std-start">They start as general admission. Choose the blocks that need numbered seats.</p>
                    </fieldset>
                    <fieldset>
                        <legend>Stadium shape</legend>
                        <div class="std-shapes">${Object.entries(shapes).map(([k,[label,path]])=>button('data-shape="'+k+'"',label,svg(path,'0 0 48 32'))).join('')}</div>
                        <label class="std-check"><input type="checkbox" name="track">Running track around the pitch</label>
                    </fieldset>
                    <fieldset>
                        <legend>Sides</legend>
                        <div class="std-sides" role="group" aria-label="Side">${Object.entries(sides).map(([k,label])=>button('data-side="'+k+'"',label.replace(' stand',''),'<i></i>')).join('')}</div>
                        <div class="std-tiers"><span>Tiers</span><div class="std-choice" role="group" aria-label="Tiers">${[0,1,2,3].map(n=>'<button type="button" data-tiers="'+n+'" aria-pressed="false" translate="no">'+n+'</button>').join('')}</div></div>
                        <div class="std-ranges">
                            ${range('blocks','Blocks in a tier',[1,14])}
                            ${range('rows','Rows in a tier',[4,20])}
                        </div>
                        <div class="std-extras">
                            <label class="std-check"><input type="checkbox" name="roof">Roof</label>
                            <label class="std-colour">Colour<input type="color" name="colour"></label>
                            <button type="button" class="border" data-do="same">Same size on all sides</button>
                        </div>
                        <p class="std-corners">The corners follow the two sides next to them. Click a corner block to change what it sells.</p>
                        <div class="std-extras std-more">
                            <label class="std-colour" data-corner>Corner colour<input type="color" name="corner"></label>
                            <label class="std-colour">VIP colour<input type="color" name="vip"></label>
                        </div>
                    </fieldset>
                </div>
            </div>
            <div class="std-foot">
                <div class="std-error" role="alert" hidden></div>
                <div>
                    <label class="std-replace"><input type="checkbox" name="replace">Replace this draft, including manual edits</label>
                    <p class="std-note"></p>
                </div>
                <div class="std-actions">
                    <button type="button" class="border" data-do="cancel">Cancel</button>
                    <button type="submit" class="primary">Use this stadium</button>
                </div>
            </div>
        </form>`;
    const get=selector=>dialog.querySelector(selector),all=selector=>dialog.querySelectorAll(selector);
    const form=get('form'),fields=form.elements,submit=get('[type=submit]'),host={model:get('[data-host=model]'),real:get('[data-host=real]')};
    const MAPS=['blocks','widths','cuts','classes'],colours=StadiumBuilder.colours;
    let geometry,model,real,design,plan=null,sum=null,past=[],future=[],lastEdit='',anchors={};
    let side='n',scope='block',picked=new Set(),last=null,tab='model',settle,drawing=0,closed=false,started=0,late='';
    get('.std-replace').hidden=!replaces;           // for a drawing that did not come from here
    get('.std-note').textContent=keeps?'Blocks that stay keep their name, colour, fees and seats. Removing blocks can remove their prices.':
        'Changes stay in the draft until you save the hall. Removing sections can remove their prices.';

    const blockAt=key=>plan?.blocks.find(b=>b.key===key);
    const isSide=key=>Object.hasOwn(sides,key);
    const of=(map,run)=>Object.entries(map??{}).filter(([k])=>k.startsWith(run+'-'));
    const colourOf=key=>design.colors?.[key]??colours[key];

    // ---- changes and their history
    function change(edit,step=''){
        const before=JSON.stringify(design);
        edit(design);
        if(JSON.stringify(design)===before)return;
        if(!step||step!==lastEdit){past.push(before);if(past.length>120)past.shift();}   // one step for a whole drag
        lastEdit=step;future=[];
        draw();
    }
    function travel(from,to){
        if(!from.length)return;
        to.push(JSON.stringify(design));design=JSON.parse(from.pop());lastEdit='';anchors={};
        draw();
    }
    /** When every block of a side sells the same, new blocks of that side do so too. Places without a block do not count. */
    function settleKinds(d,run){
        const now=plan.blocks.filter(b=>b.run.side===run).map(b=>[b.key,d.blocks[b.key]??d.kinds[run]]);
        const sold=now.filter(([,kind])=>kind!=='none'),list=sold.length?sold:now;
        if(list.length&&list.every(([,kind])=>kind===list[0][1])){d.kinds[run]=list[0][1];Object.assign(d.blocks,Object.fromEntries(now));}
        for(const [k,v] of of(d.blocks,run))if(v===d.kinds[run])delete d.blocks[k];
    }
    /** Neighbours in a tier with the same choice, as [tier, choice, first, last]. */
    function groups(entries){
        const list=[];
        for(const [t,n,v] of entries.map(([k,v])=>[...k.split('-').slice(1).map(Number),v]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
            const g=list.at(-1);
            if(g&&g[0]===t&&g[1]===v&&g[3]===n-1)g[3]=n;else list.push([t,v,n,n]);
        }
        return list;
    }
    /**
     * Another number of blocks in a side: choices in its middle stay in the middle, choices near an end stay at that end,
     * and a choice that goes on from an end past the middle goes on over the new blocks too.
     */
    function recount(d,run,count){
        const anchor=anchors[run]??={count:d.sides[run].blocks,maps:MAPS.map(m=>of(d[m],run))},more=count-anchor.count,end=anchor.count-1;
        d.sides[run].blocks=count;
        MAPS.forEach((m,i)=>{
            for(const [k] of of(d[m],run))delete d[m][k];
            for(const [t,v,first,last] of groups(anchor.maps[i])){
                const place=(first+last)/2/Math.max(1,end),long=(!first||last===end)&&first<=end/2&&last>=end/2;
                const move=place<.25?0:place>.75?more:Math.round(more/2-.01);
                for(let n=first+(long?0:move);n<=last+(long?more:move);n++)if(n>=0&&n<count)d[m][[run,t,n].join('-')]=v;
            }
        });
    }
    const edits={
        shape:v=>change(d=>{d.shape=v;}),
        tiers:v=>change(d=>{d.sides[side].tiers=+v;}),
        preset:v=>{anchors={};picked.clear();last=null;change(d=>{
            // Colours that were chosen by hand stay. Those of a ready stadium come and go with it.
            const fresh=StadiumBuilder.tidy(geometry,StadiumBuilder.preset(v)),ready=Object.values(StadiumBuilder.presets);
            const own=Object.entries(d.colors??{}).filter(([k,colour])=>!ready.some(p=>p.colors?.[k]===colour));
            if(own.length)fresh.colors??=Object.fromEntries(own);
            for(const k of Object.keys(d))delete d[k];
            Object.assign(d,fresh);
        });},
        kind:v=>{anchors={};change(d=>{for(const key of picked)d.blocks[key]=v;for(const run of new Set([...picked].map(k=>k.split('-')[0])))settleKinds(d,run);});},
        width:v=>{anchors={};change(d=>{for(const key of picked)if(v==='normal')delete d.widths[key];else d.widths[key]=v;});},
        cut:v=>{anchors={};change(d=>{for(const key of picked)if(v==='full')delete d.cuts[key];else d.cuts[key]=v;});}
    };

    // ---- selection
    function pick(key,add){
        const block=blockAt(key);
        if(!block)return clear();
        // Many at once: a click on a block leaves the empty places alone, and a click on an empty place takes only those.
        const near=b=>scope==='all'||b.run===block.run&&(scope==='side'||b.tier===block.tier);
        const wanted=plan.blocks.filter(b=>scope==='block'?b===block:near(b)&&(b.kind==='none')===(block.kind==='none')).map(b=>b.key);
        if(!add)picked.clear();
        const off=add&&wanted.every(k=>picked.has(k));
        for(const k of wanted)if(off)picked.delete(k);else picked.add(k);
        last=key;
        if(isSide(block.run.side))side=block.run.side;
        paint();
    }
    function clear(){picked.clear();last=null;paint();}
    function choose(key,run,add){
        if(run){side=run;change(d=>{d.sides[run].tiers=1;});paint();return;}
        if(key)pick(key,add);else if(!add)clear();
    }

    // ---- what the form shows
    function press(selector,name,value){for(const b of all(selector))b.setAttribute('aria-pressed',String(b.dataset[name]===String(value)));}
    function words(parent,parts){
        parent.replaceChildren(...parts.filter(p=>p!==''&&p!=null).map(([text,tag='span',fixed])=>{const e=document.createElement(tag);e.textContent=text;if(fixed)e.setAttribute('translate','no');return e;}));
    }
    const sideName=run=>sides[run]??corner;
    const places=n=>[[format(n),'b',true],[n===1?'place':'places']];
    function paint(){
        if(!plan)return;
        const {shape,track,sides:set}=design,s=set[side];
        press('[data-shape]','shape',shape);press('[data-side]','side',side);press('[data-tiers]','tiers',s.tiers);press('[data-scope]','scope',scope);
        fields.track.checked=track;fields.roof.checked=s.roof;fields.roof.disabled=!s.tiers;
        for(const name of ['blocks','rows']){const input=fields[name];input.value=s[name];input.disabled=!s.tiers;input.parentElement.querySelector('output').textContent=s[name];}
        fields.colour.value=colourOf(side);fields.corner.value=colourOf('corner');fields.vip.value=colourOf('vip');
        for(const b of all('[data-side]'))b.style.setProperty('--side',colourOf(b.dataset.side));
        get('.std-corners').hidden=get('[data-corner]').hidden=shape!=='round';
        const list=[...picked].map(blockAt).filter(Boolean),bar=get('.std-block'),same=(read)=>{const v=new Set(list.map(read));return v.size===1?[...v][0]:null;};
        bar.classList.toggle('std-idle',!list.length);
        for(const b of all('[data-kind],[data-width],[data-cut]'))b.disabled=!list.length;
        press('[data-kind]','kind',same(b=>b.kind));press('[data-width]','width',same(b=>design.widths[b.key]??'normal'));press('[data-cut]','cut',same(b=>design.cuts[b.key]??'full'));
        const total=list.reduce((n,b)=>n+(sum.of[b.key]??0),0),name=get('.std-name');
        if(!list.length)words(name,[['Click a block to choose what it sells and its shape.']]);
        else if(list.length===1)words(name,[[String(list[0].number),'strong',true],[sideName(list[0].run.side)],...(list[0].kind==='none'?[['empty']]:places(total))]);
        else words(name,[[format(list.length),'strong',true],['blocks'],...places(total)]);
        for(const b of all('[data-step]'))b.disabled=!plan.blocks.length;
        model?.select(picked,side);
        if(tab==='real')markReal();
        get('[data-do=undo]').disabled=!past.length;get('[data-do=redo]').disabled=!future.length;
    }
    function draw(){
        plan=geometry.plan(design);
        sum=StadiumBuilder.count(geometry,design);
        for(const key of picked)if(!blockAt(key))picked.delete(key);
        if(last&&!blockAt(last))last=null;
        for(const [k,v] of Object.entries({all:sum.seats+sum.ga,seats:sum.seats,ga:sum.ga,blocks:sum.blocks}))get('[data-sum='+k+']').textContent=format(v);
        model?.show(design);
        paint();
        enable();
        // The size for a phone needs the whole layout, so it waits for the end of a drag.
        clearTimeout(settle);
        settle=setTimeout(()=>{if(closed)return;measure();if(tab==='real')drawReal();},tab==='real'?260:180);
    }
    function problem(){
        if(!sum.blocks)return 'Add at least one block.';
        if(sum.seats>StadiumBuilder.MAX_SEATS)return 'Use up to 25,000 numbered seats. Make some blocks general admission or remove rows.';
        return '';
    }
    function measure(){
        late='';
        if(!problem())try{
            if(StadiumBuilder.messageSize(StadiumBuilder.build(geometry,design))>StadiumBuilder.MESSAGE)
                late='Too many numbered seats for the 3D map on a phone. Make some blocks general admission or remove rows.';
        }catch(error){late=error.message;}
        enable();
    }
    function enable(){
        const stop=problem(),box=get('.std-error');
        submit.disabled=!!stop||replaces&&!fields.replace.checked;
        box.textContent=stop||late;box.hidden=!(stop||late);box.classList.toggle('std-warn',!stop&&!!late);
    }

    // ---- the finished look, drawn by the viewer that phones use
    let realLayout,open3;
    async function drawReal(){
        const turn=++drawing,wait=get('.std-wait');
        if(problem()){real?.dispose();real=null;host.real.replaceChildren();return;}
        if(!real){wait.hidden=false;wait.textContent='Preparing 3D…';}
        try{
            const {prepareVenue}=await import('/viewer/v1/studio-camera.js');
            const layout=StadiumBuilder.scene(StadiumBuilder.build(geometry,design));
            open3=await prepareVenue(layout);
            if(turn!==drawing||closed||tab!=='real')return;
            real?.dispose();host.real.replaceChildren();real=null;realLayout=layout;
            const sections=new Map(layout.sections.map(s=>[s.clientKey,s])),keyOf=s=>StadiumBuilder.blockKey(s?.surfaceKey);
            const seats=new Map(layout.seats.map(s=>[s.seatId,s.sectionKey]));
            real=open3(host.real,layout,{
                toggle:id=>pick(keyOf(sections.get(seats.get(id)))),
                isAdmission:key=>sections.get(key)?.bookingMode==='GENERAL_ADMISSION',
                chooseAdmission:key=>pick(keyOf(sections.get(key))),
                announce(){},rendered(){wait.hidden=true;},
                failed(){wait.hidden=false;wait.textContent='3D preview unavailable.';}
            });
            markReal();
        }catch(error){
            console.error(error);
            if(turn===drawing&&!closed){wait.hidden=false;wait.textContent='3D preview unavailable.';}
        }
    }
    function markReal(){
        if(!real||!realLayout)return;
        const chosen={};
        for(const s of realLayout.sections)if(s.bookingMode==='GENERAL_ADMISSION'&&picked.has(StadiumBuilder.blockKey(s.surfaceKey)))chosen[s.clientKey]=1;
        real.state({available:realLayout.seats.map(s=>s.seatId),selected:[],admissions:chosen});
    }
    function show(next){
        if(next===tab)return;
        tab=next;drawing++;
        for(const b of all('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===tab));
        host.model.hidden=tab!=='model';host.real.hidden=tab!=='real';
        get('[data-camera=inside]').hidden=tab!=='real';get('.std-hover').hidden=true;
        if(tab==='real')drawReal();
        else{real?.dispose();real=null;host.real.replaceChildren();get('.std-wait').hidden=!!model;model?.request();}
    }
    function camera(action){
        if(tab==='model')return model?.act(action);
        if(!real)return;
        if(action==='in'||action==='out')real.camera(action==='in'?'zoomIn':'zoomOut');
        else document.getElementById({fit:'fit3',top:'top3',inside:'inside3'}[action])?.click();      // the viewer listens to the buttons of the studio
    }
    function hover(key,run){
        const box=get('.std-hover'),block=key&&blockAt(key);
        box.hidden=!block&&!run;
        if(block)words(box,[[String(block.number),'strong',true],[sideName(block.run.side)],...(block.kind==='none'?[['Empty · click to choose what it sells']]:[...places(sum.of[key]??0),[kinds[block.kind][0]]])]);
        else if(run)words(box,[[sideName(run)],['Click to add a stand here']]);
    }

    // ---- small pictures of the ready stadiums, drawn from their own blocks
    function thumbnails(){
        for(const b of all('[data-preset]')){
            const d=StadiumBuilder.preset(b.dataset.preset),{blocks}=geometry.plan(d),ns='http://www.w3.org/2000/svg',picture=document.createElementNS(ns,'svg');
            const list=blocks.filter(x=>x.kind!=='none').map(x=>[geometry.outline(x),StadiumBuilder.describe(x,d).color]),points=list.flatMap(([p])=>p);
            const X=Math.max(...points.map(p=>Math.abs(p.x)))+4,Z=Math.max(...points.map(p=>Math.abs(p.z)))+4;
            picture.setAttribute('viewBox',[-X,-Z,2*X,2*Z].join(' '));picture.setAttribute('aria-hidden','true');
            const add=(tag,attributes)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);picture.append(e);};
            if(d.track)add('rect',{x:-88.5,y:-46.3,width:177,height:92.6,rx:46.3,fill:'#c98a78'});
            add('rect',{x:-52.5,y:-34,width:105,height:68,fill:'#6b9b4c'});
            for(const [p,color] of list)add('polygon',{points:p.map(q=>q.x.toFixed(1)+','+q.z.toFixed(1)).join(' '),fill:color});
            b.querySelector('i').replaceChildren(picture);
        }
    }

    // ---- events
    form.addEventListener('click',event=>{
        const b=event.target.closest('button');
        if(!b||b.type==='submit'||!design)return;
        const {dataset:d}=b;
        for(const name of ['shape','tiers','preset','kind','width','cut'])if(d[name]!=null)return edits[name](d[name]);
        if(d.side){side=d.side;return paint();}
        if(d.scope){
            scope=d.scope;
            const built=plan.blocks.filter(x=>x.kind!=='none'),from=last??(scope==='all'?(built.find(x=>x.run.side===side)??built[0])?.key:null);
            return from?pick(from):paint();
        }
        if(d.step){
            const list=plan.blocks.map(x=>x.key),at=list.indexOf(last),n=list.length;
            return n?pick(list[at<0?(d.step>0?0:n-1):(at+ +d.step+n)%n]):undefined;
        }
        if(d.view)return show(d.view);
        if(d.camera)return camera(d.camera);
        if(d.do==='undo')travel(past,future);
        else if(d.do==='redo')travel(future,past);
        else if(d.do==='same'){
            anchors={};
            change(x=>{const own=x.sides[side];for(const k of Object.keys(sides))if(k!==side){const from=x.sides[k].blocks;x.sides[k]={...own};if(own.blocks!==from){x.sides[k].blocks=from;recount(x,k,own.blocks);}}anchors={};});
        }else if(d.do)leave();
    });
    form.addEventListener('input',event=>{
        const {name,value,checked}=event.target;
        if(!design)return;
        if(name==='replace')return enable();
        if(name==='track')change(d=>{d.track=checked;});
        else if(name==='roof')change(d=>{d.sides[side].roof=checked;});
        else if(name==='blocks')change(d=>recount(d,side,+value),'blocks/'+side+'/'+started);
        else if(name==='rows')change(d=>{d.sides[side].rows=+value;},'rows/'+side+'/'+started);
        else if(['colour','corner','vip'].includes(name)){
            const key=name==='colour'?side:name;
            change(d=>{const own={...d.colors};if(value===colours[key])delete own[key];else own[key]=value;if(Object.keys(own).length)d.colors=own;else delete d.colors;},'colour/'+key+'/'+started);
        }
    });
    form.addEventListener('change',event=>{if(event.target.type==='range'||event.target.type==='color')started++;});
    form.onsubmit=event=>{
        event.preventDefault();
        if(!design||submit.disabled)return;
        try{onApply(StadiumBuilder.build(geometry,design),geometry);close();}
        catch(error){const box=get('.std-error');box.textContent=error.message;box.hidden=false;box.classList.remove('std-warn');}
    };
    function close(){if(dialog.open)dialog.close();else end();}
    function leave(){
        if(past.length&&!window.confirm(translate('Close the builder without using these changes?')))return;
        close();
    }
    // Shield the studio behind the dialog from Delete, Escape and undo shortcuts.
    dialog.onkeyup=event=>event.stopPropagation();
    dialog.onkeydown=event=>{
        event.stopPropagation();
        const key=event.key.toLowerCase();
        if((event.ctrlKey||event.metaKey)&&(key==='z'||key==='y')){
            event.preventDefault();
            if(key==='y'||event.shiftKey)travel(future,past);else travel(past,future);
        }else if(key==='escape'){
            event.preventDefault();
            if(picked.size)clear();else leave();
        }
    };
    dialog.oncancel=event=>event.preventDefault();
    function end(){
        if(closed)return;
        closed=true;drawing++;clearTimeout(settle);
        document.removeEventListener('adminlanguagechange',relabel);
        real?.dispose();model?.dispose();dialog.remove();
    }
    dialog.onclose=end;
    const labels=()=>({seats:arabic()?'مقاعد':'Seats',sides:Object.fromEntries(Object.entries(sides).map(([k,label])=>[k,translate(label)]))});
    function relabel(){if(design){model?.show(design);paint();}}
    document.addEventListener('adminlanguagechange',relabel);

    document.body.append(dialog);
    dialog.showModal();
    submit.disabled=true;
    (async()=>{
        const wait=get('.std-wait');
        try{
            geometry=await import('/viewer/v1/plugins/custom-stadium-v1.js');
            if(closed)return;
            design=StadiumBuilder.tidy(geometry,initial??StadiumBuilder.preset('olympic'));
            thumbnails();draw();
        }catch(error){
            console.error(error);
            wait.textContent='Could not load the builder. Close it and try again.';
            return;
        }
        try{
            const {openModel}=await import('/js/stadium-model.js?v=3');
            if(closed)return;
            model=openModel(host.model,{geometry,describe:StadiumBuilder.describe,labels,choose,hover});
            wait.hidden=true;
            model.show(design);paint();
        }catch(error){
            console.error(error);
            wait.textContent='3D is not available in this browser. The settings still work.';
        }
    })();
    return {close,get design(){return design;}};
}
