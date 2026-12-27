const assert=require('node:assert/strict');
const test=require('node:test');
const AssignmentPreviewTool=require('../../main/resources/static/js/assignment-preview.js');
function fixture(preview,commit=()=>{}){
    const seats=['A-01','A-04','A-07','B-02'].map(label=>({key:'slot'+label,row:label[0],label}));
    return new AssignmentPreviewTool(seats,preview,()=>{},commit);
}
test('simulated unavailable seats are sent separately and never persist',async()=>{
    const tool=fixture(async(quantity,unavailableLabels)=>{
        assert.equal(quantity,2);
        assert.deepEqual(unavailableLabels,['A-04']);
        return {selected:['A-01','A-07'],places:[{label:'A-01',block:2,position:1}],strategy:'SAME_ROW'};
    },()=>assert.fail('unexpected layout write'));
    tool.field('quantity',2);
    tool.clickSeat('slotA-04');
    await tool.action('run');
    assert.equal(tool.title('slotA-01'),'A-01 · Block 2 · Position 1');
    assert.notEqual(tool.color('slotA-01'),tool.color('slotA-04'));
    await tool.action('release');
    assert.equal(tool.color('slotA-01'),null);
    assert.equal(tool.color('slotA-04'),null);
});
test('ordered physical overrides follow click order, reject other rows and prevent collisions',async()=>{
    let updates;
    const t=fixture(null,v=>updates=v);
    await t.action('correct');
    t.clickSeat('slotA-07');t.clickSeat('slotA-01');t.clickSeat('slotB-02');
    assert.equal(t.picked.length,2);
    t.field('block',4);
    await t.action('set');
    assert.deepEqual(updates.get('slotA-07'),{assignmentBlock:4,assignmentPosition:1});
    assert.deepEqual(updates.get('slotA-01'),{assignmentBlock:4,assignmentPosition:2});
    t.clickSeat('slotA-04');
    await t.action('set');
    assert.match(t.message,/already belongs/);
    await t.action('clear');
    t.clickSeat('slotA-07');
    await t.action('reset');
    assert.deepEqual(updates.get('slotA-07'),{assignmentBlock:0,assignmentPosition:0});
});
test('stale preview response never restores a previous simulation',async()=>{
    let finish;
    const t=fixture(()=>new Promise(resolve=>finish=resolve));
    const pending=t.action('run');
    t.clickSeat('slotA-01');
    finish({selected:['A-01'],places:[],strategy:'TOGETHER'});
    await pending;
    assert.equal(t.result,null);
    assert.equal(t.busy,false);
});
