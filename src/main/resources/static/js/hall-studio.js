import {planRoomBands} from './hall-room-plan.js';
import {compactTables,tableDefaults,tablePlanner,tableSize} from './hall-table-layout.js';
import {surfaceStructure,readLayout,layoutEntries,savedGeometry,anchorProps} from './hall-shared.js?v=4';
import {mountError,surfaceBands,surfaceControls,surfaceTypes,placeSurface,nextSurface,requestSurfaceDeletion,surfaceSavePayload,isDynamic,surfaceError} from './hall-surfaces.js?v=4';

import * as T from '../vendor/three/three.module.min.js';
import {bounds,prepare,project,emptyEdits,validateEdits,inside as within,nearEdge} from './hall-precision.js';
import {fineTune} from './hall-tools.js?v=2';
import {aroundLabel,hallGuides,paintGuides,sectionFrames,snapRadius} from './hall-alignment.js';
import {materialTiles} from './hall-tiles.js';
import {hallPayload,stageBoundary} from './hall-builder-layout.js?v=3';
import {finishControls} from './hall-finishes.js';
const $=id=>document.getElementById(id),root=$('hb'),all=q=>[...root.querySelectorAll(q)],F=n=>Math.round(n).toLocaleString('en'),PI=Math.PI,Q=PI/2,{sin,cos,abs,min,max,hypot,atan2,floor}=Math;
const ROW=.95,SEAT=.55,GAP=1.4,K=Math.SQRT2-1,clamp=(v,a,b)=>min(b,max(a,v)),half=v=>Math.round(v*2)/2;
const kinds={num:['كراسي مرقّمة',0x378add],table:['طاولات',0x1d9e75],ga:['وقوف',0xef9f27],off:['بدون',0x999999]};
const zones={floor:'الأرضية',rear:'المدرج الخلفي',left:'مدرج جانبي',right:'مدرج جانبي',balc:'البلكونة'};
const shapes={
  rect:()=>[[-1,-1],[1,-1],[1,1],[-1,1]],
  cut:()=>[[-.6,-1],[.6,-1],[1,-.66],[1,.66],[.6,1],[-.6,1],[-1,.66],[-1,-.66]],
  el:()=>[[-1,-1],[1,-1],[1,.1],[.12,.1],[.12,1],[-1,1]],
  te:()=>[[-1,-1],[1,-1],[1,0],[.5,0],[.5,1],[-.5,1],[-.5,0],[-1,0]],
  yu:()=>[[-1,-1],[1,-1],[1,1],[.36,1],[.36,.15],[-.36,.15],[-.36,1],[-1,1]],
  hex:()=>[[-.5,-1],[.5,-1],[1,0],[.5,1],[-.5,1],[-1,0]],
  fan:(w,l)=>[[-.42,-1],[.42,-1],[1,.55,.45*l/w],[-1,.55]],
  arc:(w,l)=>[[-1,-1],[1,-1],[1,.6,.4*l/w],[-1,.6]],
  oval:(w,l)=>{const a=max(.12,(w-K*l)/(1-K*K)/w),b=max(.12,(l-K*w)/(1-K*K)/l);return [[-a,-b,K],[a,-b,K],[a,b,K],[-a,b,K]];}
};
shapes.round=shapes.oval;
import {builderEdges,inferBuilderArc} from '../viewer/v1/seating-tiers.js';
import {hallEntry} from '../viewer/v1/stage-guide.js';
import {looks, hallProps} from '../viewer/v1/plugins/custom-hall-v1.js';
import {finishRoom,addSpots} from '../viewer/v1/plugins/finishes-v1.js';
const S={tab:'room',shape:'cut',w:30,l:38,h:7,rows:'line',cols:4,per:6,rear:true,side:false,balc:false,kind:'table',look:'classic',base:{},
  kindOf:{'floor-0-0':'num','floor-0-3':'num','floor-0-1':'table','floor-0-2':'table','floor-2-0':'ga','floor-2-1':'ga','floor-2-2':'ga','floor-2-3':'ga'},
  stage:{form:'walk',w:13,u:0,v:-1},
  items:[['door',-.32,1],['door',.32,1],['window',-1,-.2],['window',-1,.25],['door',1,-.3],['screen',-.8,-.86],['screen',.8,-.86],['column',-.5,-.2],['column',.5,-.2],['column',-.5,.34],['column',.5,.34],['bar',.95,.3,-Q],['desk',0,.3],['speaker',-.53,-.82],['speaker',.53,-.82],['exit',-1,.5],['plant',-.93,-.55],['plant',.93,-.55]].map(([type,u,v,r=0])=>({type,u,v,r,s:1}))};
let ring=[],line=[],stage={},blocked=[],spots=[],held=false,sel=null,pick=null,inside=null;
const make=(k,w,l)=>shapes[k](w,l).map(([x,z,b=0])=>({x:x*w/2,z:z*l/2,b}));
function trace(r){
  const out=[];
  r.forEach((p,i)=>{
    const q=r[(i+1)%r.length],h=2*Math.atan(p.b),n=abs(p.b)<.02?1:Math.ceil(abs(h)/.08),dx=q.x-p.x,dz=q.z-p.z;
    for(let k=0;k<n;k++){const t=k/n,m=k?sin(t*h)/sin(h):0,a=(t-1)*h;out.push({x:p.x+m*(dx*cos(a)-dz*sin(a)),z:p.z+m*(dx*sin(a)+dz*cos(a)),i});}
  });return out;
}
const box2=()=>({x0:min(...line.map(p=>p.x)),x1:max(...line.map(p=>p.x)),z0:min(...line.map(p=>p.z)),z1:max(...line.map(p=>p.z))});
const areaOf=l=>l.reduce((s,p,i)=>{const q=l[(i+1)%l.length];return s+p.x*q.z-q.x*p.z;},0)/2;
function crossed(l){
  const side=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
  for(let i=0;i<l.length;i++)for(let j=i+2;j<l.length;j++){
    if(!i&&j===l.length-1)continue;const a=l[i],b=l[i+1],c=l[j],d=l[(j+1)%l.length];
    if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)return true;}
  return false;
}
function wallAt(x,z){
  let best={d:1e9},ins=false;
  for(let i=0,n=line.length;i<n;i++){
    const a=line[i],b=line[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/l,0,1),px=a.x+t*dx,pz=a.z+t*dz,d=hypot(x-px,z-pz);
    if((a.z>z)!==(b.z>z)&&x<a.x+(z-a.z)/(b.z-a.z)*dx)ins=!ins;
    if(d<best.d)best={d,x:px,z:pz,nx:-dz/Math.sqrt(l),nz:dx/Math.sqrt(l),edge:a.i};
  }
  best.inside=ins;return best;
}
// At a curved wall's midpoint two polygon segments tie for nearest. Neither
// segment normal points down the symmetry axis. Use the actual arc normal
// when docking on that axis, so a centred stage stays centred after reload.
function dockingWall(x,z){
  const w=wallAt(x,z);
  if(w.edge==null||abs(ring[w.edge].b)<.02)return w;
  const m=midOf(w.edge);
  if(abs((x-m.x)*m.nz-(z-m.z)*m.nx)>1e-7)return w;
  return {...w,x:m.x,z:m.z,nx:-m.nx,nz:-m.nz,d:hypot(x-m.x,z-m.z)};
}
function clear(x,z,m,rounding=0,table=false){
  // The persisted centre may be half a pixel closer to this same wall.
  let ins=false;const squared=max(0,m-rounding)**2;
  for(let i=0,n=line.length;i<n;i++){
    const a=line[i],b=line[i+1<n?i+1:0],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1),ex=a.x+t*dx-x,ez=a.z+t*dz-z;
    if(ex*ex+ez*ez<squared)return false;
    if((a.z>z)!==(b.z>z)&&x<a.x+(z-a.z)/(b.z-a.z)*dx)ins=!ins;
  }
  if(!ins)return false;
  for(const o of blocked){
    if(o.stage){
      if(within([x,z],o.stage)||nearEdge([x,z],o.stage,m))return false;
      continue;
    }
    // Only previously saved clearance buffers get a rounding allowance.
    // Actual room and stage footprints are still checked in full.
    const dx=x-o.x,dz=z-o.z,u=dx*o.c-dz*o.s,v=dx*o.s+dz*o.c;
    // Prop footprints already allow room for a single chair. A table needs
    // clearance for the rest of its footprint, including the outermost backs.
    const pad=(o.saved?rounding:0)-(table?max(0,m-.25):0);
    if(o.q){
      if(pad<0?hypot(dx,dz)<Math.sqrt(o.q)-pad:(abs(dx)+pad)**2+(abs(dz)+pad)**2<o.q)return false;
    }else{
      const margin=pad<0?pad:pad*(abs(o.c)+abs(o.s));
      if(u>o.a+margin&&u<o.b-margin&&v>o.e+margin&&v<o.f-margin)return false;
    }
  }
  return true;
}
const block=(p,[a,b,e,f])=>blocked.push({x:p.x,z:p.z,c:cos(p.r),s:sin(p.r),a,b,e,f}),blockRound=(p,r)=>blocked.push({x:p.x,z:p.z,c:1,s:0,q:r*r});

let deep=3;
const forms={plain:g=>({back:deep,front:deep,reach:g.w/2}),walk:g=>({back:deep,front:deep-1,reach:g.w/2}),half:g=>({back:1.6,front:g.w/2,reach:g.w/2}),disc:g=>({back:g.w/2,front:g.w/2,reach:g.w/2}),kosha:()=>({back:1.8,front:1.8,reach:3.6}),none:()=>({back:.2,front:-1.2,reach:1})};
function dock(){
  const f=S.stage.form,b=box2();deep=clamp(min(b.x1-b.x0,b.z1-b.z0)/6,2,3);
  const x=S.stage.u*S.w/2,z=S.stage.v*S.l/2,n=ring.length,of=w=>({...S.stage,w,...forms[f]({w}),wide:f==='kosha'?7.2:f==='none'?1:w});let g=of(S.stage.w);const wide=g.wide;
  for(let i=0;i<n;i++){
    const p=ring[i],q=ring[(i+n-1)%n],e=ring[(i+1)%n];if(abs(p.b)>.02||abs(q.b)>.02||hypot(p.x-x,p.z-z)>4.6)continue;
    const l=hypot(q.x-p.x,q.z-p.z),m=hypot(e.x-p.x,e.z-p.z),ax=(q.x-p.x)/l,az=(q.z-p.z)/l,bx=(e.x-p.x)/m,bz=(e.z-p.z)/m,ang=Math.acos(clamp(ax*bx+az*bz,-1,1));
    if(ang>2.1||bx*az-bz*ax<0)continue;
    const sx=(ax+bx)/hypot(ax+bx,az+bz),sz=(az+bz)/hypot(ax+bx,az+bz),d=wide/2/Math.tan(ang/2)+g.back+.3;
    return {...g,x:p.x+sx*d,z:p.z+sz*d,r:atan2(sx,sz)};
  }
  const w=dockingWall(x,z);
  if(!w.inside||w.d<min(g.back,3)+3.2){
    const edges=f==='disc'?[g.back]:f==='half'?[0,g.back]:[0,g.back+g.front],span=d=>[-1,1].map(q=>min(...edges.map(e=>{let k=0;while(k<wide&&wallAt(w.x+w.nx*(d+e)+w.nz*q*(k+.1),w.z+w.nz*(d+e)-w.nx*q*(k+.1)).inside)k+=.25;return k;})));let best=null;
    for(let d=.35;d<6;d+=.4){const [l,r]=span(d);if(!best||l+r>best.l+best.r+.6)best={d,l,r};if(l+r>=wide+.2)break;}
    const {d,l,r}=best;if(l+r<wide+.2)g=of(max(3,l+r-.4));const h=g.wide/2,k=l<h?h-l:r<h?r-h:0,m=d+g.back;
    return {...g,x:w.x+w.nx*m+w.nz*k,z:w.z+w.nz*m-w.nx*k,r:atan2(w.nx,w.nz)};
  }
  if(f!=='kosha'&&f!=='none')g=of(max(3,min(g.w,2*w.d-1.5,b.x1-b.x0-9,b.z1-b.z0-9)));
  const cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2;
  return {...g,x,z,r:hypot(cx-x,cz-z)<2?0:atan2(cx-x,cz-z),free:true};
}

