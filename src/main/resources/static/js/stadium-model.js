// The clickable model inside the stadium builder. It shows the choices as simple blocks and is rebuilt while they change.
// The finished look belongs to the viewer; both take their measures from the same geometry.
import * as T from 'three';
import {OrbitControls} from '/vendor/three/OrbitControls.js';

const PI=Math.PI,half=PI/2,SEEN=30;
const concrete=0xcfccc3,wall=0xbdb9ae,plate=0xe9e6dd,lawn=0x6f9a48,track=0xb9614b,orange=0xff831e;

export function openModel(host,{geometry,describe,labels,choose,hover}){
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true}),canvas=renderer.domElement;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
    host.replaceChildren(canvas);
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(SEEN,1,1,3000),orbit=new OrbitControls(camera,canvas);
    Object.assign(orbit,{maxPolarAngle:half-.05,minPolarAngle:.001,minDistance:25,maxDistance:900,zoomToCursor:true,screenSpacePanning:false});
    scene.add(new T.HemisphereLight(0xffffff,0x938d80,2.1));
    const sun=new T.DirectionalLight(0xffffff,1.7);
    sun.position.set(-60,150,70);scene.add(sun);

    const solid=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    const lit=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x2b2b2b});
    const ghost=new T.MeshBasicMaterial({color:0x7d8296,transparent:true,opacity:.2,side:T.DoubleSide,depthWrite:false});
    const ghostLit=new T.MeshBasicMaterial({color:0x6146dc,transparent:true,opacity:.36,side:T.DoubleSide,depthWrite:false});
    const glow=new T.MeshBasicMaterial({color:orange,transparent:true,opacity:.42,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8});
    const edge=new T.LineBasicMaterial({color:0xd85a00});
    const canopy=new T.MeshLambertMaterial({color:0xf4f4f0,transparent:true,opacity:.34,side:T.DoubleSide,depthWrite:false});
    const ribs=new T.LineBasicMaterial({color:0x8f949b});
    const kept=[solid,lit,ghost,ghostLit,glow,edge,canopy,ribs];

    // ---- small signs, kept between rebuilds
    const signs=new Map(),PLUS={tone:'#6146dc',back:'#ffffffc8'},QUIET={wide:true,tone:'#4c546d',back:'#ffffffb0'},ACTIVE={wide:true,tone:'#ffffff',back:'#6146dcf0'};
    function sign(text,{small='',tone='#ffffff',back='',wide=false}={}){
        const key=[text,small,tone,back,wide].join('|');
        if(!signs.has(key)){
            const c=document.createElement('canvas'),pen=c.getContext('2d');
            c.width=wide?512:192;c.height=96;
            if(back){pen.fillStyle=back;pen.beginPath();pen.roundRect(4,4,c.width-8,88,wide?26:44);pen.fill();}
            pen.fillStyle=tone;pen.strokeStyle='#1c2233c8';pen.lineJoin='round';pen.textAlign='center';pen.textBaseline='middle';
            const write=(words,size,y)=>{             // without a plate behind it a word gets a dark edge
                pen.font='800 '+size+'px "Segoe UI",Tahoma,sans-serif';
                if(!back){pen.lineWidth=size*.2;pen.strokeText(words,c.width/2,y,c.width-20);}
                pen.fillText(words,c.width/2,y,c.width-20);
            };
            write(text,small?58:wide?56:76,small?32:50);
            if(small)write(small,34,75);
            const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
            signs.set(key,new T.SpriteMaterial({map,depthTest:false,transparent:true}));
        }
        return signs.get(key);
    }
    function put(material,x,y,z,width,ratio){
        const s=new T.Sprite(material);
        s.position.set(x,y,z);s.scale.set(width,width*ratio,1);s.renderOrder=5;
        return s;
    }

    // ---- the pitch, drawn once
    const grass=(()=>{
        const c=document.createElement('canvas'),g=c.getContext('2d');c.width=1050;c.height=680;
        for(let i=0;i<14;i++){g.fillStyle=i%2?'#5b9040':'#669b48';g.fillRect(i*75,0,75,680);}
        g.strokeStyle='#ffffffd9';g.lineWidth=5;g.strokeRect(5,5,1040,670);
        g.beginPath();g.moveTo(525,5);g.lineTo(525,675);g.stroke();g.beginPath();g.arc(525,340,91,0,2*PI);g.stroke();
        for(const x of [5,880])g.strokeRect(x,138,165,404);
        for(const x of [5,990])g.strokeRect(x,248,55,184);
        const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;kept.push(map);
        const m=new T.MeshLambertMaterial({map});kept.push(m);
        return m;
    })();
    const flats=new Map();
    const flat=hex=>{if(!flats.has(hex))flats.set(hex,new T.MeshLambertMaterial({color:hex}));return flats.get(hex);};

    let world=new T.Group(),items=new Map(),picks=[],over=null,chosen=new Set(),sides=new Map(),reach=0,EX=70,EZ=50,TOP=12,frame=0,closed=false;
    scene.add(world);
    const linear=new Map(),tone=(hex,k=1)=>{const key=hex+'/'+k;if(!linear.has(key)){const c=new T.Color(hex).multiplyScalar(k);linear.set(key,[c.r,c.g,c.b]);}return linear.get(key);};
    function shell(){
        const pos=[],col=[];
        return {
            quad(a,b,c,d,hex,k){const q=tone(hex,k);pos.push(...a,...b,...c,...a,...c,...d);for(let i=0;i<6;i++)col.push(...q);},
            mesh(material){
                const g=new T.BufferGeometry();
                g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
                g.computeVertexNormals();
                return new T.Mesh(g,material);
            }
        };
    }
    function drop(object){object.traverse(o=>{if(!o.isSprite)o.geometry?.dispose();});object.removeFromParent();}
    const built=b=>!!b&&b.kind!=='none';

    /** One block: concrete steps with a strip for every row that sells places. */
    function blockMesh(block,color){
        const {run,tier,kind,from,to}=block,{t,d,y,rise,rows,back,deck}=tier,s=shell(),sold=geometry.rowsOf(block);
        const n=run.bend?Math.max(1,Math.ceil(run.bend*(to-from)/.11)):1;
        const P=(u,d,h)=>{const [x,z]=run.at(u,d);return [x,h,z];};
        const full={...block,cut:undefined};
        const span=(part,d0,h0,d1,h1,hex,k)=>{
            const [a0,b0]=geometry.ends(part,d0),[a1,b1]=geometry.ends(part,d1);
            for(let i=0;i<n;i++){const u=i/n,v=(i+1)/n;s.quad(P(a0+(b0-a0)*u,d0,h0),P(a0+(b0-a0)*v,d0,h0),P(a1+(b1-a1)*v,d1,h1),P(a1+(b1-a1)*u,d1,h1),hex,k);}
        };
        const base=t?y-2.6:0;
        span(full,d,base,d,y,wall,.92);
        for(let i=0;i<rows;i++){
            const e=d+i,h=y+i*rise;
            if(i)span(full,e,h-rise,e,h,concrete,.8);
            span(full,e,h,e+1,h,concrete,1);
            if(i>=sold)continue;
            if(kind==='ga')span(block,e+.06,h+.05,e+.94,h+.05,color,i%2?1.08:.94);
            else{                                   // numbered places stand up from their row
                span(block,e+.34,h,e+.34,h+.5,color,.74);
                span(block,e+.34,h+.5,e+.86,h+.5,color,i%2?1.06:.95);
            }
        }
        const last=y+(rows-1)*rise;
        span(full,back,last,back,deck+.9,wall,1.04);
        span(full,back,deck+.9,back+1.4,deck+.9,concrete,1.03);
        span(full,back+1.4,0,back+1.4,deck+.9,wall,.86);
        for(const end of [0,1]){
            const u=d=>geometry.ends(full,d)[end];
            for(let i=0;i<rows;i++){const e=d+i,h=y+i*rise;s.quad(P(u(e),e,base),P(u(e+1),e+1,base),P(u(e+1),e+1,h),P(u(e),e,h),wall,.9);}
        }
        return s.mesh(solid);
    }
    function ghostMesh(block){
        const {run,tier}=block,s=shell(),ring=geometry.outline({...block,cut:undefined}),m=ring.length/2,h=tier.t?tier.y-.6:.3;
        for(let i=0;i<m-1;i++){const p=[ring[i],ring[i+1],ring[ring.length-2-i],ring[ring.length-1-i]].map(q=>[q.x,h,q.z]);s.quad(...p,0xffffff);}
        return s.mesh(ghost);
    }
    /** The same surface once more in orange, and a line around it. */
    function highlight(item){
        const g=new T.Group();
        if(built(item.block))g.add(new T.Mesh(item.mesh.geometry,glow));
        const {run,tier}=item.block,ring=geometry.outline(item.block),rows=built(item.block)?geometry.rowsOf(item.block):0;
        const points=ring.map(p=>{const {d}=run.find(p.x,p.z);return new T.Vector3(p.x,rows?tier.y+Math.min(rows-1,Math.max(0,d-tier.d))*tier.rise+.75:tier.t?tier.y-.5:.45,p.z);});
        g.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(points),edge));
        return g;
    }
    function capsule(A,r){const s=new T.Shape();s.moveTo(-A,-r);s.lineTo(A,-r);s.absarc(A,0,r,-half,half,false);s.lineTo(-A,r);s.absarc(-A,0,r,half,3*half,false);return s;}
    function rounded(x,z,r){
        const s=new T.Shape();
        s.moveTo(r-x,-z);s.lineTo(x-r,-z);s.absarc(x-r,r-z,r,-half,0,false);s.lineTo(x,z-r);s.absarc(x-r,z-r,r,0,half,false);
        s.lineTo(r-x,z);s.absarc(r-x,z-r,r,half,PI,false);s.lineTo(-x,r-z);s.absarc(r-x,r-z,r,PI,3*half,false);
        return s;
    }
    function ground(shape,hex,y){
        const m=new T.Mesh(new T.ShapeGeometry(shape,24),flat(hex));
        m.rotation.x=-half;m.position.y=y;world.add(m);
    }

    /** Show a design. Its places in the camera stay where they were. */
    function show(design){
        const {runs,blocks}=geometry.plan(design);
        drop(world);world=new T.Group();scene.add(world);items=new Map();picks=[];over=null;sides=new Map();
        let ex=60,ez=44;TOP=8;
        for(const run of runs){
            const top=run.tiers.at(-1);
            if(top)TOP=Math.max(TOP,top.deck+(run.roof?6:0));
            for(let i=0;i<=12;i++){const [x,z]=run.at(i/12,top?top.back+2:3);ex=Math.max(ex,Math.abs(x));ez=Math.max(ez,Math.abs(z));}
        }
        EX=ex+7;EZ=ez+7;
        ground(rounded(EX,EZ,Math.min(EX,EZ)*.42),plate,-.25);
        const inner=new T.Shape(runs.flatMap(r=>Array.from({length:r.bend?17:2},(_,i)=>{const [x,z]=r.at(r.bend?i/16:i,0);return new T.Vector2(x,-z);})));
        ground(inner,lawn,.02);
        if(design.track){ground(capsule(42.2,46.3),track,.06);ground(capsule(42.2,36.5),lawn,.09);}
        const field=new T.Mesh(new T.PlaneGeometry(105,68),grass);
        field.rotation.x=-half;field.position.y=.14;world.add(field);
        const words=labels();
        for(const block of blocks){
            const {run,tier,from,to,key,kind,number}=block,u=(from+to)/2,mesh=built(block)?blockMesh(block,describe(block,design).color):ghostMesh(block);
            mesh.userData.key=key;world.add(mesh);picks.push(mesh);
            const width=run.len(tier.d)*(to-from),item={block,mesh};
            const [x,z]=run.at(u,tier.d+(built(block)?geometry.rowsOf(block)*.5:tier.rows*.5)),h=built(block)?tier.y+geometry.rowsOf(block)*.5*tier.rise+1.6:tier.t?tier.y:1.2;
            const small=kind==='vip'?'VIP':kind==='seats'?words.seats:'';        // general admission is the ordinary block
            world.add(item.sign=put(built(block)?sign(String(number),{small}):sign('+',PLUS),x,h,z,Math.min(12,Math.max(4,width*.86)),.5));
            items.set(key,item);
        }
        /** A see-through roof over a part of a run. */
        function roof(run,top,from,to){
            const s=shell(),lines=[],n=run.bend?Math.max(3,Math.ceil(run.bend*(to-from)/.12)):6,deep=top.back+2.4,front=Math.max(1.5,deep-Math.max(9,Math.min(38,deep*.7))),high=top.deck+5.6,lip=high+3;
            const P=(u,d,h)=>{const [x,z]=run.at(from+(to-from)*u,d);return [x,h,z];};
            for(let i=0;i<n;i++)s.quad(P(i/n,front,lip),P((i+1)/n,front,lip),P((i+1)/n,deep,high),P(i/n,deep,high),0xffffff);
            for(let i=0;i<=n;i++){lines.push(...P(i/n,front,lip),...P(i/n,deep,high),...P(i/n,deep,high),...P(i/n,deep,0));if(i<n)lines.push(...P(i/n,front,lip),...P((i+1)/n,front,lip),...P(i/n,deep,high),...P((i+1)/n,deep,high));}
            world.add(s.mesh(canopy));
            const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(lines,3));world.add(new T.LineSegments(g,ribs));
        }
        for(const run of runs){
            const top=run.tiers.at(-1);
            if(run.roof&&top){
                roof(run,top,0,1);
                for(const other of [run.next,run.prev]){                    // the same roof goes on over a top tier that ends round the bend
                    const tier=other?.rows===run.rows&&!other.roof?other.tiers[top.t]:null;
                    if(!tier)continue;
                    const list=other===run.next?tier.blocks:tier.blocks.slice().reverse(),n=list.findIndex(b=>!built(b));
                    if(n>0)roof(other,tier,other===run.next?0:list[n-1].from,other===run.next?list[n-1].to:1);
                }
            }
            if(!words.sides[run.side])continue;
            if(!top){                               // a side without a stand can be clicked to get one
                const s=shell(),P=(u,d)=>{const [x,z]=run.at(u,d);return [x,.3,z];},n=run.bend?12:1;
                for(let i=0;i<n;i++)s.quad(P(i/n,1),P((i+1)/n,1),P((i+1)/n,9),P(i/n,9),0xffffff);
                const mesh=s.mesh(ghost);mesh.userData.side=run.side;world.add(mesh);picks.push(mesh);
                const [x,z]=run.at(.5,5);world.add(put(sign('+',PLUS),x,1.4,z,10,.5));
            }
            const [,,nx,nz]=run.at(.5,0),[x,z]=run.at(.5,(top?top.back+2:9)+6+15*Math.abs(nx));      // the words are wide, so left and right stand further away
            const name=put(sign(words.sides[run.side],QUIET),x,.6,z,37,96/512);
            name.userData={name:words.sides[run.side],nx,nz,high:top?top.deck+(run.roof?14:7):.6};sides.set(run.side,name);world.add(name);
        }
        select(chosen);
        const now=Math.hypot(EX,EZ);
        if(!reach)fit();
        else if(Math.abs(now/reach-1)>.004){camera.position.sub(orbit.target).multiplyScalar(now/reach).add(orbit.target);orbit.update();}
        reach=now;
        request();
    }
    function select(keys,side){
        chosen=new Set(keys);
        for(const [key,item] of items){
            if(chosen.has(key)&&!item.halo)world.add(item.halo=highlight(item));
            else if(!chosen.has(key)&&item.halo){item.halo.children.at(-1).geometry.dispose();item.halo.removeFromParent();item.halo=null;}
        }
        if(side!==undefined)for(const [key,s] of sides)s.material=sign(s.userData.name,key===side?ACTIVE:QUIET);
        request();
    }

    // ---- camera
    const view=new T.Vector3(-.3,.74,.86).normalize();
    /** The smallest distance and the middle at which the whole stadium is inside the picture. */
    function fit(direction=view){
        const x=new T.Vector3(),y=new T.Vector3(),z=direction,p=new T.Vector3(),target=new T.Vector3(0,2,0),tan=Math.tan(SEEN*PI/360);
        x.crossVectors(new T.Vector3(0,1,0),z).normalize();y.crossVectors(z,x);
        const points=[];
        for(let i=0;i<24;i++){                      // the plate is round at its corners
            const a=i/12*PI,c=Math.cos(a),s=Math.sin(a),k=1/Math.pow(Math.abs(c)**4+Math.abs(s)**4,.25);
            for(const h of [0,TOP])points.push(new T.Vector3(c*k*(EX-(h?6:0)),h,s*k*(EZ-(h?6:0))));
        }
        for(const s of sides.values()){
            const {nx,nz,high}=s.userData;
            for(const k of [-19,19])points.push(new T.Vector3(s.position.x,behind(nx,nz,z)?high+3:0,s.position.z).addScaledVector(x,k));
        }
        let far=60;
        for(let turn=0;turn<6;turn++){
            const see=(axis,room)=>{                // how far the edges on both sides ask the camera to go back
                let low=0,high=0;
                for(const q of points){p.copy(q).sub(target);const u=p.dot(axis)/room,d=p.dot(z);high=Math.max(high,u+d);low=Math.max(low,d-u);}
                return [low,high];
            };
            const [l,r]=see(x,tan*camera.aspect),[b,t]=see(y,tan);
            far=Math.max((l+r)/2,(b+t)/2,60);
            target.addScaledVector(x,(r-l)/2*tan*camera.aspect).addScaledVector(y,(t-b)/2*tan);
        }
        // Keep turning around a point on the ground.
        const drop=target.y/z.y;
        orbit.target.copy(target).addScaledVector(z,-drop);
        camera.position.copy(target).addScaledVector(z,far*1.03);orbit.update();request();
    }
    function act(action){
        if(action==='fit')return fit();
        if(action==='top')return fit(new T.Vector3(0,1,.004).normalize());
        camera.position.sub(orbit.target).multiplyScalar(action==='in'?.8:1.25).add(orbit.target);
        orbit.update();request();
    }
    /** Names of the sides stay in sight. A number goes away behind a higher tier and where it would cover another one. */
    function arrange(){
        const e=camera.position,p=new T.Vector3(),tan=Math.tan(SEEN*PI/360),placed=[];
        camera.updateMatrixWorld();
        for(const s of sides.values()){
            const {nx,nz,high}=s.userData;
            s.position.y=behind(nx,nz,p.copy(e).sub(orbit.target).normalize())?high:.6;
            // A name that is cut off by the edge of the picture moves back into it.
            const deep=-p.copy(s.position).applyMatrix4(camera.matrixWorldInverse).z;
            s.center.set(.5,.5);
            for(const [axis,room] of [['x',deep*tan*camera.aspect],['y',deep*tan]]){
                const at=p[axis]/room,size=s.scale[axis]/room,over=Math.abs(at)+size/2-.98;
                if(over>0&&over<size*1.4)s.center[axis]+=Math.sign(at)*over/size;
            }
        }
        const list=[...items].map(([key,{block,sign}])=>({block,sign,far:sign.position.distanceTo(e)-(chosen.has(key)?1e4:0)})).sort((a,b)=>a.far-b.far);
        for(const {block,sign} of list){
            const {run,tier}=block,s=sign.position,[,,nx,nz]=run.at((block.from+block.to)/2,tier.d),out=nx*(e.x-s.x)+nz*(e.z-s.z);
            sign.visible=out<=0||!run.tiers.some(t=>{
                if(t.t<=tier.t)return false;
                const from=tier.d+tier.rows*.5,rise=(e.y-s.y)/out;
                return rise<1.6||s.y+(t.d-from)*rise<t.y||s.y+(t.back-from)*rise<t.deck;       // from outside, a low camera sees only slivers of it
            });
            if(!sign.visible)continue;
            const size=sign.scale.x/(s.distanceTo(e)*tan);
            p.copy(s).project(camera);
            const x=p.x*camera.aspect,y=p.y;
            sign.visible=!placed.some(o=>Math.abs(o.x-x)<(o.size+size)*.25&&Math.abs(o.y-y)<(o.size+size)*.15);
            if(sign.visible)placed.push({x,y,size});
        }
    }
    /** Is a side on the far side of the pitch, seen from this direction? */
    const behind=(nx,nz,direction)=>nx*direction.x+nz*direction.z<-.12;
    function render(){arrange();renderer.render(scene,camera);}
    function request(){
        if(!frame&&!closed)frame=requestAnimationFrame(()=>{frame=0;if(!closed&&canvas.clientWidth)render();});
    }
    orbit.addEventListener('change',request);
    let framed=false;
    const observer=new ResizeObserver(()=>{
        const w=host.clientWidth,h=host.clientHeight;
        if(!w||!h)return;
        renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
        if(!framed&&reach){framed=true;fit();}
        render();
    });
    observer.observe(host);

    // ---- pointer
    const ray=new T.Raycaster(),at=new T.Vector2();
    let down=null;
    function find(e){
        const r=canvas.getBoundingClientRect();
        at.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
        ray.setFromCamera(at,camera);
        return ray.intersectObjects(picks,false)[0]?.object??null;
    }
    const plain=m=>m.userData.side||!built(items.get(m.userData.key)?.block)?ghost:solid;
    function light(mesh){
        if(mesh===over)return;
        if(over)over.material=plain(over);
        over=mesh;
        if(mesh)mesh.material=plain(mesh)===ghost?ghostLit:lit;
        canvas.style.cursor=mesh?'pointer':'';
        hover(mesh?.userData.key??null,mesh?.userData.side??null);request();
    }
    canvas.addEventListener('pointerdown',e=>{down=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null;});
    canvas.addEventListener('pointermove',e=>{if(!e.buttons)light(find(e));});
    canvas.addEventListener('pointerleave',()=>light(null));
    canvas.addEventListener('pointercancel',()=>{down=null;});
    canvas.addEventListener('pointerup',e=>{
        const from=down;down=null;
        if(!from||Math.hypot(e.clientX-from[0],e.clientY-from[1])>6)return;
        const hit=find(e);
        choose(hit?.userData.key??null,hit?.userData.side??null,e.ctrlKey||e.metaKey||e.shiftKey);
    });
    return {show,select,act,request,dispose(){
        if(closed)return;
        closed=true;cancelAnimationFrame(frame);observer.disconnect();orbit.dispose();drop(world);
        for(const m of [...signs.values()]){m.map.dispose();m.dispose();}
        for(const m of [...flats.values(),...kept])m.dispose();
        renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }};
}
