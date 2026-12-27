const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {overlaps}=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../main/resources/static/js/studio-boundaries.js'),'utf8')+';StudioBoundaries');
const rect=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const both=(a,b)=>{assert.equal(overlaps(a,b),overlaps(b,a));return overlaps(a,b);};

test('stands far from each other, or side by side, do not overlap',()=>{
    assert.equal(both(rect(0,0,10,10),rect(40,0,10,10)),false);
    assert.equal(both(rect(0,0,10,10),rect(0,40,10,10)),false);
    assert.equal(both(rect(0,0,10,10),rect(10,0,10,10)),false,'a shared edge');
    assert.equal(both(rect(0,0,10,10),rect(10,10,10,10)),false,'a shared corner');
    assert.equal(both(rect(0,0,10,10),rect(4,10,2,8)),false,'a part of an edge');
});
test('a shared interior is an overlap, also when the outlines only cross or one lies inside the other',()=>{
    assert.equal(both(rect(0,0,10,10),rect(9,0,10,10)),true);
    assert.equal(both(rect(0,0,10,10),rect(3,3,2,2)),true);
    assert.equal(both(rect(0,4,20,2),rect(4,0,2,20)),true);
    assert.equal(both(rect(0,0,10,10),rect(0,0,10,10)),true);
});
test('extents that meet are not enough: a stand may stand in the corner of another',()=>{
    const corner=[{x:0,y:0},{x:30,y:0},{x:30,y:10},{x:10,y:10},{x:10,y:30},{x:0,y:30}];
    assert.equal(both(corner,rect(12,12,10,10)),false);
    assert.equal(both(corner,rect(10,10,10,10)),false);
    assert.equal(both(corner,rect(8,12,10,10)),true);
});
