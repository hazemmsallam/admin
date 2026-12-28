import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planRoomBands} from '../../main/resources/static/js/hall-room-plan.js';

const line = [{x:-16,z:-22},{x:16,z:-22},{x:16,z:22},{x:-16,z:22}];
const stage = {x:0, z:-20, r:0, front:2, reach:3, w:10};
const plan = (rows, flags = {}, position = stage) =>
    planRoomBands(line, position, {rows, cols:3, per:5, ...flags}, .95, 1.4);

test('side terraces rise towards opposite walls and the balcony clears the rear', () => {
    const {bands, height} = plan('line', {side:true, rear:true, balc:true});
    const first = zone => bands.find(b => b[0] === zone);
    const left = first('left')[8], right = first('right')[8];
    assert.ok(left(0, 3)[0] < left(0, 0)[0]);
    assert.ok(right(0, 3)[0] > right(0, 0)[0]);
    const rear = first('rear'), balcony = first('balc');
    assert.equal(balcony[6], rear[6] + (rear[5] - 1)*rear[7] + 3.4);
    assert.equal(height, balcony[6] + 4*balcony[7]);
});

test('rings track a moved stage and double the sector count', () => {
    const moved = {...stage, x:2, z:3, r:Math.PI/2};
    const {bands, arcRadius} = plan('ring', {}, moved);
    assert.equal(bands.filter(b => b[1] === 0).length, 6);
    const at = bands[0][8];
    for (const m of [-7, 0, 7]) {
        const [x,z] = at(m, 3);
        assert.ok(Math.abs(Math.hypot(x-moved.x, z-moved.z) - arcRadius - 3) < 1e-9);
    }
});

test('curved rows and linear rows share the front clearance', () => {
    assert.deepEqual(plan('curve').bands[0][8](0,0), plan('line').bands[0][8](0,0));
});
