// Decorative artwork. No venue state or credentials are passed to this scene.
const host = document.getElementById('stage-art');
if (host) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  const gl = canvas.getContext('webgl2', {alpha: true, antialias: true});
  if (gl) {
    import('../vendor/three/three.module.min.js')
      .then(three => concert(three, canvas, gl))
      .catch(still);
  } else {
    // The drawing helpers below initialize before this runs.
    queueMicrotask(still);
  }
}

const tau = Math.PI * 2;
let seed = 218;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

function paint(w, h, draw) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  draw(surface.getContext('2d'), w, h);
  return surface;
}

function halo(ctx, x, y, r, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = light;
  ctx.fillRect(x-r, y-r, 2*r, 2*r);
}

function dust(ctx, w, h, n) {
  for (let i=0; i<n; i++) {
    ctx.globalAlpha = .25 + .75 * random();
    ctx.fillStyle = i%3 ? '#fff6dd' : '#fba4dc';
    const size = .5 + 1.5 * random();
    ctx.fillRect(random()*w, random()*h, size, size);
  }
  ctx.globalAlpha = 1;
}

function eclipse(ctx, w, h) {
  ctx.translate(w/2, h/2);
  const r = w/2;
  const sun = ctx.createRadialGradient(0,0,25,0,0,r);
  ['#301054','#65156a','#ee305f','#ff995e','#fff6ce'].forEach(
    (c,i) => sun.addColorStop([0,.47,.76,.93,1][i], c));
  ctx.fillStyle = sun;
  ctx.fillRect(-r,-r,w,h);
  ctx.globalCompositeOperation = 'lighter';
  for (let i=0; i<550; i++) {
    ctx.rotate(tau/550);
    const radius = r*(.24 + .71*random());
    ctx.beginPath();
    ctx.moveTo(0, r);
    ctx.quadraticCurveTo(60*random(), r*.77, 40, radius);
    ctx.strokeStyle = i%5 ? '#ff75361a' : '#ffb45033';
    ctx.lineWidth = 1+random()*4;
    ctx.stroke();
  }
  halo(ctx, 0, 220, 340, '#ff8e44');
  ctx.translate(-r,-r);
  dust(ctx, w, h, 700);
}

