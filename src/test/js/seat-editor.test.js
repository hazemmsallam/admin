const test=require('node:test');
const assert=require('node:assert/strict');
const editor=require('../../main/resources/static/js/seat-editor.js');
const rule={first:1,step:1,order:'left',rowOrder:'front',scope:'continuous',axis:'rows',digits:2,template:'{row}-{n}'};
function seat(row,n,x,y){
    return {label:row+'-'+String(n).padStart(2,'0'),rowLabel:row,c:n,x,y,w:10,h:10};
}

test('vertical sequence visits each row in order, allowing unequal row lengths',()=>{
    const seats=[seat('A',1,10,10),seat('A',2,50,10),seat('A',3,90,10),seat('B',1,15,40),seat('B',2,85,40)];
    const plan=editor.plan(seats.slice().reverse(),{...rule,axis:'columns'});
    assert.deepEqual(plan.map(p=>p.seat.label),['A-01','B-01','A-02','B-02','A-03']);
    assert.deepEqual(plan.map(p=>p.label),['A-01','B-02','A-03','B-04','A-05']);
    assert.deepEqual(editor.plan(seats,{...rule,order:'right',rowOrder:'back',first:5,step:-1})
        .map(p=>p.seat.label+':'+p.number),['B-02:5','B-01:4','A-03:3','A-02:2','A-01:1']);
    assert.deepEqual(seats.map(s=>s.c),[1,2,3,1,2]);
});

test('numbering vertical balcony chairs in either direction, or in previous ticket order',()=>{
    const chairs=[seat('L1-A',1,10,60),seat('L1-A',2,10,35),seat('L1-A',3,10,0)];
    chairs[0].number=9;
    for(const [order,ids] of Object.entries({top:[3,2,1],bottom:[1,2,3],number:[2,3,1],reverse:[1,3,2]}))
        assert.deepEqual(editor.plan(chairs,{...rule,order}).map(p=>p.seat.c),ids);
});

test('reject invalid ranges, labels and table chairs, allow an atomic swap',()=>{
    const chairs=[seat('P1-A',1,0,0),seat('P1-A',2,30,0)];
    const swap=editor.plan(chairs,{...rule,order:'right'});
    editor.validate(swap,chairs,['P2-A-02']);
    assert.throws(()=>editor.validate(swap,chairs,['p1-a-02']),/already in use/);
    assert.throws(()=>editor.validate(swap.slice(0,1).map(c=>({...c,label:'New'})),chairs,[]),/taken/);
    for(const bad of [{first:1,step:-1},{first:100000},{first:2.5},{digits:0},{template:'fixed'},
        {template:'extra-long-prefix-{row}-{n}'}])
        assert.throws(()=>editor.plan(chairs,{...rule,...bad}));
    assert.throws(()=>editor.plan([{...chairs[0],tableNum:1}],rule),/table/);
});

test('distribute along a bent row keeping endpoints, preserve old gaps on delete',()=>{
    const a=seat('Z',1,0,0),b=seat('Z',2,30,0),c=seat('Z',4,30,70);
    assert.deepEqual(editor.distribute([c,a,b]),[{seat:b,dx:0,dy:20}]);
    assert.throws(()=>editor.distribute([a,b,seat('W',1,0,10)]),/one row/);
    assert.deepEqual(editor.closeGaps([a,b,c],[b]),[{seat:c,number:3,label:'Z-03'}]);
    assert.equal(editor.format(b,9,editor.style({...b,customLabel:'VIP-Z-02'})),'VIP-Z-09');
    assert.equal(editor.style({...b,customLabel:'VIP-Z-02'}).template,'VIP-{row}-{n}');
    const ninth=seat('Z',9,0,0),tenth=seat('Z',10,20,0);
    assert.equal(editor.closeGaps([ninth,tenth],[ninth])[0].label,'Z-09');
});
