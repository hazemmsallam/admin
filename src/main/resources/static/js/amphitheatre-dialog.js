// Classic script, loaded after amphitheatre.js in Venue Studio.
function openAmphitheatreDialog({initial,occupied,onApply}){
    const dialog=document.createElement('dialog');
    dialog.id='amphitheatre-dialog';
    dialog.setAttribute('aria-labelledby','am-heading');
    const dimensions=[
        ['sweep','Sweep (°)',60,180],['aisleCount','Radial aisles',0,16],
        ['innerRadius','Inner radius',80,1500],['rowDepth','Row depth',18,48],['aisleWidth','Aisle width',10,60],
        ['gap','Band gap',4,120],['base','First height',0,200],['rise','Row rise',1,40],
        ['stageWidth','Width',60,1200],['stageDepth','Depth',40,500],['stageOffset','Offset',-1200,1200]
    ];
    // Only constants go into the template. Draft values and generated labels use DOM properties.
    const fields=(start,end)=>dimensions.slice(start,end).map(([name,label,min,max])=>
        `<label>${label}<input type="number" name="${name}" min="${min}" max="${max}" required></label>`).join('');
    dialog.innerHTML=`
        <form novalidate autocomplete="off">
            <div class="am-head">
                <h2 id="am-heading" tabindex="-1" autofocus>Amphitheatre</h2>
                <button type="button" class="am-reset" title="Reset to the Amman Roman Theatre preset">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3v5h5M3 8a7 7 0 1 1 .5 5"/></svg>Amman preset
                </button>
                <button type="button" class="am-close" aria-label="Close setup">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>
                </button>
            </div>
            <div class="am-body">
                <div class="am-preview">
                    <div class="am-summary" role="status" aria-atomic="true"><b></b><span></span></div>
                    <div class="am-plan"></div>
                    <div class="am-legend"></div>
                </div>
                <div class="am-options">
                    <div class="am-fields">${fields(0,2)}
                        <label>Entrances<select name="gates">
                            <option value="0">None</option><option value="2">2 gates</option><option value="4">4 gates</option>
                        </select></label>
                    </div>
                    <div class="am-bands-head"><h3>Seating bands</h3><button type="button" class="am-add">+ Add band</button></div>
                    <p>Start nearest the stage. Use 0 for automatic seat counts. General admission uses one capacity for the whole band.</p>
                    <div class="am-all"><button type="button" data-mode="SEATED">All numbered</button>
                        <button type="button" data-mode="GENERAL_ADMISSION">All general admission</button></div>
                    <div class="am-bands"></div>
                    <details class="am-advanced am-counts">
                        <summary>Individual row counts</summary>
                        <p>Enter one number per row, separated by commas. Use 0 to fit a row automatically. Clear the list to use the band setting.</p>
                        <div></div>
                    </details>
                    <details class="am-advanced am-numbering">
                        <summary>Seat numbering <span></span></summary>
                        <div class="am-fields">
                            <label>First row<input name="firstRow" required maxlength="2" pattern="[a-zA-Z]{1,2}" autocapitalize="characters"></label>
                            <label>First seat<input name="firstSeat" required type="number" min="1" max="9999"></label>
                            <label>Number from<select name="direction"><option value="ltr">Left</option><option value="rtl">Right</option></select></label>
                        </div>
                    </details>
                    <details class="am-advanced">
                        <summary>Spacing and height</summary>
                        <p>Distances are in pixels. The top row can be up to 300 px high.</p>
                        <div class="am-fields">${fields(2,8)}</div>
                    </details>
                    <div class="am-stage-head"><h3>Stage</h3>
                        <select name="stageShape" aria-label="Stage shape">
                            <option value="chamfer">Chamfered</option><option value="rect">Rectangle</option>
                            <option value="bow">Curved front</option><option value="runway">Runway</option>
                        </select>
                    </div>
                    <div class="am-fields">${fields(8)}</div>
                    <p>Dimensions are in pixels. Negative offsets move the stage left.</p>
                </div>
            </div>
            <div class="am-foot">
                <div class="am-error" role="alert" hidden></div>
                <div>
                    <label class="am-replace"><input type="checkbox" name="replace">Replace the existing draft</label>
                    <p>Use <b>Save layout</b> in the hall editor to commit changes.</p>
                </div>
                <div class="am-actions">
                    <button type="button" class="border am-cancel">Cancel</button>
                    <button type="submit" class="primary">Use layout</button>
                </div>
            </div>
        </form>`;
    const get=selector=>dialog.querySelector(selector),form=get('form'),controls=form.elements;
    const submit=get('[type=submit]'),error=get('.am-error'),add=get('.am-add');
    const bandList=get('.am-bands'),overrides=get('.am-counts div'),bands=[];
    const colors=['#ae3d2c','#167772','#355887','#79519c','#ab661b','#33663a','#934b63','#596574'];
    let frame,layout,config;
    get('.am-replace').hidden=!occupied;
    if(occupied)submit.textContent='Replace draft';

    function appendBand(value){
        const row=document.createElement('div');
        row.className='am-cols';
        row.innerHTML=`
            <input type="color">
            <input type="text" maxlength="80" required>
            <button type="button" title="Remove band"><svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 5h14M7 5V3h6v2M5 5l1 12h8l1-12M8.5 8v6m3-6v6"/>
            </svg></button>`;
        const [color,name,remove]=row.children;
        const fields=document.createElement('div');
        fields.className='am-mode';
        fields.innerHTML=`<label>Ticket type<select><option value="SEATED">Numbered seats</option>
            <option value="GENERAL_ADMISSION">General admission</option></select></label>
            <label>Rows<input type="number" min="1" max="30" required></label>
            <label>Seats / row<input type="number" min="0" max="5000" required></label>
            <label>Capacity<input type="number" min="1" max="10000000" required></label>`;
        row.append(fields);
        const mode=fields.querySelector('select');
        const [rows,seats,capacity]=fields.querySelectorAll('input');
        mode.value=value.bookingMode||'SEATED';
        capacity.value=value.capacity??'';
        color.value=value.color;name.value=value.name;rows.value=value.rows;seats.value=value.seats??0;
        const label=document.createElement('label'),title=document.createElement('span'),counts=document.createElement('input');
        counts.placeholder='Use band setting';
        counts.value=value.counts?.join(', ')||'';
        label.append(title,counts);
        const band={row,color,name,mode,rows,seats,capacity,remove,label,title,counts,studioId:value.studioId};
        mode.onchange=()=>{syncMode(band);update();};
        bands.push(band);
        bandList.append(row);
        overrides.append(label);
        remove.onclick=()=>{
            if(bands.length<=1)return;
            const index=bands.indexOf(band);
            bands.splice(index,1);
            row.remove();label.remove();
            (bands[index]||bands.at(-1)).name.focus();
            update();
        };
        return band;
    }
    function syncMode(b){
        const ga=b.mode.value==='GENERAL_ADMISSION';
        if(ga&&b.capacity.disabled&&!b.capacity.value&&b.lastCount)b.capacity.value=b.lastCount;
        b.label.hidden=ga;
        b.capacity.parentElement.hidden=!ga;
        b.capacity.disabled=!ga;
        b.seats.parentElement.hidden=ga;
        b.seats.disabled=ga||!!b.counts.value.trim();
    }
    for(const button of get('.am-all').children)button.onclick=()=>{
        for(const b of bands){b.mode.value=button.dataset.mode;syncMode(b);}
        update();
    };
    function populate(value){
        for(const [key] of dimensions)controls[key].value=value[key];
        controls.gates.value=value.gates;
        controls.stageShape.value=value.stageShape;
        controls.firstRow.value=value.firstRow??'A';
        controls.firstSeat.value=value.firstSeat??1;
        controls.direction.value=value.direction??'ltr';
        controls.replace.checked=false;
        bands.length=0;bandList.replaceChildren();overrides.replaceChildren();
        value.bands.forEach(appendBand);
        get('.am-counts').open=bands.some(b=>b.counts.value);
        update();
    }
    function read(){
        const value={gates:Number(controls.gates.value),stageShape:controls.stageShape.value};
        const numbered=bands.some(b=>b.mode.value==='SEATED');
        if(numbered&&!controls.firstRow.validity.valid)throw Error('Use one or two letters for the first row, from A to ZZ.');
        if(numbered&&!controls.firstSeat.validity.valid)throw Error('First seat must be a whole number from 1 to 9,999.');
        value.firstRow=numbered?controls.firstRow.value.toUpperCase():'A';
        value.firstSeat=numbered?controls.firstSeat.valueAsNumber:1;
        value.direction=controls.direction.value;
        for(const [key,label,min,max] of dimensions){
            if(!controls[key].validity.valid)throw Error(`${label} must be a whole number from ${min} to ${max}.`);
            value[key]=controls[key].valueAsNumber;
        }
        value.bands=bands.map((b,i)=>{
            const name=b.name.value.trim(),rows=b.rows.valueAsNumber;
            const seats=b.seats.disabled&&!b.seats.value?0:b.seats.valueAsNumber;
            if(!name)throw Error(`Give band ${i+1} a name.`);
            if(!b.rows.validity.valid)throw Error(`${name} needs 1 to 30 rows.`);
            if(b.mode.value==='GENERAL_ADMISSION'){
                const band={name,rows,bookingMode:b.mode.value,color:b.color.value,capacity:b.capacity.valueAsNumber};
                if(b.studioId!=null)band.studioId=b.studioId;
                return band;
            }
            if(!Number.isInteger(seats)||seats<0||seats>5000)throw Error(`Set seats per row in ${name} to a whole number from 0 to 5,000.`);
            const band={name,rows,seats,color:b.color.value};
            if(b.studioId!=null)band.studioId=b.studioId;
            if(b.counts.value.trim()){
                const entries=b.counts.value.split(',').map(s=>s.trim());
                if(entries.length!==rows||entries.some(n=>!/^\d+$/.test(n)))
                    throw Error(`In Individual row counts, enter ${rows} whole ${rows===1?'number':'numbers'} for ${name}, or clear the list.`);
                band.counts=entries.map(Number);
            }
            return band;
        });
        return value;
    }

    function preview(){
        const {layoutWidth:W,layoutHeight:H,sections,seats,stagePoints,layoutObjects}=layout;
        const {aisleCount,aisleWidth,sweep,stageDepth}=config;
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox',`32 32 ${W-64} ${H-64}`);
        svg.setAttribute('role','img');
        svg.setAttribute('aria-label','Seating plan with stage, '+aisleCount+' aisles and '+config.gates+' entrances');
        function draw(tag,attributes,text){
            const el=document.createElementNS(svg.namespaceURI,tag);
            for(const [k,v] of Object.entries(attributes))el.setAttribute(k,v);
            if(text!=null)el.textContent=text;
            svg.append(el);
        }
        const points=path=>path.map(p=>p.x+','+p.y).join(' ');
        const cx=W/2,cy=H-stageDepth-109;
        const radius=p=>Math.hypot(p.x-cx,p.y-cy);
        const groups=new Map(sections.map(s=>[s.clientKey,[]]));
        for(const seat of seats)groups.get(seat.sectionKey).push(seat);
        const legend=get('.am-legend');
        legend.replaceChildren();
        for(const [i,section] of sections.entries()){
            const {color,points:path}=section,band=config.bands[i];
            const chairs=groups.get(section.clientKey);
            draw('polygon',{points:points(path),fill:color,'fill-opacity':.13,stroke:color,'stroke-opacity':.5});
            // Project the stair treads across each radial aisle, clipped to this band's radii.
            const inner=radius(path.at(-1)),outer=radius(path[0]);
            const general=section.bookingMode==='GENERAL_ADMISSION';
            if(general){
                let bench='';
                const a=sweep*Math.PI/360;
                for(let k=0;k<band.rows;k++){
                    const r=inner+(outer-inner)*(k+.5)/band.rows,x=r*Math.sin(a),y=cy-r*Math.cos(a);
                    bench+='M'+(cx-x)+' '+y+' A'+r+' '+r+' 0 0 1 '+(cx+x)+' '+y;
                }
                draw('path',{d:bench,fill:'none',stroke:color,'stroke-width':config.rowDepth*.63,'stroke-opacity':.78});
            }else bands[i].lastCount=chairs.length;
            let steps='';
            for(let j=1;j<=aisleCount;j++){
                const a=sweep*(j/(aisleCount+1)-.5)*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
                for(let k=0;k<=2*band.rows;k++){
                    const r=inner+(outer-inner)*k/(2*band.rows);
                    steps+=`M${cx+r*s-c*aisleWidth/2} ${cy-r*c-s*aisleWidth/2}l${c*aisleWidth} ${s*aisleWidth}`;
                }
            }
            if(steps)draw('path',{d:steps,stroke:'#79839c','stroke-width':1.8});
            // Batch thousands of rotated seat footprints into a single SVG path per band.
            const footprints=chairs.map(seat=>{
                const {layoutWidth:w,layoutHeight:h,layoutX:x,layoutY:y,rotationDegrees:angle}=seat;
                const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
                const u=.43*w,v=.4*h;
                return [[-u,-v],[u,-v],[u,v],[-u,v]].map(([dx,dy],j)=>
                    (j?'L':'M')+Math.round(x+w/2+c*dx-s*dy)+' '+Math.round(y+h/2+s*dx+c*dy)).join('')+'Z';
            }).join('');
            draw('path',{d:footprints,fill:color});
            const entry=document.createElement('div'),swatch=document.createElement('i'),name=document.createElement('span'),count=document.createElement('b');
            swatch.style.backgroundColor=color;name.translate=false;name.textContent=section.name;
            count.textContent=general?'GA · '+section.capacity.toLocaleString('en'):chairs.length.toLocaleString('en');
            entry.append(swatch,name,count);legend.append(entry);
        }
        const font=Math.max(W*.022,H*.031);
        draw('polygon',{points:points(stagePoints),fill:'#333c55'});
        draw('text',{x:cx+config.stageOffset,y:cy+13+stageDepth*.6,fill:'white','font-size':font,
            stroke:'#333c55','stroke-width':font*.23,'paint-order':'stroke'},'Stage');
        for(const gate of layoutObjects){
            const {layoutX:x,layoutY:y,layoutWidth:w,layoutDepth:d}=gate;
            draw('rect',{x,y,width:w,height:d,rx:5,fill:'#e3e8fd',stroke:'#9babe1'});
            const gateFont=Math.min(font*.88,w/(config.gates===4?5:3));
            draw('text',{x:x+w/2,y:y+d/2,fill:'#39327f','font-size':gateFont,
                stroke:'#f6f8ff','stroke-width':font*.28,'paint-order':'stroke'},gate.label);
        }
        const firstRow=seats.filter(s=>s.rowIndex===1).sort((a,b)=>a.layoutX-b.layoutX);
        get('.am-numbering span').textContent=firstRow.length>1?firstRow[0].label+' → '+firstRow.at(-1).label:firstRow[0]?.label||'';
        const ga=sections.reduce((sum,s)=>sum+(s.capacity||0),0);
        get('.am-summary b').textContent=ga?(ga+seats.length).toLocaleString('en')+' places':seats.length.toLocaleString('en')+(seats.length===1?' seat':' seats');
        const rows=config.bands.reduce((n,b)=>n+b.rows,0);
        get('.am-summary span').textContent=rows+(rows===1?' row':' rows')+' · '+bands.length+(bands.length===1?' band':' bands');
        get('.am-plan').replaceChildren(svg);
    }
    function showError(err){
        error.textContent=err?.message||String(err);
        error.hidden=false;
    }
    function enable(){
        submit.disabled=!layout||(occupied&&!controls.replace.checked);
    }
    function update(){
        cancelAnimationFrame(frame);
        add.disabled=bands.length>=8;
        const numbered=bands.some(b=>b.mode.value==='SEATED');
        get('.am-counts').hidden=get('.am-numbering').hidden=!numbered;
        for(const button of get('.am-all').children)button.setAttribute('aria-pressed',String(bands.every(b=>b.mode.value===button.dataset.mode)));
        bands.forEach((b,i)=>{
            const title='Band '+(i+1);
            for(const [key,label] of [['color','color'],['name','name'],['rows','rows'],['seats','seats per row'],['capacity','capacity'],['mode','ticket type']])
                b[key].setAttribute('aria-label',title+' '+label);
            b.remove.setAttribute('aria-label','Remove band '+(i+1));
            b.remove.disabled=bands.length===1;
            b.title.translate=!b.name.value.trim();
            b.title.textContent=b.name.value.trim()||title;
            syncMode(b);
            b.seats.title=b.seats.disabled?'Clear the individual row counts to edit this field.':'0 fits each row automatically';
        });
        try{
            config=read();
            layout=Amphitheatre.generate(config);
            preview();
            error.hidden=true;
        }catch(err){
            layout=null;
            showError(err);
        }
        get('.am-preview').classList.toggle('am-stale',!layout);
        enable();
    }
    add.onclick=()=>{
        if(bands.length>=8)return;
        const used=new Set(bands.map(b=>b.name.value));
        let n=bands.length+1;
        while(used.has('Band '+n))n++;
        const color=colors.find(color=>!bands.some(b=>b.color.value===color))||colors[bands.length];
        const general=bands.every(b=>b.mode.value==='GENERAL_ADMISSION');
        const b=appendBand({name:'Band '+n,color,rows:1,seats:0,bookingMode:general?'GENERAL_ADMISSION':'SEATED'});
        b.name.focus();b.name.select();
        update();
    };
    get('.am-reset').onclick=()=>populate(Amphitheatre.defaults());
    get('.am-close').onclick=get('.am-cancel').onclick=()=>dialog.close();
    form.oninput=e=>{
        if(e.target===controls.replace)return enable();
        layout=null;
        enable();
        cancelAnimationFrame(frame);
        frame=requestAnimationFrame(update);
    };
    form.onsubmit=e=>{
        e.preventDefault();
        update();
        if(submit.disabled)return;
        try{
            onApply(layout,config);
            dialog.close();
        }catch(err){showError(err);}
    };
    // Keep studio shortcuts (Delete, Ctrl+Z, Escape) out of the modal. Native Escape closes it.
    dialog.onkeydown=dialog.onkeyup=e=>e.stopPropagation();
    dialog.onclose=()=>{cancelAnimationFrame(frame);dialog.remove();};
    document.body.append(dialog);
    populate(initial||Amphitheatre.defaults());
    dialog.showModal();
}
