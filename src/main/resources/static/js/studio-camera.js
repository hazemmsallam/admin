import {buildBallroom,ballroomHeight,usesBallroom} from '/viewer/v1/ballroom.js';
import {auditoriumShell,theatreChair,buildAuditoriumAccess} from './auditorium.js?v=5';
import * as T from 'three';
import {OrbitControls} from '/vendor/three/OrbitControls.js';
import {RoundedBoxGeometry} from '/vendor/three/RoundedBoxGeometry.js';
import {theatreLighting,theatreTimeControl,theatreView,ammanPlan,buildTheatre,restoreWingSurfaces,buildBalconies,hillside} from './amman-theatre.js?v=11';

const up=new T.Vector3(0,1,0);
const half=Math.PI/2;

// Allow a seated eye and a standing visitor above the highest bank of chairs.
function roomHeight(groups,minimum){
    for(const group of groups)if(group.tiers?.length){
        if(group.balcony||!group.chairs.length)minimum=Math.max(minimum,tierTop(group)+88);
        for(const c of group.chairs)minimum=Math.max(minimum,(c.elevation||0)+Math.max(70,c.w*2.25)+8);
    }
    return minimum;
}
function floorHeight(groups,x,z){
    let level=0;
    for(const {tiers=[]} of groups)for(const t of tiers){
        if(t.height<=level)continue;
        if(t.outline){
            if(insideZone(t.outline,{x,y:z}))level=t.height;
            continue;
        }
        const a=(t.angle||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
        const dx=x-t.x,dz=z-t.z;
        if(Math.abs(dx*c+dz*s)<=t.width/2&&Math.abs(dz*c-dx*s)<=t.depth/2)level=t.height;
    }
    return level;
}
const tierTop=g=>Math.max(0,...(g.tiers||[]).map(t=>t.height));

// A single editor unit has the same length on both axes, even for a long hall.
// Procedural ballroom finishes. All maps are generated locally and owned by this scene.
function ballroomArt(keep,random){
    function map(w,h,paint){
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        paint(canvas.getContext('2d'),w,h);
        const texture=keep(new T.CanvasTexture(canvas));
        texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
        return texture;
    }
    const carpet=map(768,768,(ctx,w,h)=>{
        ctx.fillStyle='#765342';ctx.fillRect(0,0,w,h);
        for(let i=0;i<42000;i++){
            ctx.fillStyle=random()<.5?'#24141d29':'#f0ca9e24';
            ctx.fillRect(random()*w,random()*h,2,3);
        }
        for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
            ctx.save();ctx.translate(i*192,j*192);
            ctx.scale((i+j)%2?.57:1,(i+j)%2?.57:1);
            for(let n=0;n<8;n++){
                ctx.rotate(Math.PI/4);
                ctx.beginPath();ctx.moveTo(0,13);ctx.bezierCurveTo(68,83,-33,53,0,109);
                ctx.bezierCurveTo(33,53,-68,83,0,13);
                ctx.strokeStyle='#d4aa7799';ctx.lineWidth=2.4;ctx.stroke();
                ctx.fillStyle='#c99b6433';ctx.fill();
                ctx.beginPath();ctx.ellipse(0,38,5,15,0,0,Math.PI*2);ctx.fill();
                ctx.beginPath();ctx.arc(0,117,3,0,Math.PI*2);ctx.fill();
            }
            ctx.restore();
        }
    });
    const drape=map(512,512,(ctx,w,h)=>{
        for(let x=0;x<w;x++){
            const u=x/w;
            const light=30+10*Math.cos(u*32*Math.PI)+4*Math.cos(u*64*Math.PI)+9*Math.sin(u*Math.PI);
            ctx.fillStyle='hsl(28, 28%, '+light+'%)';ctx.fillRect(x,0,1,h);
        }
        for(let i=0;i<3;i++){
            const g=ctx.createLinearGradient(0,0,0,160-i*35);
            g.addColorStop(0,'#4b3228');g.addColorStop(.6,'#b68e61');g.addColorStop(1,'#56372a');
            ctx.fillStyle=g;ctx.strokeStyle='#e5bf84';ctx.lineWidth=4;
            ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(w/2,315-i*77,w,0);ctx.fill();ctx.stroke();
        }
        const shade=ctx.createLinearGradient(0,0,0,h);
        shade.addColorStop(0,'#180c0940');shade.addColorStop(.4,'#00000000');shade.addColorStop(1,'#20121788');
        ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    });
    const glow=map(128,128,ctx=>{
        const g=ctx.createRadialGradient(64,64,0,64,64,64);
        g.addColorStop(0,'#fffef0');g.addColorStop(.12,'#ffe6a77f');g.addColorStop(.5,'#ffa13925');g.addColorStop(1,'#ffc76100');
        ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
    function backdrop(name){
        return map(1536,384,(ctx,w,h)=>{
            const g=ctx.createLinearGradient(0,0,0,h);
            g.addColorStop(0,'#0d0c1c');g.addColorStop(.65,'#382138');g.addColorStop(1,'#8a4629');
            ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
            for(let n=0;n<2200;n++){
                const x=random()*w,y=random()*h;
                const f=Math.abs(x/w-.5)*2;
                ctx.globalAlpha=(.16+random()*.84)*f*f;
                ctx.fillStyle=n%3?'#ffcd82':'#fff8d5';
                ctx.beginPath();ctx.arc(x,y,random()**5*8+.9,0,Math.PI*2);ctx.fill();
            }
            ctx.globalAlpha=1;ctx.lineWidth=2;ctx.strokeStyle='#eab169b0';
            for(let i=0;i<16;i++){
                ctx.beginPath();ctx.moveTo(0,72+i*9);ctx.bezierCurveTo(w*.25,420-i*5,w*.75,420-i*5,w,72+i*9);ctx.stroke();
            }
            ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffebc9';
            ctx.font='italic 134px Georgia, serif';ctx.fillText(name,w/2,160,w*.63);
        });
    }
    return {carpet,drape,glow,backdrop};
}

// A builder preview can be open over the main editor. Keep camera controls local.
export function openVenue(host,W,H,groups,rotate,byId=id=>document.getElementById(id)){
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
    const renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true}):null;
    host.replaceChildren(canvas);
    const finish=byId('finishStyle3');
    let auditorium,luxe,ballroom,ceiling,pendants,theatre,city,stageAim,pads,accessFloor;
    function configureVenue(){
        const mode=finish?.selectedOptions?.[0]?.dataset?.renderer??finish?.value;
        theatre=mode==='roman'?ammanPlan({W,H,groups}):null;
        auditorium=!!renderer&&!theatre&&mode==='auditorium';
        if(auditorium)restoreWingSurfaces(groups);
        luxe=!!renderer&&!theatre&&['ballroom','roman'].includes(mode);
        ballroom=luxe&&usesBallroom(groups)&&!groups.some(g=>g.o.source?.bookingMode==='GENERAL_ADMISSION'||g.o.surfaceUse==='GENERAL_ADMISSION');
        ceiling=roomHeight(groups,ballroom?ballroomHeight(W,H):theatre?theatre.rows.at(-1).height+94:auditorium?Math.max(185,W*.22):luxe?168:102);
        host.classList.toggle('theatre',!!theatre);
        if(finish){
            finish.hidden=false;
            finish.disabled=!renderer;
        }
    }
    configureVenue();
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.4,100000);
    scene.background=null;
    if(renderer){
        renderer.shadowMap.enabled=true;
        renderer.shadowMap.type=T.PCFSoftShadowMap;
        renderer.shadowMap.autoUpdate=false;
        renderer.shadowMap.needsUpdate=true;
    }
    const orbit=new OrbitControls(camera,host);
    orbit.maxPolarAngle=half-.001;
    orbit.minPolarAngle=.001;
    orbit.minDistance=32;
    orbit.maxDistance=Math.hypot(W,H)*10;
    orbit.zoomToCursor=true;
    orbit.screenSpacePanning=false;
    const select=byId('focus3');
    let occupied;
    function fillSelector(initial){
    const old=select.value;
    select.replaceChildren(new Option(theatre?'Whole theatre':'Whole room','room'),new Option('All furniture','contents'));
    groups.forEach(({o,caption},i)=>{
        const option=new Option(caption||o.name,String(i));
        option.translate=false;
        select.add(option);
    });
    // Frame occupied seating when the layout uses a small part of the floor.
    occupied=groups.filter(g=>g.chairs.length||g.o.standKey||g.tiers?.length).flatMap(g=>g.points);
    if(occupied.length){
        select.add(new Option('Seating area','seating'),2);
        const xs=occupied.map(p=>p.x),zs=occupied.map(p=>p.y);
        if(!theatre&&(Math.max(...xs)-Math.min(...xs))*(Math.max(...zs)-Math.min(...zs))<W*H*.46)
            select.value='seating';
    }
    if(!initial&&Array.from(select.options).some(opt=>opt.value===old))select.value=old;
    }
    fillSelector(true);
    const pointsFor=key=>key==='room'?[{x:0,y:0},{x:W,y:H}]:
        key==='seating'?occupied:key==='contents'?groups.flatMap(g=>g.points):groups[Number(key)].points;
    let disposed=false,frame=0,top=false;
    const assets=new Set(),walls=[],labels=[],tierTargets=[];
    const admissionMasks=[];
    function keep(obj){assets.add(obj);return obj;}
    const timeOfDay={night:true};
    let lightTheatre;
    function request(){
        if(!frame&&!disposed)frame=requestAnimationFrame(()=>{
            frame=0;
            if(renderer){
                for(const {mesh} of admissionMasks)mesh.visible=!inside;
                if(city){
                    const eyeLevel=inside||(camera.position.y<ceiling&&orbit.getPolarAngle()>1.25);
                    host.classList.toggle('eye-level',eyeLevel);
                    lightTheatre(timeOfDay.night,renderer.domElement.height,eyeLevel,top);
                    // Match the viewer's distance haze while keeping the editable bowl clear.
                    const span=city.scale.x;
                    scene.fog.near=eyeLevel?550*span:camera.position.distanceTo(orbit.target)+160*span;
                    scene.fog.far=scene.fog.near+2850*span;
                }
                // A distant overview needs more depth precision than a walk on the steps.
                const near=theatre&&!inside?Math.max(.4,(camera.position.y-ceiling)*.4):.4;
                if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix();}
                if(pendants)pendants.visible=!edit&&camera.position.y<ceiling;
                for(const {mesh,x,z} of walls){
                    const eye=camera.position;
                    mesh.visible=(eye.x-mesh.position.x)*x+(eye.z-mesh.position.z)*z<=0;
                }
                for(const l of labels){
                    const distance=camera.position.distanceTo(l.position);
                    const {limit,width,compact}=l.userData;
                    const unitsPerPixel=2*distance*Math.tan(camera.fov*Math.PI/360)/Math.max(1,host.clientHeight);
                    const eyeLevel=inside||(camera.position.y<ceiling&&orbit.getPolarAngle()>1.25);
                    l.visible=(!eyeLevel||!!edit)&&distance<limit&&width/unitsPerPixel>(compact?13:18);
                    const span=T.MathUtils.clamp(width/unitsPerPixel,compact?28:67,compact?66:156)*unitsPerPixel;
                    l.scale.set(span,span*(compact? .55 : .22),1);
                }
                renderer.render(scene,camera);
            }else paintCanvas();
            if(edit&&overlay.isConnected)edit.paint(overlay,project);
        });
    }
    const toWorld=(p,h=0)=>new T.Vector3(p.x,h,p.y);
    function boundsFor(key){
        if(theatre&&key==='room')return theatre.frame;
        let points=pointsFor(key);
        if(!points.length)points=pointsFor('room');
        const box=new T.Box3().setFromPoints(points.map(p=>toWorld(p)));
        const group=groups[Number(key)];
        const visible=group?[group]:groups;
        if(theatre){
            const chairs=visible.flatMap(g=>g.chairs);
            if(chairs.length){
                const heights=chairs.map(c=>c.elevation||0);
                box.min.y=key==='contents'?0:Math.min(...heights);
                box.max.y=Math.max(...heights)+6;
            }else box.max.y=group?.o.source?.objectHeight||24;
        }else box.max.y=key==='room'?ceiling+8:42+Math.max(0,...visible.map(tierTop));
        const outline=[];
        for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])
            outline.push(new T.Vector3(x,y,z));
        return {center:box.getCenter(new T.Vector3()),outline};
    }
    function fit(key=select.value,keepAngle=false){
        const {center,outline}=boundsFor(key);
        const direction=keepAngle?camera.position.clone().sub(orbit.target).normalize():top?new T.Vector3(0,1,.001):new T.Vector3(0,theatre ? .89 : 1.25,1).normalize();
        const right=new T.Vector3().crossVectors(up,direction).normalize();
        const vertical=new T.Vector3().crossVectors(direction,right);
        const tan=Math.tan(camera.fov*Math.PI/360);
        let distance=60;
        // Include the cutaway's curved outer gallery and front apron.
        for(const point of outline){
            const v=point.clone().sub(center);
            distance=Math.max(distance,v.dot(direction)+1.09*Math.max(Math.abs(v.dot(right))/camera.aspect,Math.abs(v.dot(vertical)))/tan);
        }
        orbit.target.copy(center);
        camera.position.copy(center).addScaledVector(direction,distance);
        orbit.update();camera.updateMatrixWorld();request();
    }
    let framed=false;
    function resize(){
        const w=host.clientWidth,h=host.clientHeight;
        if(!w||!h)return;
        const ratio=Math.min(2,Math.max(1,Math.sqrt(4100000/(w*h))),Math.max(1.6,window.devicePixelRatio||1));
        if(renderer){renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);}
        else {canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);}
        const scale=Math.min(1,camera.aspect)/Math.min(1,w/h);
        camera.aspect=w/h;camera.updateProjectionMatrix();
        if(!framed){framed=true;fit();}
        else if(inside)request();
        else {zoom(scale);request();}
    }
    function zoom(f){
        if(inside)return walk(f<1?48:-48);
        const v=camera.position.clone().sub(orbit.target);
        camera.position.copy(orbit.target).addScaledVector(v,f);orbit.update();
    }
    let inside=false,yaw=0,pitch=0,look=null;
    const navEvents=new AbortController();
    const insideButton=byId('inside3');
    const tips=()=>inside?'Drag to look around · Scroll to walk · Right-drag to move sideways':
        (renderer?'':'Software view · ')+'Drag to orbit · Scroll or pinch to zoom · Right-drag to pan · Double-click to focus';
    function cameraMode(value){
        if(inside&&!value&&theatre){camera.fov=42;camera.updateProjectionMatrix();}
        inside=value;orbit.enabled=!inside;look=null;
        insideButton?.setAttribute('aria-pressed',String(inside));
        if(!edit)byId('help3').textContent=tips();
    }
    function walk(forward=0,sideways=0){
        const eye=camera.position;
        eye.x=T.MathUtils.clamp(eye.x+forward*Math.sin(yaw)+sideways*Math.cos(yaw),22,W-22);
        eye.z=T.MathUtils.clamp(eye.z-forward*Math.cos(yaw)+sideways*Math.sin(yaw),22,H-22);
        eye.y=theatre?theatre.floor(eye.x,eye.z)+65:
            Math.max(floorHeight(groups,eye.x,eye.z),accessFloor?.(eye.x,eye.z)??0)+70;
        camera.rotation.set(pitch,-yaw,0,'YXZ');
        camera.updateMatrixWorld();
        request();
    }
    function face(x,z,height=0){
        const dx=x-camera.position.x,dz=z-camera.position.z;
        yaw=Math.atan2(dx,-dz);
        pitch=theatre?T.MathUtils.clamp(Math.atan2(height-camera.position.y,Math.hypot(dx,dz)),-1.15,.92):
            -Math.min(.14,Math.atan2(24,Math.hypot(dx,dz)));
        walk();
    }
    function enter(){
        cameraMode(true);top=false;select.value='room';
        if(theatre){
            const view=theatreView(theatre,camera.aspect<.9);
            camera.position.set(view.x,view.y,view.z);
            camera.fov=view.fov;camera.updateProjectionMatrix();
            yaw=view.yaw;pitch=view.pitch;walk();return;
        }
        if(auditorium&&stageAim){
            const rear=groups.find(g=>g.balcony?.edges[0].length===2)?.tiers?.at(-1);
            if(rear){
                camera.position.set(rear.x,rear.height+70,rear.z);
                yaw=Math.atan2(stageAim.x-rear.x,rear.z-stageAim.z);
                pitch=Math.atan2(stageAim.y-camera.position.y,Math.hypot(stageAim.x-rear.x,stageAim.z-rear.z));
                walk();return;
            }
        }
        const stage=groups.find(g=>g.o.kind==='stage')?.o;
        const center=stage?rotate(stage,stage.w/2,stage.h*.22):{x:W/2,y:H*.16};
        const angle=(stage?.angle||0)*Math.PI/180;
        const dx=-Math.sin(angle),dz=Math.cos(angle);
        const travel=Math.min(Math.abs(dx)<1e-6?Infinity:((dx>0?W-32:32)-center.x)/dx,
            Math.abs(dz)<1e-6?Infinity:((dz>0?H-32:32)-center.y)/dz);
        camera.position.set(center.x+travel*dx,70,center.y+travel*dz);
        face(center.x,center.y);
    }
    if(insideButton){
        insideButton.disabled=!renderer;
        insideButton.onclick=()=>{if(inside)byId('fit3').click();else enter();};
    }
    function listen(name,fn){
        host.addEventListener(name,fn,{signal:navEvents.signal,passive:false});
    }
    listen('contextmenu',e=>{if(inside)e.preventDefault();});
    listen('pointerdown',e=>{
        if(!inside||!e.isPrimary||editPointer!==null)return;
        host.setPointerCapture(e.pointerId);
        look={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey};
    });
    listen('pointermove',e=>{
        if(!inside||look?.id!==e.pointerId)return;
        const x=e.clientX-look.x,y=e.clientY-look.y;
        look.x=e.clientX;look.y=e.clientY;
        if(look.pan)walk(-y*.8,x*.8);
        else{
            yaw+=x*.004;
            pitch=T.MathUtils.clamp(pitch-y*.003,edit||theatre?-1.15:-.23,.92);
            walk();
        }
    });
    listen('lostpointercapture',e=>{if(look?.id===e.pointerId)look=null;});
    listen('wheel',e=>{
        if(!inside)return;
        e.preventDefault();
        walk(-T.MathUtils.clamp(e.deltaY*(e.deltaMode?12:.45),-90,90));
    });

    byId('in3').onclick=()=>zoom(.75);
    byId('out3').onclick=()=>zoom(1.333);
    byId('fit3').onclick=()=>{cameraMode(false);select.value='room';top=false;fit();};
    byId('top3').onclick=()=>{cameraMode(false);top=!top;fit();};
    select.onchange=()=>{
        if(!inside)return fit();
        if(select.value==='room')return enter();
        const points=pointsFor(select.value);
        if(!points?.length)return;
        const {center}=boundsFor(select.value);
        face(center.x,center.z,center.y);
    };
    canvas.ondblclick=e=>{
        const b=canvas.getBoundingClientRect(),ray=new T.Raycaster();
        ray.setFromCamera(new T.Vector2((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height),camera);
        // Double-clicking a raised row must not focus the section behind it.
        const hit=ray.intersectObjects(tierTargets,false)[0];
        const p=hit?.point||ray.ray.intersectPlane(new T.Plane(up,0),new T.Vector3());
        if(!p)return;
        if(inside){face(p.x,p.z,p.y);return;}
        const section=pads&&hit?.object===pads?theatre.seats[hit.instanceId]?.section:null;
        let i=section==null?-1:groups.findIndex(g=>g===section||g.o===section||g.o.source===section);
        if(i<0)i=groups.findIndex(g=>insideZone(g.points,{x:p.x,y:p.z}));
        if(i>=0){select.value=String(i);fit();}
        else{camera.position.sub(orbit.target).add(p);orbit.target.copy(p);zoom(.6);}
    };
    orbit.addEventListener('change',request);
    const furniture=[];
    function populate(){
    furniture.length=0;
    if(theatre){
        if(!renderer)for(const s of theatre.seats){
            furniture.push({p:{x:s.x,y:s.z},t:{w:s.w,elevation:s.base},
                depth:s.h||s.w,angle:s.angle,color:s.color});
        }
        return;
    }
    for(const g of groups){
        const {o}=g;
        const centers=new Map(g.tables.map(t=>[t.label,rotate(o,t.x+t.w/2,t.y+t.d/2)]));
        for(const t of [...g.chairs,...g.tables]){
            const depth=t.d||t.h,p=rotate(o,t.renderCenterX??(t.x+t.w/2),t.y+depth/2);
            const center=centers.get(t.rowLabel);
            const angle=center?Math.atan2(p.x-center.x,p.y-center.y):-(o.angle+(t.renderRotation??t.rotation??0))*Math.PI/180;
            furniture.push({p,t,depth,angle,color:t.zoneColor||o.color});
        }
    }
    }
    populate();
    const images={};
    if(!renderer)for(const key of ['chair','back']){
        const image=images[key]=new Image();
        image.onload=request;
        image.src='/venue/'+key+'.png';
    }
    const cream=0xf2dfbf,gold=0xd9a253;
    function createTheatre(){
        const layout={
            stagePoints:groups.find(g=>g.o.kind==='stage')?.points||[],
            layoutObjects:groups.filter(g=>g.o.kind==='gate').map(({o})=>({
                objectType:o.source?.objectType||'GATE',layoutX:o.x,layoutY:o.y,
                layoutWidth:o.w,layoutDepth:o.h,objectHeight:o.source?.objectHeight||72,
                rotationDegrees:o.angle
            }))
        };
        const model=buildTheatre(scene,layout,theatre);
        stageAim=model.aim;
        pads=model.pads;
        tierTargets.push(pads,...model.obstructions);
        city=hillside(theatre);
        scene.fog=new T.Fog(0xd3dbe3,900,2700);
        scene.add(city);
        lightTheatre=theatreLighting({scene,city,plan:theatre,model,keep,request});
        theatreTimeControl(byId('inside3')||byId('fit3'),timeOfDay,request,keep);

        // Keep the courtyard and every bank in the sun's shadow map during edits.
        const {center,outline}=theatre.frame;
        const radius=Math.max(160,...outline.map(p=>p.distanceTo(center)))*1.15;
        const sun=keep(new T.DirectionalLight(0xffebca,2.62));
        sun.target.position.copy(center);
        sun.position.copy(center).addScaledVector(new T.Vector3(-.67,.75,.41),radius*2.2);
        scene.add(new T.HemisphereLight(0xdbeaff,0xcaa78a,1.36),sun,sun.target);
        sun.castShadow=true;
        const size=Math.min(1536,renderer.capabilities.maxTextureSize);
        sun.shadow.mapSize.set(size,size);
        Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:radius*4});
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias=.38;sun.shadow.bias=-.00012;

        // The builder shares materials and geometries between batches.
        scene.traverse(mesh=>{
            if(mesh.isInstancedMesh)keep(mesh);
            if(mesh.geometry)keep(mesh.geometry);
            if(mesh.material)for(const mat of [mesh.material].flat()){
                keep(mat);
                for(const value of Object.values(mat))if(value?.isTexture)keep(value);
            }
        });
    }
    function label(text,x,y,z,width,limit=Infinity,overlay=false){
        const compact=Number.isFinite(limit);
        const c=document.createElement('canvas');c.width=compact?204:512;c.height=112;
        const pen=c.getContext('2d');
        pen.fillStyle='#fffdf8f5';pen.beginPath();pen.roundRect(4,4,c.width-8,104,30);pen.fill();
        pen.strokeStyle='#c79553';pen.lineWidth=6;pen.stroke();
        pen.font='600 70px Segoe UI';pen.textAlign='center';pen.fillStyle='#4c342a';pen.fillText(text,c.width/2,80,c.width-29);
        const tex=keep(new T.CanvasTexture(c));tex.colorSpace=T.SRGBColorSpace;
        const sprite=new T.Sprite(keep(new T.SpriteMaterial({map:tex,depthTest:!overlay,depthWrite:!overlay})));
        if(overlay)sprite.renderOrder=30;
        sprite.position.set(x,y,z);sprite.scale.set(width,width*112/512,1);
        sprite.userData={limit,width,compact};scene.add(sprite);labels.push(sprite);return sprite;
    }
    function drawAdmissionZones(){
        for(const group of groups){
            const children=group.o.standKey&&!group.o.parentKey?groups.filter(g=>g.o.parentKey===group.o.standKey):[];
            if(!group.admissionZones?.length&&!children.length)continue;
            const zones=children.length?children.map(c=>({name:c.o.name,points:c.points,color:c.o.color})):group.admissionZones.map(zone=>({...zone,
                points:zone.points.map(p=>rotate(group.o,p.x,p.y))}));
            for(const panel of admissionPanels(T,group,zones,keep,!!theatre)){
                admissionMasks.push(panel);
                if(!renderer)continue;
                const {zone,mesh,anchor,width}=panel;
                scene.add(mesh);
                tierTargets.push(mesh);
                label(zone.name,anchor.x,anchor.height+12,anchor.y,width,Infinity,true);
            }
        }
    }
    let extensionGeneration=0;
    function drawExtension(key){
        if(!/^[a-z][a-z0-9-]{0,47}$/.test(key))return;
        const current=++extensionGeneration;
        import('/viewer/v1/plugins/'+key+'-v1.js').then(module=>{
            if(disposed||current!==extensionGeneration)return;
            if(module.version!==1||typeof module.build!=='function')throw Error('Unsupported model');
            const root=new T.Group();
            module.build({THREE:T,root,keep,width:W,height:H,ceiling,appearance:{},
                stagePoints:groups.find(g=>g.o.kind==='stage')?.points||[],surfaces:groups.map(g=>g.o)});
            scene.add(root);
            renderer.shadowMap.needsUpdate=true;
            request();
        }).catch(()=>{
            if(!disposed&&current===extensionGeneration)
                byId('help3').textContent='Model unavailable. Showing layout only.';
        });
    }
    function createScene(){
        drawAdmissionZones();
        if(!renderer)return;
        const model=finish?.selectedOptions?.[0]?.dataset?.renderer;
        if(model&&!['standard','custom','auditorium','roman','ballroom'].includes(model))drawExtension(model);
        if(theatre)return createTheatre();
        if(ballroom){
            const gates=groups.filter(g=>g.o.kind==='gate').map(({o})=>({...o.source,
                objectType:o.source?.objectType||'GATE',label:o.name,layoutX:o.x,layoutY:o.y,layoutWidth:o.w,layoutDepth:o.h}));
            const layoutGroups=groups.filter(g=>g.o.kind!=='section'||g.chairs.length||g.tables.length)
                .map(g=>({...g,tables:g.tables.map(t=>({...t,display:t.display??t.source?.label??String(t.num)}))}));
            const room=buildBallroom({scene,keep,renderer,request,W,H,height:ceiling,groups,layoutGroups,
                label,walls,targets:[],blockers:[],chairs:new Map(),tableSurfaces:[],gates});
            stageAim=room.aim;pendants=room.pendants;
            return;
        }
        scene.add(new T.HemisphereLight(0xfff8ee,0xe0d4cb,luxe?1.04:1.68));
        const sun=keep(new T.DirectionalLight(0xfff3df,luxe?1.42:2.12));
        const bounds=new T.Box3().setFromPoints((occupied.length?occupied:pointsFor('room')).map(p=>toWorld(p)));
        bounds.max.y=Math.max(0,...groups.map(tierTop));
        const focus=bounds.getCenter(new T.Vector3());
        const radius=Math.max(160,bounds.getSize(new T.Vector3()).length()*.53+60);
        sun.target.position.copy(focus);
        sun.position.copy(focus).addScaledVector(new T.Vector3(-.46,1,.36),radius*2);
        sun.castShadow=true;
        const pixels=Math.min(2048,renderer.capabilities.maxTextureSize);
        sun.shadow.mapSize.set(pixels,pixels);
        Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:radius*4});
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.bias=-.00018;sun.shadow.normalBias=.25;
        scene.add(sun,sun.target);
        const rim=new T.DirectionalLight(0xffdeb0,luxe?.56:.82);
        rim.position.set(3,4,-5);scene.add(rim);

        const mats=new Map();
        function material(color){
            if(typeof color==='object')return color;
            if(!mats.has(color))mats.set(color,keep(new T.MeshStandardMaterial({color,roughness:color===gold?.35:.71,metalness:color===gold?.28:.015})));
            return mats.get(color);
        }
        const box=keep(new T.BoxGeometry()),soft=keep(new RoundedBoxGeometry(1,1,1,2,.14));
        const cylinder=keep(new T.CylinderGeometry(.5,.5,1,32));
        const oval=keep(new T.SphereGeometry(.5,20,12));
        const batches=new Map(),dummy=new T.Object3D();
        function add(geo,mat,x,y,z,w,h,d,angle=0){
            const m=material(mat);
            if(!batches.has(geo))batches.set(geo,new Map());
            const list=batches.get(geo);
            if(!list.has(m))list.set(m,[]);
            dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,angle,0);
            dummy.updateMatrix();list.get(m).push(dummy.matrix.clone());
        }
        // A woven oak parquet tile with fixed world dimensions and fine grain.
        const tile=document.createElement('canvas');tile.width=tile.height=1024;
        const pen=tile.getContext('2d');
        let seed=109;
        function random(){seed=(seed*16807)%2147483647;return seed/2147483647;}
        const art=luxe?ballroomArt(keep,random):null;
        if(!luxe){
        pen.fillStyle='#b59676';pen.fillRect(0,0,1024,1024);
        for(let i=0;i<4;i++)for(let j=0;j<4;j++){
            pen.save();pen.translate(128+256*i,128+256*j);
            if((i+j)%2)pen.rotate(half);
            for(let n=-128;n<128;n+=64){
                pen.fillStyle='hsl(33,38%,'+(73+7*random())+'%)';pen.fillRect(-128,n,255,63);
                for(let k=0;k<80;k++){
                    const y=n+random()*62;
                    pen.strokeStyle=random()>.42?'#6b41220c':'#ffffff24';
                    pen.beginPath();pen.moveTo(-128,y);
                    pen.bezierCurveTo(-60,y+random()*6,36,y-random()*7,128,y);pen.stroke();
                }
            }
            pen.restore();
        }
        }
        const floor=luxe?art.carpet:keep(new T.CanvasTexture(tile));floor.colorSpace=T.SRGBColorSpace;
        floor.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
        floor.wrapS=floor.wrapT=T.RepeatWrapping;const pitch=luxe?212:370;floor.repeat.set(W/pitch,H/pitch);
        const floorMat=keep(new T.MeshStandardMaterial(auditorium?{color:0xffebcb,roughness:.84}:{map:floor,roughness:.67}));
        add(box,floorMat,W/2,-6,H/2,W,12,H);
        // Feathered ambient shadows under the room and under each furniture group.
        const shade=document.createElement('canvas');shade.width=shade.height=128;
        const sc=shade.getContext('2d'),fade=sc.createRadialGradient(64,64,4,64,64,64);
        fade.addColorStop(0,'#452615a0');fade.addColorStop(.56,'#58311260');fade.addColorStop(1,'#4a260c00');
        sc.fillStyle=fade;sc.fillRect(0,0,128,128);
        const contact=keep(new T.MeshBasicMaterial({map:keep(new T.CanvasTexture(shade)),transparent:true,depthWrite:false}));
        const plane=keep(new T.PlaneGeometry().rotateX(-half));
        const ambient=document.createElement('canvas');ambient.width=ambient.height=512;
        const ac=ambient.getContext('2d');ac.shadowColor='#6d50384f';ac.shadowBlur=18;ac.shadowOffsetY=6;
        ac.fillStyle='#977756';ac.fillRect(38,38,436,436);
        const base=keep(new T.MeshBasicMaterial({map:keep(new T.CanvasTexture(ambient)),transparent:true,depthWrite:false}));
        add(plane,base,W/2,-12.8,H/2,W*512/436,1,H*512/436);
        for(const offset of [13,18]){
            for(const z of [offset,H-offset])add(box,gold,W/2,.16,z,W-2*offset,.28,1.4);
            for(const x of [offset,W-offset])add(box,gold,x,.16,H/2,1.4,.28,H-2*offset);
        }
        const linen=keep(new T.TextureLoader().load('/venue/linen.png',request));linen.colorSpace=T.SRGBColorSpace;
        linen.wrapS=T.MirroredRepeatWrapping;
        linen.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
        const crystal=keep(new T.MeshStandardMaterial({color:0xffebc9,roughness:.2,metalness:.16,transparent:true,opacity:.54,depthWrite:false}));
        const bud=keep(new T.IcosahedronGeometry(.5,0));
        const foliage=keep(new T.IcosahedronGeometry(.5,1));
        function bouquet(x,z,base,r){
            add(cylinder,gold,x,base+r*.5,z,r*.65,r,r*.65);
            for(let i=0;i<10;i++){
                const phi=i*2.4;
                const x1=x+Math.cos(phi)*r*.58,z1=z+Math.sin(phi)*r*.58;
                add(bud,i%2?0x30452c:0x526137,x1,base+r*1.15,z1,r*.78,r*.6,r*.32,-phi);
                const u=x+Math.cos(phi)*r*(i<7?.58:.23),v=z+Math.sin(phi)*r*(i<7?.58:.23);
                const y=base+r*(i<7?1.43:1.83);
                add(foliage,[0xffecdc,0xd38875,0xf8c09a,0xfff7e0][i%4],u,y,v,r*.57,r*.56,r*.58);
                add(bud,0xffdb91,u,y+r*.24,v,r*.28,r*.14,r*.28);
            }
        }
        function tableDecor(x,z,w,d,a,round){
            const r=Math.min(6,Math.min(w,d)*.105);
            const long=Math.max(w,d),short=Math.min(w,d);
            const angle=a+(d>w?half:0),c=Math.cos(angle),s=Math.sin(angle);
            const n=round?1:Math.max(1,Math.floor(long/short));
            for(let i=0;i<n;i++){
                const u=((i+.5)/n-.5)*long;
                bouquet(x+c*u,z-s*u,19.2,r);
            }
            const places=round?Math.max(4,Math.min(12,Math.floor(w/10))):Math.max(2,Math.round(2*long/short));
            for(let i=0;i<places;i++)for(const side of round?[1]:[-1,1]){
                const theta=(i+.4)*2*Math.PI/places;
                const u=round?Math.cos(theta)*w*.29:((i+.78)/places-.5)*long;
                const v=round?Math.sin(theta)*d*.29:side*short*.165;
                const px=x+c*u+s*v,pz=z-s*u+c*v;
                add(cylinder,gold,px,19.4,pz,r*.48,.28,r*.48);
                add(cylinder,crystal,px,19.5+r*.27,pz,r*.12,r*.55,r*.12);
                add(oval,crystal,px,19.5+r*.72,pz,r*.6,r*.75,r*.6);
            }
        }
        const cloth=keep(new T.MeshStandardMaterial({map:linen,color:0xfffaf5,roughness:.82}));
        const surfaces=new Map();
        function dressTable(x,z,w,d,a,round){
            if(round){
                // A radial setting keeps dishes inside the circular edge.
                const count=Math.max(4,Math.min(12,Math.floor(w/10)));
                for(let i=0;i<count;i++){
                    const theta=i*2*Math.PI/count+a,px=x+w*.35*Math.cos(theta),pz=z+w*.35*Math.sin(theta);
                    const diameter=Math.min(w*.2,w*1.8/count);
                    add(cylinder,gold,px,19.25,pz,diameter,.45,diameter);
                    add(cylinder,0xfffaf0,px,19.65,pz,diameter*.9,.45,diameter*.9);
                }
                return;
            }
            // Linen contains two place settings per side. Repeat square tiles along
            // the long axis, keeping the same world scale for both UV coordinates.
            const long=Math.max(w,d),short=Math.min(w,d);
            const repeats=Math.max(1,Math.round(2*long/short)/2);
            const tile=Math.min(short,long/repeats);
            if(!surfaces.has(repeats)){
                const surface=keep(new T.PlaneGeometry().rotateX(-half));
                const uv=surface.attributes.uv;
                for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*repeats);
                surfaces.set(repeats,surface);
            }
            add(surfaces.get(repeats),cloth,x,19.08,z,tile*repeats,1,tile,a+(d>w?half:0));
        }
        const hall=auditorium?auditoriumShell({scene,keep,walls,box,plane,cylinder,add,material,W,H,ceiling,groups}):null;
        accessFloor=auditorium?buildAuditoriumAccess({scene,keep,box,groups,W,H,ceiling,blockers:tierTargets}):null;
        if(hall)pendants=hall.soffit;
        else if(model?['standard','ballroom','roman'].includes(model):finish?.value!=='custom')ballroomShell();
        function ballroomShell(){
        // Modular wall panels scale in number, not in height, with the room.
        const glow=keep(new T.SpriteMaterial({map:luxe?art.glow:contact.map,color:0xffda93,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
        const folds=keep(new T.PlaneGeometry(1,1,96,10));
        const position=folds.attributes.position;
        for(let i=0;i<position.count;i++){
            const u=position.getX(i),v=position.getY(i);
            position.setZ(i,1.6*Math.cos(u*32*Math.PI)*(1.1-v*.25));
        }
        folds.computeVertexNormals();
        const velvet=luxe?keep(new T.MeshStandardMaterial({map:art.drape,roughness:.98,side:T.DoubleSide})):null;
        function wall(x,z,length,angle,nx,nz){
            const root=new T.Group();root.position.set(x,0,z);root.rotation.y=angle;
            function block(color,cx,cy,cz,w,h,d){
                const mesh=new T.Mesh(box,material(color));
                mesh.position.set(cx,cy,cz);mesh.scale.set(w,h,d);root.add(mesh);
            }
            block(0xe4cda9,0,51,0,length,102,8);
            for(const y of [4,88,99])block(cream,0,y,0,length,6,17);
            for(const y of [9,83,95])block(gold,0,y,0,length,1.5,20);
            const count=Math.ceil(length/155);
            for(let i=0;i<count;i++){
                const u=(i+.5)*length/count-length/2,span=length/count;
                block(0xb28047,u,46,0,span-23,65,10);
                block(0xf8ead7,u,46,0,span-26,62,12);
                block(0xd3b07d,u,46,0,span-32,56,13);
                block(0xe7d2b4,u,46,0,span-34,54,14);
                if(luxe&&i%3!==0){
                    const curtain=new T.Mesh(folds,velvet);
                    curtain.position.set(u,46,angle?-nx*10:-nz*10);
                    curtain.scale.set(span-38,56,1);
                    root.add(curtain);
                    block(gold,u,76,0,span-26,2,24);
                }
                const x=u-span/2;
                block(cream,x,47,0,12,80,20);
                for(const y of [13,78])block(gold,x,y,0,16,3,25);
                block(gold,x,49,0,6,28,23);
                block(0xfff3c6,x,50,0,7,18,28);
                for(const sign of [-1,1]){
                    const lamp=new T.Sprite(glow);
                    lamp.position.set(x,50,sign*16);
                    lamp.scale.set(53,82,1);root.add(lamp);
                }
            }
            root.scale.y=ceiling/102;
            scene.add(root);walls.push({mesh:root,x:nx,z:nz});
        }
        wall(W/2,0,W,0,0,-1);wall(W/2,H,W,0,0,1);
        wall(0,H/2,H,half,-1,0);wall(W,H/2,H,half,1,0);
        // Opaque from inside, with a translucent cutaway and cornice from above.
        const ceilingTile=document.createElement('canvas');
        ceilingTile.width=ceilingTile.height=512;
        const ceilingPen=ceilingTile.getContext('2d');
        ceilingPen.fillStyle='#e8d5be';ceilingPen.fillRect(0,0,512,512);
        for(const inset of [4,14,22,42]){
            ceilingPen.strokeStyle=inset===14?'#947040':'#fff2dc';
            ceilingPen.lineWidth=inset===14?4:7;
            ceilingPen.strokeRect(inset,inset,512-inset*2,512-inset*2);
        }
        const pool=ceilingPen.createRadialGradient(256,256,0,256,256,210);
        pool.addColorStop(0,'#ffffff');pool.addColorStop(.12,'#fffde6');pool.addColorStop(.16,'#cfa460');pool.addColorStop(.19,'#fff8cc');pool.addColorStop(1,'#fff2d500');
        ceilingPen.fillStyle=pool;ceilingPen.fillRect(0,0,512,512);
        const ceilingMap=keep(new T.CanvasTexture(ceilingTile));
        ceilingMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
        ceilingMap.colorSpace=T.SRGBColorSpace;
        ceilingMap.wrapS=ceilingMap.wrapT=T.RepeatWrapping;
        ceilingMap.repeat.set(Math.max(1,Math.round(W/190)),Math.max(1,Math.round(H/190)));
        const roof=new T.Mesh(plane,keep(new T.MeshBasicMaterial({map:ceilingMap,color:luxe?0xcebaa9:0xffffff,side:T.BackSide})));
        roof.position.set(W/2,ceiling,H/2);roof.scale.set(W,1,H);
        scene.add(roof);
        const cutaway=new T.Mesh(plane,keep(new T.MeshBasicMaterial({
            map:ceilingMap,transparent:true,opacity:.105,depthWrite:false
        })));
        cutaway.position.copy(roof.position);cutaway.scale.copy(roof.scale);
        scene.add(cutaway);
        const lip=Math.min(15,W*.023,H*.023);
        for(const [offset,width,color] of [[0,lip,0xe0c697],[lip,2,0xa77939],[lip+3,1.5,0xffebc7]]){
            const inset=offset+width/2;
            const edge=keep(new T.MeshBasicMaterial({color,side:T.FrontSide}));
            for(const side of [-1,1]){
                const along=new T.Mesh(plane,edge),across=new T.Mesh(plane,edge);
                along.scale.set(W-2*offset,1,width);
                along.position.set(W/2,ceiling+.3,H/2+side*(H/2-inset));
                across.scale.set(width,1,H-2*(offset+width));
                across.position.set(W/2+side*(W/2-inset),ceiling+.3,H/2);
                scene.add(along,across);
            }
        }
        if(luxe){
            const mount=new T.Group();
            scene.add(mount);pendants=mount;
            const glass=keep(new T.OctahedronGeometry(.5));
            const gem=keep(new T.MeshStandardMaterial({color:0xfff7e1,roughness:.16,metalness:.23,emissive:0xe4a14a,emissiveIntensity:.56}));
            const pieces=[],frames=[],lights=[];
            function piece(list,x,y,z,w,h,d){
                dummy.position.set(x,y,z);dummy.rotation.set(0,0,0);dummy.scale.set(w,h,d);
                dummy.updateMatrix();list.push(dummy.matrix.clone());
            }
            const gleam=keep(new T.SpriteMaterial({map:art.glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
            const rows=Math.min(4,Math.max(1,Math.floor(H/400)));
            for(let row=0;row<rows;row++)for(const side of [.24,.76]){
                const x=W*side,z=H*(row+.55)/rows;
                const r=Math.min(37,W*.072,H*.09);
                piece(frames,x,ceiling-10,z,2,20,2);
                for(let j=0;j<3;j++){
                    const y=ceiling-21-j*10,rad=r*(1-j*.27);
                    piece(frames,x,y,z,rad*2,2,rad*2);
                    for(let i=0;i<32;i++){
                        const t=i*Math.PI/16;
                        const px=x+rad*Math.cos(t),pz=z+rad*Math.sin(t);
                        piece(pieces,px,y-6,pz,4,13+(i%2)*4,4);
                        if(j===0&&i%4===0)piece(lights,px,y+4,pz,5,11,5);
                        if(!j&&i%2===0)for(let k=1;k<6;k++){
                            const f=k/6;
                            piece(pieces,x+(px-x)*f,ceiling-6-14*Math.sqrt(f),z+(pz-z)*f,3,5,3);
                        }
                    }
                }
                const spark=new T.Sprite(gleam);spark.position.set(x,ceiling-33,z);
                spark.scale.set(r*4,r*3,1);mount.add(spark);
            }
            for(const [list,geometry,mat] of [[pieces,glass,gem],[frames,cylinder,material(gold)],[lights,oval,keep(new T.MeshBasicMaterial({color:0xfff5cf}))]]){
                const mesh=keep(new T.InstancedMesh(geometry,mat,list.length));
                list.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mount.add(mesh);
            }
        }
        }
        const halo=keep(new T.MeshBasicMaterial({map:contact.map,color:0xffcf7a,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
        function lightStage(o,points,path){
            const bulb=keep(new T.MeshBasicMaterial({color:0xffefc6}));
            for(let i=0;i<points.length;i++){
                const from=points[i],to=points[(i+1)%points.length];
                const length=Math.hypot(to.x-from.x,to.y-from.y);
                const n=Math.max(1,Math.floor(length/27));
                for(let j=0;j<n;j++){
                    const k=(j+.5)/n;
                    const x=from.x+(to.x-from.x)*k,z=from.y+(to.y-from.y)*k;
                    add(cylinder,bulb,x,25.5,z,3.4,2,3.4);
                    add(plane,halo,x,26.6,z,18,1,18);
                }
            }
            // Find a continuous span on the actual polygon, even for concave stages.
            let span=0,left=0,row=0;
            for(let i=1;i<=18;i++){
                const y=i*o.h/20,xs=[];
                path.forEach((p,k)=>{
                    const q=path[(k+1)%path.length];
                    if((p.y>y)!==(q.y>y))xs.push(p.x+(q.x-p.x)*(y-p.y)/(q.y-p.y));
                });
                xs.sort((a,b)=>a-b);
                for(let k=1;k<xs.length;k+=2){
                    const width=xs[k]-xs[k-1];
                    if(width>span){span=width;left=xs[k-1];row=y;}
                }
            }
            if(span<28)return;
            const angle=-o.angle*Math.PI/180;
            const mid=rotate(o,left+span/2,row);
            if(luxe){
                const width=span*.87,height=Math.min(105,width*.37);
                const screen=keep(new T.MeshBasicMaterial({map:art.backdrop(o.name),side:T.DoubleSide}));
                const screenGeo=keep(new T.PlaneGeometry(width,height));
                const panel=new T.Mesh(screenGeo,screen);
                const back=rotate(o,left+span/2,row-4);
                panel.position.set(back.x,25+height/2,back.y);
                panel.rotation.y=angle;scene.add(panel);
                for(const side of [-1,1]){
                    const edge=rotate(o,left+span/2+side*width*.5,row);
                    add(box,gold,edge.x,25+height/2,edge.y,3,height,5,angle);
                    for(const offset of [.35,.39,.43]){
                        const vase=rotate(o,left+span/2+side*width*offset,row+Math.min(30,o.h*.22));
                        bouquet(vase.x,vase.y,24,Math.min(13,width*.027));
                    }
                    for(let j=0;j<3;j++){
                        const speaker=rotate(o,left+span/2+side*width*.45,row+7);
                        add(box,0x1f1921,speaker.x,38+j*18,speaker.y,14,17,14,angle);
                    }
                }
            }
            const rig=luxe?143:93;
            add(box,0x332b36,mid.x,rig,mid.y,span*.94,3,4,angle);
            const count=Math.max(3,Math.min(9,Math.floor(span/75)));
            const radius=Math.min(42,span/count*.46,o.h*.28);
            for(let i=0;i<count;i++){
                const u=left+span*(.08+.84*i/(count-1));
                const head=rotate(o,u,row);
                let v=row;
                for(let j=1;j<=10;j++){
                    const next=row+j*Math.min(4,o.h*.04);
                    if(!insideZone(path,{x:u,y:next}))break;
                    v=next;
                }
                const aim=rotate(o,u,(v+row)/2);
                const tint=[0x8ccaff,0xffce91,0xffacd6,0xffe8b3][i%4];
                const start=toWorld(head,rig-7),end=toWorld(aim,24.4);
                add(cylinder,0x302c38,head.x,rig-4,head.y,10,7,10);
                add(cylinder,bulb,head.x,rig-7.5,head.y,8,1,8);
                const flash=new T.Sprite(keep(new T.SpriteMaterial({map:luxe?art.glow:contact.map,color:tint,transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
                flash.position.copy(start);flash.scale.setScalar(35);scene.add(flash);
                const beam=new T.Mesh(keep(new T.CylinderGeometry(3,radius,start.distanceTo(end),24,1,true)),
                    keep(new T.MeshBasicMaterial({color:tint,transparent:true,opacity:.105,depthWrite:false,blending:T.AdditiveBlending})));
                beam.position.lerpVectors(start,end,.5);
                beam.quaternion.setFromUnitVectors(up,start.clone().sub(end).normalize());
                scene.add(beam);
                // Bound the lighting cost independently of the stage width.
                if(i===0||i===Math.floor(count/2)||i===count-1){
                    const light=new T.SpotLight(tint,luxe?66000:14500,luxe?240:132,Math.atan2(radius,rig-33),.72,2);
                    light.position.copy(start);light.target.position.copy(end);
                    scene.add(light,light.target);
                }
            }
        }
        const strip=keep(new T.MeshBasicMaterial({color:0xffdf93}));
        const riser=material(0x43343f),concrete=material(0x808995);
        const safety=keep(new T.MeshBasicMaterial({color:0xffc326}));
        const balconies=buildBalconies(groups);
        if(balconies){
            keep(balconies.geometry);
            keep(balconies.material);
            scene.add(balconies);
        }
        function drawTiers({tiers=[],tierSetting,balcony,curvedTreads}){
            if(balcony||curvedTreads)return;
            const outdoor=tierSetting==='OUTDOOR';
            for(const {x,z,width,depth,height,front,angle=0} of tiers){
                if(height<=0)continue;
                // The centre is already in world space. Rotate the trim around it.
                const a=-angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
                const band=Math.min(depth*.3,outdoor?3.2:1.8);
                const edge=front*(depth-band)/2;
                add(box,outdoor?concrete:riser,x,height/2,z,width,height,depth,a);
                add(box,outdoor?safety:gold,x+edge*s,height,z+edge*c,width,1.2,band,a);
                const marker=Math.min(4,width*.14);
                for(const side of [-1,1]){
                    const u=side*(width/2-marker);
                    add(box,strip,x+u*c,height+.6,z-u*s,marker,1,depth*.6,a);
                }
            }
        }
        for(const group of groups){
            const {o,points,path,caption}=group;
            if(group.tiers?.length)drawTiers(group);
            if(!o.parentKey&&o.surfaceType==='FLAT'&&!group.chairs.length&&!group.admissionZones?.length){
                const outline=new T.Shape(points.map(v=>new T.Vector2(v.x,-v.y)));
                const tile=keep(new T.ShapeGeometry(outline).rotateX(-half));
                const mesh=new T.Mesh(tile,keep(new T.MeshStandardMaterial({
                    color:o.surfaceUse==='EMPTY'?0x475268:o.color,roughness:.58,metalness:.07
                })));
                mesh.position.y=.5;mesh.receiveShadow=true;scene.add(mesh);
                const edge=keep(new T.BufferGeometry().setFromPoints(points.map(v=>toWorld(v,1))));
                scene.add(new T.LineLoop(edge,strip));
            }
            const p=rotate(o,o.w/2,o.h/2),a=-o.angle*Math.PI/180;
            if(o.kind==='stage'){
                if(hall)stageAim=hall.stage(points);
                else lightStage(o,points,path);
                const shape=new T.Shape(points.map(v=>new T.Vector2(v.x,-v.y)));
                const geo=keep(new T.ExtrudeGeometry(shape,{depth:24,bevelEnabled:false}));
                geo.rotateX(-half);
                const mesh=new T.Mesh(geo,hall?[material(0x464149),material(0xc6864e)]:[material(0x635169),material(0x493749)]);
                mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
                const rim=keep(new T.BufferGeometry().setFromPoints(points.map(v=>toWorld(v,25))));
                scene.add(new T.LineLoop(rim,keep(new T.LineBasicMaterial({color:0xffdb86}))));
                const center=rotate(o,o.w/2,o.h*.25);
                if(!luxe&&!auditorium)label(o.name,center.x,38,center.y,Math.min(154,o.w*.6));
            }else if(o.kind==='gate'&&['GATE_LINE','GATE_RECESS','SCREEN'].includes(o.source?.objectType)){
                const height=o.source.objectHeight;
                add(box,o.source.objectType==='GATE_LINE'?gold:0x48332a,p.x,o.source.layoutZ+height/2,p.y,o.w,height,o.h,a);
            }else if(o.kind==='gate'){
                for(const sign of [-1,1])add(box,gold,p.x+sign*.46*o.w*Math.cos(a),24,p.y-sign*.46*o.w*Math.sin(a),7,48,10,a);
                add(box,0x48332a,p.x,48,p.y,o.w,6,11,a);
                if(!o.source||o.source.label||o.name!==o.source.objectType)label(o.name,p.x,61,p.y,Math.min(172,o.w));
            }else if(!o.parentKey&&!group.admissionZones?.length&&!groups.some(c=>c.o.parentKey&&c.o.parentKey===o.standKey)){
                const center=rotate(o,o.w/2,12);
                label(caption||o.name,center.x,tierTop(group)+34,center.y,Math.min(o.w*.38,114));
            }
        }
        const fabrics=new Map();
        function upholstery(color){
            if(!luxe)return color;
            if(!fabrics.has(color)){
                const tone=new T.Color(color).multiplyScalar(.68);
                fabrics.set(color,keep(new T.MeshPhysicalMaterial({color:tone,roughness:.86,sheen:.72,
                    sheenColor:new T.Color(color).lerp(new T.Color(0xffdec6),.23),sheenRoughness:.57})));
            }
            return fabrics.get(color);
        }
        const trim=keep(new T.MeshStandardMaterial({color:0xd3a264,metalness:.45,roughness:.28}));
        const bead=keep(new T.TorusGeometry(.435,.018,5,24));
        for(const {p,t,angle:a,color,depth} of furniture){
            const {x,y:z}=p,w=t.renderWidth??t.w;
            if(t.shape){
                const geo=t.shape==='CIRCLE'?cylinder:box;
                add(plane,contact,x,.4,z,w*1.82,1,depth*1.82,a);
                add(geo,gold,x,2,z,w+1,1.5,depth+1,a);
                add(geo,0xf8e6cb,x,10,z,w,15,depth,a);
                add(geo,0xe8c797,x,18,z,w+1,2,depth+1,a);
                dressTable(x,z,w,depth,a,t.shape==='CIRCLE');
                if(luxe)tableDecor(x,z,w,depth,a,t.shape==='CIRCLE');
                label(t.display,x,luxe?36:24,z,Math.min(31,w*.56),w*45);
            }else{
                const base=t.elevation||0;
                function part(geo,mat,u,y,v,sx,sy,sz){
                    add(geo,mat,x+(u*Math.cos(a)+v*Math.sin(a))*w,base+w*y,
                        z+(v*Math.cos(a)-u*Math.sin(a))*w,w*sx,w*sy,w*sz,a);
                }
                add(plane,contact,x,base+.38,z,w*1.7,1,w*1.65,a);
                if(hall){
                    theatreChair(part,box,soft,upholstery(color),0x9b5936);
                    continue;
                }
                for(const u of [-.33,.33])for(const v of [-.3,.3])part(box,gold,u,.26,v,.072,.52,.072);
                part(soft,gold,0,.52,0,.91,.12,.88);
                const fabric=upholstery(color);
                part(soft,fabric,0,.63,0,.89,.18,.85);
                part(oval,luxe?trim:gold,0,1.02,.365,.98,1.1,.17);
                part(oval,fabric,0,1.02,.365,.86,.99,.21);
                if(luxe){
                    for(const side of [-1,1])part(bead,trim,0,1.02,.365+side*.047,.98,1.12,1);
                    part(soft,trim,0,.55,0,.93,.035,.89);
                    part(soft,fabric,0,.71,0,.82,.085,.76);
                }
                for(const side of [-1,1])part(box,gold,side*.27,.83,.37,.05,.56,.05);
            }
        }
        for(const [geo,byMat] of batches)for(const [mat,matrices] of byMat){
            const mesh=keep(new T.InstancedMesh(geo,mat,matrices.length));
            matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
            if(mat===riser||mat===concrete)tierTargets.push(mesh);
            mesh.castShadow=mat!==floorMat&&geo!==plane&&mat!==crystal&&geo!==bead;
            mesh.receiveShadow=geo!==plane;
            scene.add(mesh);
        }
    }

    // Software projection for embedded browsers without WebGL2.
    function paintCanvas(){
        const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
        c.clearRect(0,0,w,h);
        camera.updateMatrixWorld();
        const project=(p,y=0)=>{
            const v=toWorld(p,y).project(camera);
            return [(v.x+1)*w/2,(1-v.y)*h/2,v.z];
        };
        function poly(points,y,fill){
            c.beginPath();for(const p of points){const [x,z]=project(p,p.level??y);c.lineTo(x,z);}
            c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle='#e4c899';c.stroke();
        }
        function caption(text,p,height,size){
            const [x,y,z]=project(p,height);if(z>1||z<0)return;
            c.font='bold '+size+'px Segoe UI';c.textAlign='center';
            const span=c.measureText(text).width+16;
            c.fillStyle='#281a19e6';c.fillRect(x-span/2,y-size,span,size*1.6);
            c.fillStyle='#ffedce';c.fillText(text,x,y+size*.22);
        }
        poly(zoneRect(0,0,W,H),0,'#dcc1a2');
        for(const g of groups)if(g.o.kind==='stage'){
            poly(g.points,0,'#1d1927');poly(g.points,22,'#453548');
        }
        const tiers=[];
        for(const group of groups)for(const t of group.tiers||[]){
            if(t.height>0)tiers.push({t,outdoor:group.tierSetting==='OUTDOOR',distance:project({x:t.x,y:t.z},t.height)[2]});
        }
        for(const {t,outdoor} of tiers.sort((a,b)=>b.distance-a.distance)){
            const a=(t.angle||0)*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);
            const corners=t.outline||zoneRect(-t.width/2,-t.depth/2,t.width,t.depth).map(({x,y})=>
                ({x:t.x+x*cs-y*sn,y:t.z+x*sn+y*cs}));
            for(let i=0;i<corners.length;i++){
                const p=corners[i],q=corners[(i+1)%corners.length];
                poly([p,q,{...q,level:t.height},{...p,level:t.height}],0,outdoor?'#667184':'#43343f');
            }
            poly(corners,t.height,outdoor?'#a8b0bb':'#604b5a');
            const i=t.front===1?2:0;
            const edge=t.outline?corners.slice(0,corners.length/2):corners.slice(i,i+2);
            c.beginPath();
            for(const p of edge)c.lineTo(...project(p,t.height).slice(0,2));
            c.strokeStyle=outdoor?'#ffc326':'#d9a253';
            c.lineWidth=outdoor?3:2;c.stroke();c.lineWidth=1;
        }
        for(const {mesh,zone,anchor} of admissionMasks){
            const pos=mesh.geometry.getAttribute('position');
            c.beginPath();
            for(let i=0;i<pos.count;i++){
                const [x,y]=project({x:pos.getX(i),y:pos.getZ(i)},pos.getY(i));
                if(i%3===0)c.moveTo(x,y);else c.lineTo(x,y);
            }
            c.globalAlpha=.75;c.fillStyle=zone.color;c.fill();c.globalAlpha=1;
            caption(zone.name,anchor,anchor.height+12,Math.max(13,w/95));
        }
        const sorted=furniture.map(f=>({...f,pt:project(f.p,10+(f.t.elevation||0))})).sort((a,b)=>b.pt[2]-a.pt[2]);
        for(const {t,p,color,depth,angle,pt} of sorted){
            if(pt[2]>1||pt[2]<0)continue;
            const dist=toWorld(p,10+(t.elevation||0)).applyMatrix4(camera.matrixWorldInverse);
            const span=t.w*h/(2*Math.tan(camera.fov*Math.PI/360)*Math.max(1,-dist.z));
            if(theatre||t.shape){
                const pts=t.shape==='CIRCLE'?Array.from({length:26},(_,n)=>({x:t.w/2*Math.cos(n*Math.PI/13),y:t.w/2*Math.sin(n*Math.PI/13)})):zoneRect(-t.w/2,-depth/2,t.w,depth);
                poly(pts.map(v=>({x:p.x+v.x*Math.cos(angle)+v.y*Math.sin(angle),y:p.y-v.x*Math.sin(angle)+v.y*Math.cos(angle)})),
                    theatre?t.elevation+3:18,theatre?color:'#eddaba');
                if(!theatre&&span>25)caption(t.display,p,22,Math.min(22,span*.22));
            }else{
                const img=(camera.position.z-p.y)*Math.cos(angle)+(camera.position.x-p.x)*Math.sin(angle)>0?images.back:images.chair;
                if(img.naturalWidth)c.drawImage(img,pt[0]-span*.53,pt[1]-span,span*1.06,span*1.55);
                c.fillStyle=color;c.beginPath();c.arc(pt[0],pt[1]-span*.28,span*.34,0,Math.PI*2);c.fill();
            }
        }
        for(const g of groups){
            const {o}=g;
            if(o.parentKey||g.admissionZones?.length||groups.some(c=>c.o.parentKey&&c.o.parentKey===o.standKey))continue;
            caption(g.caption||o.name,rotate(o,o.w/2,o.kind==='section'?12:o.h*.3),tierTop(g)+36,Math.max(13,w/95));
        }
    }
    // Keep one WebGL context and camera through edits. Rebuild geometry only on commit.
    function clearScene(){
        extensionGeneration++;
        scene.clear();scene.fog=null;scene.environment=null;scene.environmentIntensity=1;pendants=city=stageAim=pads=accessFloor=lightTheatre=null;
        host.classList.remove('eye-level');
        walls.length=labels.length=tierTargets.length=admissionMasks.length=0;
        for(const a of assets)a.dispose();
        assets.clear();
    }
    const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const raycaster=new T.Raycaster();
    let edit=null;
    function project(p,height=0){
        const v=toWorld(p,height).project(camera);
        return {x:(v.x+1)*host.clientWidth/2,y:(1-v.y)*host.clientHeight/2};
    }
    function world(e,height=0){
        const r=canvas.getBoundingClientRect();
        if(!r.width||!r.height)return null;
        raycaster.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera);
        const p=raycaster.ray.intersectPlane(new T.Plane(up,-height),new T.Vector3());
        return p?{x:p.x,y:p.z}:null;
    }
    // Let navigation gestures bubble to OrbitControls on the shared viewport.
    let editPointer=null,navigating=false;
    orbit.addEventListener('start',()=>{navigating=true;});
    orbit.addEventListener('end',()=>{navigating=false;});
    overlay.onpointerdown=e=>{
        if(editPointer!==null){e.stopPropagation();return;}
        if(navigating||e.button!==0||!e.isPrimary||e.shiftKey||edit.orbitAt(e))return;
        e.stopPropagation();
        editPointer=e.pointerId;
        overlay.setPointerCapture(e.pointerId);
        edit.start(e,world);
    };
    overlay.onpointermove=e=>{if(overlay.hasPointerCapture(e.pointerId))edit.move(e,world);};
    overlay.onpointerup=e=>{
        if(editPointer!==e.pointerId)return;
        editPointer=null;
        edit.end();
    };
    overlay.onpointercancel=overlay.onlostpointercapture=e=>{
        if(editPointer!==e.pointerId)return;
        e.stopPropagation();
        editPointer=null;
        edit?.cancel();
    };
    overlay.onwheel=e=>{if(editPointer!==null){e.stopPropagation();e.preventDefault();}};
    createScene();
    if(finish&&renderer)finish.onchange=()=>{
        const wasTheatre=!!theatre;
        configureVenue();
        clearScene();populate();createScene();renderer.shadowMap.needsUpdate=true;
        if(inside){if(wasTheatre!==!!theatre)enter();else walk();}
        else if(wasTheatre!==!!theatre){select.value='room';fit();}
        else request();
    };
    byId('help3').textContent=(renderer?'':'Software view · ')+'Drag to orbit · Scroll or pinch to zoom · Right-drag to pan · Double-click to focus';
    const observer=new ResizeObserver(resize);
    observer.observe(host);resize();
    function dispose(){
        disposed=true;cancelAnimationFrame(frame);
        navEvents.abort();observer.disconnect();orbit.dispose();
        clearScene();
        renderer?.dispose();renderer?.forceContextLoss();
        for(const key of ['in3','out3','fit3','top3','inside3'])if(byId(key))byId(key).onclick=null;
        if(finish){finish.onchange=null;finish.hidden=false;finish.disabled=false;}
        host.classList.remove('theatre');
        overlay.remove();
        select.onchange=null;canvas.ondblclick=null;
        for(const image of Object.values(images))image.onload=null;
    }
    return {
        dispose,tips,
        editing(callbacks){
            edit=callbacks;
            if(insideButton)insideButton.disabled=!renderer||!!edit;
            if(edit&&inside){
                cameraMode(false);
                select.value='room';top=false;fit();
            }
            editPointer=null;
            if(edit)host.append(overlay);
            else {overlay.remove();if(inside){pitch=Math.max(-.18,pitch);walk();}}
            request();
        },
        repaint(){if(edit)edit.paint(overlay,project);},
        sync(width,height,items){
            const resized=W!==width||H!==height;
            W=width;H=height;groups=items;
            const wasTheatre=!!theatre;
            configureVenue();
            orbit.maxDistance=Math.hypot(W,H)*10;
            fillSelector(false);
            clearScene();populate();
            createScene();
            if(renderer)renderer.shadowMap.needsUpdate=true;
            if(inside){
                if(wasTheatre!==!!theatre)enter();
                else if(resized||theatre||auditorium)walk();
            }else if(resized){select.value='room';fit('room',true);}
            request();
        }
    };
}
