// Geometry on the canvas is in metres. Only horizontal coordinates travel in
// layout pixels. A light's z/tz are heights in metres in both representations.
const maxLights=6,maxOverrides=500;
const own=(map,key)=>map&&Object.hasOwn(map,key)?map[key]:undefined;
const round=v=>Math.round(v*100)/100;
const initialMaterial=()=>({
    chair:'velvet',upholstery:'#94203d',frame:'gold',table:'satin',cloth:'#e8c999',
    flowers:true,settings:true,candles:true
});
const mapSpot=(spot,convert)=>{
    const [x,y]=convert([spot.x,spot.y]),[tx,ty]=convert([spot.tx,spot.ty]);
    return {...spot,x,y,tx,ty};
};

// The working copy uses stable slot keys, so changing a section name never
// loses its material. A split section passes its finish to every saved piece.
export function readFinishes(saved,point,blocks){
    const sections={},chairs=[],tables=[];
    for(const {slots} of blocks)for(const {key,source,seats,objects} of slots){
        if(source&&own(saved.sections,source.name))sections[key]={...saved.sections[source.name]};
        for(const {label} of seats)if(own(saved.seats,label))chairs.push([label,{...saved.seats[label]}]);
        for(const {tableKey} of objects)if(own(saved.tables,tableKey))tables.push([tableKey,{...saved.tables[tableKey]}]);
    }
    return {base:{...saved.base},sections,seats:Object.fromEntries(chairs),tables:Object.fromEntries(tables),
        lights:(saved.lights||[]).map(l=>mapSpot(l,point))};
}
// A printed number can change in the precision tool. Keep edits attached to
// the original chair until the new label is actually written to inventory.
function savedItems(entry,kind){
    if(!entry?.linked?.same||!['num','table'].includes(entry.kind))return [];
    if(kind==='tables')return entry.linked.originalTables.map(t=>[t.tableKey,t.label||t.tableKey]);
    return entry.live.map(s=>{
        const original=entry.linked.originalSeats[s.index].label;
        return [original,s.label||original];
    });
}
export function sceneFinishes(draft,xy,entries){
    const sections=[],seats=[],tables=[];
    for(const e of entries){
        const finish=own(draft.sections,e.sourceKey??e.key);
        if(finish&&e.kind!=='void')sections.push([e.name.trim(),{...finish}]);
        for(const [id,label] of savedItems(e,'seats'))if(own(draft.seats,id))seats.push([label,{...draft.seats[id]}]);
        for(const [id] of savedItems(e,'tables'))if(own(draft.tables,id))tables.push([id,{...draft.tables[id]}]);
    }
    if(seats.length>maxOverrides||tables.length>maxOverrides)throw Error('يمكن تخصيص 500 كرسي و500 طاولة بشكل فردي. طبّق الخامات على القسم كاملًا للبقية.');
    const lights=draft.lights.map((light,i)=>mapSpot(light,p=>{
        const {x,y}=xy(p);
        if(![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=12000)){
            throw Error('راجع موقع الكشّاف '+(i+1)+' وهدفه بعد تغيير حدود القاعة.');
        }
        return [x,y];
    }));
    return {base:{...draft.base},sections:Object.fromEntries(sections),lights,
        ...(seats.length?{seats:Object.fromEntries(seats)}:{}),
        ...(tables.length?{tables:Object.fromEntries(tables)}:{})};
}

const number=(key,name,min,max)=>'<label>'+name+'<input type="number" dir="ltr" data-pos="'+key+'" min="'+min+'" max="'+max+'" step="0.01"></label>';
const position=target=>'<div class="finish-position">'+
    number(target+'x','X',-100,100)+number(target+'y','Y',-100,100)+
    number(target+'z','الارتفاع',target?0:.1,20)+'</div>';
const range=(key,name,min,max,step)=>'<div><label for="spot-'+key+'">'+name+'<b dir="ltr"></b></label>'+
    '<input type="range" id="spot-'+key+'" data-beam="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'"></div>';
const swatches=(key,colors)=>'<div class="finish-palette">'+colors.map(([name,hex])=>
    '<button type="button" data-swatch="'+key+'" value="'+hex+'" aria-label="'+name+'"><i style="background:'+hex+'"></i></button>').join('')+'</div>';
