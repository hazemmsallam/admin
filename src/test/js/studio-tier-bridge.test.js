const {test}=require('node:test');
const assert=require('node:assert/strict');
const {studioSignature,studioFromHall,linkStudioIds,studioTiering}=require('../../main/resources/static/js/studio-link.js');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const HallSectionIdentity=require('../../main/resources/static/js/section-identity.js');

function openEditor(sections){
    const element=()=>({style:{},dataset:{},setAttribute(){},insertBefore(){},addEventListener(){},
        classList:{toggle(){}},querySelector:element,querySelectorAll:()=>[],appendChild(){}});
    const elements={seatCanvas:element(),stageData:{textContent:'[]'},
        sectionsData:{textContent:JSON.stringify(sections)},
        btnStageDraw:element(),btnStageUndo:element(),btnStageReset:element()};
    const document={getElementById:id=>elements[id],querySelectorAll:()=>[],querySelector:()=>null,
        addEventListener(){},createElementNS:element};
    const window={addEventListener(){},dispatchEvent(){}};
    const source=fs.readFileSync(path.join(__dirname,'../../main/resources/static/js/section-layout.js'),'utf8');
    vm.runInNewContext(source,{window,document,structuredClone,HallSectionIdentity,CustomEvent:class{}});
    return window.HallSectionEditor;
}

const tiering={mode:'TIERED',setting:'OUTDOOR',angle:-90,rise:10,base:4,heights:{1:7,3:33}};
const hall=sections=>({sections,layoutWidth:800,layoutHeight:600,seats:[],layoutObjects:[]});

test('V2, the hall draft and the save payload keep tiering on the correct section',()=>{
    const editor=openEditor([
        {id:1,name:'VIP',bookingMode:'SEATED',tiering},
        {id:2,name:'VIP',bookingMode:'SEATED',tiering:{mode:'FLAT'}},
        {id:3,name:'Floor',bookingMode:'GENERAL_ADMISSION',capacity:90,tiering}
    ]);
    const base=hall(structuredClone(editor.serialize()));
    const {model,index}=studioFromHall(base);
    const [first,second,ga]=model.objects;
    assert.deepEqual(first.tiering,tiering);
    assert.deepEqual(second.tiering,{mode:'FLAT'});
    assert.equal(ga.tiering,undefined);
    first.tiering.heights[1]=8;
    assert.equal(base.sections[0].tiering.heights[1],7);
    const reordered=[second,first,ga];
    const draft=hall(reordered.map(o=>({name:o.name,clientKey:'s'+o.id,tiering:o.tiering})));
    linkStudioIds(index,base,draft,{sections:reordered.map(o=>'s'+o.id),seats:[],layoutObjects:[]});
    editor.replaceAll(draft.sections,{preserveIds:true,silent:true});
    const saved=structuredClone(editor.serialize());
    assert.deepEqual(saved.map(s=>s.id),[2,1,3]);
    assert.deepEqual(saved[1].tiering,{...tiering,heights:{1:8,3:33}});
    assert.deepEqual(saved[0].tiering,{mode:'FLAT'});
    assert.equal(saved[2].tiering,undefined);
});

test('the cache ignores nulls and key order but detects any change to the steps',()=>{
    const signature=t=>studioSignature(hall([{id:1,name:'VIP',bookingMode:'SEATED',tiering:t}]));
    assert.equal(signature(),signature(null));
    assert.equal(signature(),signature({mode:'AUTO'}));
    assert.notEqual(signature(),signature({mode:'FLAT'}));
    assert.equal(signature({...tiering,setting:null,heights:null}),
        signature({...tiering,setting:'INDOOR',heights:{}}));
    assert.equal(signature(tiering),signature({heights:{3:33,1:7},base:4,rise:10,angle:-90,setting:'OUTDOOR',mode:'TIERED'}));
    for(const change of [{setting:'INDOOR'},{base:12},{rise:2},{angle:90},{heights:{1:7,3:30}}])
        assert.notEqual(signature(tiering),signature({...tiering,...change}));
});

test('portable imports validate tiering and keep explicit resets',()=>{
    assert.equal(studioTiering(null),undefined);
    assert.deepEqual(studioTiering({mode:'AUTO'}),{mode:'AUTO'});
    for(const change of [{mode:'UNKNOWN'},{rise:0},{rise:2.5},{setting:'HALL'},{angle:-181},{base:201},
        {heights:[2]},{heights:{0:20}},{heights:{5001:3}},{heights:{1:301}}])
        assert.throws(()=>studioTiering({...tiering,...change},'Section 2'),/Section 2/);
});

test('general admission terrace geometry survives both V2 and the hall form',()=>{
    const terrace={mode:'TERRACE',setting:'OUTDOOR',angle:180,rise:10,base:5,heights:{1:5,2:15}};
    const sections=[{id:8,name:'Upper',bookingMode:'GENERAL_ADMISSION',capacity:412,tiering:terrace}];
    const editor=openEditor(sections);
    const saved=structuredClone(editor.serialize());
    assert.deepEqual(saved[0].tiering,terrace);
    const {model}=studioFromHall(hall(saved));
    assert.deepEqual(model.objects[0].tiering,terrace);
    assert.equal(model.objects[0].source.capacity,412);
});
