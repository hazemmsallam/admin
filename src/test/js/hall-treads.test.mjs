import test from 'node:test';
import assert from 'node:assert/strict';
import {readLayout,layoutEntries} from '../../main/resources/static/js/hall-shared.js';
import {hallPayload} from '../../main/resources/static/js/hall-builder-layout.js';

const line=[[-8,-2],[8,-2],[8,14],[-8,14]].map(([x,z])=>({x,z,b:0}));
const save=(e,room=line)=>hallPayload({hall:{},ring:room,line:room,stage:{r:0,form:'none'},
    names:{rear:'Bank'},state:{rows:e.radius?'curve':'line',info:{}},entries:[e],spots:[],colors:{off:[0,1],num:[0,1]}});
const surface={key:'r',zone:'rear',name:'Rear',kind:'off',rows:4,y0:1,rise:.3,tablePlaces:[],places:[],rowNumbers:[],
    column:0,band:0,start:0,end:4,range:()=>[-5,5],lim:()=>[-5,5],at:(m,d)=>[m,d]};

test('a clipped arc keeps its original centre and empty levels, including on refill',()=>{
    const radius=10,range=d=>[-.6*(radius+d),.6*(radius+d)];
    const data=save({...surface,radius,range,lim:range,at:(m,d)=>{
        const r=radius+d;
        return [r*Math.sin(m/r),r*Math.cos(m/r)];
    }},line.map(p=>({...p,z:Math.min(12,p.z)})));
    assert.equal(data.stands[0].type,'CURVED_TIERED');
    data.sections[0].id=1;
    const layout=readLayout(data),state=layout.state;
    state.kindOf['p1-0-0']='num';
    const [e]=layoutEntries(layout,state);
    assert.ok(e.places.length>10);
    assert.equal(e.linked.prof.level([0,11.5]),1);
    assert.equal(e.linked.prof.level([0,13.5]),3);
    e.places.forEach(([x,y,z,angle],i)=>{
        const row=e.rowNumbers[i];
        assert.ok(Math.abs(Math.hypot(x,z)-(radius+row+.5))<1e-6);
        assert.ok(Math.abs(x*Math.cos(angle)-z*Math.sin(angle))<1e-6);
        assert.ok(x*Math.sin(angle)+z*Math.cos(angle)<0);
        assert.equal(e.linked.prof.level([x,z]),row);
    });
});
test('drop an unassigned offcut under a square metre, keep it if explicitly partitioned',()=>{
    const room=[[-6,-2],[6,-2],[6,6],[4.8,6],[4.8,-1],[1,-1],[1,6],[-6,6]].map(([x,z])=>({x,z,b:0}));
    assert.equal(save({...surface,lim:()=>[-5,0]},room).stands.length,1);
    assert.equal(save({...surface},room).stands.length,2);
});