const editor=`
<label class="setting"><input type="checkbox" data-enable>تخصيص الأثاث والإضاءة</label>
<div data-options hidden>
  <div class="hb-r"><button type="button" data-page="furniture">الأثاث</button><button type="button" data-page="spots">الكشّافات</button></div>
  <div data-furniture>
    <label>تطبيق الخامات على<select data-scope></select></label>
    <p class="sub" data-first hidden>احفظ القسم أولًا لتخصيص خامة كرسي أو طاولة بعينها.</p>
    <div data-mode-picker hidden>
      <select data-level aria-label="نطاق التخصيص"></select>
      <select data-piece aria-label="الكرسي أو الطاولة"></select>
    </div>
    <button type="button" data-inherit class="wide">استعادة خامات القاعة</button>
    <div data-chair-fields>
    <h3>الكرسي</h3>
    <div class="finish-pair">
      <select aria-label="تنجيد الكرسي" data-prop="chair"><option value="velvet">مخمل</option><option value="leather">جلد</option><option value="weave">قماش منسوج</option></select>
      <input type="color" data-prop="upholstery" aria-label="لون التنجيد">
    </div>
    ${swatches('upholstery',[['عنابي','#94203d'],['زمردي','#124e57'],['كحلي','#213966'],['برقوقي','#53305d'],['بيج','#d9c3a4'],['فحمي','#2a282e']])}
    <label>الإطار<select data-prop="frame"><option value="gold">ذهبي مصقول</option><option value="chrome">فضي لامع</option><option value="walnut">خشب جوز</option><option value="black">أسود مطفي</option></select></label>
    <p class="sub">الإطار المزخرف لكراسي الطاولات والمقاعد ذات الظهر الدائري. بقية المقاعد تحتفظ بشكلها.</p>
    </div>
    <div data-table-fields>
    <h3>مفرش الطاولة</h3>
    <div class="finish-pair">
      <select aria-label="خامة المفرش" data-prop="table"><option value="satin">ساتان</option><option value="linen">كتان</option><option value="damask">داماسك منقوش</option></select>
      <input type="color" data-prop="cloth" aria-label="لون المفرش">
    </div>
    ${swatches('cloth',[['شمبانيا','#e8c999'],['عاجي','#f7f0e5'],['خمري','#881c32'],['بترولي','#155451'],['أزرق داكن','#233252'],['بني','#443537']])}
    <label class="setting"><input type="checkbox" data-prop="flowers">الورد</label>
    <label class="setting"><input type="checkbox" data-prop="settings">أدوات المائدة</label>
    <label class="setting"><input type="checkbox" data-prop="candles">الشموع</label>
    </div>
  </div>
  <div data-spots hidden>
    <div class="hb-r"><button type="button" data-new>+ كشّاف</button><button type="button" data-remove>إزالة المحدّد</button></div>
    <p class="sub" data-limit></p>
    <div data-light>
      <select data-index aria-label="الكشّاف المحدّد"></select>
      <div class="hb-r"><button type="button" data-pick="source">حدّد موقعه</button><button type="button" data-pick="target">وجّه الضوء</button></div>
      <p class="sub" data-tip aria-live="polite"></p>
      <div class="hb-g">${range('power','الشدة',0,100,1)}${range('angle','زاوية الشعاع',10,70,1)}${range('temp','حرارة اللون',2300,7500,100)}</div>
      <details><summary>الإحداثيات بالمتر</summary>
        <h3>موقع الكشّاف</h3>${position('')}
        <h3>نقطة التوجيه</h3>${position('t')}
      </details>
    </div>
  </div>
</div>`;