const canvas=$('hbView');
// The server may still have the previous builder template in its view cache.
if(!$('hbGuides'))canvas.insertAdjacentHTML('afterend','<svg id="hbGuides" aria-hidden="true" pointer-events="none"></svg>');
let gl;
try {
    gl=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
} catch (error) {
    $('hbBox').textContent='تعذّر تشغيل WebGL. افتح المصمّم في متصفح يدعم WebGL 2.';
    throw error;
}
gl.setPixelRatio(min(2,devicePixelRatio||1));gl.outputColorSpace=T.SRGBColorSpace;gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;
const orbitCam=new T.PerspectiveCamera(32,1,1,1200),planCam=new T.OrthographicCamera(-20,20,20,-20,.1,400);let cam=orbitCam;const scene=new T.Scene(),sky=new T.HemisphereLight(0xffffff,0xa89b88,.8),sun=new T.DirectionalLight(0xfff6e8,.5);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.05;scene.add(sky,sun,sun.target);
const tint=c=>new T.Color(c),mats={},M=(c,o)=>mats[c+(o?JSON.stringify(o):'')]||(mats[c+(o?JSON.stringify(o):'')]=new T.MeshLambertMaterial({color:tint(c),...o})),glow=c=>mats['g'+c]||(mats['g'+c]=new T.MeshBasicMaterial({color:tint(c)}));
const selectedLine=new T.LineBasicMaterial({color:tint(0x5641e0),depthTest:false,transparent:true,opacity:.94});
const surfaceLine=new T.LineBasicMaterial({color:0x616d81});
const skin=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),hot=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x3a3a3a}),ghost=M(0xa1a8b2,{side:2}),ghostHot=M(0xb6bcc6,{side:2});
function solid(parts){
  const p=[],n=[];for(const g of parts){const s=g.toNonIndexed();p.push(...s.attributes.position.array);n.push(...s.attributes.normal.array);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.keep=true;return g;
}
const bx=(w,h,d,x,y,z)=>new T.BoxGeometry(w,h,d).translate(x,y,z);
const chair=solid([bx(.44,.42,.42,0,.24,0),bx(.44,.52,.09,0,.66,-.2)]),tableTop=solid([new T.CylinderGeometry(.5,.5,.75,24).translate(0,.375,0)]);
const cushion=()=>bx(.44,.42,.42,0,.24,0);
const chairModels={
    square:chair,
    round:solid([cushion(),new T.SphereGeometry(1,14,10).scale(.22,.28,.05).translate(0,.65,-.2)]),
    armchair:solid([cushion(),bx(.44,.53,.1,0,.66,-.2),...[-.19,.19].map(x=>bx(.06,.19,.4,x,.54,0))])
};
const person=solid([new T.CylinderGeometry(.19,.14,1.2,6).translate(0,.62,0),new T.SphereGeometry(.15,6,5).translate(0,1.4,0)]);
const cube=solid([new T.BoxGeometry(1,1,1)]),tube=solid([new T.CylinderGeometry(1,1,1,24)]),ball=solid([new T.SphereGeometry(1,10,8)]);
const floors={};
function floorOf(k){
  if(floors[k])return floors[k];
  const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  if(k==='classic')for(let y=0;y<8;y++)for(let x=-1;x<3;x++){g.fillStyle='hsl('+(29+rnd()*5)+' 47% '+(56+rnd()*9)+'%)';g.fillRect(x*256+(y%2)*128,y*64,255,63);g.fillStyle='#7a542f55';g.fillRect(x*256+(y%2)*128,y*64+63,256,1);}
  else if(k==='luxe'){for(let y=0;y<2;y++)for(let x=0;x<2;x++){g.fillStyle=(x+y)%2?'#d9d0bf':'#cbbfa8';g.fillRect(x*256,y*256,255,255);g.strokeStyle='#8f7d5e66';for(let i=0;i<3;i++){g.beginPath();let a=x*256+rnd()*256,b=y*256;g.moveTo(a,b);for(let j=0;j<6;j++){a+=rnd()*70-35;b+=43;g.lineTo(clamp(a,x*256,x*256+255),b);}g.stroke();}}}
  else if(k==='theatre'){g.fillStyle='#7a3341';g.fillRect(0,0,512,512);g.fillStyle='#8f4453';for(let y=0;y<16;y++)for(let x=0;x<16;x++){g.beginPath();g.arc(x*32+(y%2)*16+8,y*32+16,4,0,7);g.fill();}}
  else{g.fillStyle='#bfc1bf';g.fillRect(0,0,512,512);for(let i=0;i<2600;i++){g.fillStyle=rnd()>.5?'#0000000b':'#ffffff18';g.fillRect(rnd()*512,rnd()*512,3+rnd()*9,2+rnd()*5);}g.fillStyle='#8d908e';g.fillRect(0,510,512,2);g.fillRect(510,0,2,512);}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(.25,.25);t.anisotropy=8;
  return floors[k]=new T.MeshLambertMaterial({map:t});
}
const sign=(()=>{const c=document.createElement('canvas');c.width=512;c.height=224;const g=c.getContext('2d');g.fillStyle='#2f2a4d';g.fillRect(0,0,512,224);g.fillStyle='#534ab7';for(let i=0;i<9;i++){g.globalAlpha=.25;g.beginPath();g.moveTo(256,-40);g.lineTo(i*70-60,224);g.lineTo(i*70-20,224);g.fill();}g.globalAlpha=1;g.fillStyle='#fff';g.font='500 84px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('المسرح',256,112);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:t});})();

let world=new T.Group(),blocks=[],walls=[],lamps=null,grips=[],tall=7,eye=null;scene.add(world);
let finishedRoom;
function furnish(entries){
  const seats=[],tables=[],assets=new Set(),group=new T.Group();
  const own=(map,key,otherwise)=>key!=null&&Object.hasOwn(map??{},key)?map[key]:otherwise;
  for(const e of entries){
    if(e.kind!=='table'&&e.kind!=='num')continue;
    const finish=S.finishes.sections?.[e.key]??S.finishes.base;
    const linked=e.linked?.same?e.linked:null;
    const local=e.tablePlaces.map(([x,y,z,angle],i)=>{
      const saved=linked?.originalTables[i],w=(saved?.layoutWidth??e.tableWidth??30)/24;
      return {x,y:y+(saved?.layoutZ||0)/24,z,angle,w,d:saved?saved.layoutDepth/24:w,
        h:(saved?.objectHeight||18)/24,round:!saved||saved.shape==='CIRCLE',
        finish:own(S.finishes.tables,saved?.tableKey,finish),guests:[]};
    });
    tables.push(...local);
    const indices=new Map(linked?.originalTables.map((t,i)=>[t.tableKey,i]));
    e.places.forEach(([x,y,z,a,size=1],i)=>{
      const saved=linked?.originalSeats[e.live[i].index];
      const index=linked?indices.get(saved?.tableKey):e.rowNumbers[i];
      const table=local[index];
      const angle=table?atan2(x-table.x,z-table.z):a-PI;
      const seat={x,y,z,angle,width:.44*size,shape:e.kind==='table'?'round':S.info[e.key]?.chairShape||'round',
        finish:own(S.finishes.seats,saved?.label,finish)};
      seats.push(seat);table?.guests.push(seat);
    });
  }
  const detail=finishRoom({THREE:T,root:group,scale:1,seats,tables,
    keep:item=>{assets.add(item);return item},request:draw});
  // Changing a beam does not require rebuilding the walls or any furniture.
  const rig=new T.Group();
  group.add(rig);
  function clearRig(){
    for(const item of rig.children)if(item.isSpotLight)item.dispose();
    rig.clear();
  }
  function relight(){
    clearRig();
    addSpots(T,rig,S.finishes.lights,1,item=>item);
    gl.shadowMap.needsUpdate=true;
  }
  relight();
  world.add(group);
  return {detail,relight,dispose(){world.remove(group);clearRig();for(const item of assets)item.dispose()}};
}
const put=(m,cast=1,get=1)=>{m.castShadow=!!cast;m.receiveShadow=!!get;return m;};
function part(g,geo,mat,w,h,d,x,y,z,ry=0){const m=put(new T.Mesh(geo,mat));m.scale.set(w,h,d);m.position.set(x,y,z);m.rotation.y=ry;g.add(m);return m;}
const boxIn=(g,w,h,d,x,y,z,c,lit)=>part(g,cube,lit?glow(c):M(c),w,h,d,x,y,z),rod=(g,r,h,x,y,z,c)=>part(g,tube,M(c),r,h,r,x,y,z);
function many(geo,mat,list){
  if(!list.length)return;const m=put(new T.InstancedMesh(geo,mat,list.length)),o=new T.Object3D();
  list.forEach(([x,y,z,r,s=1],i)=>{o.position.set(x,y,z);o.rotation.y=r;o.scale.set(s,geo===tableTop?1:s,s);o.updateMatrix();m.setMatrixAt(i,o.matrix);});world.add(m);
}
const things=hallProps({part,boxIn,rod,tube,ball,M,height:()=>tall});
function settle(o){
  const t=things[o.type],x=o.u*S.w/2,z=o.v*S.l/2,w=dockingWall(x,z);
  const m=t.room*(t.room>1?o.s:1),on=t.wall||t.near&&(!w.inside||w.d<t.near),near=!w.inside||w.d<m,gap=on?.12:m,face=atan2(w.nx,w.nz);
  const p=on||near?{x:w.x+w.nx*gap,z:w.z+w.nz*gap,r:on||t.back?face:o.r,on,held:!on&&t.back}:{x,z,r:o.r};
  if(t.wide){
    const h=t.wide*o.s,ax=cos(p.r),az=-sin(p.r),reach=q=>{let k=0;while(k<h&&wallAt(p.x+ax*q*(k+.1),p.z+az*q*(k+.1)).inside)k+=.2;return min(k,h);},a=reach(-1),b=reach(1),k=t.trim||a<h&&b<h?(b-a)/2:a<h?h-a:b-h;
    p.x+=ax*k;p.z+=az*k;p.half=max(.5,(a+b)/2);
  }
  return p;
}
const paths={
guides:'M3 7h18M3 17h18M7 3v18M17 3v18M10 12h4M12 10v4',
layers:'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5M2 16l10 5 10-5',
room:'M3 20V5h18v15h-7m-4 0H3m5-7h4V5m4 9h5',
stage:'M3 5h18v11H3zM2 20h20M7 5l2 4-2 7m10-11-2 4 2 7',
seats:'M6 12V6q0-3 3-3h6q3 0 3 3v6M3 11h3v4h12v-4h3v8H3zM6 19v2m12-2v2',
things:'M3 4h7v7H3zM15 13h6v7h-6zM18 3l4 7h-8zM10 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
look:'M12 3a9 9 0 1 0 0 18q3 0 2-3t3-3q5 0 4-5a9 9 0 0 0-9-7M7 11h1m2-4h1m4 1h1m1 3h1',
eye:'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
plus:'M5 12h14m-7-7v14',minus:'M5 12h14',undo:'M9 5 3 11l6 6M3 11h11q6 0 6 7',redo:'M15 5l6 6-6 6m6-6H10q-6 0-6 7',
fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
save:'M4 3h13l4 4v14H4zM8 3v6h8V3M8 21v-8h9v8',
demo:'M4 6h16v14H4zM7 3h10M4 11h16M11 11v9',
table:'M3 6h18v6H3zM6 12v8m12-8v8',ga:'M12 7a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5M5 10h14m-10 0 1 5-2 6m7-11-1 5 2 6M10 15h4'};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const tabs={room:'القاعة',stage:'المسرح',layers:'السطوح',seats:'الأقسام',things:'العناصر',look:'الديكور'};
const names={floor:'الأرضية',rear:'المدرّج الخلفي',left:'المدرّج الأيسر',right:'المدرّج الأيمن',balc:'البلكونة'};
const labels={num:'مقاعد مرقّمة',table:'طاولات',ga:'دخول عام',off:'قسم فارغ'};
root.insertAdjacentHTML('afterbegin',`<header><div class="brand"><i data-ico="layers"></i><b>مصمّم القاعة</b></div><div class="views"><button data-mode="plan" dir="ltr">2D</button><button data-mode="orbit" dir="ltr">3D</button><button data-mode="eye"><i data-ico="eye"></i>من الداخل</button></div><div class="commands"><button id="blank" title="قاعة فارغة"><i data-ico="plus"></i><span>قاعة فارغة</span></button><button id="demo" title="تحميل المثال"><i data-ico="demo"></i><span>المثال</span></button><button id="save" title="حفظ التصميم"><i data-ico="save"></i>حفظ التصميم</button></div></header>
<main>
<nav id="tools"></nav>
<aside>
<div class="title"><h2 id="heading"></h2><span id="tag"></span></div>
<div id="inspector"></div>
</aside>
<section id="work">
<div id="actions"><button id="undo" title="تراجع" aria-label="تراجع"><i data-ico="undo"></i></button><button id="redo" title="إعادة" aria-label="إعادة"><i data-ico="redo"></i></button>
<button id="toggleGuides" title="خطوط المحاذاة والتثبيت التلقائي" aria-label="خطوط المحاذاة والتثبيت التلقائي" aria-pressed="true"><i data-ico="guides"></i></button></div>
<div id="zoom"><button data-cam="in" aria-label="تقريب"><i data-ico="plus"></i></button><button data-cam="fit" aria-label="احتواء القاعة"><i data-ico="fit"></i></button><button data-cam="out" aria-label="إبعاد"><i data-ico="minus"></i></button></div>
<div id="tip" role="status"></div><div id="legend"></div></section></main>
<footer><div id="stats"></div><div class="end"><span id="dirty"></span><button id="export"><i data-ico="export"></i>تصدير JSON</button></div></footer>`);
root.querySelector('.brand').prepend($('backToHall'));
const v2Link=document.createElement('a');
v2Link.textContent='محرّر V2';
v2Link.href=$('backToHall').href.split('#')[0]+'#layoutEditor';
v2Link.title='افتح صفحة القاعة ثم اختر محرّر V2';
v2Link.addEventListener('click',event=>{
    if(saved!==baseState()&&!confirm('التعديلات غير محفوظة. مغادرة المصمّم دون حفظ؟'))event.preventDefault();
});
root.querySelector('.commands').prepend(v2Link);
$('work').prepend($('hbBox'));$('work').append($('hbNote'));
root.querySelector('[aria-label="خطوات البناء"]').remove();
$('tools').innerHTML=Object.entries(tabs).map(([k,v])=>'<button data-tab="'+k+'"><i data-ico="'+k+'"></i>'+v+'</button>').join('');
for (const i of all('[data-ico]')) i.innerHTML=icon(i.dataset.ico);
const panel=k=>root.querySelector('[data-panel="'+k+'"]');
for (const p of all('[data-panel]')) $('inspector').append(p);
$('inspector').insertAdjacentHTML('beforeend',`<div data-panel="layers"><details id="presetSurfaces"><summary>إعدادات سطوح القالب</summary><div id="layerOptions"></div><div class="sep"></div><h3>توزيع الأقسام</h3><p class="sub">حدّد تقسيم المساحة، ثم اختَر مكان القسم ومحتواه من أداة الأقسام.</p><div id="gridOptions"></div></details></div>`);
panel('room').insertAdjacentHTML('afterbegin','<h3>شكل القاعة</h3>');
const rowsPanel=root.querySelector('[aria-label="ترتيب الصفوف"]');
$('layerOptions').innerHTML='<label class="setting"><input type="checkbox" data-more="floor">أرضية مسطّحة</label>';
for(const l of all('.hb-c')){l.className='setting';$('layerOptions').append(l)}
$('gridOptions').append(rowsPanel,panel('seats').querySelector('.hb-g'));
$('hbC').previousElementSibling.firstChild.textContent='أقسام بالعرض';
$('hbP').previousElementSibling.firstChild.textContent='صفوف القسم الأرضي';

panel('seats').insertAdjacentHTML('afterbegin',`<p id="noLayer" class="sub">أضف سطحًا أولًا لتحديد أماكن الأقسام.</p><button class="wide" data-tab="layers" id="gotoLayer">إعداد السطوح</button><div id="sectionForm">
<h3>السطح</h3><select aria-label="السطح" id="zone"></select><h3>موقع القسم</h3><select aria-label="موقع القسم" id="slot"></select>
<div id="details"></div><label class="field">الاسم<input id="sectionName" type="text" maxlength="35"></label>
<h3>محتوى القسم</h3><div id="kinds"></div>
<label class="field" id="colorRow">لون القسم<input type="color" id="sectionColor"></label>
<div id="chairOptions">
<label class="field">شكل الكرسي<select id="chairShape"><option value="round">ظهر دائري</option><option value="square">ظهر مستقيم</option><option value="armchair">بمساند ذراعين</option></select></label>
<label class="field">عرض الكرسي (سم)<input type="number" min="38" max="60" step="1" id="widthCm"></label>
<label class="field">المسافة بين المركزين (سم)<input type="number" min="43" max="150" step="1" id="pitchCm"></label>
<p class="sub" id="chairGap"></p>
</div>
<label class="field" id="qtyRow"><span id="qtyLabel"></span><input id="qty" type="number" min="1" step="1"></label>
<div id="tableOptions" hidden>
<div id="compactOffer" hidden>
<button class="wide" id="compactTables" aria-describedby="compactHint"></button>
<p id="compactHint" class="sub">قطر 90 سم، بدون تباعد إضافي بين الطاولات أو الصفوف.</p></div>
<label class="field">كراسي لكل طاولة<select id="guests" style="width:78px;margin:0"></select></label>
<label class="field">قطر الطاولة (سم)<input type="number" min="90" max="240" step="1" id="diameterCm"></label>
<label class="field">بين الطاولات (سم)<input type="number" min="0" max="300" step="1" id="tableGapCm"></label>
<label class="field">بين الصفوف (سم)<input type="number" min="0" max="300" step="1" id="rowGapCm"></label>
<p class="sub" id="tableHint" aria-live="polite"></p></div>
<button class="wide" id="resetQty">تعبئة حسب المساحة</button>
<button class="wide" id="removeSlot">إزالة القسم</button>
<div id="tablePolicy" hidden><h3>طريقة البيع والتذاكر</h3>
<select id="policy"><option value="seat">بيع كل كرسي بتذكرة</option><option value="table">بيع كامل الطاولة بتذكرة واحدة</option><option value="group">بيع كامل الطاولة بتذكرة لكل كرسي</option></select></div>
<label class="setting" id="lockRow"><input type="checkbox" id="protect"><span>محاكاة وجود حجوزات</span></label>
<p class="sub" id="lockNote"></p></div>`);
const dot=k=>'<span class="hb-d" style="background:#'+kinds[k][1].toString(16).padStart(6,'0')+'"></span>';
$('kinds').innerHTML=Object.entries(labels).map(([k,v])=>'<button data-choice="'+k+'">'+dot(k)+v+'</button>').join('');
$('legend').innerHTML=['num','table','ga'].map(k=>'<span>'+dot(k)+' '+({num:'مقاعد',table:'طاولات',ga:'دخول عام'})[k]+'</span>').join('');
const looksPanel=root.querySelector('[aria-label="ديكور القاعة"]');looksPanel.id='looks';looksPanel.querySelector('span').remove();
for (const b of all('[data-look]')){const x=looks[b.dataset.look],css=c=>'#'+c.toString(16).padStart(6,'0');b.insertAdjacentHTML('afterbegin','<b style="background:linear-gradient(115deg,'+css(x.wall)+' 36%,'+css(x.trim)+' 36% 62%,'+css(x.cloth)+' 62%)"></b>')}
Object.assign(S,{floor:true,manual:true,surfaces:{},lastSurface:0,info:{},locks:{},textures:{},precision:emptyEdits()});
surfaceControls(panel('layers'));
$('sectionForm').insertAdjacentHTML('afterbegin','<button id="fineSection" class="wide fine-main">تحريك القسم وتعديل المقاعد والترقيم</button>');
looksPanel.insertAdjacentHTML('beforebegin','<h3>طابع القاعة</h3>');
const finishes=finishControls({panel:panel('look'),canvas,state:S,refresh:()=>refresh(),draw,tip,
  lightChange(){finishedRoom?.relight();if(!movingSlider)commit();draw()},
  room:()=>{
    const [u,v]=heart();
    return {center:[u*S.w/2,v*S.l/2],height:tall,stage:stage.form==='none'?null:stage,
      within:(x,z)=>{const p=wallAt(x,z);return p.inside||p.d<.01}};
  }});
const tiles=materialTiles(T,panel('look'),S,()=>refresh(),()=>draw(),tip);
for(let j=0;j<4;j++){S.kindOf['floor-1-'+j]='num';S.kindOf['rear-0-'+j]='num'}
let panX=0,panZ=0;
function planLabels(w,h){
  for(const n of all('.slot-label:not(.surface-tag)'))n.remove();
  surfaceLabels(w,h);
  if(mode!=='plan'||S.tab!=='seats')return;
  const pixels=w/(cam.right-cam.left),used=[];
  for(const mesh of blocks){
    const k=mesh.userData.key,e=entries.find(a=>a.key===k);if(!e)continue;
    mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox;
    const width=(box.max.x-box.min.x)*pixels,height=(box.max.z-box.min.z)*pixels;
    const center=box.getCenter(new T.Vector3()).project(cam);
    const x=(center.x+1)*w/2,y=(1-center.y)*h/2;
    if(k!==focusKey&&(width<30||height<18||used.some(q=>abs(q.x-x)<40&&abs(q.y-y)<23)))continue;
    const n=document.createElement('span');n.className='slot-label'+(k===focusKey?' active':'')+(e.kind==='void'?' free':'');
    const num=e.name.split(' ').pop(),brief=({floor:'أرضي',left:'يسار',right:'يمين',rear:'خلفي',balc:'علوي'})[e.zone]||names[e.zone]+' '+num;
    const label=S.info[k]?.name|| (width<55?num:brief);
    n.textContent=e.kind==='void'?'+':(S.locks[k]?'🔒 ':'')+label;
    Object.assign(n.style,{left:x+'px',top:y+'px',maxWidth:max(40,width-1)+'px'});
    $('hbBox').append(n);used.push({x,y});
  }
}
let mode='orbit',focusKey='',previous='',saved='',past=[],future=[],entries=[],tipTimer,restoreGuard=false;
const baseState=()=>{const {tab,kind,...state}=S;return JSON.stringify({state,ring})};
const demo=()=>{const d=JSON.parse(initial);return d};
function tip(text){$('tip').textContent=text;$('tip').classList.add('visible');clearTimeout(tipTimer);tipTimer=setTimeout(()=>$('tip').classList.remove('visible'),3200)}
function commit(){const snap=baseState();if(snap!==previous){if(previous){past.push(previous);if(past.length>60)past.shift();future=[]}previous=snap}buttons()}
function buttons(){$('undo').disabled=!past.length;$('redo').disabled=!future.length;$('dirty').textContent=saved===baseState()?'محفوظ':'تغييرات غير محفوظة'}
function restore(snap){const d=JSON.parse(snap);for(const k of Object.keys(S))if(!['tab','kind'].includes(k))delete S[k];Object.assign(S,d.state);ring=d.ring;sel=null;held=false;down=null;restoreGuard=true;refresh();restoreGuard=false;buttons()}
function historyStep(a,b){closeSurface();if(!a.length)return;b.push(previous);previous=a.pop();restore(previous)}
const choose=(el,opts,value)=>{el.replaceChildren(...opts.map(([k,v])=>new Option(v,k,false,k===value)))};
const cur=()=>entries.find(e=>e.key===focusKey);
const info=k=>S.info[k]??={};
function selectEntry(key){focusKey=key;S.tab='seats';sel=null;$('inspector').parentElement.scrollTop=0;refresh()}
function updatePanel(sum,numbered){
 tiles.sync();
 finishes.sync(entries);
 $('fineSurface').disabled=!entries.length;
 const active=activeSurfaces();
 const data=[['fit',F(areaOf(line)),'م²'],['layers',active.length,'سطوح'],['demo',entries.filter(e=>e.kind!=='void').length,'أقسام'],['seats',F(numbered),'مقعد'],['table',F(sum.tables),'طاولات'],['ga',F(sum.ga),'دخول عام']];
 $('stats').innerHTML=data.map(([k,num,title])=>'<span><i>'+icon(k)+'</i><b>'+num+'</b>'+title+'</span>').join('');
 $('heading').textContent=({room:'تصميم القاعة',layers:'السطوح والتوزيع',seats:'تعديل الأقسام',things:'عناصر القاعة',stage:'تصميم المسرح',look:'الخامات والديكور'})[S.tab];
 $('tag').textContent=({room:F(areaOf(line))+' م²',layers:active.length+' سطوح',seats:entries.filter(e=>e.kind!=='void').length+' أقسام',things:S.items.length+' عنصر',stage:stage.form==='none'?'بدون مسرح':F(stage.w)+' م',look:S.finishes?'مخصّص':'٤ أنماط'})[S.tab];
 for(const b of all('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
 $('actions').hidden=$('zoom').hidden=$('legend').hidden=!!inside;
 const missing=active.filter(k=>!entries.some(e=>e.zone===k));
 if(!cur())focusKey=entries[0]?.key||'';
 syncSurfaces(active,missing);
 const e=cur();$('sectionForm').hidden=!e;$('noLayer').hidden=$('gotoLayer').hidden=!!e;
 $('noLayer').textContent=active.length?'ما في مساحة كافية. وسّع القاعة أو قلّل عدد الصفوف.':'أضف سطحًا أولًا لتحديد أماكن الأقسام.';
 if(e&&S.tab==='seats'){
 $('fineSection').disabled=e.kind==='void';
 const cfg=S.info[e.key]||{},vacant=e.kind==='void',locked=!!S.locks[e.key],noSeats=vacant||e.kind==='off';
 choose($('zone'),active.filter(k=>!missing.includes(k)).map(k=>[k,names[k]]),e.zone);
 choose($('slot'),entries.filter(j=>j.zone===e.zone).map(j=>[j.key,j.name+(j.kind==='void'?' · متاح للإضافة':'')]),e.key);
 $('details').textContent=vacant?'مساحة متاحة. اختر المحتوى لإضافة قسم.':e.kind==='off'?'قسم فارغ بدون تذاكر':e.kind==='ga'?F(e.count)+' دخول عام · تقدير المساحة '+F(e.limit):F(e.count)+' مقعد · الحدّ '+F(e.limit)+' مقعد';
 $('sectionName').value=cfg.name||'';$('sectionName').placeholder=e.name;$('sectionName').disabled=vacant;
 for(const b of all('[data-choice]')){b.disabled=locked||b.dataset.choice==='table'&&!e.flat;b.setAttribute('aria-pressed',b.dataset.choice===e.kind)}
 $('colorRow').hidden=vacant;
 $('sectionColor').value=cfg.color||'#'+kinds[e.kind==='void'?'off':e.kind][1].toString(16).padStart(6,'0');
 $('chairOptions').hidden=e.kind!=='num';
 $('chairShape').value=cfg.chairShape||'round';
 $('widthCm').value=cfg.widthCm??44;
 $('pitchCm').min=(cfg.widthCm??44)+5;
 $('pitchCm').value=cfg.pitchCm??55;
 $('chairGap').textContent='الفراغ بين الكراسي '+($('pitchCm').value-$('widthCm').value)+' سم على الأقل. تغيير التباعد قد يغيّر العدد والترقيم.';
 for(const id of ['sectionColor','chairShape','widthCm','pitchCm'])$(id).disabled=locked;
 $('qtyRow').hidden=$('resetQty').hidden=noSeats||!e.limit;
 $('tableOptions').hidden=e.kind!=='table'||!!e.linked?.same;
 if(e.kind==='table'){
    const tally=e.linked?.same?tables(e.tabs):'الطاولات '+F(e.tabs)+' من '+F(e.limit);
    $('details').textContent=e.limit?F(e.count)+' مقعد · '+tally:'لا تتّسع المساحة لطاولة بكراسيها. صغّر القطر أو وسّع القسم.';
    if(!e.linked?.same){
        choose($('guests'),[4,5,6,7,8,9,10].map(n=>[n,n]),cfg.guests??tableDefaults.guests);
        for(const id of ['diameterCm','tableGapCm','rowGapCm']){
            $(id).value=cfg[id]??tableDefaults[id];
            $(id).disabled=locked;
        }
        const {radius}=tableSize(cfg);
        const more=tablePlanner({...compactTables,guests:cfg.guests,qty:1},clear,e.y0+.05)(e.polygon).limit;
        $('compactOffer').hidden=locked||more<=e.limit;
        $('compactTables').textContent='توزيع متقارب · '+tables(more);
        $('tableHint').textContent=cfg.qty>e.limit&&e.limit?'العدد المطلوب '+F(cfg.qty)+' أكبر من السعة. قلّل العدد أو اختر «ملء القسم».':
            'قطر المساحة مع الكراسي '+F(radius*200)+' سم. التباعد يُضاف بعد الكراسي.';
    }
 }
 $('qtyLabel').textContent=e.kind==='ga'?'سعة الدخول':e.kind==='table'?'عدد الطاولات':'عدد المقاعد';
 $('qty').max=e.limit;$('qty').value=e.kind==='table'?(cfg.qty??e.tabs):(e.kind==='num')?e.all.length:e.count;$('removeSlot').hidden=vacant;
 $('tablePolicy').hidden=e.kind!=='table';$('policy').value=cfg.policy||'seat';$('lockRow').hidden=true;$('protect').checked=locked;
 $('lockNote').textContent=locked?'القسم محمي. ألغِ المحاكاة للسماح بتغيير أماكنه أو سعته.':'اضغط على أي مساحة بالمخطط لتعديلها.';
 for(const id of ['qty','guests','resetQty','removeSlot'])$(id).disabled=locked;
 if(e.linked&&e.linked.same&&!vacant){
    $('details').textContent+=' · التوزيع المحفوظ';
    if(e.kind==='num'||e.kind==='table'){
        $('qty').disabled=true;$('guests').disabled=true;
        $('resetQty').hidden=false;$('resetQty').textContent='إعادة توزيع القسم';
        if(e.kind==='table')$('lockNote').textContent='لتعديل القطر وعدد الكراسي والتباعد، اختر «إعادة توزيع القسم».';
    }
 }else $('resetQty').textContent='ملء القسم';
 }
 buttons();
}

let stageWalk=0,layout=null;
let guidesOn=true, guideLines=[], guideHeight=0;
const gripBoxes=new Map();
function roomFrame(){
  const b=box2();
  return {x:b.x0,z:b.z0,w:b.x1-b.x0,h:b.z1-b.z0};
}
function guideSelection(){
  guideHeight=0;
  if(!guidesOn||inside)return [];
  const room=roomFrame();
  if(S.tab==='layers'||S.tab==='seats'){
    const e=cur();
    if(!e)return [];
    const stagePoints=S.keepStage?layout.stage:stageBoundary(stage,stageWalk);
    const {active,peers}=sectionFrames(entries,e,S.tab==='layers',stagePoints);
    guideHeight=e.y0;
    return hallGuides(room,active,peers).lines;
  }
  if(S.tab!=='stage'&&S.tab!=='things')return [];
  const id=down?.grip??(S.tab==='stage'?'stage':sel);
  if(id==='stage')guideHeight=1.12;
  const lines=hallGuides(room,gripBoxes.get(id),[...gripBoxes.values()]).lines;
  if(id==='stage'&&stage.form==='disc'&&!existingStage()){
    return aroundLabel(lines,stage.x,stage.z,stage.reach*.79);
  }
  return lines;
}
function dragPosition(x,z,free){
  const guide=down.guide;
  if(free||!guidesOn||!guide)return {x,z};
  const {box,origin,peers,tolerance}=guide;
  const moving={...box,x:box.x+x-origin.x,z:box.z+z-origin.z};
  const {dx,dz}=hallGuides(guide.room,moving,peers,tolerance);
  return {x:x+dx,z:z+dz};
}
function startGuides(id,origin){
  const box=gripBoxes.get(id);
  if(!box||!guidesOn)return;
  const project=(x,z)=>new T.Vector3(x,0,z).project(cam);
  const p=project(origin.x,origin.z);
  const radius=q=>snapRadius(hypot((q.x-p.x)*canvas.clientWidth,(q.y-p.y)*canvas.clientHeight)/2);
  const tolerance={x:radius(project(origin.x+1,origin.z)),z:radius(project(origin.x,origin.z+1))};
  const peers=[...gripBoxes.values()].filter(b=>b!==box);
  down.guide={box,origin,peers,tolerance,room:roomFrame()};
}
function existingStage(){
    const shape=stageBoundary(stage,stageWalk);
    if(!S.keepStage||layout.stage.length===shape.length&&shape.every(([x,z],i)=>hypot(x-layout.stage[i][0],z-layout.stage[i][1])<.001))return null;
    return layout.stage;
}
function build(){
  entries=[];
  const look=looks[S.look];tiles.sync();line=trace(ring);const bb=box2();blocked=[];
  stage=dock();const sw=stage.wide/2;let walk=0;
  if(stage.form==='walk'){let k=0;while(k<15&&wallAt(stage.x+sin(stage.r)*(stage.front+k),stage.z+cos(stage.r)*(stage.front+k)).inside)k+=.5;walk=min(10,max(4,max(bb.z1-bb.z0,bb.x1-bb.x0)*.24),k-4);if(walk<2)walk=0;}
  if(stage.form==='disc')blockRound(stage,stage.reach+1.4);else if(stage.form!=='none'){block(stage,[-sw-1.2,sw+1.2,-stage.back-3,stage.front+1.5]);if(walk)block(stage,[-2.3,2.3,0,stage.front+walk+1.3]);}
  stageWalk=walk;
  const savedStage=existingStage();
  if(savedStage){
      // A bounding box would swallow the seats on both sides of a catwalk.
      blocked=savedStage.length?[{stage:savedStage}]:[];
  }else if(S.keepStage){
      for(const o of blocked)o.saved=true;
  }
  spots=S.items.map((o,i)=>{
    const p=settle(o),t=things[o.type];
    if(t.foot&&!(p.on&&t.near)){
      const f=t.foot(o.s,p);
      Array.isArray(f)?block(p,f):blockRound(p,f);
      const old=S.linked&&hall.hallDesign?.scene.props?.[i];
      if(old&&old.type===o.type&&old.s===o.s&&abs(old.r-p.r)<1e-7&&abs(old.half-(p.half||0))<1e-7){
        const [x,z]=layout.point([old.x,old.y]);
        blocked.at(-1).saved=hypot(x-p.x,z-p.z)<1e-7;
      }
    }
    return p;
  });
  finishedRoom?.dispose();finishedRoom=null;
  world.traverse(o=>{if(o.geometry&&!o.geometry.keep)o.geometry.dispose();if(o.isInstancedMesh&&o.dispose)o.dispose();});scene.remove(world);world=new T.Group();scene.add(world);blocks=[];walls=[];grips=[];eye=null;
  const sum={blocks:0,num:0,table:0,tables:0,ga:0},seat={num:[],tables:[],ga:[]};
  const {bands:list, ringed, arcRadius, height} = planRoomBands(line, stage, S, ROW, GAP);
  let top = height;
  for(const key of Object.keys(names))if(isDynamic(key)||/^p[0-9]+$/.test(key))delete names[key];
  Object.assign(names,S.linked||{});
  for(const [key,spec] of Object.entries(S.surfaces||{})){
    names[key]=spec.name;
    list.push(...surfaceBands(key,spec,ROW));
    top=max(top,(spec.baseCm+(spec.type==='flat'?0:(spec.rows-1)*spec.riseCm))/100);
  }
  const linked=S.linked?layoutEntries(layout,S,clear,S.keepStage?layout.stage:stageBoundary(stage,stageWalk)):[];
  for(const e of linked)top=max(top,e.y0+(e.rows-1)*e.rise);
  tall=max(S.h,top?top+2:0);
  const edge=tint(look.base).lerp(tint(0xffffff),.35);
  for(const [zone,t,k,n,d0,rows,y0,rise,at,range,spec] of list){
    if(zone==='floor'&&!S.floor)continue;
    const key=zone+'-'+t+'-'+k,cfg=S.info[key]||{},cap=cfg.qty||Infinity;
    let kind=S.kindOf[key]||S.base[zone]||(S.manual?'void':'num');
    const vacant=kind==='void';if(vacant)kind='off';
    const rowNumbers=[],gridCols=[];
    const begin=seat[kind]?.length||0;
    const flat=spec?spec.type==='flat':zone==='floor',fullRing=!spec&&ringed;
    if(kind==='table'&&!flat)kind='num';
    const suspended=spec?.structure==='SUSPENDED'||zone==='balc';
    const pos=[],col=[],foot=suspended?y0-.45:0,tone=tint(cfg.color||kinds[kind][1]).lerp(tint(0xffffff),kind==='ga'?.3:.62),m0=flat?.9:.5;
    const lim=d=>{const [a,b]=range(d),w=(b-a)/n;return [a+w*k+(k||fullRing?.65:0),a+w*(k+1)-(k<n-1||fullRing?.65:0)];},P=(f,d)=>{const [a,b]=lim(d);return at(a+(b-a)*f,d);};
    const quad=(a,b,e,f,q)=>{pos.push(...a,...b,...e,...a,...e,...f);for(let i=0;i<6;i++)col.push(q.r,q.g,q.b);},V=(p,y)=>[p[0],y,p[1]];
    let cells=0,seats=0,limit=0;
    for(let i=0;i<rows;i++){
      const d=d0+(i+.5)*ROW,[a,b]=lim(d),m=floor((b-a)/SEAT),y=y0+i*rise+.05,ok=[];if(m<(spec?1:2))continue;
      for(let j=0;j<m;j++){const p=P((j+.5)/m,d);ok.push(clear(p[0],p[1],spec ? .25 : m0)?p:null);}
      for(let j=0;j<m;){
        if(!ok[j]){j++;continue;}let e=j;while(e<m&&ok[e])e++;if(!spec&&e-j<2){ok[j]=null;j=e;continue;}
        const step=(spec?spec.type!=='curved':S.rows==='line')?e-j:3,low=i?y-rise:foot;
        for(let q=j;q<e;q+=step){
          const f=q/m,g=min(e,q+step)/m,A=P(f,d-ROW/2),B=P(g,d-ROW/2),C=P(g,d+ROW/2),E=P(f,d+ROW/2);
          quad(V(A,y),V(B,y),V(C,y),V(E,y),tone);
          if(rise||y0){
            if(rise||!i)quad(V(A,low),V(B,low),V(B,y),V(A,y),edge);
            const back=y+(rise&&i===rows-1?.8:0);
            if(rise||i===rows-1)quad(V(E,foot),V(C,foot),V(C,back),V(E,back),edge);
            if(q===j)quad(V(A,foot),V(E,foot),V(E,y),V(A,y),edge);if(q+step>=e)quad(V(B,foot),V(C,foot),V(C,y),V(B,y),edge);
            if(suspended){quad(V(A,foot),V(B,foot),V(C,foot),V(E,foot),edge);if(!i)quad(V(A,y),V(B,y),V(B,y+.85),V(A,y+.85),edge);}}
        }
        cells+=e-j;j=e;
      }
      const face=(p,f)=>{const q=P(f,d-.2);return atan2(q[0]-p[0],q[1]-p[1]);};
      if(kind==='num'){
        const pitch=(cfg.pitchCm??55)/100,scale=Math.round((cfg.widthCm??44)/44*100)/100;
        const q=floor((b-a)/pitch);
        for(let j=0;j<q;j++){
            const f=(j+.5)/q,p=P(f,d);
            // Keep the default grid's cutouts and actual column addresses.
            if(pitch===SEAT&&!ok[j]||(pitch!==SEAT&&!clear(p[0],p[1],spec ? .22*scale : m0)))continue;
            if(++limit>cap)continue;
            seats++;rowNumbers.push(i);gridCols.push(j);seat.num.push([p[0],y,p[1],face(p,f),scale]);
        }
      }
      if(kind==='ga')ok.forEach((p,j)=>{if(p&&(i+j)%2&&seat.ga.length-begin<cap)seat.ga.push([p[0]+.2*sin(i*7+j*3),y,p[1]+.2*sin(i*5+j*11),0]);});
      if(zone!=='left'&&zone!=='right'&&kind!=='off')ok.forEach(p=>{if(p&&(!eye||d>eye.d+.01||abs(d-eye.d)<=.01&&hypot(p[0]-stage.x,p[1]-stage.z)<eye.far))eye={x:p[0],y:y+1.35,z:p[1],d,far:hypot(p[0]-stage.x,p[1]-stage.z)};});
    }
    if(!cells&&!spec)continue;
    if(kind==='ga'){limit=max(1,Math.round(cells*SEAT*ROW*2/10)*10);seats=min(limit,cap)}
    if(zone==='balc')for(const q of [.05,.95]){const p=P(q,d0+.3);if(clear(p[0],p[1],.3))boxIn(world,.28,foot,.28,p[0],foot/2,p[1],look.post);}
    const none=kind==='off';
    const places=seat[kind]?.slice(begin)||[];
    const name=cfg.name||(spec?'قسم '+zone.slice(1)+'-'+(k+1):names[zone]+' '+(t*n+k+1));
    const signature=JSON.stringify([kind,seats,places,kind==='ga'?pos:[]]);
    const radius=spec?spec.type==='curved'?max(4,spec.width*.85):0:arcRadius||0;
    entries.push({key,zone,name,flat,spec,radius,band:t,column:k,at,range,lim,start:d0,end:d0+rows*ROW,rows,y0,rise,rowNumbers,gridCols,kind:vacant?'void':kind,count:seats,tabs:0,limit,places,tablePlaces:[],signature,
        arrangeTables:kind==='table'?tablePlanner(cfg,clear,y0+.05):null});

    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();
    const m=put(new T.Mesh(g,none?ghost:skin),!none&&rise);
    m.userData={key,kind,none,flat,text:name+' · '+(vacant?'متاح لإضافة قسم':labels[kind])+(none?'':' · '+F(seats)+(kind==='ga'?' شخص':' مقعد'))};
    blocks.push(m);world.add(m);
    if(vacant&&(!spec||inside)&&!['seats','layers'].includes(S.tab))m.visible=false;
    if(S.tab==='layers')m.material=ghost;
    if(S.tab==='seats'&&!inside&&(!S.precision.shapes[zone]&&!S.precision.shapes[key])&&key===(entries.some(e=>e.key===focusKey)?focusKey:focusKey||entries[0].key)){
      const edgeGeo=new T.EdgesGeometry(g,25),outline=new T.LineSegments(edgeGeo,selectedLine);
      outline.renderOrder=99;outline.position.y=.06;world.add(outline);
      m.material=none?ghostHot:hot;
    }
  }
  for(const e of linked){
    const none=e.kind==='void'||e.kind==='off',cfg=S.info[e.key];
    const tone=tint(cfg?.color||0x808ca5).lerp(tint(0xffffff),.62);
    const {slot,prof}=e.linked;
    const doors=prof.underside?[]:spots.flatMap((p,i)=>{
        const type=S.items[i].type;
        return type==='door'||type==='exit'?[{x:p.x,y:p.z,r:p.r,type}]:[];
    });
    const steps=prof.frame&&builderEdges(slot.polygon.map(([x,y])=>({x,y})),prof.frame,prof.rows,doors,1);
    const g=savedGeometry(T,slot.polygon,prof,tone,edge,steps);
    const mesh=put(new T.Mesh(g,S.tab==='layers'||none?ghost:skin),!!e.rise);
    mesh.userData={key:e.key,kind:e.kind,none,flat:e.flat,text:e.name+' · '+(none?'مساحة فارغة':F(e.count))};
    mesh.visible=!none||!inside;
    blocks.push(mesh);world.add(mesh);entries.push(e);
    if(e.places.length){
        const [x,y,z]=e.places.at(-1);
        if(!eye||y+1.35>eye.y)eye={x,y:y+1.35,z};
    }
  }
  prepare(entries);
  entries=project(entries,S.precision);
  const groups=new Map();
  entries.forEach((e,i)=>{
      if(!['off','void'].includes(e.kind)){
          sum.blocks++;sum[e.kind]+=e.count;sum.tables+=e.tabs;
      }
      if(e.places.length&&(!S.finishes||e.kind==='ga')){
          const cfg=S.info[e.key],color=cfg?.color||kinds[e.kind][1];
          const model=e.kind==='ga'?'ga':e.kind==='table'?'square':cfg?.chairShape||'round';
          const key=model+':'+color;
          if(!groups.has(key))groups.set(key,{model,color,places:[]});
          const group=groups.get(key);
          for(const p of e.places)if(e.kind!=='ga'||clear(p[0],p[2],.22))group.places.push(p);
      }
      if(!S.finishes)e.tablePlaces.forEach((p,i)=>{
          const saved=e.linked?.originalTables[i];
          if(!saved){seat.tables.push([...p,e.tableWidth/24]);return}
          const [x,y,z,a]=p,h=saved.objectHeight/24;
          const geo=saved.shape==='CIRCLE'?new T.CylinderGeometry(.5,.5,1,18):new T.BoxGeometry();
          const m=put(new T.Mesh(geo,M(0xf4efe4)));
          m.scale.set(saved.layoutWidth/24,h,saved.layoutDepth/24);
          m.rotation.y=a;m.position.set(x,y+h/2+saved.layoutZ/24,z);world.add(m);
      });
      const mesh=blocks[i];
      e.signature=JSON.stringify([e.signature,e.polygon,e.live.map(s=>[s.id,s.p,s.label])]);
      if(e.changed){
          const a=mesh.geometry.attributes.position;
          for(let j=0;j<a.count;j++){
              const [x,z]=e.map([a.getX(j),a.getZ(j)]);
              a.setXYZ(j,x,a.getY(j),z);
          }
          mesh.geometry.computeVertexNormals();
      }
      if((S.tab==='layers'||(S.tab==='seats'&&e.key===focusKey&&e.changed))&&mesh.geometry.attributes.position.count){
          const chosen=e.zone===(cur()?.zone||entries[0].zone);
          const outline=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,28),chosen?selectedLine:surfaceLine);
          outline.position.y=.04;world.add(outline);
      }
      if(e.kind==='num'||e.kind==='table')mesh.userData.text=e.name+' · '+labels[e.kind]+' · '+F(e.count)+' مقعد';
  });
  if(previous&&!restoreGuard&&Object.keys(S.locks).some(key=>entries.find(e=>e.key===key)?.signature!==S.locks[key])){
    restore(previous);tip('لم يُطبّق التعديل لأنه يغيّر قسمًا عليه حجوزات تجريبية.');return;
  }
  for(const {model,color,places} of groups.values())many(model==='ga'?person:chairModels[model],M(color),places);
  many(tableTop,M(0xf4efe4),seat.tables);
  if(S.finishes)finishedRoom=furnish(entries);

  const flatShape=q=>new T.ShapeGeometry(new T.Shape(line.map(p=>new T.Vector2(p.x,q*p.z)))),ground=put(new T.Mesh(flatShape(-1),tiles.floor()||floorOf(S.look)),0);ground.rotation.x=-Q;world.add(ground);
  const roof=new T.Mesh(flatShape(1),M(look.roof));roof.rotation.x=Q;roof.position.y=tall;roof.material.emissive.copy(tint(look.roof)).multiplyScalar(.35);world.add(roof);
  let run=0;
  line.forEach((p,i)=>{
    const q=line[(i+1)%line.length],l=hypot(q.x-p.x,q.z-p.z),nx=(q.z-p.z)/l,nz=-(q.x-p.x)/l,g=new T.Group(),high=new T.Group();
    g.position.set((p.x+q.x)/2,0,(p.z+q.z)/2);g.rotation.y=atan2(-nx,-nz);g.add(high);
    boxIn(g,l+.16,1.05,.3,0,.52,-.12,look.base);const panelMesh=boxIn(high,l+.12,tall,.2,0,tall/2,-.14,look.wall);
    tiles.wall(panelMesh,l,tall);boxIn(high,l+.2,.28,.42,0,tall-.05,-.1,look.trim);boxIn(high,l+.16,.09,.36,0,1.1,-.1,look.trim);
    const span=q.i===p.i||(i+1<line.length&&line[i+1].i===p.i)?0:l,posts=span>5?Math.round(span/4):0;
    for(let k=0;k<=posts&&posts;k++){const x=-l/2+.25+(l-.5)*k/posts;boxIn(high,.42,tall-1.1,.16,x,1.1+(tall-1.1)/2,.02,look.post);if(k<posts&&S.look!=='expo'){const y=min(tall-1.6,3);boxIn(high,.22,.5,.2,x+(l-.5)/posts/2,y,.05,0xffe2a8,1);}}
    if(!posts&&(run++%4===0))boxIn(high,.3,tall-1.1,.14,0,1.1+(tall-1.1)/2,.02,look.post);
    g.traverse(o=>{o.castShadow=false;});world.add(g);walls.push({high,nx,nz,x:g.position.x,z:g.position.z});
  });
  const st=new T.Group();st.position.set(stage.x,0,stage.z);st.rotation.y=stage.r;world.add(st);st.userData.grip='stage';if(stage.form!=='none')grips.push(st);
  const w=stage.w;
  if(stage.form==='plain'||stage.form==='walk'){const f=stage.front,d=f+stage.back;boxIn(st,w,1.1,d,0,.55,(f-stage.back)/2,look.deck);if(walk){boxIn(st,2.6,1.1,walk,0,.55,f+walk/2,look.deck);for(const q of [-1,1])boxIn(st,.08,.1,walk,q*1.3,1.13,f+walk/2,0xf6c66b,1);}boxIn(st,w,.1,.08,0,1.12,f,0xf6c66b,1);}
  if(stage.form==='half'){const g=new T.CylinderGeometry(w/2,w/2,1.1,40,1,false,-Q,PI),m=put(new T.Mesh(g,M(look.deck)));m.position.y=.55;st.add(m);boxIn(st,w,1.1,1.5,0,.55,-.75,look.deck);}
  if(stage.form==='disc'){rod(st,stage.reach,1.1,0,.55,0,look.deck);const m=new T.Mesh(new T.PlaneGeometry(stage.reach*1.4,stage.reach*.61),sign);m.rotation.x=-Q;m.position.y=1.12;st.add(m);}
  if(stage.form==='kosha'){boxIn(st,7.2,.35,3.6,0,.18,0,look.base);boxIn(st,5.6,.35,2.6,0,.5,-.4,look.trim);boxIn(st,3,.5,1,0,.95,-.7,0xf6efe6);boxIn(st,3,.8,.25,0,1.35,-1.15,0xf6efe6);const a=put(new T.Mesh(new T.TorusGeometry(2.3,.13,8,30,PI),M(look.trim)));a.position.set(0,.65,-1.45);st.add(a);for(let i=0;i<=16;i++){const q=i/16*PI;const f=put(new T.Mesh(new T.SphereGeometry(.24+.09*(i%3),7,6),M(i%2?0xf1b9c8:0xffffff)));f.position.set(2.3*cos(q),.65+2.3*sin(q),-1.4);st.add(f);}}
  if(stage.free&&['plain','walk','half'].includes(stage.form)){const m=new T.Mesh(new T.PlaneGeometry(w*.7,w*.306),sign);m.rotation.x=-Q;m.position.set(0,1.12,stage.form==='half'?w*.2:-.3);st.add(m);}
  else if(['plain','walk','half'].includes(stage.form)){
    const z=.4-stage.back,a=min(w*.62,11,(tall-2.2)/.4375),h=a*.4375,m=new T.Mesh(new T.PlaneGeometry(a,h),sign);m.position.set(0,1.5+h/2,z+.1);st.add(m);boxIn(st,a+.3,h+.3,.14,0,1.5+h/2,z,0x23232b);
    const y=min(tall-.5,2.1+h);for(const q of [-1,1])boxIn(st,.26,y,.26,q*(w/2-.2),y/2,z+.3,0x6b7278);boxIn(st,w,.26,.26,0,y,z+.3,0x6b7278);for(let i=0;i<7;i++)boxIn(st,.26,.22,.26,(i-3)*(w-1.4)/6,y-.24,z+.42,0xffe2a8,1);
    if(S.look!=='expo')for(const q of [-1,1])for(let i=0;i<5;i++)rod(st,.2,y-1.1,q*(a/2+.45+i*(w/2-a/2-.7)/5),1.1+(y-1.1)/2,z+.05,look.cloth);
  }
  if(savedStage){
    st.visible=false;
    if(savedStage.length){
        const g=new T.ExtrudeGeometry(new T.Shape(savedStage.map(([x,z])=>new T.Vector2(x,-z))),{depth:1.1,bevelEnabled:false});
        g.rotateX(-Q);
        const deck=put(new T.Mesh(g,M(look.deck)));
        deck.userData.grip='stage';world.add(deck);grips.push(deck);
    }
  }
  gripBoxes.clear();
  const measure=guidesOn&&!inside&&(S.tab==='stage'||S.tab==='things');
  if(measure){
    // Align the platform, not its optional catwalk, backdrop or label.
    const deck=savedStage||stageBoundary(stage,0);
    if(deck.length)gripBoxes.set('stage',bounds(deck));
  }
  S.items.forEach((o,i)=>{const g=new T.Group(),p=spots[i];g.position.set(p.x,0,p.z);g.rotation.y=p.r;things[o.type].make(g,o.s,look,p.on,p);g.userData.grip=i;world.add(g);grips.push(g);
    if(measure){
      // Exclude the temporary selection ring from the physical footprint.
      const b=new T.Box3().setFromObject(g,true);
      if(!b.isEmpty())gripBoxes.set(i,{x:b.min.x,z:b.min.z,w:b.max.x-b.min.x,h:b.max.z-b.min.z});
    }
    if(S.tab==='things'&&sel===i){const r=new T.Mesh(new T.RingGeometry(1,1.12,40),glow(0x2a78d6));const t=things[o.type];r.scale.setScalar(max(1.3,(t.trim?p.half:(t.ring||t.wide||t.room||1.4)*o.s)+.4));r.rotation.x=-Q;r.position.y=.12;g.add(r);}});
  lamps=new T.Group();world.add(lamps);
  for(let x=bb.x0+3.5;x<bb.x1-1;x+=6)for(let z=bb.z0+3.5;z<bb.z1-1;z+=6)if(wallAt(x,z).inside&&wallAt(x,z).d>1.6){
    const g=new T.Group();g.position.set(x,tall,z);lamps.add(g);
    if(S.look==='luxe'){rod(g,.03,1,0,-.5,0,look.trim);for(const [r,y] of [[.8,-1],[.45,-1.3]]){const t=new T.Mesh(new T.TorusGeometry(r,.05,6,24),M(look.trim));t.rotation.x=Q;t.position.y=y;g.add(t);for(let i=0;i<8;i++)boxIn(g,.1,.2,.1,r*cos(i/4*PI),y+.14,r*sin(i/4*PI),0xffedc2,1);}}
    else if(S.look==='expo'){boxIn(g,5.6,.16,.16,0,-.5,0,0x5f6870);boxIn(g,.7,.3,.7,0,-.7,0,0xffffff,1);}
    else{rod(g,.55,.12,0,-.06,0,look.trim);part(g,tube,glow(0xfff0cc),.45,.1,.45,0,-.12,0);}
  }
  sky.intensity=look.sky*PI;sun.intensity=1.57;const R=hypot(bb.x1-bb.x0,bb.z1-bb.z0)/2+2,cx=(bb.x0+bb.x1)/2,cz=(bb.z0+bb.z1)/2;sun.target.position.set(cx,0,cz);sun.position.set(cx+R*.5,R*1.7,cz+R*.55);Object.assign(sun.shadow.camera,{left:-R,right:R,top:R,bottom:-R,near:1,far:R*4});sun.shadow.camera.updateProjectionMatrix();gl.shadowMap.needsUpdate=true;
  const numbered=sum.num+sum.table,bits=[sum.table?F(sum.table)+' على '+tables(sum.tables):''].filter(Boolean);
  root.dataset.over=numbered>5000?'فوق حد الاستوديو الحالي للقاعات: 5,000 كرسي مرقّم':'';
  $('hbTotal').textContent=F(areaOf(line))+' م² · '+F(sum.blocks)+' بلوك · '+F(numbered)+(numbered&&numbered===sum.table?' كرسي مرقّم على '+tables(sum.tables):' كرسي مرقّم'+(bits.length?' (منهم '+bits.join(' و')+')':''))+(sum.ga?' · حوالي '+F(sum.ga)+' وقوف':'');
  canvas.setAttribute('aria-label','مجسّم القاعة: '+$('hbTotal').textContent);pick=null;if(inside)inside=insidePosition();marks(bb);note();draw();
  updatePanel(sum,numbered);
  guideLines=guideSelection();
  if(!guideLines.length)$('hbGuides').replaceChildren();
  if(guideLines.length&&!root.dataset.over){
    const hint=S.tab==='layers'||S.tab==='seats'?'اسحب في التعديل الدقيق':'اضغط Alt أثناء السحب للتحريك الحر';
    $('hbNote').textContent='الأخضر للمحاذاة · البنفسجي للمنتصف · الأزرق للحواف · '+hint;
  }
  if(!held&&!movingSlider&&!restoreGuard)commit();
}
const tables=n=>n===1?'طاولة وحدة':n===2?'طاولتين':F(n)+(n<11?' طاولات':' طاولة');
const hints={room:'اسحب أي زاوية زرقا عشان تعدّل الشكل، واسحب النقطة البيضا بنص الحيط عشان يصير مقوّس.',stage:'اسحب المسرح على أي حيط أو زاوية أو بنص القاعة، المقاعد المحفوظة تبقى بمواقعها.',things:'ضيف عنصر واسحبه على مكانه. الباب بلزق بالحيط، راجع مواقع العناصر بالنسبة للمقاعد المحفوظة.',layers:'أضف سطحًا أو اختر سطحًا رماديًا لتعديل موقعه وتقسيمه. تسميات السطوح تظهر هنا فقط.',seats:'اضغط على مساحة ملوّنة أو فارغة لاختيار القسم وتعديل محتواه.',look:'جرّب الخامات، ثم اختر «من الداخل» لمعاينة الإضاءة والسقف.'};
function note(text){const over=root.dataset.over,n=$('hbNote'),b=pick&&pick.userData;n.style.color=text||!b&&over?'var(--text-danger)':'';n.textContent=text||(b?b.text:over||(inside?'اسحب عشان تتطلّع حواليك.':hints[S.tab]));}

const dots=[],tags=[];
const midOf=i=>{const p=ring[i],q=ring[(i+1)%ring.length],l=hypot(q.x-p.x,q.z-p.z);return {x:(p.x+q.x)/2+(q.z-p.z)*p.b/2,z:(p.z+q.z)/2-(q.x-p.x)*p.b/2,l,nx:(q.z-p.z)/l,nz:-(q.x-p.x)/l,long:abs(p.b)<.02?l:l*2*Math.atan(p.b)/sin(2*Math.atan(p.b))};};
function marks(bb){
  const show=S.tab==='room'&&!inside,n=show?ring.length:0,holder=$('hbBox');
  while(dots.length>2*n){dots.pop().remove();}
  while(tags.length>n)tags.pop().remove();
  for(let i=dots.length;i<2*n;i++){const b=document.createElement('button');b.className='hb-h'+(i%2?' mid':'');b.setAttribute('aria-label',i%2?'نص الحيط '+((i+1)/2):'زاوية '+(i/2+1));b.dataset.dot=i;holder.append(b);dots.push(b);}
  for(let i=tags.length;i<n;i++){const s=document.createElement('span');s.className='hb-m';s.dir='rtl';holder.append(s);tags.push(s);}
  for(let i=0;i<n;i++){const m=midOf(i),l=abs(m.long);tags[i].textContent=(Math.round(l*10)/10)+' م';dots[2*i].at=ring[i];dots[2*i+1].at=m;tags[i].at=m;}
  dots.forEach((d,i)=>d.classList.toggle('on',sel==='d'+i));
  $('hbCorner').style.visibility=show&&typeof sel==='string'?'':'hidden';all('[data-do=split],[data-do=straight]').forEach(b=>b.style.display=typeof sel==='string'&&+sel.slice(1)%2?'':'none');root.querySelector('[data-do=drop]').style.display=typeof sel==='string'&&!(+sel.slice(1)%2)?'':'none';
  $('hbItem').style.visibility=S.tab==='things'&&typeof sel==='number'?'':'hidden';const o=typeof sel==='number'&&S.items[sel],t=o&&things[o.type],p=o&&spots[sel];$('hbItemName').textContent=o?t.name:'عنصر';root.querySelector('[data-do=turn]').style.display=o&&!p.on&&!p.held?'':'none';all('[data-do=big],[data-do=small]').forEach(b=>b.style.display=o&&!t.one?'':'none');
  $('hbWOut').textContent=F(bb.x1-bb.x0)+' م';$('hbLOut').textContent=F(bb.z1-bb.z0)+' م';$('hbSOut').textContent=F(stage.w)+' م';$('hbS').closest('.hb-g').style.visibility=stage.form==='kosha'||stage.form==='none'?'hidden':'';$('hbHOut').textContent=F(tall)+' م'+(tall>S.h?' (عشان المدرج)':'');$('hbW').value=bb.x1-bb.x0;$('hbL').value=bb.z1-bb.z0;$('hbH').value=S.h;$('hbS').value=S.stage.w;
}

let spin=.72,tilt=.7,zoom=1,queued=false,view=null,yaw=0,pitch=0;const v3=new T.Vector3(),still=document.documentElement.hasAttribute('data-reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches;
function draw(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;
  const w=canvas.parentElement.clientWidth||640,h=canvas.parentElement.clientHeight||430;gl.setSize(w,h,false);
  cam=mode==='plan'?planCam:orbitCam;cam.aspect=w/h;if(inside){planLabels(w,h);finishes.guide(null)}
  if(mode==='plan'){
    const b=box2(),cx=(b.x0+b.x1)/2+panX,cz=(b.z0+b.z1)/2+panZ;
    const size=max((b.x1-b.x0)/cam.aspect,b.z1-b.z0)*zoom*(S.tab==='room'?.63:.58);
    Object.assign(cam,{left:-size*cam.aspect,right:size*cam.aspect,top:size,bottom:-size});
    cam.up.set(0,0,-1);cam.position.set(cx,100,cz);cam.lookAt(cx,0,cz);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    for(const q of walls)q.high.visible=false;lamps.visible=false;
  }else{
  if(inside){cam.fov=56;cam.near=.1;cam.position.set(inside.x,inside.y,inside.z);cam.lookAt(inside.x+sin(yaw)*cos(pitch),inside.y+sin(pitch),inside.z+cos(yaw)*cos(pitch));cam.updateProjectionMatrix();for(const q of walls)q.high.visible=true;lamps.visible=true;finishedRoom?.detail(cam,0);gl.render(scene,cam);return;}
  cam.fov=32;cam.near=1;cam.updateProjectionMatrix();lamps.visible=false;
  const bb=box2(),aim={x:(bb.x0+bb.x1)/2,z:(bb.z0+bb.z1)/2},look=(o,far)=>{cam.position.set(o.x+sin(spin)*cos(tilt)*far,sin(tilt)*far,o.z+cos(spin)*cos(tilt)*far);cam.lookAt(o.x,tall*.22,o.z);cam.updateMatrixWorld();};
  if(!held||!view){
    let a=10,b=400;const room=S.tab==='room'?.88:.97;
    for(let i=0;i<13;i++){const m=(a+b)/2;look(aim,m);if(line.every(p=>[0,tall*.75].every(y=>{v3.set(p.x,y,p.z).project(cam);return v3.z<1&&abs(v3.x)<room&&abs(v3.y)<room;})))b=m;else a=m;}
    aim.far=b;
    if(!view||still)view=aim;else{let rest=0;for(const k of ['x','z','far']){const d=aim[k]-view[k];view[k]+=d*.35;rest+=abs(d);}if(rest>.05)draw();}
  }
  look(view,view.far*zoom);
  for(const q of walls)q.high.visible=q.nx*(cam.position.x-q.x)+q.nz*(cam.position.z-q.z)<0;
  }
  finishedRoom?.detail(cam,mode==='plan'?(cam.top-cam.bottom)/h:2*Math.tan(cam.fov*PI/360)/h);
  gl.render(scene,cam);
  finishes.guide((x,y,z)=>{
    v3.set(x,y,z).project(cam);
    return [(v3.x+1)*w/2,(1-v3.y)*h/2];
  });
  if(guideLines.length){
    const layer=$('hbGuides');
    layer.classList.toggle('moving',held||movingSlider);
    const project=(x,z)=>{
      v3.set(x,guideHeight,z).project(cam);
      return v3.z>=-1&&v3.z<=1 ? [(v3.x+1)*w/2,(1-v3.y)*h/2] : null;
    };
    const outline=line.map(p=>project(p.x,p.z));
    layer.style.clipPath=outline.every(Boolean)?'polygon('+outline.map(([x,y])=>x+'px '+y+'px').join(',')+')':'';
    paintGuides(layer,guideLines,project);
  }
  planLabels(w,h);const spot=(x,z)=>{v3.set(x,.1,z).project(cam);return [(v3.x+1)/2*w,(1-v3.y)/2*h];};
  for(const e of dots){const [x,y]=spot(e.at.x,e.at.z);e.style.left=x+'px';e.style.top=y+'px';}
  for(const e of tags){const [x,y]=spot(e.at.x,e.at.z),[a,b]=spot(e.at.x+e.at.nx,e.at.z+e.at.nz),l=hypot(a-x,b-y)||1;e.style.left=clamp(x+(a-x)/l*30,24,w-24)+'px';e.style.top=clamp(y+(b-y)/l*22,10,h-10)+'px';}
});}
let waiting=false;const soon=()=>{if(waiting)return;waiting=true;requestAnimationFrame(()=>{waiting=false;build();});};
const ray=new T.Raycaster(),xy=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),0);
function aimAt(e){const r=canvas.getBoundingClientRect();xy.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(xy,cam);}
const floorAt=e=>{aimAt(e);const p=new T.Vector3();return ray.ray.intersectPlane(plane,p)?p:null;};
function lightPoint(e,target){
  if(!target)return floorAt(e);
  aimAt(e);
  const visible=[];
  world.traverseVisible(o=>{if(o.isMesh)visible.push(o)});
  return ray.intersectObjects(visible,false).find(hit=>hit.point.y<tall-.01)?.point;
}
function moveDot(i,x,z){
  const k=i>>1,next=ring.map(p=>({...p}));
  if(i%2){const p=ring[k],q=ring[(k+1)%ring.length],m=midOf(k),s=(x-(p.x+q.x)/2)*m.nx+(z-(p.z+q.z)/2)*m.nz;next[k].b=abs(s)<.45?0:clamp(2*s/m.l,-.8,1);}
  else{x=clamp(half(x),-45,45);z=clamp(half(z),-45,45);for(const q of [ring[(k+1)%ring.length],ring[(k+ring.length-1)%ring.length]]){if(abs(q.x-x)<.7)x=q.x;if(abs(q.z-z)<.7)z=q.z;}next[k].x=x;next[k].z=z;}
  const l=trace(next);if(crossed(l)||areaOf(l)<70)return note('هيك الحيطان بتتقاطع أو القاعة بتصير صغيرة كثير.');
  ring=next;S.shape='free';paint();soon();
}
$('hbBox').addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-dot]');if(!b)return;e.preventDefault();b.setPointerCapture(e.pointerId);const i=+b.dataset.dot;held=true;sel='d'+i;soon();
  const from=[e.clientX,e.clientY];let on=false;
  const move=q=>{if(!on&&hypot(q.clientX-from[0],q.clientY-from[1])<4)return;on=true;const p=floorAt(q);if(p)moveDot(i,p.x,p.z);};
  const up=()=>{b.removeEventListener('pointermove',move);b.removeEventListener('pointerup',up);b.removeEventListener('pointercancel',up);held=false;soon();};
  b.addEventListener('pointermove',move);b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);
});
$('hbBox').addEventListener('keydown',e=>{const b=e.target.closest('[data-dot]'),d={ArrowLeft:[-.5,0],ArrowRight:[.5,0],ArrowUp:[0,-.5],ArrowDown:[0,.5]}[e.key];if(!b||!d)return;e.preventDefault();sel='d'+b.dataset.dot;moveDot(+b.dataset.dot,b.at.x+d[0],b.at.z+d[1]);});

