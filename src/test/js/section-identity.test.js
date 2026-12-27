const test = require('node:test');
const assert = require('node:assert/strict');
const {savedIds, captions} = require('../../main/resources/static/js/section-identity');

test('same-name VIP sections keep IDs when the API reverses creation order', () => {
    const draft = {
        sections: [{name:'VIP',clientKey:'left'}, {name:'VIP',clientKey:'right'}],
        seats: [{label:'A:1-1',sectionKey:'left'}, {label:'B:1-1',sectionKey:'right'}]
    };
    const saved = {sections:[{id:22,name:'VIP'},{id:11,name:'VIP'}],
        seats:[{label:'B:1-1',sectionId:22},{label:'A:1-1',sectionId:11}]};
    const ids = savedIds(draft,saved);
    assert.equal(ids.get('left'),11);
    assert.equal(ids.get('right'),22);
    assert.deepEqual(captions([...saved.sections,{id:5,name:'Class B'}]),['VIP #22','VIP #11','Class B']);
    saved.seats[1].sectionId=22;
    assert.equal(savedIds(draft,saved),null);
});

test('empty same-name drafts match by polygon, never array order', () => {
    const item = {name:'VIP',bookingMode:'GENERAL_ADMISSION'};
    const left = {...item,points:[{x:1,y:0},{x:2,y:0},{x:1,y:2}]};
    const right = {...item,points:[{x:4,y:0},{x:5,y:0},{x:4,y:2}]};
    const draft = {seats:[],sections:[{...left,clientKey:'x'},{...right,clientKey:'y'}]};
    const saved = {sections:[{...right,id:2},{...left,id:1}]};
    assert.deepEqual([...savedIds(draft,saved)], [['x',1],['y',2]]);
    saved.sections[0].points=left.points;
    assert.equal(savedIds(draft,saved),null);
});

test('existing identities survive a rename, deleted IDs cannot match by name', () => {
    const draft={seats:[],sections:[{clientKey:'a',name:'New',id:1},{clientKey:'b',name:'New',id:2}]};
    const saved={sections:[{name:'New',id:2},{name:'New',id:1}]};
    assert.equal(savedIds(draft,saved).get('a'),1);
    saved.sections[1].id=3;
    assert.equal(savedIds(draft,saved),null);
});
