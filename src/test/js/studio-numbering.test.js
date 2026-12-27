const test = require('node:test');
const assert = require('node:assert/strict');
const plan = require('../../main/resources/static/js/table-generator.js');
function sample(shape='RECTANGLE'){
    const {tables,seats}=plan({rows:2,columns:3,chairs:8,size:14,width:112,depth:90,
        shape,prefix:'T',first:1,start:1,gapX:20,gapY:30,angle:0,x:12,y:50},
        {key:'s1',name:'VIP'},0,new Set());
    tables.forEach((t,i)=>t.num=i+1);
    return {tables,chairs:seats};
}
test('column order tolerates a small alignment offset and restarts each table',()=>{
    const g=sample();
    g.tables[0].x+=3;
    plan.numberStudioTables(g,{axis:'vertical',first:11});
    assert.deepEqual(g.tables.map(t=>t.display),['11','13','15','12','14','16']);
    for(const t of g.tables)assert.deepEqual(g.chairs.filter(s=>s.tableNum===t.num).map(s=>s.c),[1,2,3,4,5,6,7,8]);
});
test('descending range and counterclockwise front right',()=>{
    const g=sample('SQUARE');
    plan.numberStudioTables(g,{first:6,reverse:true,corner:'TR',ccw:true,chairFirst:5});
    assert.deepEqual(g.tables.map(t=>t.sequence),[6,5,4,3,2,1]);
    assert.deepEqual(g.chairs.slice(0,8).map(s=>s.c),[6,5,12,11,10,9,8,7]);
});
test('round tables start at front left and keep physical label overrides when reordered',()=>{
    const g=sample('CIRCLE');
    const row={rowLabel:'Row1',c:2};g.chairs.push(row);
    const rules={labels:{2:{table:'Gold',seats:{8:'A'}}}};
    plan.numberStudioTables(g,rules);
    assert.equal(g.chairs[7].c,1);
    g.tables[1].x+=1000;
    plan.numberStudioTables(g,rules);
    assert.equal(g.tables[1].sequence,3);
    assert.equal(g.tables[1].display,'Gold');
    assert.equal(g.chairs[15].display,'A');
    assert.deepEqual(row,{rowLabel:'Row1',c:2});
});