function paint(){
  for(const k of ['tab','shape','kind','rows','look'])for(const b of all('[data-'+k+']'))b.setAttribute('aria-pressed',b.dataset[k]===S[k]);
  for(const b of all('[data-stage]'))b.setAttribute('aria-pressed',b.dataset.stage===S.stage.form);
  for(const p of all('[data-panel]'))p.style.display=p.dataset.panel===S.tab?'':'none';
  for(const i of all('[data-more]'))i.checked=S[i.dataset.more];
  root.querySelector('[data-more=side]').parentElement.style.display=S.rows==='line'?'':'none';
  for(const [id,v,t] of [['hbC',S.cols,''],['hbP',S.per,'']]){$(id).value=v;$(id+'Out').textContent=v+t;}

}
const refresh=()=>{paint();build();};
function around(){if(stage.free&&S.rows!=='ring'){S.was=S.rows;S.rows='ring';}else if(!stage.free&&S.rows==='ring'&&S.was){S.rows=S.was;S.was=null;}}
const acts={
  split(){const k=+sel.slice(1)>>1,m=midOf(k),b=Math.tan(Math.atan(ring[k].b)/2);ring[k]={...ring[k],b};ring.splice(k+1,0,{x:half(m.x),z:half(m.z),b});S.shape='free';sel='d'+2*(k+1);},
  straight(){const k=+sel.slice(1)>>1;ring[k]={...ring[k],b:0};S.shape='free';},
  drop(){if(ring.length<4)return note('لازم تضل ثلاث زوايا على الأقل.');const k=+sel.slice(1)>>1,next=ring.filter((_,i)=>i!==k).map(p=>({...p})),l=trace(next);if(crossed(l)||areaOf(l)<70)return note('ما بتزبط بدون هالزاوية.');ring=next;S.shape='free';sel=null;},
  turn(){S.items[sel].r+=PI/4;},big(){S.items[sel].s=min(2,S.items[sel].s*1.2);},small(){S.items[sel].s=max(.5,S.items[sel].s/1.2);},
  copy(){const o=S.items[sel];S.items.push({...o,u:o.u+(o.u>0?-.2:.2)});sel=S.items.length-1;},remove(){S.items.splice(sel,1);sel=null;},
  fill(){S.base.floor=S.kind;for(const k in S.kindOf)if(k.startsWith('floor'))delete S.kindOf[k];}
};
function emptiest(t){
  const far=S.items.map(settle),try1=[];let best={d:-1e9,u:0,v:0};
  if(t.wall||t.back)line.forEach((p,i)=>{const q=line[(i+1)%line.length],n=Math.ceil(hypot(q.x-p.x,q.z-p.z)/2);for(let k=0;k<n;k++)try1.push([p.x+(q.x-p.x)*(k+.5)/n,p.z+(q.z-p.z)*(k+.5)/n,0]);});
  else for(let u=-.9;u<.95;u+=.15)for(let v=-.9;v<.95;v+=.15){const x=u*S.w/2,z=v*S.l/2,w=wallAt(x,z);if(w.inside)try1.push([x,z,w.d]);}
  for(const [x,z,d] of try1){const m=min(hypot(x-stage.x,z-stage.z)-6,t.wall||t.back?99:d*1.4,...far.map(p=>hypot(p.x-x,p.z-z)));if(m>best.d)best={d:m,u:x/S.w*2,v:z/S.l*2};}
  return {u:best.u,v:best.v};
}
const puts={front:[0,-1],side:[-1,0]};
function heart(){
  const b=box2(),cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2;let best={s:-1e9};
  for(let i=1;i<24;i++)for(let j=1;j<24;j++){const x=b.x0+(b.x1-b.x0)*i/24,z=b.z0+(b.z1-b.z0)*j/24,w=wallAt(x,z),s=w.inside?w.d-.12*hypot(x-cx,z-cz):-1e9;if(s>best.s)best={s,x,z};}
  return [best.x/S.w*2,best.z/S.l*2];
}
root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.dataset.dot)return;const d=b.dataset;
  if(d.tab){S.tab=d.tab;sel=null;}
  else if(d.shape){if(d.shape==='round')S.w=S.l=max(24,min(44,Math.round((S.w+S.l)/2)));S.shape=d.shape;ring=make(S.shape,S.w,S.l);sel=null;}
  else if(d.stage){S.keepStage=false;S.stage.form=d.stage;}
  else if(d.put){S.keepStage=false;let [u,v]=puts[d.put]||heart();if(d.put==='corner'){const c=wallAt(-.6*S.w,-.6*S.l);u=c.x/S.w*2;v=c.z/S.l*2;}S.stage.u=u;S.stage.v=v;stage=dock();around();}
  else if(d.add){S.items.push({type:d.add,...emptiest(things[d.add]),r:0,s:1});sel=S.items.length-1;}
  else if(d.kind)S.kind=d.kind;else if(d.rows){S.rows=d.rows;S.was=null;}else if(d.look)S.look=d.look;
  else if(d.do){const out=acts[d.do]();if(out!==undefined)return;}
  else if(d.cam){
    if(d.cam==='inside'){if(inside)inside=null;else enterRoom();}
    else if(d.cam==='top'){inside=null;const up=tilt>1.4;tilt=up?.7:1.5;spin=up?.72:0;}
    else zoom=clamp(zoom*(d.cam==='in'?.82:1.22),.3,1.8);
  }
  refresh();
});
for(const [id,f] of [['hbW',v=>stretch(v/(box2().x1-box2().x0),1)],['hbL',v=>stretch(1,v/(box2().z1-box2().z0))],['hbH',v=>S.h=v],['hbS',v=>{S.keepStage=false;S.stage.w=v}],['hbC',v=>S.cols=v],['hbP',v=>S.per=v]])$(id).addEventListener('input',e=>{f(+e.target.value);refresh();});
function stretch(a,b){
  if(S.linked)anchorProps(S,spots,a,b);
  if(S.shape==='round'){S.shape='oval';}
  S.w*=a;S.l*=b;ring=S.shape==='free'?ring.map(p=>({x:p.x*a,z:p.z*b,b:p.b})):make(S.shape,S.w,S.l);
}
for(const i of all('[data-more]'))i.addEventListener('change',()=>{S[i.dataset.more]=i.checked;refresh();});
function find(e){aimAt(e);const f=ray.intersectObjects(blocks)[0];return f?f.object:null;}
function gripAt(e){aimAt(e);const f=ray.intersectObjects(grips,true)[0];if(!f)return null;let o=f.object;while(o.userData.grip===undefined)o=o.parent;return o.userData.grip;}
function light(m){if(m===pick)return;if(pick)pick.material=pick.userData.key===focusKey?(pick.userData.none?ghostHot:hot):(pick.userData.none?ghost:skin);pick=m;if(m)m.material=m.userData.none?ghostHot:hot;note();draw();}
let down=null;
canvas.addEventListener('pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId);down={x:e.clientX,y:e.clientY,spin,tilt,yaw,pitch,panX,panZ,moved:false};
  if(inside||S.tab!=='things'&&S.tab!=='stage')return;
  const g=gripAt(e);if(g===null||S.tab==='stage'&&g!=='stage')return;const p=floorAt(e),o=g==='stage'?stage:settle(S.items[g]);
  if(p){down.grip=g;down.dx=o.x-p.x;down.dz=o.z-p.z;if(g!=='stage'&&things[S.items[g].type].wall)down.dx=down.dz=0;sel=g==='stage'?null:g;startGuides(g,o);held=true;soon();}
});
canvas.addEventListener('pointermove',e=>{
  if(!down){if(S.tab==='seats'&&!inside)light(find(e));else canvas.style.cursor=!inside&&(S.tab==='things'||S.tab==='stage')&&gripAt(e)!==null?'move':'grab';return;}
  const x=e.clientX-down.x,y=e.clientY-down.y;if(hypot(x,y)>5)down.moved=true;if(!down.moved)return;
  if(down.grip!==undefined){
    const p=floorAt(e);if(!p)return;
    const o=down.grip==='stage'?S.stage:S.items[down.grip];
    const target=dragPosition(p.x+down.dx,p.z+down.dz,e.altKey);
    o.u=target.x/S.w*2;o.v=target.z/S.l*2;
    if(down.grip==='stage'){S.keepStage=false;stage=dock();around();paint();}
    soon();
  }
  else if(inside){yaw=down.yaw+x*.005;pitch=clamp(down.pitch+y*.004,-1.1,1.1);draw();}
  else if(mode==='plan'){
    panX=down.panX-x*(cam.right-cam.left)/canvas.clientWidth;
    panZ=down.panZ-y*(cam.top-cam.bottom)/canvas.clientHeight;draw();
  }else{spin=down.spin-x*.008;tilt=clamp(down.tilt+y*.006,.2,1.5);draw();}
});
canvas.addEventListener('pointerup',e=>{const d=down;down=null;held=false;if(!d)return;if(d.grip!==undefined)return soon();if(d.moved){paint();return;}
  if(S.tab==='look'&&finishes.place(e,lightPoint))return;
  if(S.tab==='things'&&sel!==null){sel=null;return soon();}
  if(!['layers','seats'].includes(S.tab)||inside)return;const m=find(e);if(!m)return;
  if(S.tab==='layers')chooseSurface(entries.find(a=>a.key===m.userData.key).zone);else selectEntry(m.userData.key);});
