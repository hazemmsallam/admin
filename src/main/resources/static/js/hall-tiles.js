// Re-encode locally so the layout never stores a file name, EXIF data or a remote URL.
async function readTile(file){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)
        throw Error('اختر JPG أو PNG أو WebP بحجم لا يتجاوز 8 ميغابايت.');
    const image=await createImageBitmap(file,{resizeWidth:256,resizeHeight:256,resizeQuality:'high'});
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);
    ctx.drawImage(image,0,0,256,256);image.close();
    for(const quality of [.87,.72,.55,.4]){
        const jpeg=canvas.toDataURL('image/jpeg',quality).split(',')[1];
        if(jpeg.length<=65536)return jpeg;
    }
    throw Error('اختر صورة خامة أصغر.');
}
export function materialTiles(T,panel,state,refresh,draw,tip){
    panel.insertAdjacentHTML('beforeend','<h3>خامات مخصّصة</h3><p class="sub">اختر صورة مربعة تتكرّر على السطح. تُحفظ مع التصميم بدقّة 256 × 256.</p>');
    const slots={};
    for(const [type,title] of [['floor','الأرضية'],['wall','الجدران']]){
        const row=document.createElement('div');
        row.className='hallTile';
        row.innerHTML='<i></i><label>رفع خامة '+title+'<input type="file" accept="image/png,image/jpeg,image/webp"></label><button type="button" aria-label="إزالة خامة '+title+'">إزالة</button>';
        panel.append(row);
        const input=row.querySelector('input'),button=row.querySelector('button');
        slots[type]={swatch:row.querySelector('i'),button,materials:new Map()};
        input.onchange=async()=>{
            const file=input.files[0],target=state.textures;
            if(!file)return;
            input.disabled=true;
            try{
                const data=await readTile(file);
                if(target===state.textures){target[type]=data; refresh()}
            }catch(err){tip(err.message)}
            finally{input.value='';input.disabled=false}
        };
        button.onclick=()=>{delete state.textures[type];refresh()};
    }
    function sync(){
        for(const [type,item] of Object.entries(slots)){
            const raw=state.textures[type];
            item.button.disabled=!raw;
            if(item.raw===raw)continue;
            for(const mat of item.materials.values()){mat.map.dispose();mat.dispose()}
            item.materials.clear();item.raw=raw;
            item.swatch.style.backgroundImage='none';item.image=null;
            if(!raw||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(raw))continue;
            const image=new Image();item.image=image;
            image.onload=()=>{
                if(item.image!==image)return;
                for(const mat of item.materials.values())mat.map.needsUpdate=true;
                draw();
            };
            image.src='data:image/jpeg;base64,'+raw;
            item.swatch.style.backgroundImage='url('+image.src+')';
        }
    }
    function tile(type,u,v){
        const item=slots[type];
        if(!item.image)return;
        const key=u+':'+v;
        if(!item.materials.has(key)){
            const map=new T.Texture(item.image);
            map.colorSpace=T.SRGBColorSpace;
            map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(u,v);
            if(item.image.complete)map.needsUpdate=true;
            item.materials.set(key,new T.MeshLambertMaterial({map}));
        }
        return item.materials.get(key);
    }
    return {sync,floor:()=>tile('floor',.25,.25),wall:(mesh,w,h)=>{
        const mat=tile('wall',w/4,h/4);if(mat)mesh.material=mat;
    }};
}
