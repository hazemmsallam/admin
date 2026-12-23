import * as T from 'three';

// Shared by the V2 editor and the live viewer. All dimensions use layout units.
// Seat parts stay in the caller's seat batches for picking and availability.
export function theatreChair(part,box,soft,fabric,frame){
    for(const side of [-1,1]){
        part(box,frame,side*.41,.28,.06,.062,.55,.37);
        part(soft,frame,side*.46,.63,.025,.1,.12,.78);
    }
    part(soft,fabric,0,.48,-.055,.86,.24,.81);
    part(soft,fabric,0,.86,.345,.935,.99,.195);
    part(soft,fabric,0,.98,.236,.83,.65,.13);
}

// Locate the proscenium on an uninterrupted line through the back of the
// saved stage. Concave stages can have several separate spans on a line.
export function stageSpan(points){
    const ys=points.map(p=>p.y);
    const back=Math.min(...ys),depth=Math.max(...ys)-back;
    let best;
    for(const fraction of [.22,.3,.38]){
        const z=back+depth*fraction,xs=[];
        points.forEach((p,i)=>{
            const q=points[(i+1)%points.length];
            if((p.y>z)!==(q.y>z))xs.push(p.x+(q.x-p.x)*(z-p.y)/(q.y-p.y));
        });
        xs.sort((a,b)=>a-b);
        for(let i=1;i<xs.length;i+=2){
            const width=xs[i]-xs[i-1];
            if(!best||width>best.width)best={x:(xs[i]+xs[i-1])/2,z,width,depth};
        }
    }
    return best;
}

function veneer(keep){
    const board=document.createElement('canvas');
    board.width=512;board.height=512;
    const c=board.getContext('2d');
    let seed=41;
    function noise(){seed=seed*16807%2147483647;return seed/2147483647;}
    for(let x=0;x<512;x+=32){
        c.fillStyle='hsl('+(25+noise()*5)+',54%,'+(51+noise()*8)+'%)';
        c.fillRect(x,0,32,512);
        for(let i=0;i<52;i++){
            const u=x+32*noise(),d=8*noise();
            c.strokeStyle=noise()<.5?'#64230d25':'#fff9cf23';
            c.beginPath();c.moveTo(u,0);c.bezierCurveTo(u+d,122,u-d,310,u,512);c.stroke();
        }
        c.fillStyle='#612e162a';c.fillRect(x,0,1,512);
    }
    c.fillStyle='#4d241345';c.fillRect(0,0,512,2);
    c.fillStyle='#fff3d636';c.fillRect(0,2,512,2);
    const map=keep(new T.CanvasTexture(board));
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.colorSpace=T.SRGBColorSpace;
    return map;
}