canvas.addEventListener('pointercancel',()=>{down=null;held=false;soon();});canvas.addEventListener('pointerleave',()=>{if(!down&&pick)light(null);});
canvas.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();zoom=clamp(zoom*(e.deltaY>0?1.08:.92),.3,1.8);draw();},{passive:false});
for(const b of all('[data-shape]')){const l=trace(make(b.dataset.shape,24,b.dataset.shape==='round'?24:28));b.insertAdjacentHTML('afterbegin','<svg viewBox="-16 -16 32 32" aria-hidden="true"><path d="M'+l.map(p=>p.x.toFixed(1)+' '+p.z.toFixed(1)).join('L')+'Z"/></svg>');}
new ResizeObserver(draw).observe(canvas.parentElement);
ring=make(S.shape,S.w,S.l);
// The authenticated hall page supplies an immutable starting snapshot. No browser cache.

let hall=JSON.parse(document.body.dataset.layout), saving=false;
const initial=baseState();
function payload(){
    if(editingSurface)throw Error('أكمل إضافة السطح أو ألغِ التعديل أولًا.');
    if(activeSurfaces().length>500)throw Error('الحد الأعلى 500 سطح في المخطط.');
    validateEdits(entries,S.precision,clear,line.map(p=>[p.x,p.z]));
    const {state,ring}=JSON.parse(baseState());
    return hallPayload({hall,state,ring,line,stage,walk:stageWalk,entries,spots,height:tall,names,colors:kinds,layout});
}
const saveErrors=new Map([
    ['Surface deletion does not match the saved layout. Reload and confirm again.','لا يتطابق حذف السطوح مع المخطط المحفوظ. أعد فتح المخطط وأكّد الحذف من جديد.'],
    ['Only delete seats on the confirmed surfaces. Reload and try again.','احذف المقاعد الموجودة على السطوح التي أكّدت حذفها فقط. أعد فتح المخطط وحاول من جديد.'],
    ['A published event must keep a bookable section. Keep capacity or use another layout.','يجب أن يبقى في الفعالية المنشورة قسم قابل للحجز. أبقِ سعة متاحة أو استخدم مخططًا آخر.'],
    ['An empty layout cannot replace existing seats.','لا يمكن استبدال المقاعد الحالية بمخطط فارغ.'],
    ['An empty layout cannot replace existing terraces.','لا يمكن استبدال مدرّجات الوقوف الحالية بمخطط فارغ.'],
    ['This design was changed elsewhere. Reload before editing.','تغيّر التصميم في مكان آخر. أعد فتحه قبل التعديل.'],
    ['Save the room before removing existing seats or sections.','احفظ القاعة قبل حذف المقاعد أو الأقسام الحالية.'],
    ['Cannot delete seats with imported tickets.','لا يمكن حذف مقاعد مرتبطة بتذاكر مستوردة.']
]);
function saveMessage(message){
    return saveErrors.get(message)??message
        .replace(/^Cannot delete seats that have bookings: (.+)$/,'لا يمكن حذف المقاعد المحجوزة التالية. $1')
        .replace(/^Cannot delete sections that have bookings: (.+)$/,'لا يمكن حذف الأقسام التي عليها حجوزات. $1')
        .replace(/^Table (.+) or one of its chairs is booked or on hold\. Keep it unchanged or clone this layout\.$/,'الطاولة «$1» أو أحد مقاعدها محجوز. أبقِها كما هي أو انسخ المخطط.')
        .replace(/^Table (.+) has an imported table pass\. Keep its configuration or clone this layout\.$/,'للطاولة «$1» تذكرة مستوردة. أبقِ إعداداتها أو انسخ المخطط.');
}
async function saveDesign(){
    if(saving)return;
    try {
        const draft=surfaceSavePayload(S,hall,payload(),question=>confirm(question));
        if(!draft)return;
        const sent=baseState();
        const headers={'Content-Type':'application/json','Accept':'application/json'};
        headers[document.body.dataset.csrfHeader]=document.body.dataset.csrf;
        saving=true;
        $('save').disabled=true;
        $('save').textContent='جارٍ الحفظ…';
        const result = await globalThis.HallLayoutSave.saveHallLayout(
            document.body.dataset.save, draft, headers, question => confirm(question), fetch, {
                warning: message => 'التعديل يؤثر على طاولات مرتبطة بفعاليات. هل تريد المتابعة؟\n' + message,
                expired: 'انتهت الجلسة. سجّل الدخول مرة ثانية ثم أعد المحاولة.'
            }
        );
        if (result === null) return;
        if(!result.hallDesign||result.id!==hall.id)throw Error('تعذّر التأكد من حفظ التصميم. أعد فتح القاعة.');
        if(sent!==baseState()){
            throw Error('تم الحفظ، لكن المسودة تغيّرت أثناءه. أعد فتح التصميم قبل الحفظ التالي.');
        }
        hall=result;
        openSaved();
        saved=previous=baseState();past=[];future=[];
        buttons();
        tip('تم حفظ التصميم على القاعة');
    } catch (err) {
        $('saveError').textContent=saveMessage(err.message).slice(0,360);
        $('errorBox').showModal();
    } finally {
        saving=false;
        $('save').disabled=false;
        $('save').textContent='حفظ التصميم';
    }
}
window.addEventListener('beforeunload',event=>{
    if(saving||saved!==baseState()){event.preventDefault();event.returnValue=''}
});

