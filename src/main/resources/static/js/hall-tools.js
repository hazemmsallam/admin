import {bounds,emptyEdits,identity,project,validateEdits,wrap} from './hall-precision.js';
import {hallGuides,paintGuides,sectionFrames,snapRadius} from './hall-alignment.js';

const slotId = e => e.spec?'S'+Number(e.zone.slice(1)).toString(36).toUpperCase()+'-'+(e.column+1):e.zone[0].toUpperCase()+e.band.toString(36).toUpperCase()+e.column.toString(36).toUpperCase();
const limit=(n,a,b)=>Math.min(b,Math.max(a,n));
const rounded=n=>Math.round(n*100)/100;
export function fineTune({entries,focusKey,state,line,stagePoints,names,clear,onApply,mode,guidesOn=true}){
    const dialog=document.createElement('dialog');
    dialog.id='fineHall';
    dialog.dir='rtl';
    dialog.innerHTML=`<div class="fine-layout">
    <div class="fine-top"><strong>التعديل الدقيق</strong><span id="fineSummary"></span><button id="fineCancel">إلغاء</button><button class="fine-main" id="fineApply">تطبيق على المخطط</button></div>
    <div class="fine-panel">
        <label>السطح<select id="fineZone"></select></label>
        <label>القسم<select id="fineSlot"></select></label>
        <div id="fineModes"><button data-scope="surface">سطح</button><button data-scope="section">قسم</button><button data-scope="seat">كرسي</button><button data-scope="row">صف</button><button data-scope="col">عمود</button></div>
        <p id="fineHint"></p>
        <div class="fine-pair"><label>أفقي (م)<input type="number" min="-100" max="100" step=".05" id="dx"></label><label>رأسي (م)<input type="number" min="-100" max="100" step=".05" id="dz"></label></div>
        <label>الدوران بالدرجات<input type="number" id="turn" min="-180" max="180" step="5"></label>
        <div id="fineShape">
          <div class="fine-pair"><label>العرض %<input type="number" min="20" max="400" id="sx"></label><label>العمق %<input type="number" min="20" max="400" id="sz"></label></div>
          <label>ميل الجانبين %<input type="range" id="taper" min="-75" max="75"></label>
        </div>
        <button id="fineRemove">إزالة المحدّد</button>
        <button id="fineReset">إعادة ضبط المحدّد</button>
        <div id="fineNum"><h3>ترقيم القسم</h3>
          <div class="fine-pair"><label>بادئة<input id="prefix" maxlength="8"></label><label>ابدأ من<input type="number" min="1" max="99999" id="first"></label></div>
          <select id="axis" aria-label="اتجاه العد"><option value="h">أفقي · صفًا صفًا</option><option value="v">عمودي · عمودًا عمودًا</option></select>
          <select id="origin" aria-label="أول كرسي"><option value="fl">الأمام من اليسار</option><option value="fr">الأمام من اليمين</option><option value="bl">الخلف من اليسار</option><option value="br">الخلف من اليمين</option></select>
          <div class="fine-pair"><button id="renumber">معاينة الترقيم</button><button id="defaultNum">الترقيم العادي</button></div>
        </div>
    </div>
    <div class="fine-map"><svg xmlns="http://www.w3.org/2000/svg" aria-label="مخطط التحرير"></svg>
    <button id="fineZoom">تكبير القسم</button><output role="status" id="fineWarning"></output></div></div>`;
    document.body.append(dialog);
    const $=id=>dialog.querySelector('#'+id),svg=dialog.querySelector('svg');
    const edits=structuredClone(state.precision||emptyEdits());
    const room=bounds(line);
    let scope=mode, key=focusKey||entries[0].key, seat, drag, zoom=false, data, e, view, guides;
    function options(select,items,value){
        select.replaceChildren(...items.map(([id,name])=>new Option(name,id)));
        select.value=value;
    }
    const group=()=>e.all.filter(s=>scope==='row'?s.row===seat.row:scope==='col'?s.grid===seat.grid:s.id===seat.id);
    const shape=()=>scope==='section'||scope==='surface';
    const shapeKey=()=>scope==='section'?key:e.zone;
    const current=()=>shape()?edits.shapes[shapeKey()]||identity():edits.chairs[seat.id]||{dx:0,dz:0,turn:0};
    function delta(field,amount){
        const change=obj=>{
            const value=obj[field]+amount;
            obj[field]=field==='turn'?wrap(value):rounded(limit(value,-100,100));
        };
        if(shape())change(edits.shapes[shapeKey()]??=identity());
        else for(const s of group())change(edits.chairs[s.id]??={dx:0,dz:0,turn:0});
    }
    const nodes=(tag,attrs,text)=>{
        const node=document.createElementNS(svg.namespaceURI,tag);
        for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
        if(text!=null)node.textContent=text;
        svg.append(node);
        return node;
    };
    function draw(refit=false,reset=false){
        data=project(entries,edits); e=data.find(a=>a.key===key);
        const canEdit=e.kind==='num';
        if(!canEdit&&!shape())scope='section';
        if(e.kind==='void')scope='surface';
        seat=e.all.find(s=>s.id===seat?.id)||e.all[0];
        if(reset){
            pending=false;
            options($('fineZone'),[...new Set(data.map(a=>a.zone))].map(z=>[z,names[z]]),e.zone);
            options($('fineSlot'),data.filter(a=>a.zone===e.zone).map(a=>[a.key,a.name+(a.kind==='void'?' · متاح':'')]),key);
            const n=edits.numbers[key];
            $('prefix').value=n?.prefix||slotId(e);$('first').value=n?.first||1;
            $('axis').value=n?.vertical?'v':'h';$('origin').value=(n?.back?'b':'f')+(n?.right?'r':'l');
        }
        for(const b of dialog.querySelectorAll('[data-scope]')){
            b.setAttribute('aria-pressed',b.dataset.scope===scope);
            b.disabled=b.dataset.scope==='section'?e.kind==='void':b.dataset.scope!=='surface'&&!canEdit;
        }
        const selected=new Set(shape()?[]:group().map(s=>s.id));
        $('fineNum').hidden=!canEdit;$('fineShape').hidden=!shape();$('fineRemove').hidden=shape();
        $('fineRemove').textContent=seat?.removed?'استعادة المحدّد':'إزالة المحدّد';
        $('fineHint').textContent=shape()?'اسحب الدوائر البنفسجية لتعديل الزوايا، أو اسحب المساحة لنقلها. ض و ث للدوران.':'حدّد كرسيًا واسحب لتحريك التحديد. الأسهم للتحريك ٥ سم. الدوائر المفرّغة مقاعد محذوفة.';
        $('fineSummary').textContent=e.name+' · '+e.count+(e.kind==='ga'?' دخول عام':' مقعد')
            +(e.kind==='table'?' · '+e.tabs+' طاولة'+(e.arrangeTables?' من '+e.limit:''):'')+(shape()?'':' · محدّد '+selected.size);
        const t=current();
        for(const f of ['dx','dz','turn','sx','sz','taper'])$(f).value=rounded((t[f]??0)*(f==='sx'||f==='sz'?100:1));
        if(refit||!view){
            view=bounds(zoom?(scope==='surface'?e.surface.handles:shape()?e.handles:e.polygon):line);
            const pad=zoom?1:2;
            svg.setAttribute('viewBox',[view.x-pad,view.z-pad,view.w+pad*2,view.h+pad*2].join(' '));
        }
        svg.replaceChildren();
        const polygon=(p,fill,stroke,k)=>nodes('polygon',{points:p.map(pair=>pair.join(',')).join(' '),fill,stroke,'stroke-width':.055,...(k?{'data-key':k}:{})});
        const outline=polygon(line,'#fff','#b4bbcd');
        if(stagePoints.length)polygon(stagePoints,'#30364c','#30364c');
        for(const a of data){
            const active=scope==='surface'?e.zone===a.zone:key===a.key;
            polygon(a.polygon,active?'#eae6ff':a.kind==='void'?'#fafafa':'#f1f3f8',active?'#6850d7':'#ccd4df',a.key);
            a.tablePlaces.forEach(([x,,z,angle],i)=>{
                const old=a.linked?.originalTables[i];
                const w=(old?.layoutWidth??a.tableWidth)/24,d=(old?.layoutDepth??a.tableWidth)/24;
                const style={fill:'#4b8580','data-key':a.key};
                if(old&&old.shape!=='CIRCLE')nodes('rect',{x:x-w/2,y:z-d/2,width:w,height:d,
                    transform:'rotate('+(-angle*180/Math.PI)+' '+x+' '+z+')',...style});
                else nodes('circle',{cx:x,cy:z,r:w/2,...style});
            });
            for(const s of a.all){
                const [x,,z,r]=s.p,chosen=selected.has(s.id),color=chosen?'#d74916':active?'#5142bc':'#8692a7';
                const attr={'data-key':a.key,'data-seat':s.id};
                nodes('circle',{cx:x,cy:z,r:.213,fill:s.removed?'white':color,stroke:color,'stroke-width':.035,...attr});
                if(a.key===key&&!s.removed&&canEdit){
                    nodes('line',{x1:x,y1:z,x2:x+Math.sin(r)*.27,y2:z+Math.cos(r)*.27,stroke:color,'stroke-width':.05,...attr});
                    if(zoom||view.w<18)nodes('text',{x,y:z+.055,fill:'white','font-size':.16,'text-anchor':'middle',...attr},s.label?.split('-').pop()||s.col+1);
                }
            }
        }
        if(shape()){
            if(guidesOn){
                guides=sectionFrames(data,e,scope==='surface',stagePoints);
                nodes('clipPath',{id:'fineRoomClip'}).append(outline.cloneNode(false));
                const layer=nodes('g',{'pointer-events':'none','aria-hidden':'true','class':'fine-guides',opacity:'.8','clip-path':'url(#fineRoomClip)'});
                paintGuides(layer,hallGuides(room,guides.active,guides.peers).lines);
                $('fineHint').textContent+=' الأخضر للمحاذاة. اضغط Alt للتحريك الحر.';
            }
            const corners=scope==='surface'?e.surface.handles:e.handles;
            const r=Math.max(.14,Math.max(view.w,view.h)*.013);
            nodes('polygon',{points:corners.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#6345ed','stroke-width':r*.14,'stroke-dasharray':r*.55,'pointer-events':'none'});
            corners.forEach(([cx,cy],i)=>nodes('circle',{cx,cy,r,fill:'#6143de',stroke:'#fff','stroke-width':r*.23,'data-key':key,'data-corner':i,style:'cursor:move'}));
        }
        $('fineZoom').textContent=zoom?'عرض القاعة':scope==='surface'?'تكبير السطح':'تكبير القسم';
        try{validateEdits(data,edits,clear,line);$('fineWarning').textContent='';$('fineApply').disabled=false}
        catch(err){$('fineWarning').textContent=err.message;$('fineApply').disabled=true}
    }
    const choose=k=>{key=k;seat=null;draw(true,true)};
    $('fineZone').onchange=ev=>choose(data.find(a=>a.zone===ev.target.value).key);
    $('fineSlot').onchange=ev=>choose(ev.target.value);
    $('fineZoom').onclick=()=>{zoom=!zoom;draw(true)};
    for(const b of dialog.querySelectorAll('[data-scope]'))b.onclick=()=>{scope=b.dataset.scope;zoom=!shape();draw(true)};
    for(const f of ['dx','dz','turn','sx','sz','taper']){
        $(f).addEventListener(f==='taper'?'input':'change',()=>{
            const value=limit(Number($(f).value),+$(f).min,+$(f).max);
            if(['dx','dz','turn'].includes(f))delta(f,value-current()[f]);
            else (edits.shapes[shapeKey()]??=identity())[f]=value/(f==='taper'?1:100);
            draw();
        });
    }
    $('fineReset').onclick=()=>{
        if(shape())delete edits.shapes[shapeKey()];
        else for(const s of group())delete edits.chairs[s.id];
        draw(true);
    };
    $('fineRemove').onclick=()=>{
        for(const s of group())(edits.chairs[s.id]??={dx:0,dz:0,turn:0}).removed=!seat.removed;
        draw();
    };
    let pending=false;
    for(const f of ['prefix','first','origin','axis'])$(f).oninput=()=>{pending=true};
    $('renumber').onclick=()=>{
        const prefix=$('prefix').value.trim(), first=Number($('first').value), from=$('origin').value;
        if(!prefix||first<1||first>99999||!Number.isInteger(first)){$('fineWarning').textContent='أدخل بادئة ورقم بداية صحيحًا.';return}
        edits.numbers[key]={prefix,first,vertical:$('axis').value==='v',back:from[0]==='b',right:from[1]==='r'};
        pending=false;zoom=true;draw(true);
    };
    $('defaultNum').onclick=()=>{pending=false;delete edits.numbers[key];draw(false,true)};
    const point=ev=>new DOMPoint(ev.clientX,ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
    svg.onpointerdown=ev=>{
        const {key:k,seat:id}=ev.target.dataset;
        if(!k||ev.button!==0)return;
        const changed=k!==key;
        key=k;seat=data.find(a=>a.key===key).all.find(s=>s.id===id);
        draw(false,changed);
        if(!shape()&&!id)return;
        drag={p:point(ev),corner:ev.target.dataset.corner};
        if(guidesOn&&shape()&&drag.corner==null){
            const r=snapRadius(svg.getScreenCTM().a);
            drag.guides=guides;drag.tolerance={x:r,z:r};
            drag.start={dx:current().dx,dz:current().dz};
        }
        svg.setPointerCapture(ev.pointerId);
    };
    svg.onpointermove=ev=>{
        if(!drag)return;
        const p=point(ev);
        const dx=p.x-drag.p.x,dz=p.y-drag.p.y;
        if(drag.corner!=null){
            const t=edits.shapes[shapeKey()]??=identity(),a=t.turn*Math.PI/180;
            const offset=(t.corners??=Array.from({length:4},()=>({x:0,z:0})))[drag.corner];
            offset.x=rounded(limit(offset.x+dx*Math.cos(a)+dz*Math.sin(a),-100,100));
            offset.z=rounded(limit(offset.z-dx*Math.sin(a)+dz*Math.cos(a),-100,100));
        }else if(drag.guides){
            // Always use the pointer-down position so snapping never accumulates.
            const {active,peers}=drag.guides;
            const moving={...active,x:active.x+dx,z:active.z+dz};
            const snap=hallGuides(room,moving,peers,ev.altKey?{}:drag.tolerance);
            delta('dx',drag.start.dx+dx+snap.dx-current().dx);
            delta('dz',drag.start.dz+dz+snap.dz-current().dz);
        }else{
            delta('dx',dx);delta('dz',dz);
        }
        if(!drag.guides)drag.p=p;
        draw();
    };
    svg.onlostpointercapture=svg.onpointerup=svg.onpointercancel=()=>{drag=null};
    dialog.onkeydown=ev=>{
        if(ev.target.matches('input,select'))return;
        const cmd=({ArrowLeft:['dx',-.05],ArrowRight:['dx',.05],ArrowUp:['dz',-.05],ArrowDown:['dz',.05],KeyQ:['turn',-5],KeyE:['turn',5]})[ev.code];
        if(cmd){ev.preventDefault();delta(...cmd);draw()}
    };
    $('fineCancel').onclick=()=>dialog.close();
    $('fineApply').onclick=()=>{
        if(pending)$('renumber').click();
        if(pending||$('fineApply').disabled)return;
        onApply(edits,key);dialog.close();
    };
    dialog.onclose=()=>dialog.remove();
    draw(true,true);dialog.showModal();
}
