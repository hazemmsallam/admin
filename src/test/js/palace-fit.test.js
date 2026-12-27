const test=require('node:test');
const assert=require('node:assert/strict');
const {build,defaults,fitSection,palaceBanks}=require('../../main/resources/static/js/auditorium-builder.js');
const {fitTierSeats}=require('../../main/resources/static/js/seat-layout.js');
const hall=build(defaults());
const section={...hall.sections.find(s=>s.clientKey==='L2F'),name:'VIP',mode:'SEATED',key:'section:56'};
const chairs=['R1','R2','S1','T1','U1'].map((label,i)=>({
    id:200+i,key:'seat:'+(200+i),sectionKey:section.key,label,r:18+i,rowLabel:label[0],c:+label[1],
    assignmentBlock:1,assignmentPosition:i+1,w:43,h:43,rot:0
}));

test('legacy fit on the left wing restores the five treads and keeps IDs and custom labels',()=>{
    const plan=fitSection(section,chairs.length);
    const fitted=fitTierSeats(section,plan.seats,chairs,[]);
    assert.deepEqual(plan.heights,{1:120,2:132,3:144,4:156,5:168});
    assert.ok(fitted.every(s=>s.w===12&&s.h===12&&s.rot===90));
    assert.equal(new Set(fitted.map(s=>s.x)).size,5);
    assert.deepEqual(fitted.map(({x,y,...s})=>({...s,w:43,h:43,rot:0})),chairs);
    assert.equal(chairs[0].w,43);
});

test('legacy editor and V2 produce the same chairs on every fixed bank, regardless of its display name',()=>{
    const banks=Object.fromEntries(palaceBanks().map(b=>[b.key,{count:b.count,mode:b.mode}]));
    for(const s of hall.sections){
        const guide={...s,name:'VIP',mode:'SEATED',tiering:{...s.tiering,mode:'TIERED'}};
        const config={...banks,[s.clientKey]:{mode:'SEATED',count:5}};
        const seats=build({banks:config}).seats.filter(c=>c.sectionKey===s.clientKey);
        const plan=fitSection(guide,5);
        assert.deepEqual(plan.seats,seats);
        assert.ok(!fitSection(guide,plan.max+1).seats);
    }
    assert.equal(fitSection({...section,mode:'GENERAL_ADMISSION'},5),null);
    assert.equal(fitSection({...section,points:section.points.slice(1)},5),null);
});

test('legacy fit keeps matching slots when a row grows and rejects a duplicate label',()=>{
    const initial=fitSection(section,5);
    const prior=fitTierSeats(section,initial.seats,[],[]).map((s,i)=>({...s,id:500+i}));
    const more=fitSection(section,11);
    const placed=fitTierSeats(section,more.seats,prior,[]);
    for(const s of prior)assert.equal(placed.find(p=>p.label===s.label).id,s.id);
    assert.ok(placed.every(s=>s.sectionKey===section.key));
    assert.equal(fitTierSeats(section,more.seats,prior,[placed.at(-1).label.toLowerCase()]),null);
});