// A single panorama across all the LED panels, including their seams.
function wings(ctx, w, h) {
  ctx.fillStyle = '#1b103e';
  ctx.fillRect(0, 0, w, h);
  halo(ctx, w*.28, h*.9, 550, '#ee2766');
  halo(ctx, w*.78, h*.9, 630, '#c33794');
  halo(ctx, w*.95, h*.07, 420, '#632bde');
  dust(ctx, w, h, 600);
  ctx.globalCompositeOperation = 'lighter';
  for (let i=0; i<55; i++) {
    ctx.strokeStyle = i%9 ? '#ff596643' : '#ffd597ba';
    ctx.beginPath();
    for (let x=0; x<=w; x+=6) {
      const k = Math.abs(x/w-.5);
      const y = h*(.26 + .47*Math.sin(8*k+i*.012) + i*.006 + .12*Math.cos(24*k+i*.05));
      ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#16051e40';
  for (let y=0; y<h; y+=5) ctx.fillRect(0,y,w,1);
  for (let x=0; x<w; x+=5) ctx.fillRect(x,0,1,h);
}

function concert(T, canvas, gl) {
  const renderer = new T.WebGLRenderer({canvas, context:gl, alpha:true, antialias:true});
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(28,1,.5,65);
  const texture = surface => {
    const map = new T.CanvasTexture(surface);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  };
  function mesh(geometry, material, x=0,y=0,z=0) {
    const object = new T.Mesh(geometry,material);
    object.position.set(x,y,z);
    scene.add(object);
    return object;
  }

  const additive = {transparent:true, depthWrite:false, blending:T.AdditiveBlending};
  const lampMap = texture(paint(128,128,ctx => {
    halo(ctx,64,64,64,'#ffffff80');
    halo(ctx,64,64,24,'#ffffff');
    halo(ctx,64,64,10,'#ffffff');
  }));
  function glow(x,y,z,size,color) {
    const sprite = new T.Sprite(new T.SpriteMaterial({...additive, map:lampMap, color}));
    sprite.position.set(x,y,z);
    sprite.scale.setScalar(size);
    scene.add(sprite);
  }
  const backlight = texture(paint(1200,640,(ctx,w,h)=>{
    halo(ctx,350,290,315,'#aa2456be');
    halo(ctx,850,320,320,'#6d37f4ba');
    halo(ctx,590,330,280,'#ff70368e');
    dust(ctx,w,h,390);
  }));
  mesh(new T.PlaneGeometry(31,16),new T.MeshBasicMaterial({...additive,map:backlight}),0,3,-8);

  // Batch the stage decks, truss members, rim lights and performers into one draw.
  const positions = [], colors = [];
  function solid(geometry, color, x,y,z, rotation) {
    if (rotation) geometry.applyQuaternion(rotation);
    geometry.translate(x,y,z);
    const p = geometry.attributes.position;
    const c = new T.Color(color);
    for(let j=0; j<(geometry.index?.count ?? p.count); j++){
      const i = geometry.index ? geometry.index.getX(j) : j;
      positions.push(p.getX(i),p.getY(i),p.getZ(i));
      colors.push(c.r,c.g,c.b);
    }
    geometry.dispose();
  }
  const vec = (x,y,z) => new T.Vector3(x,y,z);
  function bar(a,b,r,color,n=5) {
    const d=b.clone().sub(a);
    const mid=a.clone().lerp(b,.5);
    const q=new T.Quaternion().setFromUnitVectors(vec(0,1,0),d.clone().normalize());
    solid(new T.CylinderGeometry(r,r,d.length(),n),color,mid.x,mid.y,mid.z,q);
  }
  const wingMaterial = new T.MeshBasicMaterial({
    map:texture(paint(1536,512,wings)),side:T.DoubleSide
  });
  const wing = (x,y) => vec(x, y, -2.8 + .048*x*x);
  for (const side of [-1,1]) {
    for(let i=0;i<8;i++){
      const a = side * (2.25+i*.79);
      const b = a + side*.72;
      const top = 5.79 - .22*i;
      const vertices = [wing(a,.8), wing(b,.8), wing(b,top), wing(a,top)];
      const uv = x => .5+x/17;
      const panel = new T.BufferGeometry().setFromPoints(vertices);
      panel.setIndex([0,1,2,0,2,3]);
      panel.setAttribute('uv',new T.Float32BufferAttribute([uv(a),0,uv(b),0,uv(b),1,uv(a),1],2));
      mesh(panel,wingMaterial);
      bar(vertices[2],vertices[3],.018,'#ffc7bd');
      bar(vertices[1],vertices[2],.019, i%2?'#ff5589':'#9869fe');
    }
  }
  mesh(new T.CircleGeometry(2.67,100), new T.MeshBasicMaterial({
    map:texture(paint(640,640,eclipse))
  }),0,3.62,-1.83);
  for(const [radius,width,color] of [[2.67,.055,'#fff4b5'],[2.78,.021,'#ff956e'],
    [2.93,.048,'#e72d67'],[3.02,.016,'#ffb8a0'],[3.3,.012,'#be71fc']]){
    solid(new T.TorusGeometry(radius,width,6,120),color,0,3.62,-1.8);
  }
  // Three elliptical tiers with independent strips of light on the risers.
  for(let i=0;i<3;i++){
    const radius=8.64-i*1.17, y=.18+i*.31;
    solid(new T.CylinderGeometry(radius,radius,.30,96).scale(1,1,.56),
      '#100e24',0,y,-.72);
    solid(new T.CylinderGeometry(radius,radius,.02,96).scale(1,1,.56),
      ['#3c2443','#5a2340','#823453'][i],0,y+.155,-.72);
    solid(new T.CylinderGeometry(radius+.012,radius+.012,.046,96).scale(1,1,.56),
      ['#a872ff','#ff577d','#ffdaac'][i],0,y+.115,-.72);
  }
  const reflection = texture(paint(768,320,(ctx,w,h)=>{
    halo(ctx,w*.5,h*.5,160,'#ff7a5799');
    for(const x of [76,195,230,534,595,702]) {
      ctx.save();
      ctx.translate(x,190);
      ctx.scale(.14,1);
      halo(ctx,0,0,128,'#ff9697c0');
      ctx.restore();
    }
    for(let i=0;i<400;i++){
      ctx.fillStyle='#ffb3aa57';
      ctx.fillRect(w*random(),h*random(),random()*14,.9);
    }
  }));
  mesh(new T.CircleGeometry(1,72),new T.MeshBasicMaterial({...additive,map:reflection}),
    0,.98,-.72).rotateX(-Math.PI/2).scale.set(6.28,3.52,1);
  // Performer, headphones, decks and backlit console.
  const ink = '#140d24';
  solid(new T.BoxGeometry(3.48,.86,1.12),ink,0,1.4,.39);
  solid(new T.BoxGeometry(3.55,.055,1.16),'#ffaf73',0,1.86,.39);
  for(let i=-19;i<=19;i++){
    solid(new T.BoxGeometry(.04,.08+random()*.46,.02),
      i%3?'#ee4073':'#aa5beb',i*.08,1.39,.96);
  }
  solid(new T.CylinderGeometry(.28,.31,.85,12),ink,0,2.07,.15);
  solid(new T.SphereGeometry(.191,14,12).scale(1,1.23,1),ink,.01,2.7,.14);
  bar(vec(-.21,2.64,.14),vec(.22,2.64,.14),.087,ink,9);
  bar(vec(0,2.31,.14),vec(0,2.7,.14),.123,ink);
  bar(vec(.19,2.4,.15),vec(.46,2.0,.32),.101,ink);
  bar(vec(.46,2.0,.32),vec(.34,1.84,.7),.074,ink);
  bar(vec(-.17,2.4,.15),vec(-.56,2.73,.21),.087,ink);
  bar(vec(-.56,2.73,.21),vec(-.65,3.2,.13),.067,ink);
  solid(new T.SphereGeometry(.079,8,6),ink,-.66,3.21,.13);
  bar(vec(-.65,3.2,.13),vec(-.68,3.38,.12),.028,ink);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      // Flying line arrays at either side of the proscenium.
      solid(new T.BoxGeometry(.42,.225,.38),ink,side*4.98,5.8-i*.25,-.75);
      solid(new T.BoxGeometry(.25,.025,.41),'#7f4966',side*4.98,5.74-i*.25,-.73);
    }
    glow(side*2.57,1.63,-.45,2,'#ff6049');
    glow(side*6.92,1.18,.81,3.3,'#e251df');
  }

  const truss = (i,j) => {
    const a=(i-20)*.061;
    return vec(9.65*Math.sin(a),7.48+j*.26-1.23*(1-Math.cos(a)),3-7.1*Math.cos(a));
  };
  const beamTexture=texture(paint(128,384,(ctx,w,h)=>{
    for(let y=0;y<h;y++){
      const c=ctx.createLinearGradient(0,0,w,0);
      for(const v of [0,.23,.5,.77,1]){
        const alpha = Math.sin(v*Math.PI)**.62 * (1-y/h)**1.6;
        c.addColorStop(v,'rgba(255,255,255,'+alpha+')');
      }
      ctx.fillStyle=c;
      ctx.fillRect(0,y,w,1);
    }
  }));
  const movers=[];
  for(let i=0;i<40;i++){
    bar(truss(i,0),truss(i+1,0),.038,'#b7839a');
    bar(truss(i,1),truss(i+1,1),.035,'#6a5c8f');
    bar(truss(i,i%2),truss(i+1,(i+1)%2),.022,'#84667e');
    if(i%3!==2)continue;
    const p=truss(i,0);
    const origin=p.clone().add(vec(0,-.42,.04));
    bar(p,origin,.13,ink,8);
    bar(origin,origin.clone().add(vec(0,-.06,0)),.122,'#ffffef',8);
    const color=['#ffc878','#ff6698','#a997ff','#ee9cb4'][i%4];
    glow(origin.x,origin.y-.04,origin.z+.12,1.75,color);
    const shape=new T.PlaneGeometry(1,1).translate(0,-.5,0);
    const positions=shape.attributes.position;
    for(let v=0;v<4;v++)positions.setX(v,positions.getX(v)*(v<2?.18:2.6));
    const material=new T.MeshBasicMaterial({...additive, map:beamTexture, color,
      side:T.DoubleSide,opacity:.52});
    material.forceSinglePass=true;
    const beam=mesh(shape,material,origin.x,origin.y-.025,origin.z+.053);
    beam.rotation.order='ZXY';
    beam.rotation.x=-.55;
    movers.push({beam,sweep:Math.sin(i*1.54)*.55-.055*origin.x,phase:i});
  }

  const crowd=[],shades=[];
  for(let i=0;i<2100;i++){
    const x=(random()-.5)*22;
    const z=1+random()*7;
    if((x/8.8)**2+((z+.72)/4.9)**2<1)continue;
    const h=.4+random()*.75;
    if(i%4===0) {
      const color=random()>.75?'#493058':'#1b1534';
      solid(new T.SphereGeometry(.078,6,4),color,x,h,z);
      bar(vec(x,h-.08,z),vec(x,-.2,z),.106,color);
    }
    crowd.push(x,h+random()*.68,z);
    const color=new T.Color(['#ffc788','#e890fa','#fff7f6','#ff636b'][i%4]);
    shades.push(color.r,color.g,color.b);
  }
  const surface = new T.BufferGeometry();
  surface.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  surface.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh(surface,new T.MeshBasicMaterial({vertexColors:true}));

  const lights = new T.BufferGeometry();
  lights.setAttribute('position',new T.Float32BufferAttribute(crowd,3));
  lights.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  const sparkle = new T.PointsMaterial({...additive,vertexColors:true,map:lampMap,size:.43});
  scene.add(new T.Points(lights,sparkle));

  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const toggle=document.getElementById('stage-motion');
  const parent=host.parentElement;
  let paused=reduced.matches, visible=false;
  let frame=0, last=0, elapsed=0, x=0, y=0, targetX=0, targetY=0;
  function draw(){
    camera.position.set(1.36+x*1.13,5.68+y*.46,20.3);
    camera.lookAt(0,3.18,0);
    for(const {beam,phase,sweep} of movers){
      const angle=sweep+Math.sin(elapsed*.42+phase)*.19;
      beam.rotation.z=angle;
      beam.scale.y=7.3/Math.cos(angle);
    }
    sparkle.opacity=.82+.14*Math.sin(elapsed*2);
    renderer.render(scene,camera);
  }
  function animate(now){
    frame=0;
    if(!visible || paused || document.hidden)return;
    if(now-last>=40){
      elapsed+=Math.min(65,now-last)/1000;
      last=now;
      x+=(targetX-x)*.09;
      y+=(targetY-y)*.09;
      draw();
    }
    frame=requestAnimationFrame(animate);
  }
  function updateMotion(){
    if(toggle){
      toggle.hidden=false;
      toggle.setAttribute('aria-pressed',String(paused));
      toggle.setAttribute('aria-label',paused?'Play motion':'Pause motion');
    }
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(!paused && visible && !document.hidden)frame=requestAnimationFrame(animate);
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;
    camera.fov=Math.max(28, 360/Math.PI*Math.atan(.405/camera.aspect));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
    renderer.setSize(w,h,false);
    draw();
  }
  parent.addEventListener('pointermove',e=>{
    if(paused||!visible||e.pointerType==='touch')return;
    const b=parent.getBoundingClientRect();
    targetX=(e.clientX-b.left)/b.width*2-1;
    targetY=(e.clientY-b.top)/b.height*2-1;
  });
  parent.addEventListener('pointerleave',()=>{targetX=targetY=0;});
  toggle?.addEventListener('click',()=>{paused=!paused;updateMotion();});
  reduced.addEventListener('change',()=>{paused=reduced.matches;updateMotion();});
  document.addEventListener('visibilitychange',updateMotion);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateMotion();}).observe(host);
  new ResizeObserver(resize).observe(host);
  resize();
  host.replaceChildren(canvas);
  updateMotion();
}