function insidePosition(){
 if(eye&&clear(eye.x,eye.z,.18))return {...eye,y:min(tall-.25,eye.y)};
 const outline=line.map(p=>({x:p.x,y:p.z}));
 const target=stage.form==='none'?null:{x:stage.x,y:stage.z};
 const view=hallEntry(outline,target,stage.r,.6,{distance:8,preferredDistance:stage.free?min(stage.w,8):0,
     clear:(x,z)=>clear(x,z,.25)});
 return view&&{x:view.x,y:1.65,z:view.y,aim:view.aim};
}
function enterRoom(){
 inside=insidePosition();
 if(!inside)return;
 yaw=atan2((inside.aim?.x??stage.x)-inside.x,(inside.aim?.y??stage.z)-inside.z);
 pitch=-.06;
}
function switchView(m){
 inside=null;mode=m;zoom=1;panX=panZ=0;view=null;
 if(m==='eye')enterRoom();
 if(m==='orbit'){spin=.66;tilt=.69}
 refresh();
}
let editingSurface=null;
const surfaceInput={name:'surfaceName',type:'surfaceType',width:'surfaceWidth',rows:'surfaceRows',cols:'surfaceCols',riseCm:'surfaceRise',baseCm:'surfaceBase',structure:'surfaceStructure'};
const activeSurfaces=()=>Object.keys(names).filter(k=>S.linked?.[k]|| (isDynamic(k)?!!S.surfaces?.[k]:k==='left'||k==='right'?S.side&&S.rows==='line':S[k]));
const surfaceCaption=key=>S.linked?.[key]&&names[key].startsWith('سطح ')?names[key]:isDynamic(key)?('سطح '+key.slice(1)+(names[key]==='سطح '+key.slice(1)?'':' · '+names[key])):'سطح · '+names[key];
function surfacePanel(){
 const tiered=$('surfaceType').value!=='flat';
 const saved=!!S.linked?.[editingSurface],suspended=$('surfaceStructure').value==='SUSPENDED';
 $('surfaceGrid').hidden=saved;
 $('surfaceDepth').hidden=saved;
 $('surfaceBase').min=suspended?50:0;
 $('surfaceBase').max=saved?833:800;
 $('surfaceMountHint').textContent=suspended?'سماكة البلاطة 45 سم. يبقى أسفلها مفتوحًا.':'يمتد السطح حتى الأرض. الارتفاع يُقاس عند أول صف.';
 $('surfaceTiers').hidden=!tiered;
 $('rowTitle').textContent=tiered?'عدد الدرجات':'عدد الصفوف';
 $('surfaceDepth').textContent='العمق '+(ROW*Number($('surfaceRows').value)).toFixed(2)+' م. التقسيم يحدّد مساحات فارغة، اختر محتواها من الأقسام.';
 $('surfaceError').hidden=true;
}
function openSurface(key){
 const s=S.surfaces?.[key];
 const block=S.linked?.[key]&&layout.blocks.find(b=>b.zone===key);
 if(!s&&!block)key=nextSurface(S,activeSurfaces());
 const draft={name:'سطح '+key.slice(1),type:'flat',width:Math.max(2,Math.min(9,Math.floor(S.w/3))),rows:4,cols:1,riseCm:30,baseCm:0,structure:'SOLID',...s};
 if(block){
    const {stand}=block,mount=S.mounts?.[key]??stand.tiering;
    draft.name=S.linked[key];
    draft.structure=mount.structure??surfaceStructure(stand);
    draft.baseCm=Math.round((mount.base??0)*100/24);
 }else if(s?.type==='flat'&&!s.structure)draft.baseCm=0;
 editingSurface=key;
 for(const [field,id] of Object.entries(surfaceInput))$(id).value=draft[field];
 $('surfaceTitle').textContent=s||block?'خصائص السطح':'سطح جديد';
 $('applySurface').textContent=s||block?'تطبيق':'إضافة';
 $('surfaceFields').hidden=false;
 $('newSurface').hidden=true;
 $('inspector').parentElement.scrollTop=0;
 surfacePanel();
}
function closeSurface(){
 editingSurface=null;$('surfaceFields').hidden=true;$('newSurface').hidden=false;
}
function chooseSurface(zone){
 const item=entries.find(e=>e.zone===zone);
 if(!item)return tip('المساحة ضيّقة. راجع إعدادات السطح.');
 closeSurface();S.tab='layers';sel=null;focusKey=item.key;refresh();
}
function applySurface(){
 const key=editingSurface,prior=S.surfaces?.[key],s=prior?{...prior}:{angle:Math.round(stage.r*180/PI)};
 s.angle=((s.angle+180)%360+360)%360-180;
 for(const [field,id] of Object.entries(surfaceInput)){
    const input=$(id);
    if(input.type==='number'&&(!input.value||!input.checkValidity()))throw Error('أدخل قيمة من '+input.min+' إلى '+input.max+' في «'+input.parentElement.textContent.trim()+'».');
    s[field]=input.type==='number'?input.valueAsNumber:input.value.trim();
 }
 if(S.linked?.[key]){
    if(!s.name||s.name.length>50||activeSurfaces().some(a=>a!==key&&names[a]===s.name))throw Error('اختر اسمًا فريدًا حتى 50 حرفًا.');
    const error=mountError(s.structure,s.baseCm);
    if(error)throw Error(error);
    const {stand}=layout.blocks.find(b=>b.zone===key),tier=stand.tiering;
    const base=Math.round(s.baseCm*.24),delta=base-(tier.base??0);
    const levels=Array.from({length:stand.steps||1},(_,i)=>tier.heights?.[i+1]??(tier.base??0)+i*(tier.rise??0));
    if(levels.some(y=>y+delta>300||y+delta<(s.structure==='SUSPENDED'?base:0)))throw Error('راجع ارتفاع الدرجات، آخر درجة لا تتجاوز 12.5 م.');
    S.linked[key]=s.name;
    (S.mounts??={})[key]={structure:s.structure,base};
    closeSurface();refresh();return;
 }
 const error=surfaceError(s);
 if(error)throw Error(error);
 if(activeSurfaces().some(k=>k!==key&&names[k]===s.name))throw Error('اختر اسمًا مختلفًا للسطح.');
 if(prior){
    const existing=entries.filter(e=>e.zone===key&&e.kind!=='void');
    if(existing.some(e=>e.column>=s.cols))throw Error('أزل الأقسام الموجودة في الأعمدة التي ستُحذف أولًا.');
    if(s.type!=='flat'&&existing.some(e=>e.kind==='table'))throw Error('انقل الطاولات أو غيّر محتواها قبل تحويل السطح لمدرّج.');
    if(existing.length&&['rows','width','cols','type'].some(f=>prior[f]!==s[f])&&!confirm('قد يتغيّر عدد المقاعد وترقيمها على هذا السطح. هل تريد معاينة التعديل؟'))return;
 }else{
    const pos=placeSurface(s,entries,line.map(p=>[p.x,p.z]),clear,ROW);
    if(!pos)throw Error('لا توجد مساحة خالية بهذا الحجم. قلّل العرض أو الصفوف، أو حرّك السطوح الموجودة.');
    Object.assign(s,pos);
    S.lastSurface=Number(key.slice(1));
 }
 (S.surfaces??={})[key]=s;
 focusKey=key+'-0-0';closeSurface();refresh();
}
function deleteSurface(key){
 if(!requestSurfaceDeletion(S,key,entries,question=>confirm(question)))return;
 focusKey='';closeSurface();refresh();
}
function syncSurfaces(active,missing){
 const selected=cur()?.zone;
 $('sList').replaceChildren();
 if(!active.length)$('sList').textContent='لا توجد سطوح. أضف سطحًا ثم حدّد أقسامه.';
 for(const key of active){
    const button=document.createElement('button'),title=document.createElement('span'),hint=document.createElement('small');
    button.dataset.surface=key;button.setAttribute('aria-pressed',key===selected);
    title.textContent=names[key];
    const count=entries.filter(e=>e.zone===key&&e.kind!=='void').length;
    const spec=S.surfaces?.[key];
    const row=entries.find(e=>e.zone===key);
    const raised=row?.y0>0;
    const kind=spec?.structure==='SUSPENDED'||row?.linked?.prof.underside>0||key==='balc'?'معلّق':'مصمت';
    const mount=raised?kind+' · '+F(row.y0)+' م · ':'';
    hint.textContent=missing.includes(key)?'المساحة ضيّقة':(spec?surfaceTypes[spec.type]+' · ':'')+mount+count+' أقسام';
    button.append(title,hint);$('sList').append(button);
 }
 $('surfaceActions').hidden=!selected;
 $('surfaceSelected').textContent=selected?surfaceCaption(selected):'';
 $('customActions').hidden=!isDynamic(selected)&&!S.linked?.[selected];
 $('editSurface').textContent='خصائص السطح';
 $('fineSurface').textContent=S.linked?.[selected]?'تعديل موقع وشكل السطح المحفوظ':'تعديل موقع وشكل السطح';
 $('presetSurfaces').hidden=!active.some(k=>!isDynamic(k)&&!S.linked?.[k]);
}
function surfaceLabels(w,h){
 // Keep the same button during camera motion so pointer-up and keyboard focus survive redraws.
 const stale=new Map(all('.surface-tag').map(tag=>[tag.dataset.surface,tag]));
 const anchors=new Map();
 if(!inside&&S.tab!=='seats')for(const e of entries){
    if(!anchors.has(e.zone))anchors.set(e.zone,[]);
    anchors.get(e.zone).push(e);
 }
 const selected=cur()?.zone;
 for(const [key,band] of anchors){
    if(S.tab!=='layers'&&!band.some(e=>e.spec&&e.kind==='void'))continue;
    const e=band[Math.floor(band.length/2)],d=(e.start+e.end)/2;
    const [a,b]=e.spec?e.range(d):e.lim(d),[x,z]=e.surface(e.at((a+b)/2,d));
    const loc=new T.Vector3(x,e.y0+e.rows*e.rise*.5+.55,z).project(cam);
    if(Math.abs(loc.x)>1||Math.abs(loc.y)>1||Math.abs(loc.z)>1)continue;
    const tag=stale.get(key)||document.createElement('button');
    stale.delete(key);
    if(!tag.isConnected){
        tag.className='slot-label surface-tag';
        tag.dataset.surface=key;
        $('hbBox').append(tag);
    }
    const label=surfaceCaption(key);
    if(tag.textContent!==label)tag.textContent=tag.title=label;
    tag.setAttribute('aria-pressed',key===selected);
    Object.assign(tag.style,{left:(loc.x+1)*w/2+'px',top:(1-loc.y)*h/2+'px'});
 }
 for(const tag of stale.values())tag.remove();
}
$('surfaceType').onchange=surfacePanel;
$('surfaceStructure').onchange=()=>{
 if($('surfaceStructure').value==='SUSPENDED'&&$('surfaceBase').valueAsNumber<50)$('surfaceBase').value=340;
 surfacePanel();
};
$('surfaceRows').oninput=surfacePanel;


