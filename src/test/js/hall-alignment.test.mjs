import test from 'node:test';
import assert from 'node:assert/strict';
import {aroundLabel,hallGuides,sectionFrames,snapRadius} from '../../main/resources/static/js/hall-alignment.js';

const room={x:-20,z:-10,w:30,h:30};
const disc={x:-8,z:2,w:6,h:6};

test('a centred stage aligns on both axes even if the room origin is offset',()=>{
    const {lines}=hallGuides(room,disc);
    assert.equal(lines.length,6);
    assert.deepEqual(lines.filter(l=>l.aligned),lines.filter(l=>l.middle));
    assert.deepEqual(lines[0].a,[-5,-10]);
    assert.deepEqual(lines[0].b,[-5,20]);
    const split=aroundLabel(lines,-5,5,2);
    assert.equal(split.length,8);
    assert.equal(split.filter(l=>l.aligned).length,4);
    assert.deepEqual(split[0].b,[-5,3]);
    assert.deepEqual(split[1].a,[-5,7]);
});

test('snap only within the per-axis radius, never when free movement is requested',()=>{
    const active={...disc,x:-7.9,z:2.2};
    const free=hallGuides(room,active);
    assert.equal(free.dx,0);
    assert.equal(free.dz,0);
    assert.ok(free.lines.every(l=>!l.aligned));
    const snap=hallGuides(room,active,[],{x:snapRadius(40),z:snapRadius(50)});
    assert.ok(Math.abs(snap.dx+.1)<1e-9);
    assert.equal(snap.dz,0);
    assert.equal(snapRadius(1),.35);
    assert.equal(snapRadius(100),.06);
});

test('edges and centres match different reference objects and exclude the dragged item',()=>{
    const active={x:1,z:2,w:2,h:4};
    const peers=[active,{x:2,z:15,w:1,h:1},{x:-14,z:3,w:1,h:2}];
    const lines=hallGuides(room,active,peers).lines.filter(l=>l.aligned);
    assert.deepEqual(lines.map(l=>l.middle),[false,true]);
    assert.deepEqual(lines[0].a,[3,-10]);
    assert.deepEqual(lines[1].a,[-20,4]);
});

test('surface guides ignore all sections moving on that surface, section guides include siblings',()=>{
    const a={zone:'left',key:'1',surface:{handles:[[-10,-4],[0,5]]},polygon:[[-10,-4],[-6,5]]};
    const b={...a,key:'2',polygon:[[-6,-4],[0,5]]};
    const c={zone:'right',key:'3',surface:{handles:[[1,-4],[9,5]]},polygon:[[1,-4],[9,5]]};
    const surface=sectionFrames([a,b,c],b,true);
    assert.equal(surface.active.w,10);
    assert.equal(surface.peers.length,1);
    const section=sectionFrames([a,b,c],b,false);
    assert.equal(section.active.w,6);
    assert.equal(section.peers.length,2);
    const withStage=sectionFrames([a,b,c],b,true,[[-2,6],[2,9]]);
    assert.deepEqual(withStage.peers.at(-1),{x:-2,z:6,w:4,h:3});
});