// A raised rectangular gallery behind three seating banks, flanked by two
// split wings. Work in distances from the respective side wall. Never infer
// the venue from an event ID, a section name or a particular seat count.
function auditoriumRoutes(groups,W,H,ceiling){
    const bands=groups.filter(g=>g.balcony);
    // Identify physical banks by their edges, independently of what is sold.
    const terraces=bands.filter(g=>g.balcony.edges[0].length===2);
    if(terraces.length!==1)return null;
    const terrace=terraces[0].balcony;
    const {edges,heights,pitch}=terrace,[a,b]=edges[0],end=edges.at(-1)[0].y;
    const near=(u,v)=>Math.abs(u-v)<1;
    if(pitch<8||heights.length<2||b.x-a.x<8*pitch||heights[0]<8||
        !edges.every(([l,r],i)=>near(l.x,a.x)&&near(r.x,b.x)&&near(l.y,r.y)&&near(l.y,a.y+i*pitch))||
        end+2*pitch>H||heights[0]+100>=ceiling)return null;
    const middle=(a.x+b.x)/2;
    const span=path=>[Math.min(...path.map(p=>p.x)),Math.max(...path.map(p=>p.x))];
    const alongWall=g=>g.balcony.edges.every(e=>e[0].y-e.at(-1).y>Math.abs(e[0].x-e.at(-1).x));
    const banks=bands.filter(g=>g!==terraces[0]&&!alongWall(g));
    const last=g=>g.balcony.edges.at(-1);
    const centre=banks.filter(g=>{
        const [l,r]=span(last(g));
        return l<middle&&middle<r;
    }).sort((g,h)=>last(h)[0].y-last(g)[0].y)[0];
    if(!centre||!last(centre).every(p=>p.y<a.y&&p.y>a.y-4*pitch)||
        centre.balcony.heights.at(-1)>heights[0])return null;
    const boxSpan=span(last(centre));
    const approach=centre.balcony.heights.length===1&&banks.find(g=>g!==centre&&
        span(last(g)).every((x,i)=>near(x,boxSpan[i]))&&g.balcony.heights.at(-1)<centre.balcony.heights[0]&&
        last(g).every(p=>p.y<centre.balcony.edges[0][0].y&&p.y>centre.balcony.edges[0][0].y-3*pitch));
    const used=new Set([terraces[0],centre]);
    const sides=[];
    for(const left of [true,false]){
        const X=x=>left?x:W-x;
        const edge=X(left?a.x:b.x);
        const outer=edge-Math.min(48,2.55*pitch);
        const inward=path=>path.map(p=>({x:X(p.x),z:p.y})).sort((p,q)=>p.x-q.x);
        const bank=banks.find(g=>g!==centre&&near(inward(last(g))[0].x,edge)&&
            last(g).every(p=>p.y<a.y&&p.y>a.y-6*pitch));
        if(!bank||outer<90||bank.balcony.heights.at(-1)>heights[0])return null;
        const wings=bands.filter(g=>alongWall(g)&&
            last(g)[0].y>g.balcony.edges[0][0].y+pitch&&
            g.balcony.edges.every(e=>X(e[0].x)<edge&&e[0].y>e.at(-1).y))
            .sort((g,h)=>last(g)[0].y-last(h)[0].y);
        if(wings.length!==2)return null;
        const [lower,upper]=wings;
        const rear=inward(last(bank)),tip=last(lower)[0],toe=upper.balcony.edges[0][0];
        const landing=Math.max(a.y-51,last(upper)[0].y+3);
        const branch=X(toe.x)+10;
        if(landing>a.y-30||landing<=rear[0].z||toe.y<=tip.y||toe.y>=landing||
            outer-branch<22||X(tip.x)>outer||X(last(upper)[0].x)<38||
            ![lower,upper].every(wing=>wing.balcony.edges.every((e,i,all)=>!i||e[0].y>all[i-1][0].y))||
            rear.at(-1).x>=inward(last(centre))[0].x)return null;
        used.add(bank);used.add(lower);used.add(upper);
        sides.push({left,X,edge,outer,rear,landing,bank:bank.balcony,
            lower:lower.balcony,upper:upper.balcony,centre:inward(last(centre))[0]});
    }
    // Keep a hand-edited aisle free of scenery if another group occupies it.
    if(groups.some(g=>!used.has(g)&&g.points?.some(p=>p.y>=Math.min(...sides.map(s=>s.landing)))))return null;
    return {terrace,sides,centreHeight:centre.balcony.heights.at(-1),
        boxBank:approach?centre.balcony:null,approach:approach?.balcony};
}