function layer(k){const e=entries.find(j=>j.zone===k);if(e)selectEntry(e.key);else tip('المساحة ضيقة لهذا السطح. جرّب زيادة أبعاد القاعة.')}
function edit(fn){const e=cur();if(!e||S.locks[e.key])return;fn(info(e.key),e);refresh()}
$('zone').onchange=e=>layer(e.target.value);
$('slot').onchange=e=>selectEntry(e.target.value);
$('sectionName').onchange=e=>{if(!cur())return;info(focusKey).name=e.target.value.trim();refresh()};
$('qty').onchange=()=>edit((o,e)=>{const n=Number($('qty').value);if(n<1||n>e.limit||!Number.isInteger(n))tip('أدخل عددًا صحيحًا من 1 إلى '+e.limit);else o.qty=n});
$('sectionColor').onchange=ev=>edit(o=>o.color=ev.target.value);
$('chairShape').onchange=ev=>edit(o=>o.chairShape=ev.target.value);
for(const id of ['widthCm','pitchCm'])$(id).onchange=ev=>edit((o,e)=>{
    const input=ev.target, value=input.valueAsNumber;
    if(!Number.isInteger(value)||!input.validity.valid){
        tip('أدخل عددًا صحيحًا من '+input.min+' إلى '+input.max+' سم.');return;
    }
    if(e.linked&&id==='pitchCm'&&e.linked.same){
        if(!confirm('تغيير التباعد يعيد توزيع هذا القسم. متابعة؟')){input.value=o.pitchCm||55;return}
        o.redistribute=true;clearSeats(e.key);
    }
    if(id==='widthCm')o.resize=true;
    o[id]=value;
    if(id==='widthCm'&&(o.pitchCm??55)<value+5){
        o.pitchCm=value+5;
        tip('تمت زيادة التباعد لترك 5 سم بين الكراسي.');
    }
});
for(const id of ['diameterCm','tableGapCm','rowGapCm'])$(id).onchange=ev=>edit((o,e)=>{
    const input=ev.target;
    if(!Number.isInteger(input.valueAsNumber)||!input.validity.valid){
        tip('أدخل عددًا صحيحًا من '+input.min+' إلى '+input.max+' سم.');return;
    }
    if(e.arrangeTables)o[id]=input.valueAsNumber;
});
$('guests').onchange=()=>edit((o,e)=>{if(e.arrangeTables)o.guests=+$('guests').value});
$('policy').onchange=()=>edit(o=>{o.changePolicy=true;o.policy=$('policy').value});
$('protect').onchange=()=>{if($('protect').checked)S.locks[focusKey]=cur().signature;else delete S.locks[focusKey];refresh()};
function safeDesign(snap){
    if(Object.keys(S.locks).length)return tip('ألغِ محاكاة الحجوزات قبل استبدال القاعة.');
    S.tab='room';focusKey='';inside=null;mode='orbit';view=null;zoom=1;panX=panZ=0;
    restore(snap);
    if(hall.stands?.length)S.replacingLayout=true;
    commit();$('inspector').parentElement.scrollTop=0;
}
function clearSeats(k){
    delete S.precision.numbers[k];
    for(const id in S.precision.chairs)if(id.startsWith(k+':'))delete S.precision.chairs[id];
}
function action(b){
 const d=b.dataset;
 if(d.mode)return switchView(d.mode);
 if(d.tab||['undo','redo','blank','demo'].includes(b.id))closeSurface();
 if(d.surface)return chooseSurface(d.surface);
 if(b.id==='surfaceContents'&&cur())return layer(cur().zone);
 if(b.id==='newSurface'||b.id==='editSurface'){
    try{openSurface(b.id==='editSurface'?cur()?.zone:null)}catch(error){tip(error.message)}
    return;
 }
 if(b.id==='applySurface'){
    try{applySurface()}catch(error){$('surfaceError').textContent=error.message;$('surfaceError').hidden=false}
    return;
 }
 if(b.id==='cancelSurface')return closeSurface();
 if(b.id==='deleteSurface'&&cur())return deleteSurface(cur().zone);
 if(d.open)return layer(d.open);
 if(d.cam==='fit')return switchView(mode);
 if(d.choice)return edit((o,e)=>{if(e.kind!==d.choice){clearSeats(e.key);S.kindOf[e.key]=d.choice;delete o.qty}});
 if(d.tab){$('inspector').parentElement.scrollTop=0;if(inside){mode='orbit';inside=null}}
 switch(b.id){
 case 'compactTables':edit((o,e)=>{
    if(!e.arrangeTables)return;
    Object.assign(o,compactTables);delete o.qty;
 });break;
 case 'toggleGuides':
   guidesOn=!guidesOn;b.setAttribute('aria-pressed',String(guidesOn));refresh();break;
 case 'fineSurface':case 'fineSection':{
   if(!entries.length)return;
   const stagePoints=S.keepStage?layout.stage:stageBoundary(stage,stageWalk);
   fineTune({entries,focusKey,state:S,line:line.map(p=>[p.x,p.z]),stagePoints,names,clear,guidesOn,mode:b.id==='fineSurface'?'surface':'section',
       onApply:(edits,k)=>{S.precision=edits;focusKey=k;refresh()}});
   break;
 }
 case 'undo':return historyStep(past,future);
 case 'redo':return historyStep(future,past);
 case 'blank':{if(previous&&!confirm('بدء مخطط فارغ؟ يمكنك التراجع قبل الحفظ.'))return;const blank=demo();Object.assign(blank.state,{floor:false,rear:false,manual:true,items:[],kindOf:{},shape:'rect',stage:{form:'none',w:13,u:0,v:-1}});blank.ring=make('rect',30,38);safeDesign(JSON.stringify(blank));break}
 case 'demo':if(confirm('استبدال المسودة بالمثال؟ يمكنك التراجع قبل الحفظ.'))safeDesign(initial);break;
 case 'resetQty':edit((o,e)=>{
    if(e.linked&&e.linked.same){
        const change=e.kind==='table'?'سيُستبدل توزيع القسم بطاولات دائرية موحّدة وقد تتغيّر أرقام الطاولات والكراسي ومعرّفاتها. متابعة؟':'سيُستبدل توزيع هذا القسم فقط وقد تتغيّر أرقام الكراسي ومعرّفاتها. متابعة؟';
        if(!confirm(change))return;
        if(e.kind==='table'){
            if(!(o.guests>=4&&o.guests<=10))o.guests=tableDefaults.guests;
            if(!(o.diameterCm>=90&&o.diameterCm<=240))o.diameterCm=tableDefaults.diameterCm;
        }
        o.redistribute=true;clearSeats(e.key);
    }
    delete o.qty;
 });break;
 case 'removeSlot':edit((o,e)=>{clearSeats(e.key);delete S.precision.shapes[e.key];S.kindOf[e.key]='void';delete S.info[e.key];delete S.finishes?.sections[e.key]});break;
 case 'save':saveDesign();break;
 case 'export':{
    try{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([JSON.stringify(payload(),null,2)],{type:'application/json'}));
        link.download='hall-'+hall.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    }catch(err){tip(err.message)}
    break;
 }
 }
}
root.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b||b.disabled||b.closest('.hall-finishes'))return;action(b);
 if(!b.matches('[data-tab],[data-shape],[data-stage],[data-put],[data-add],[data-do],[data-rows],[data-look],[data-dot],[data-cam="in"],[data-cam="out"]'))ev.stopImmediatePropagation();
},true);
document.addEventListener('keydown',ev=>{if(ev.target.closest('#fineHall')||ev.target.matches('input,select')||!ev.ctrlKey&&!ev.metaKey)return;
 if(ev.code==='KeyZ'||ev.code==='KeyY'){ev.preventDefault();if(ev.shiftKey||ev.code==='KeyY')historyStep(future,past);else historyStep(past,future)}
 if(ev.code==='KeyS'){ev.preventDefault();$('save').click()}});
let movingSlider=false;
for(const slider of all('input[type=range]')){slider.addEventListener('pointerdown',()=>movingSlider=true);slider.addEventListener('lostpointercapture',()=>{movingSlider=false;commit()})}
function openSaved(){
    layout=readLayout(hall,inferBuilderArc);
    restore(JSON.stringify({state:layout.state,ring:layout.ring}));
}
if (hall.hallDesign||hall.stands?.length) {
    try{openSaved()}catch(error){
        $('save').disabled=true;
        $('hbBox').textContent=error.message;
        throw error;
    }
} else {
    $('blank').click();
}
saved=previous=baseState();
past=[];future=[];
refresh();
