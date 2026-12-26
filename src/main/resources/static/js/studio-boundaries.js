// Geometry in layout pixels. A shared edge is valid, a shared interior is not.
const StudioBoundaries = (() => {
    const eps=1e-6;
    function side(a,b,p){
        const x=b.x-a.x,y=b.y-a.y,d=x*(p.y-a.y)-y*(p.x-a.x);
        return Math.abs(d)<=eps*Math.hypot(x,y)?0:Math.sign(d);
    }
    function between(a,b,p){
        return p.x>=Math.min(a.x,b.x)-eps&&p.x<=Math.max(a.x,b.x)+eps&&
            p.y>=Math.min(a.y,b.y)-eps&&p.y<=Math.max(a.y,b.y)+eps;
    }
    function location(points,p){
        let inside=false;
        for(let i=0,j=points.length-1;i<points.length;j=i++){
            const a=points[j],b=points[i];
            if(between(a,b,p)&&side(a,b,p)===0)return 0;
            if((a.y>p.y)!==(b.y>p.y)&&p.x<a.x+(p.y-a.y)*(b.x-a.x)/(b.y-a.y))inside=!inside;
        }
        return inside?1:-1;
    }
    function winding(path){
        return Math.sign(path.reduce((sum,a,i)=>{
            const b=path[(i+1)%path.length];
            return sum+a.x*b.y-a.y*b.x;
        },0));
    }
    function simple(path){
        const n=path.length;
        if(n<3||n>2000||!winding(path))return false;
        for(let i=0;i<n;i++){
            const a=path[i],b=path[(i+1)%n],c=path[(i+2)%n];
            if(Math.hypot(a.x-b.x,a.y-b.y)<=eps||
                side(a,b,c)===0&&(between(a,b,c)||between(b,c,a)))return false;
            for(let j=i+2;j<n;j++){
                if(i===0&&j===n-1)continue;
                if(edgesMeet(a,b,path[j],path[(j+1)%n]))return false;
            }
        }
        return true;
    }
    // Check each complete edge against the other polygon, including concave
    // notches that meet a straight segment exactly at one or more vertices.
    function edgesFit(path,other,inside){
        const orientation=inside?0:winding(path)*winding(other);
        for(let i=0;i<path.length;i++){
            const a=path[i],b=path[(i+1)%path.length];
            if(location(other,a)===(inside?-1:1))return false;
            const axis=Math.abs(a.x-b.x)>Math.abs(a.y-b.y)?'x':'y';
            const offset=p=>(p[axis]-a[axis])/(b[axis]-a[axis]);
            const cuts=[0,1];
            for(let j=0;j<other.length;j++){
                const c=other[j],d=other[(j+1)%other.length];
                const u=side(a,b,c),v=side(a,b,d);
                if(u*v<0&&side(c,d,a)*side(c,d,b)<0)return false;
                if(u===0&&between(a,b,c))cuts.push(offset(c));
                if(!inside&&u===0&&v===0){
                    const start=offset(c),end=offset(d);
                    if((end-start)*orientation>0&&Math.min(1,Math.max(start,end))-Math.max(0,Math.min(start,end))>1e-10)
                        return false;
                }
            }
            cuts.sort((x,y)=>x-y);
            for(let j=1;j<cuts.length;j++){
                if(cuts[j]-cuts[j-1]<1e-10)continue;
                const t=(cuts[j]+cuts[j-1])/2;
                const p={x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
                if(location(other,p)===(inside?-1:1))return false;
            }
        }
        return true;
    }
    function contains(outer,inner){return edgesFit(inner,outer,true);}
    // Most stands of a stadium are far from each other. Their extents tell that at once.
    function apart(a,b){
        for(const axis of ['x','y']){
            let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
            for(const p of a){a0=Math.min(a0,p[axis]);a1=Math.max(a1,p[axis]);}
            for(const p of b){b0=Math.min(b0,p[axis]);b1=Math.max(b1,p[axis]);}
            if(a1<=b0||b1<=a0)return true;
        }
        return false;
    }
    function overlaps(a,b){return !apart(a,b)&&(!edgesFit(a,b,false)||!edgesFit(b,a,false));}
    return {simple,contains,overlaps};
})();