export function finishControls({panel,canvas,state,refresh,lightChange=refresh,draw,tip,room}){
    const box=document.createElement('div');
    box.className='hall-finishes';box.innerHTML=editor;panel.prepend(box);
    box.addEventListener('click',e=>e.stopPropagation());
    const get=key=>box.querySelector('[data-'+key+']'),all=key=>box.querySelectorAll('[data-'+key+']');
    const scope=get('scope'),index=get('index'),level=get('level'),piece=get('piece');
    let page='furniture',aim='',active=0,entries=[];
    const current=()=>state.finishes?.lights[active];
    const marker=document.createElementNS('http://www.w3.org/2000/svg','svg');
    marker.setAttribute('class','finish-guide');marker.setAttribute('aria-hidden','true');
    marker.innerHTML='<line stroke="#4925ed" stroke-width="2" stroke-dasharray="6 4"/><circle r="6" fill="#ffb52c" stroke="white" stroke-width="2"/><circle r="9" fill="none" stroke="#542eff" stroke-width="2"/><circle r="4" fill="white" stroke="#542eff"/>';
    canvas.after(marker);

    function picking(mode){
        aim=mode;
        for(const b of all('pick'))b.setAttribute('aria-pressed',String(b.dataset.pick===mode));
        get('tip').textContent=mode==='target'?'اضغط على المسرح أو المقعد أو أي نقطة داخل القاعة.':
            mode==='source'?'اضغط على المخطط لتحديد موضع الكشّاف فوقه.':'اختر موضع الكشّاف أو هدفه من المخطط. الدائرة البنفسجية هي الهدف.';
        canvas.classList.toggle('finish-pick',!!aim);
    }
    function syncLights(){
        const lights=state.finishes.lights;
        active=Math.max(0,Math.min(active,lights.length-1));
        get('new').disabled=lights.length>=maxLights;
        get('limit').textContent='الكشّافات الموجّهة '+lights.length+' من '+maxLights;
        get('remove').disabled=get('light').hidden=!lights.length;
        if(!lights.length){picking('');return}
        if(lights.length!==index.options.length)index.replaceChildren(...lights.map((l,i)=>new Option('كشّاف '+(i+1),String(i))));
        index.value=String(active);
        const light=current();
        for(const f of all('beam')){
            const key=f.dataset.beam;
            f.value=light[key];
            f.previousElementSibling.querySelector('b').textContent=light[key]+({angle:'°',power:'%',temp:' K'})[key];
        }
        for(const f of all('pos'))f.value=round(light[f.dataset.pos]);
    }
    function selection(){
        const f=state.finishes,kind=level.value||'sections',item=kind!=='sections';
        const id=item?piece.value:scope.value;
        const override=own(f[kind],id);
        return {kind,id,override,material:override||own(f.sections,scope.value)||f.base};
    }
    function syncMaterial(){
        const {kind,override,material}=selection();
        get('inherit').hidden=!override;
        get('inherit').textContent=kind==='sections'?'استعادة خامات القاعة':'اتّباع خامات القسم';
        get('chair-fields').hidden=kind==='tables';
        get('table-fields').hidden=kind==='seats';
        for(const field of all('prop')){
            const value=material[field.dataset.prop];
            if(field.type==='checkbox')field.checked=value;else field.value=value;
        }
        for(const b of all('swatch'))b.setAttribute('aria-pressed',String(b.value===material[b.dataset.swatch].toLowerCase()));
    }
    function options(select,choices){
        const current=select.value;
        if(select.options.length!==choices.length||choices.some(([k,v],i)=>select.options[i].value!==k||select.options[i].text!==v)){
            select.replaceChildren(...choices.map(([k,v])=>new Option(v,k,false,k===current)));
        }
    }
    function syncScope(){
        const e=entries.find(a=>a.key===scope.value),saved=e?.linked?.same;
        get('first').hidden=!e||saved;
        get('mode-picker').hidden=!saved;
        const choices=[['sections','القسم كاملًا']];
        if(saved&&e.live.length)choices.push(['seats','كرسي واحد']);
        if(saved&&e.linked.originalTables.length)choices.push(['tables','طاولة واحدة']);
        options(level,choices);
        piece.hidden=level.value==='sections';
        if(!piece.hidden)options(piece,savedItems(e,level.value));
        syncMaterial();
    }
    function sync(list){
        entries=list;
        if(!state.finishes||state.tab!=='look')picking('');
        get('enable').checked=!!state.finishes;
        get('options').hidden=!state.finishes;
        if(!state.finishes||state.tab!=='look')return;
        for(const b of all('page'))b.setAttribute('aria-pressed',String(page===b.dataset.page));
        get('furniture').hidden=page!=='furniture';get('spots').hidden=page!=='spots';
        if(page==='spots')return syncLights();
        const choices=entries.filter(e=>e.kind==='num'||e.kind==='table');
        options(scope,[['','القاعة كاملة'],...choices.map(e=>[e.key,e.name])]);
        syncScope();
    }
    function updateMaterial(key,value){
        const f=state.finishes,{kind,id,override,material}=selection();
        if(id){
            if(!override&&kind!=='sections'&&Object.keys(f[kind]||{}).length>=maxOverrides&&
                entries.flatMap(e=>savedItems(e,kind)).filter(([k])=>own(f[kind],k)).length>=maxOverrides){
                tip('بلغت حد 500 تخصيص فردي لهذا النوع. طبّق الخامة على القسم أو أزل تخصيصًا سابقًا.');
                syncMaterial();return;
            }
            // Computed keys also work for a seat literally named "__proto__".
            f[kind]={...f[kind],[id]:{...material,[key]:value}};
        }else f.base[key]=value;
        refresh();
    }
    get('enable').onchange=e=>{
        if(e.target.checked)state.finishes={base:initialMaterial(),sections:{},lights:[]};
        else delete state.finishes;
        refresh();
    };
    scope.onchange=()=>{level.value='sections';syncScope()};
    level.onchange=syncScope;
    piece.onchange=syncMaterial;
    for(const field of all('prop'))field.onchange=()=>updateMaterial(field.dataset.prop,field.type==='checkbox'?field.checked:field.value);
    for(const b of all('swatch'))b.onclick=()=>updateMaterial(b.dataset.swatch,b.value);
    get('inherit').onclick=()=>{const {kind,id}=selection();delete state.finishes[kind][id];refresh()};
    for(const b of all('page'))b.onclick=()=>{page=b.dataset.page;picking('');sync(entries);draw()};
    index.onchange=()=>{active=+index.value;picking('');syncLights();draw()};
    get('new').onclick=()=>{
        const lights=state.finishes.lights;
        if(lights.length>=maxLights)return;
        const {center,height,stage}=room();
        active=lights.length;
        lights.push({x:round(center[0]),y:round(center[1]),z:round(height-.15),
            tx:round(stage?.x??center[0]),ty:round(stage?.z??center[1]),tz:stage?1.1:0,
            power:75,angle:36,temp:3500});
        picking('target');refresh();
    };
    get('remove').onclick=()=>{state.finishes.lights.splice(active,1);picking('');refresh()};
    for(const b of all('pick'))b.onclick=()=>picking(aim===b.dataset.pick?'':b.dataset.pick);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&aim)picking('')});
    for(const f of all('beam'))f.oninput=()=>{current()[f.dataset.beam]=f.valueAsNumber;syncLights();lightChange()};
    for(const f of all('pos'))f.onchange=()=>{
        const key=f.dataset.pos,l=current(),next={...l,[key]:f.valueAsNumber};
        const {height,within}=room(),x=key.startsWith('t')?next.tx:next.x,y=key.startsWith('t')?next.ty:next.y;
        if(!Number.isFinite(next[key])||!f.validity.valid||next.z>height||next.tz>height||!within(x,y)){
            tip('اختر موقعًا داخل القاعة وارتفاعًا ضمن سقفها.');syncLights();return;
        }
        l[key]=next[key];refresh();
    };
    function place(e,findPoint){
        if(!aim||!current())return false;
        const p=findPoint(e,aim==='target');
        if(!p||!room().within(p.x,p.z)){tip('حدّد نقطة داخل حدود القاعة.');return true}
        if(aim==='source')Object.assign(current(),{x:round(p.x),y:round(p.z)});
        else Object.assign(current(),{tx:round(p.x),ty:round(p.z),tz:Math.max(0,round(p.y))});
        picking('');refresh();return true;
    }
    function guide(project){
        const light=current();
        const show=project&&state.tab==='look'&&page==='spots'&&light;
        marker.style.display=show?'':'none';
        if(!show)return;
        const a=project(light.x,light.z,light.y),b=project(light.tx,light.tz,light.ty);
        const [line,source,target,pin]=marker.children;
        for(const [key,value] of Object.entries({x1:a[0],y1:a[1],x2:b[0],y2:b[1]}))line.setAttribute(key,value);
        for(const item of [source,target,pin]){
            const p=item===source?a:b;item.setAttribute('cx',p[0]);item.setAttribute('cy',p[1]);
        }
    }
    return {sync,place,guide};
}
