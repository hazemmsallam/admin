const {roomBounds}=require('../../main/resources/static/js/venue-designer.js');
const test=require('node:test');
const assert=require('node:assert/strict');

test('room grows in any direction and shrinks when an outlying gate is removed',()=>{
    const stage=[{x:100,y:20},{x:600,y:230}];
    assert.deepEqual(roomBounds([...stage,{x:-200,y:800}]),{width:880,height:860,dx:240,dy:20});
    assert.deepEqual(roomBounds(stage),{width:580,height:290,dx:-60,dy:20});
});
test('small outlines center within minimum dimensions and refitting is stable',()=>{
    assert.equal(roomBounds([]),null);
    assert.deepEqual(roomBounds([{x:0,y:0},{x:100,y:20}]),{width:320,height:240,dx:110,dy:110});
    assert.deepEqual(roomBounds([{x:110,y:110},{x:210,y:130}]),{width:320,height:240,dx:0,dy:0});
});
test('padding gives way at the canvas limit, never clipping the layout',()=>{
    assert.equal(roomBounds([{x:0,y:0},{x:11990,y:10}]).dx,5);
    assert.throws(()=>roomBounds([{x:-1,y:0},{x:12000,y:0}]),/limit/);
});