// Circulation is scenery. Only the saved seats and the original GA polygon
// participate in booking. The walk camera reads the same tread elevations.
export function buildAuditoriumAccess({scene,keep,box,groups,W,H,ceiling,appearance={},blockers}){
    const routes=auditoriumRoutes(groups,W,H,ceiling);
    if(!routes)return null;
    const {terrace,sides,centreHeight,boxBank,approach}=routes;
    const z0=terrace.edges[0][0].y,z1=terrace.edges.at(-1)[0].y;
    const base=terrace.heights[0],top=terrace.heights.at(-1);
    const timber=0xa1673d,walnut=0x885538,honey=0xd19a61,cream=appearance.finish?.trim??0xe1c7a3;
    const brass=appearance.metal??0xcf964e,rail=0x49322e,runner=0x852545,light=appearance.lighting?.lamp??0xffdd8e;
    const parts=[],floor=[],pose=new T.Object3D(),up=new T.Vector3(0,1,0);
    function piece(x,y,z,w,h,d,color){
        pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.quaternion.identity();
        pose.updateMatrix();parts.push([pose.matrix.clone(),color]);
    }
    function guard(x,z,y,u,v,h,height=19.5){
        const a=new T.Vector3(x,y,z),b=new T.Vector3(u,h,v),axis=b.clone().sub(a);
        const length=axis.length(),count=Math.ceil(length/18);
        if(length<.01)return;
        for(let i=0;i<=count;i++){
            const p=a.clone().lerp(b,i/count);
            piece(p.x,p.y+height/2-.65,p.z,1.5,height+2,1.5,rail);
            piece(p.x,p.y+1.25,p.z,2.35,2.5,2.35,brass);
            piece(p.x,p.y+height-1.25,p.z,2.1,2.4,2.1,brass);
        }
        pose.quaternion.setFromUnitVectors(up,axis.normalize());
        for(const [dy,size,color] of [[height,2.5,brass],[4,1.15,rail],[height*.56,1.1,rail]]){
            pose.position.lerpVectors(a,b,.5);pose.position.y+=dy;
            pose.scale.set(size,length,size);pose.updateMatrix();parts.push([pose.matrix.clone(),color]);
        }
    }
    function deck(x,u,z,v,y,color=timber){
        const width=Math.abs(u-x),mid=(x+u)/2;
        if(width<.1||v<=z||y<=0)return;
        floor.push({l:Math.min(x,u),r:Math.max(x,u),z,v,y});
        if(y>2.5)piece(mid,(y-2.5)/2,(z+v)/2,width,y-2.5,v-z,color);
        piece(mid,y-1.25,(z+v)/2,width,2.5,v-z,cream);
    }
    function carpet(x,u,z,v,y,vertical=false){
        const mid=(x+u)/2,w=Math.abs(u-x);
        piece(mid,y+.25,(z+v)/2,w,.53,v-z,runner);
        for(const sign of [-1,1]){
            if(vertical)piece(mid+sign*(w/2-2),y+.58,(z+v)/2,.8,.2,v-z,brass);
            else piece(mid,y+.58,(z+v)/2+sign*((v-z)/2-2),w,.2,.8,brass);
        }
    }
    function door({X,left},z,y){
        // The return wall and bronze-lined double doors mark each side entrance.
        const cx=X(19),face=left?1:-1;
        function p(a,b,s,w,h,d,c){piece(cx+face*a,y+b,z+s,w,h,d,c)}
        p(0,47,0,10,94,128,walnut);
        p(1,94,0,16,3,131,honey);
        p(2,96,0,19,2,132,brass);
        p(6,34,0,4,68,62,0x231a1e);
        for(const dir of [-1,1]){
            p(9,32,14.5*dir,4,64,28,0x5b3029);
            for(const i of [17,48])p(11.2,i,14.5*dir,1,24,22,0x743f33);
            p(12,36,3.5*dir,1.8,14,1.4,brass);
            p(8,35,34*dir,10,70,5,honey);
            p(13,35,32*dir,2,70,1.7,brass);
            p(7,42,50*dir,6,25,4,rail);
            p(10,43,50*dir,4,20,3,light);
            p(10,54,50*dir,5,1.8,5,brass);
            p(10,32,50*dir,5,1.8,5,brass);
        }
        p(9,69,0,12,4,78,honey);p(10,67,0,12,1.8,65,light);
        p(6,81,0,3,18,85,brass);p(8,81,0,3,16.5,83,rail);
        if(typeof document==='undefined')return;
        const sign=left?'LEFT WING':'RIGHT WING';
        const c=document.createElement('canvas');c.width=600;c.height=112;
        const ctx=c.getContext('2d');if(!ctx)return;
        ctx.fillStyle='#392729';ctx.fillRect(0,0,600,112);
        ctx.fillStyle='#ffe4ac';ctx.font='bold 55px Arial';ctx.textAlign='center';ctx.fillText(sign,300,76);
        const tex=keep(new T.CanvasTexture(c));tex.colorSpace=T.SRGBColorSpace;
        const panel=new T.Mesh(keep(new T.PlaneGeometry(81,15.2)),keep(new T.MeshBasicMaterial({map:tex})));
        panel.rotation.y=face*Math.PI/2;panel.position.set(cx+face*10,y+81,z);scene.add(panel);
    }
    for(const side of sides){
        const {X,edge,outer,rear,bank,upper,lower,landing,centre}=side;
        function fence(x,z,y,u,v,h){guard(X(x),z,y,X(u),v,h);}
        function tread(l,r,z,v,y){
            if(v<=z||r<=l||y<1)return;
            deck(X(l),X(r),z,v,y);
            piece(X((l+r)/2),y-.38,z+.62,r-l,1,1.45,0xf4dbad);
            piece(X((l+r)/2),y+.1,z+1.56,r-l,.27,.5,brass);
            for(const x of [l+4,r-4])piece(X(x),y+.19,z+1.24,5,.4,1.8,light);
        }
        function steps(l,r,z,v,from,to){
            const n=Math.max(1,Math.ceil(Math.abs(to-from)/5.5));
            const dz=(v-z)/n;
            for(let i=0;i<n;i++)tread(l,r,z+i*dz,z+(i+1)*dz,from+(to-from)*(i+1)/n);
        }

        // Half-steps alongside each standing level, ending at a shared rear landing.
        terrace.heights.forEach((height,i)=>{
            const z=terrace.edges[i][0].y,v=terrace.edges[i+1][0].y;
            const next=terrace.heights[i+1]??height;
            tread(outer,edge,z,(z+v)/2,height);
            tread(outer,edge,(z+v)/2,v,(height+next)/2);
            piece(X(outer-.4),base*.44,(z+v)/2,.9,base*.87,1.5,walnut);
        });
        fence(outer+2,z0,base,outer+2,z1,top);
        fence(edge-2,z0+6,base,edge-2,z1-10,top);

        const wingEnd=upper.edges.at(-1)[0];
        deck(X(10),X(edge),landing,z0,base);
        door(side,(landing+z0)/2,base);
        fence(30,landing+2,base,X(wingEnd.x)+3,landing+2,base);
        fence(28,z0-1,base,outer+1,z0-1,base);
        for(let x=32;x<outer-8;x+=27)piece(X(x),base*.495,z0+.4,1.1,base-4,1.2,walnut);

        // Keep the single straight access stair completely outside the curved
        // wings. Its constant width is limited by the closest saved row end.
        carpet(X(24),X(edge-3),landing+7,z0-6,base);
        const rim=[lower,upper].flatMap(({edges,heights})=>edges.map((path,i)=>({
            x:X(path[0].x),z:path[0].y,h:Math.min(base,heights[Math.max(0,i-1)])
        })));
        const inner=Math.max(edge-2*terrace.pitch,...rim.map(p=>p.x));
        const start=Math.min(...bank.edges[0].map(p=>p.y)),first=bank.heights[0];
        if(edge-inner>=8){
            const dz=Math.min(2*terrace.pitch,start*.1);
            steps(inner,edge,start-1.5*dz,start-.5*dz,0,first);
            deck(X(inner),X(edge),start-.5*dz,start,first);
            steps(inner,edge,start,landing,first,base);
            // The timber return follows the changing outer edge of each bank.
            // It terminates flush with the entrance; no flight crosses a wing.
            rim.push({x:rim.at(-1).x,z:landing,h:base});
            for(let i=1;i<rim.length;i++){
                const a=rim[i-1],b=rim[i];
                const n=Math.max(1,Math.ceil(Math.abs(b.x-a.x)/3));
                for(let j=0;j<n;j++){
                    const t=j/n,u=(j+1)/n;
                    const x=a.x+(b.x-a.x)*t;
                    deck(X(x),X(inner),a.z+(b.z-a.z)*t,a.z+(b.z-a.z)*u,a.h+(b.h-a.h)*t);
                }
                fence(inner-1,a.z,a.h,inner-1,b.z,b.h);
            }
        }


        // Bridge the tapered gap behind the last seated row to the terrace.
        const rearHeight=bank.heights.at(-1),join=rear.at(-1).z+(z0-rear.at(-1).z)*.1;
        for(let i=1;i<rear.length;i++){
            const a=rear[i-1],b=rear[i];
            const cuts=Math.max(1,Math.ceil((b.x-a.x)/5));
            for(let k=0;k<cuts;k++){
                const x=a.x+(b.x-a.x)*k/cuts;
                deck(X(x),X(x+(b.x-a.x)/cuts),a.z+(b.z-a.z)*k/cuts,join,rearHeight);
            }
            fence(a.x,a.z+2,rearHeight,b.x,b.z+2,rearHeight);
        }
        // From the shorter centre stand, two flights rise to open side
        // landings at box floor height, then continue to the rear gallery.
        if(boxBank){
            const x=rear.at(-1).x,end=rear.at(-1).z;
            const landingZ=approach.edges.at(-1).at(side.left?0:-1).y;
            const shoulder=bank.edges[approach.heights.length]?.at(side.left?-1:0);
            const start=Math.min(landingZ,shoulder?.y??landingZ);
            const front=boxBank.edges[0][0].y,depth=centre.z-front;
            const entry=front+depth*.25,exit=front+depth*.75;
            if(x<centre.x&&start<entry&&exit<end&&centreHeight<=rearHeight){
                steps(x,centre.x,start,entry,approach.heights.at(-1),centreHeight);
                deck(X(x),X(centre.x),entry,exit,centreHeight);
                steps(x,centre.x,exit,end,centreHeight,rearHeight);
            }
        }

        deck(X(rear.at(-1).x),X(centre.x),rear.at(-1).z,join,rearHeight);
        steps(edge,centre.x,join,z0,rearHeight,base);
    }
    const [l,r]=sides;
    if(boxBank){
        // A shallow oak screen and a quarter-depth canopy sit behind the
        // row. Keep both side entrances and the overhead picking area clear.
        const x=l.centre.x,u=r.X(r.centre.x),mid=(x+u)/2,width=u-x;
        const back=l.centre.z,depth=back-boxBank.edges[0][0].y;
        const canopy=depth/4,height=Math.min(40,ceiling-centreHeight-8),roof=centreHeight+height;
        const planks=Math.max(1,Math.round(width/8)),pitch=width/planks;
        const grain=[0xb27746,0xb67949,0xb97946,0xb47542,0xac7143];
        const espresso=0x5e3426,cedar=0x995735;
        piece(mid,roof-height/2,back-1.5,width,height,2.8,espresso);
        for(let i=0;i<planks;i++){
            const centre=x+(i+.5)*pitch;
            piece(centre,roof-height/2,back-3.25,pitch-.24,height-1,.72,grain[i%grain.length]);
            piece(centre-pitch*.28,roof-height/2,back-3.65,.14,height-1,.14,grain[(i+2)%grain.length]);
        }
        for(const side of [x+1.5,u-1.5]){
            piece(side,roof-height/2,back-canopy*.5,3,height,canopy,cedar);
            piece(side,roof-height/2,back-canopy,1.4,height,.4,brass);
        }
        piece(mid,centreHeight+2.5,back-4,width,5,1.8,walnut);
        piece(mid,centreHeight+5,back-4.7,width,.65,.85,brass);
        piece(mid,roof-2,back-5,width,3,3.5,cedar);
        piece(mid,roof-.55,back-6,width,.8,1.4,brass);
        piece(mid,roof+1,back-canopy/2,width+4,2.2,canopy,espresso);
        piece(mid,roof+2.35,back-canopy/2,width+5,.8,canopy+.5,brass);
        piece(mid,roof+2.93,back-canopy/2,width+3,.65,canopy,timber);
        piece(mid,roof+.1,back-canopy,width+5,3.1,1.45,honey);
        piece(mid,roof-.97,back-canopy-.73,width+5,.65,.42,brass);
        piece(mid,roof-1.15,back-canopy+1.3,width-5,.45,1,light);
        for(let i=-2;i<=2;i++){
            piece(mid+i*width/5,roof-.4,back-canopy*.72,4.4,1,3.1,rail);
            piece(mid+i*width/5,roof-.99,back-canopy*.72,3.5,.35,2.5,light);
        }
    }

    const n=Math.max(1,Math.ceil((base-centreHeight)/5.5));
    const dz=(z0-l.centre.z)/n;
    for(let i=0;i<n;i++)deck(l.centre.x,r.X(r.centre.x),l.centre.z+i*dz,l.centre.z+(i+1)*dz,
        centreHeight+(base-centreHeight)*(i+1)/n);

    const left=l.outer,right=r.X(r.outer),back=Math.min(H-12,z1+62);
    deck(left,right,z1,back,top,walnut);
    carpet(left+7,right-7,z1+9,back-11,top);
    for(const x of [left+2,right-2])guard(x,z1,top,x,back-3,top);
    guard(left+2,back-3,top,right-2,back-3,top);
    guard(l.edge+2,z1+1,top,r.X(r.edge)-2,z1+1,top,15);
    for(let x=left+9;x<right;x+=28)piece(x,top/2,back+.3,1,top-11,1,walnut);
    piece((left+right)/2,top-10,back+.4,right-left,2.1,1.8,honey);
    piece((left+right)/2,top-4,back+.4,right-left,1.4,2,brass);

    const mesh=keep(new T.InstancedMesh(box,keep(new T.MeshStandardMaterial({roughness:.74})),parts.length));
    mesh.name='Auditorium access';
    const ink=new T.Color();
    parts.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,ink.set(color));
    });
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
    blockers?.push(mesh);
    return (x,z)=>{
        let height=0;
        for(const p of floor)if(x>=p.l&&x<=p.r&&z>=p.z&&z<=p.v)height=Math.max(height,p.y);
        return height;
    };
}

