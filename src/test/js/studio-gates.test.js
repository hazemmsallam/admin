const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../../main/resources/static/venue-studio.js'),'utf8');
const draw=vm.runInNewContext(source.slice(source.indexOf('function studioGateMarkup'),source.indexOf('function draw()'))+
    '\nstudioGateMarkup',{esc:s=>s.replaceAll('<','&lt;')});
const gate=(type,label=type)=>draw({name:label,source:{objectType:type},w:90,h:20},'#334455');

test('gate pieces connect and remain clickable without painting technical labels',()=>{
    assert.match(gate('GATE_LINE'),/M0 10H90/);
    assert.match(gate('GATE_RECESS'),/M0 0V20H90V0/);
    for(const type of ['GATE','GATE_LINE','GATE_RECESS']){
        assert.doesNotMatch(gate(type),/<text|GATE/);
        assert.match(gate(type),/fill="transparent"/);
    }
    assert.match(gate('ENTRANCE','VIP <West>'),/↑ VIP &lt;West>/);
});

function editor(){
    const elements={};
    const get=id=>elements[id]??={style:{},clientWidth:900,clientHeight:800,
        setAttribute(){},setPointerCapture(){},getScreenCTM(){return {inverse(){}};},
        after(button){elements.apply=button;},addEventListener(){}};
    const document={getElementById:get,createElement:get,querySelector:get,querySelectorAll:()=>[],addEventListener(){}};
    const context=vm.createContext({document,window:{},URLSearchParams,location:{search:''},
        setTimeout(){},clearTimeout(){},structuredClone,ResizeObserver:class{observe(){}},
        DOMPoint:class{constructor(x,y){this.x=x;this.y=y;}matrixTransform(){return this;}}});
    for(const name of ['section-identity','table-generator','venue-designer','stadium-builder']){
        vm.runInContext(fs.readFileSync(require.resolve('../../main/resources/static/js/'+name+'.js'),'utf8'),context);
    }
    vm.runInContext(source.replace('new ResizeObserver(draw)',`
        preview3={repaint(){}};
        window.edit=editBridge;
        window.state=()=>({objects,current:current(),exportDraft});
        new ResizeObserver(draw)`),context);
    const target={closest:()=>null,dataset:{}};
    const button=(id,dataset={})=>({target:{closest:()=>({id,dataset})}});
    function place(gateType,dx,dy,three=false){
        if(three)get('editTools3').onclick(button('',{action:'gate'}));
        else get('tools').onclick(button('',{tool:'gate'}));
        assert.match(get('inspector').innerHTML,/Entrance label.*Gate line.*Gate recess.*Gate/);
        get('inspector').onclick(button('',{gateType}));
        if(three){
            context.window.edit.start({target},()=>({x:450,y:440}));
            context.window.edit.move({target},()=>({x:450+dx,y:440+dy}));
            context.window.edit.end();
        }else{
            get('map').onpointerdown({target,clientX:450,clientY:440});
            get('map').onpointermove({target,clientX:450+dx,clientY:440+dy});
            get('map').onpointerup();
        }
        return context.window.state().current;
    }
    return {place,get,button,state:context.window.state};
}

test('entrance clicks insert the four physical types, preserving empty labels and defaults',()=>{
    const {place,get,button,state}=editor();
    for(const [type,w,h,height] of [['ENTRANCE',240,48,120],['GATE_LINE',180,20,6],
            ['GATE_RECESS',128,60,6],['GATE',100,80,120]]){
        const obj=place(type,0,0);
        assert.deepEqual([obj.source.objectType,obj.w,obj.h,obj.source.objectHeight],[type,w,h,height]);
        assert.equal(obj.source.label,type==='ENTRANCE'?'Entrance':null);
        assert.doesNotMatch(get('layers').innerHTML+get('inspector').innerHTML,/GATE_LINE|GATE_RECESS|GATE|ENTRANCE/);
        get('inspector').onclick(button('copy'));
        const copy=state().current;
        assert.equal(copy.source.objectType,type);
        assert.notEqual(copy.source.slotKey,obj.source.slotKey);
        if(type!=='ENTRANCE')assert.equal(copy.source.label,null);
    }
    const exported=state().exportDraft().layoutObjects;
    assert.equal(exported.filter(x=>x.objectType==='GATE_LINE'&&x.label===null).length,2);
});

test('dragging on the 3D floor and the 2D canvas creates correctly oriented lines with 20px depth',()=>{
    const {place}=editor();
    for(const three of [true,false]){
        const line=place('GATE_LINE',150,0,three);
        assert.deepEqual([line.w,line.h,line.angle],[150,20,0]);
        const vertical=place('GATE_LINE',0,160,three);
        assert.deepEqual([vertical.w,vertical.h,vertical.angle],[160,20,90]);
        const recess=place('GATE_RECESS',111,35,three);
        assert.deepEqual([recess.w,recess.h],[111,35]);
    }
});
