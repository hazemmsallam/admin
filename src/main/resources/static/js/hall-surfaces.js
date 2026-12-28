// A surface owns its geometry and available slots. Explicit subdivisions survive as empty sections until filled.
export const surfaceTypes={flat:'أرضية مسطّحة',tiered:'مدرّج مستقيم',curved:'مدرّج مقوّس'};
export const isDynamic=key=>/^s[1-9]\d{0,5}$/.test(key);
export function surfaceBands(key,s,rowDepth){
    const curved=s.type==='curved',angle=s.angle*Math.PI/180,c=Math.cos(angle),sin=Math.sin(angle);
    const radius=Math.max(4,s.width*.85),depth=s.rows*rowDepth;
    const at=(m,d)=>{
        let u=m,v=d-depth/2;
        if(curved){
            const r=radius+d,a=m/r;
            u=r*Math.sin(a);
            v=r*Math.cos(a)-radius-depth/2;
        }
        return [s.x+c*u+sin*v,s.z-sin*u+c*v];
    };
    const range=d=>{
        const half=s.width*.5*(curved?1+d/radius:1);
        return [-half,half];
    };
    const flat=s.type==='flat';
    return Array.from({length:s.cols},(_,i)=>[key,0,i,s.cols,0,s.rows,
        flat&&!s.structure?0:s.baseCm/100,flat?0:s.riseCm/100,at,range,s]);
}
// Old flat drafts carried a hidden first-step default. Only explicit mounts raise them.
export function mountError(structure,baseCm){
    if(!['SOLID','SUSPENDED'].includes(structure))return 'اختر نوع البناء.';
    if(structure==='SUSPENDED'&&baseCm<50)return 'ارفع السطح المعلّق إلى 50 سم على الأقل لترك فراغ تحت البلاطة.';
}
export function surfaceError(s){
    const error=s.structure&&mountError(s.structure,s.baseCm);
    if(error)return error;
    if(!s.name.trim())return 'أدخل اسمًا للسطح.';
    if(s.width<s.cols*2)return 'يلزم متران على الأقل لكل قسم. وسّع السطح أو قلّل عدد الأقسام.';
    if(s.type!=='flat'&&(s.baseCm+(s.rows-1)*s.riseCm>1250||
       Math.round(s.baseCm*.24)+(s.rows-1)*Math.round(s.riseCm*.24)>300))
        return 'ارتفاع آخر درجة يتجاوز حدّ العرض. قلّل عدد الدرجات أو ارتفاعها.';
}
function bounds(points){
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    return [Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
}
// Search from the front toward the back. Avoid the entire footprint of a surface,
// including vacant slots and the lanes separating occupied slots.
export function placeSurface(spec,entries,outline,clear,step){
    const occupied=new Map();
    for(const e of entries){
        if(!occupied.has(e.zone))occupied.set(e.zone,[]);
        occupied.get(e.zone).push(...e.polygon);
    }
    const boxes=Array.from(occupied.values(),bounds);
    const [x0,z0,x1,z1]=bounds(outline);
    const [,,,,,,,,at,range]=surfaceBands('probe',{...spec,x:0,z:0},step)[0];
    const points=[];
    for(let row=0;row<=spec.rows;row++){
        const d=row*step,[l,r]=range(d),n=Math.ceil(r-l);
        for(let j=0;j<=n;j++)points.push(at(l+(r-l)*j/n,d));
    }
    const [l,f,r,b]=bounds(points);
    const positions=[];
    for(let z=z0-f+.4;z<=z1-b-.3;z+=.5)for(let x=x0-l+.4;x<=x1-r-.3;x+=.5){
        if(boxes.some(([a,c,u,v])=>x+l<u+.4&&x+r>a-.4&&z+f<v+.4&&z+b>c-.4))continue;
        positions.push([x,z]);
    }
    for(const [x,z] of positions){
        if(points.every(([u,v])=>clear(x+u,z+v,.25)))
            return {x:Math.round(x*100)/100,z:Math.round(z*100)/100};
    }
    return null;
}
export function nextSurface(state,active){
    const id=Math.max(state.lastSurface||0,0,...Object.keys(state.surfaces||{}).map(k=>Number(k.slice(1))))+1;
    if(active.length>=500||id>999999)throw Error('وصل التصميم إلى الحد الأعلى للسطوح.');
    return 's'+id;
}
export function forgetSurface(state,key){
    const belongs=k=>k.startsWith(key+'-');
    const changes=state.precision;
    for(const group of [state.kindOf,state.info,state.locks,changes.shapes,changes.chairs,changes.numbers]){
        for(const k in group)if(belongs(k)||k===key)delete group[k];
    }
    delete state.surfaces[key];
}
export function surfaceControls(host){
    const choices=Object.entries(surfaceTypes).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('');
    host.insertAdjacentHTML('afterbegin',`
    <div class="surface-create"><button class="fine-main wide" id="newSurface">＋ إضافة سطح</button></div>
    <div id="surfaceFields" hidden>
        <h3 id="surfaceTitle"></h3>
        <label class="field">الاسم<input id="surfaceName" maxlength="50"></label>
        <div id="surfaceGrid">
        <label class="field">النوع<select id="surfaceType">${choices}</select></label>
        <label class="field">العرض (م)<input id="surfaceWidth" type="number" min="2" max="100" step=".1"></label>
        <label class="field"><span id="rowTitle">الصفوف</span><input id="surfaceRows" type="number" min="1" max="30" step="1"></label>
        <label class="field">أقسام بالعرض<input id="surfaceCols" type="number" min="1" max="24" step="1"></label>
        <div id="surfaceTiers">
            <label class="field">ارتفاع الدرجة (سم)<input id="surfaceRise" type="number" min="5" max="60"></label>
        </div>
        </div>
        <label class="field">نوع البناء<select id="surfaceStructure"><option value="SOLID">مصمت</option><option value="SUSPENDED">معلّق (بلكونة)</option></select></label>
        <label class="field">ارتفاع السطح عن الأرض (سم)<input id="surfaceBase" type="number" min="0" max="833" step="1"></label>
        <p class="sub" id="surfaceMountHint"></p>
        <p class="sub" id="surfaceDepth"></p>
        <p class="surface-error" role="alert" id="surfaceError" hidden></p>
        <div class="surface-pair"><button class="fine-main" id="applySurface">إضافة</button><button id="cancelSurface">إلغاء</button></div>
    </div>
    <div id="sList"></div>
    <div id="surfaceActions" hidden>
        <h3 id="surfaceSelected"></h3>
        <button id="fineSurface" class="wide">تعديل موقع وشكل السطح</button>
        <button id="surfaceContents" class="wide">إضافة الأقسام وتعديلها</button>
        <div id="customActions" class="surface-pair"><button id="editSurface">خصائص السطح</button><button id="deleteSurface">حذف السطح</button></div>
    </div>`);
}