export function auditoriumShell({scene,keep,walls,box,plane,cylinder,add,material,W,H,ceiling,groups}){
    const timber=veneer(keep);
    const oak=keep(new T.MeshStandardMaterial({map:timber,roughness:.73}));
    const lamp=keep(new T.MeshBasicMaterial({color:0xfff5d5}));
    const cream=0xfff4dc,edge=0xd89b60,metal=0x363339;
    // Panels are local to their wall so orbiting past it still reveals the seats.
    function wall(x,z,length,angle,nx,nz){
        const root=new T.Group();
        root.position.set(x,0,z);root.rotation.y=angle;
        function panel(mat,u,y,w,h,d){
            const mesh=new T.Mesh(box,material(mat));
            mesh.position.set(u,y,0);mesh.scale.set(w,h,d);root.add(mesh);
        }
        const dado=ceiling*(nz===-1?.92:.61);
        panel(cream,0,ceiling*.5,length,ceiling,7);
        const count=Math.ceil(length/132);
        for(let i=0;i<count;i++)panel(oak,(i+.5)*length/count-length/2,dado/2,length/count-.6,dado,11);
        panel(edge,0,dado,length,3,14);
        panel(0x67412c,0,4,length,8,13);
        panel(cream,0,ceiling-4,length,8,16);
        scene.add(root);walls.push({mesh:root,x:nx,z:nz});
    }
    wall(W/2,0,W,0,0,-1);wall(W/2,H,W,0,0,1);
    wall(0,H/2,H,Math.PI/2,-1,0);wall(W,H/2,H,Math.PI/2,1,0);
    const soffit=new T.Group();
    scene.add(soffit);
    const roof=new T.Mesh(plane,keep(new T.MeshBasicMaterial({color:0xfff0da,side:T.BackSide})));
    roof.position.set(W/2,ceiling,H/2);roof.scale.set(W,1,H);scene.add(roof);
    const nx=Math.max(3,Math.min(16,Math.round(W/125)));
    const nz=Math.max(2,Math.min(10,Math.round(H/155)));
    const lights=keep(new T.InstancedMesh(cylinder,lamp,nx*nz));
    const mounts=keep(new T.InstancedMesh(cylinder,material(metal),nx*nz));
    const pose=new T.Object3D();
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
        pose.position.set((i+.5)*W/nx,ceiling-6,(j+.5)*H/nz);
        pose.scale.set(8,12,8);pose.updateMatrix();
        mounts.setMatrixAt(i*nz+j,pose.matrix);
        pose.position.y-=6;pose.scale.set(12,3,12);pose.updateMatrix();
        lights.setMatrixAt(i*nz+j,pose.matrix);
    }
    soffit.add(mounts,lights);
    // Low safety rails follow the two actual edges of a curved cross aisle.
    for(const group of groups){
        const b=group.balcony;
        if(!b||b.admission||b.heights.length<2)continue;
        const front=b.edges[0],back=b.edges.at(-1);
        const rail=(path,base,h,solid)=>{
            for(let i=1;i<path.length;i++){
                const p=path[i-1],q=path[i],dx=q.x-p.x,dz=q.y-p.y;
                const span=Math.hypot(dx,dz);
                if(span<.1)continue;
                const a=-Math.atan2(dz,dx),x=p.x+dx/2,z=p.y+dz/2;
                if(solid)add(box,oak,x,base+h/2,z,span+.25,h,2,a);
                else {
                    const n=Math.ceil(span/10);
                    for(let j=0;j<n;j++)add(box,metal,p.x+dx*j/n,base+h/2,p.y+dz*j/n,.75,h,.75);
                }
                add(box,edge,x,base+h,z,span+.25,1.25,2.6,a);
            }
        };
        if(b.heights[0]<=b.pitch*.25)rail(back,b.heights.at(-1),b.pitch*.77,true);
        else if(Math.abs(group.tierPlan.angle)<40)rail(front,b.heights[0],b.pitch*.47,false);
    }
    function stage(points){
        const span=stageSpan(points);
        if(!span)return;
        const {x,z,width:w,depth}=span;
        const h=Math.min(ceiling-36,w*.44);
        if(h<20)return new T.Vector3(x,28,z);
        const opening=w*.72;
        const drape=(cx,cz,cy,width,height,color,folds)=>{
            const geo=keep(new T.PlaneGeometry(width,height,folds*8,4));
            const pos=geo.attributes.position;
            for(let i=0;i<pos.count;i++){
                const u=pos.getX(i)/width+.5,v=pos.getY(i)/height;
                pos.setZ(i,Math.sin(u*folds*2*Math.PI)*Math.min(3.1,width/folds*.22)*(1-.15*v));
            }
            geo.computeVertexNormals();
            const mesh=new T.Mesh(geo,keep(new T.MeshStandardMaterial({color,roughness:.97,side:T.DoubleSide})));
            mesh.position.set(cx,cy,cz);scene.add(mesh);
        };
        // The dark upstage curtain is set back from two velvet legs and a flown header.
        drape(x,z,24+h*.5,w,h,0x252329,56);
        const portal=z+Math.min(depth*.44,w*.155);
        // Keep the backdrop local to the stage when it is surrounded by seats.
        const endStage=portal<H*.2&&!groups.some(g=>g.chairs.some(c=>g.o.y+c.y<portal));
        const reveal=endStage?Math.min(w*.47,W*.2):0;
        const canopyHeight=ceiling+12;
        if(endStage){
            const capHeight=ceiling-24-h;
            add(box,oak,x,ceiling-capHeight/2,portal-4,w,capHeight,7);
            // Shallow canopy with a lighting bridge and two sloped returns.
            add(box,cream,x,canopyHeight,portal+14,w*1.15,12,55);
            add(box,metal,x,canopyHeight+17,portal+6,w*1.15,20,26);
            add(box,cream,x,canopyHeight+29,portal+8,w*1.16,4,44);
            for(let i=-5;i<=5;i++){
                const u=x+w*i*.11;
                add(box,0xa89f95,u,canopyHeight+17,portal+20,3,21,4);
                add(cylinder,metal,u,canopyHeight-21,portal+17,3,32,3);
                add(cylinder,metal,u,canopyHeight-37,portal+17,11,9,11);
                add(cylinder,lamp,u,canopyHeight-42,portal+17,15,4,15);
            }
        }
        for(const sign of [-1,1]){
            const u=x+sign*(opening*.5+w*.043);
            drape(u,portal,24+h*.5,w*.094,h,0x6a1633,8);
            add(box,oak,x+sign*w*.46,24+h*.5,portal-7,w*.082,h,6);
            const wing=Math.max(0,Math.min(reveal,sign<0?x-w/2:W-x-w/2));
            if(wing>0){
                const panels=Math.ceil(wing/112);
                for(let j=0;j<panels;j++){
                    const xx=x+sign*(w/2+wing*(j+.5)/panels);
                    const wallHeight=ceiling-Math.max(0,(j+.5)/panels-.2)*ceiling*.19;
                    add(box,oak,xx,wallHeight*.5,portal-5,wing/panels-.5,wallHeight,8);
                }
                for(const y of [.33,.66])add(box,0x995d33,x+sign*(w/2+wing/2),ceiling*y,portal-.75,wing,.9,.7);
                const sideLight=keep(new T.PointLight(0xffe2ba,Math.min(38000,wing**2),ceiling*.83));
                sideLight.position.set(x+sign*(w/2+wing*.43),ceiling*.83,portal+54);
                scene.add(sideLight);
                // The return of the acoustic canopy slopes down towards each side.
                const length=Math.max(0,wing-w*.075),fall=Math.min(ceiling*.2,length*.27);
                const x0=x+sign*w*.575;
                if(length>8){
                    const rake=-sign*Math.atan2(fall,length);
                    for(const [y,thick,d,mat] of [[0,12,55,cream],[17,20,26,metal],[29,4,44,cream]]){
                        const beam=new T.Mesh(box,material(mat));
                        beam.position.set(x0+sign*length*.5,canopyHeight+y-fall*.5,portal+(y?8:14));
                        beam.rotation.z=rake;
                        beam.scale.set(Math.hypot(length,fall)+2,thick,d);
                        scene.add(beam);
                    }
                    for(let i=1;i<=5;i++){
                        const u=x0+sign*length*i/5;
                        add(box,0xbeb1a4,u,canopyHeight+17-fall*i/5,portal+22,3,21,4);
                        if(i%2===0){
                            add(cylinder,metal,u,canopyHeight-16-fall*i/5,portal+23,3,25,3);
                            add(cylinder,lamp,u,canopyHeight-31-fall*i/5,portal+23,14,5,14);
                        }
                    }
                }
                if(wing>90){
                    add(box,0x613920,x+sign*(w/2+44),33,portal,40,66,4);
                    add(box,0x965a38,x+sign*(w/2+44),31,portal+2,34,62,3);
                    add(box,0xffdf9a,x+sign*(w/2+44),71,portal+2,13,3,3);
                }
            }
        }
        // The front edge of the drawn stage sets the depth of each stair.
        for(const sign of [-1,1]){
            const u=x+sign*w*.302,stairWidth=Math.min(43,w*.09);
            let front=-Infinity;
            for(let i=0;i<points.length;i++){
                const a=points[i],b=points[(i+1)%points.length];
                if((a.x>u)!==(b.x>u))front=Math.max(front,a.y+(b.y-a.y)*(u-a.x)/(b.x-a.x));
            }
            if(!endStage||w<250||!Number.isFinite(front)||front+32>=H||
                groups.some(g=>g.o.kind!=='stage'&&g.points.some(p=>Math.abs(p.x-u)<stairWidth&&p.y>front&&p.y<front+33)))continue;
            for(let i=0;i<4;i++){
                const foot=front+i*7,level=20-i*5;
                add(box,oak,u,level/2,foot,stairWidth,level,10);
                add(box,cream,u,level,foot,stairWidth+1,1.3,10);
                for(const side of [-1,1]){
                    const xx=u+side*stairWidth*.49;
                    add(cylinder,edge,xx,level+8,foot,1.1,16,1.1);
                    const rod=new T.Mesh(box,material(edge));
                    rod.scale.set(1.6,1.6,9);rod.rotation.x=Math.atan2(5,7);
                    rod.position.set(xx,level+16,foot);scene.add(rod);
                }
            }
            add(box,metal,x+sign*w*.16,29,front,17,10,9);
        }
        drape(x,portal+4,24+h*.924,opening+w*.18,h*.152,0x761c3a,40);
        const rig=24+h*.75;
        for(const y of [rig,rig+9])add(box,metal,x,y,portal-10,opening,1.8,3);
        for(let i=0;i<19;i++){
            const u=x+opening*((i+.5)/19-.5);
            add(box,metal,u,rig+5,portal-10,1.5,11,2);
            add(cylinder,metal,u,rig-5,portal-10,7,10,7);
            add(cylinder,lamp,u,rig-10,portal-10,5,1.1,5);
        }
        const key=keep(new T.PointLight(0xffdfaf,Math.min(145000,h*h*2),h*1.65));
        key.position.set(x,24+h*.56,portal+depth*.15);scene.add(key);
        return new T.Vector3(x,24+h*.23,portal+depth*.19);
    }
    return {stage,soffit};
}
