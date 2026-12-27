const {test}=require('node:test');
const assert=require('node:assert/strict');
const {venueGuides}=require('../../main/resources/static/js/venue-designer.js');
test('long spans show the open distance separately from the alignment offset',()=>{
    const far={...right,x:2190};
    const g=venueGuides(left,[far],3000,900);
    assert.equal(g.gaps.length,1);
    const m=g.gaps[0];
    assert.equal(m.gap,2000);
    assert.equal(m.delta,3);
    assert.equal(m.a.x,190);
    assert.equal(m.b.x,2190);
});
test('only the first facing section is measured, independently on each axis',()=>{
    const below={...left,y:430};
    const peers=[{...right,x:1000},below,{...right,y:80},{...right,x:200,kind:'gate'}];
    const g=venueGuides(left,peers,1400,800);
    assert.deepEqual(g.gaps.map(m=>m.gap),[60,250]);
    assert.ok(g.gaps.every(m=>m.delta===0));
});
test('no false measurement across a diagonal or a nonparallel object',()=>{
    const g=venueGuides(left,[{...right,y:600},{...right,angle:10}],900,900);
    assert.equal(g.gaps.length,0);
});
test('rotated sections report actual gap along the local axis',()=>{
    const active={...left,angle:45};
    const other={...active,x:left.x+300*Math.SQRT1_2,y:left.y+300*Math.SQRT1_2};
    const [m]=venueGuides(active,[other],900,900).gaps;
    assert.ok(Math.abs(m.gap-140)<1e-6);
    assert.ok(Math.abs(m.delta)<1e-6);
});
const left={kind:'section',name:'VIP',x:30,y:80,w:160,h:100,angle:0};
const right={...left,name:'Premium',x:250,y:83};
test('parallel sections can be offset, then align at top, middle and bottom',()=>{
    const g=venueGuides(right,[left,right],800,600,true);
    assert.equal(g.nearest.angle,0);
    assert.equal(g.dy,-3);
    assert.equal(g.lines.filter(l=>l.aligned).length,0);
    const aligned=venueGuides({...right,y:right.y+g.dy},[left],800,600);
    assert.equal(aligned.lines.filter(l=>l.aligned).length,3);
});
test('a stage centers independently of other objects and free movement never snaps',()=>{
    const stage={...left,kind:'stage',x:324};
    assert.equal(venueGuides(stage,[stage],800,600,true).dx,-4);
    assert.equal(venueGuides(stage,[stage],800,600).dx,0);
    assert.equal(venueGuides({...stage,x:325},[],800,600,true).dx,0);
});
test('reversed axes count as parallel, differing angles do not',()=>{
    const rev=venueGuides({...right,angle:180},[left],800,600,true);
    assert.ok(Math.abs(rev.dy+3)<1e-6);
    const tilted=venueGuides({...right,angle:17},[left],800,600,true);
    assert.equal(tilted.nearest.angle,17);
    assert.equal(tilted.dy,0);
});
test('guides follow the actual local axes of rotated objects',()=>{
    const pos={...left,angle:45};
    const other={...pos,x:pos.x+200,y:pos.y+200};
    const lines=venueGuides(pos,[other],1000,800).lines.filter(l=>l.aligned);
    assert.equal(lines.length,3);
    for(const {a,b} of lines)assert.ok(Math.abs(b.x-a.x-(b.y-a.y))<1e-6);
});