// Static poster for devices without WebGL2, using the very same screen artwork.
function still() {
  const poster=paint(1440,800,(ctx,w,h)=>{
    halo(ctx,720,422,425,'#ff654e91');
    halo(ctx,390,386,354,'#c8388299');
    halo(ctx,1020,390,364,'#7c44f7af');
    dust(ctx,w,h,800);
    const art=paint(1536,512,wings);
    for (const side of [-1,1]) {
      for(let i=0;i<8;i++){
        const x=720+side*(180+i*62)-28;
        const top=239+i*14;
        ctx.drawImage(art,x,0,56,512,x,top,56,560-top);
        ctx.fillStyle='#ff8d9e';
        ctx.fillRect(x,top,56,3);
        ctx.fillRect(x,top,2,560-top);
      }
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(720,359,199,0,tau);
    ctx.clip();
    ctx.drawImage(paint(640,640,eclipse),521,160,398,398);
    ctx.restore();
    for(const [r,color] of [[200,'#ffdf98'],[209,'#fb9173'],[224,'#ff4677'],[229,'#ffbca5']]){
      ctx.beginPath();
      ctx.arc(720,359,r,0,tau);
      ctx.lineWidth=r===200?7:3;
      ctx.strokeStyle=color;
      ctx.stroke();
    }
    const beam=ctx.createLinearGradient(0,100,0,564);
    beam.addColorStop(0,'#ffffffff');
    beam.addColorStop(1,'#ffffff00');
    ctx.globalCompositeOperation='lighter';
    for(let i=0;i<=14;i++){
      const x=90*i+86, y=68+(i-7)**2*1.9;
      const end=x+Math.sin(i*1.78)*229+(720-x)*.25;
      halo(ctx,x,y,66,i%2?'#ff8b61':'#af86f8');
      ctx.beginPath();
      ctx.moveTo(x-7,y);
      ctx.lineTo(x+7,y);
      ctx.lineTo(end+108,560);
      ctx.lineTo(end-108,560);
      ctx.globalAlpha=.23;
      ctx.fillStyle=beam;
      ctx.fill();
      ctx.globalAlpha=1;
    }
    ctx.globalCompositeOperation='source-over';
    for(let j=0;j<3;j++){
      ctx.beginPath();
      ctx.ellipse(720,588-j*32,638-j*64,64,0,0,tau);
      ctx.fillStyle=['#16102d','#341439','#702647'][j];
      ctx.fill();
      ctx.lineWidth=4;
      ctx.strokeStyle=['#9857ff','#ff6687','#ffb977'][j];
      ctx.stroke();
    }
    ctx.fillStyle=ctx.strokeStyle='#130c25';
    ctx.fillRect(593,483,254,64);
    ctx.fillRect(698,435,46,61);
    ctx.beginPath();
    ctx.arc(721,421,15,0,tau);
    ctx.fill();
    ctx.beginPath();
    ctx.lineWidth=12;
    ctx.moveTo(664,368);
    ctx.lineTo(672,414);
    ctx.lineTo(725,457);
    ctx.lineTo(759,485);
    ctx.stroke();
    for(let i=0;i<30;i++){
      ctx.fillStyle=i%3?'#ff4b70':'#a453fd';
      const size=random()*31;
      ctx.fillRect(619+7*i,515-size/2,4,size);
    }
    for(let j=0;j<1200;j++){
      const x=random()*w, y=660+random()*150-95*((x-720)/720)**2;
      halo(ctx,x,y,3+random()*4,j%2?'#fcad74':'#ee98ee');
    }
  });
  poster.style.cssText='width:100%;height:100%;display:block;object-fit:contain;pointer-events:none';
  host.replaceChildren(poster);
  const toggle=document.getElementById('stage-motion');
  if(toggle)toggle.hidden=true;
}
