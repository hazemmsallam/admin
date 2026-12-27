const test = require('node:test');
const assert = require('node:assert/strict');
const {stock, inventory, indexSnapshot, matches, placed, editable, groupFor, changes, reconcile} = require('../../main/resources/static/js/booking-live.js');

test('management keeps sections independent and excludes booked, held and bundled chairs', () => {
    const seat = {sectionId:2, status:'AVAILABLE', rowLabel:'A'};
    const seats = [
        {...seat, seatId:1}, {...seat, seatId:2, rowLabel:'B'}, {...seat, seatId:3, sectionId:3},
        {...seat, seatId:4, status:'RESERVED', blocked:true},
        {...seat, seatId:5, status:'RESERVED'}, {...seat, seatId:6, status:'BOOKED'},
        {...seat, seatId:7, bundle:{}}, {...seat, seatId:8}
    ];
    const owners = new Map([[8, 91]]);
    const allowed = seats.filter(s => editable(s, owners));
    assert.equal(stock(seats[3]), 'blocked');
    assert.deepEqual(allowed.map(s => s.seatId), [1,2,3,4]);
    assert.deepEqual(groupFor(allowed,'row',seats[0]).map(s => s.seatId), [1,4]);
    assert.deepEqual(groupFor(allowed,'section',null,2).map(s => s.seatId), [1,2,4]);
    assert.deepEqual(groupFor(allowed,'section',null,12), []);
    const chosen = new Map([[1,false],[2,false],[3,false],[4,true],[9,true]]);
    owners.set(2, 92);
    seats[2].blocked = true;
    reconcile(chosen, {seats:new Map(seats.map(s => [s.seatId,s])),owners});
    assert.deepEqual(changes(chosen), {close:[1], reopen:[4]});
});

test('a closed individual seat alongside whole tables never inflates the hold count', () => {
    const plan = {seated:true, totalSeats:1, sections:[], seats:[{seatId:1, blocked:true, status:'RESERVED'}],
        tables:[{sellingMode:'WHOLE_TABLE', seatIds:[], guestCapacity:2, status:'AVAILABLE'}]};
    assert.deepEqual(inventory(plan,[]),{capacity:3,sold:0,held:0,free:2,missing:0,blocked:1});
});

const map = {
    seated: true, totalSeats: 4, availableCount: 1, reservedCount: 1, bookedCount: 1, missingTicketCount: 1,
    seats: [
        {seatId: 14, label: 'L1', rowLabel: 'A', sectionName: 'VIP', sectionId: 9, status: 'BOOKED', layoutX: 0, layoutY: 0},
        {seatId: 15, label: 'R1', rowLabel: 'B', sectionName: 'VIP', sectionId: 10, status: 'RESERVED'},
        {seatId: 16, status: 'AVAILABLE', layoutX: null, layoutY: 10},
        {seatId: 17, status: 'RESERVED', ticketMissing: true}
    ],
    sections: [
        {id: 9, name: 'VIP', bookingMode: 'SEATED', capacity: 1, sold: 1},
        {id: 10, name: 'VIP', bookingMode: 'SEATED', capacity: 1, reserved: 1},
        {id: 11, name: 'Balcony', bookingMode: 'GENERAL_ADMISSION', capacity: 20, available: 14,
            sold: 4, reserved: 2, missingTicketCount: 0}
    ]
};
const bookings = [
    {bookingId: 7, bookingStatus: 'CONFIRMED', seatIds: [14], generalAdmission: [{sectionId: 11, quantity: 4}]},
    {bookingId: 75, bookingStatus: 'PENDING_PAYMENT', seatIds: [15], generalAdmission: [{sectionId: 11, quantity: 2}]}
];

test('distinguishes ticketless chairs from holds and keeps zero coordinates', () => {
    assert.deepEqual(map.seats.map(stock), ['booked', 'reserved', 'available', 'missing']);
    assert.deepEqual(map.seats.filter(placed).map(s => s.seatId), [14]);
});

test('whole tables count guests once and stay searchable with or without linked seats', () => {
    const table = {sectionId:9, sectionName:'VIP', sellingMode:'WHOLE_TABLE', seatIds:[]};
    const venue = {...map,
        seats:[{seatId:14, status:'RESERVED', label:'X1', sectionId:9}, {seatId:15, status:'BOOKED', label:'X2', sectionId:9}],
        sections:[{id:9, name:'VIP', bookingMode:'SEATED', capacity:0, sold:0, reserved:0, available:0, missingTicketCount:0}],
        tables:[
            {...table,tableId:71, label:'A', guestCapacity:6, status:'BOOKED'},
            {...table,tableId:72, label:'B', guestCapacity:1, status:'AVAILABLE', seatIds:[14]},
            {...table,tableId:73, label:'C', guestCapacity:1, status:'BOOKED', seatIds:[15]},
            {...table,tableId:74, label:'D', guestCapacity:3, status:'RESERVED', ticketMissing:true}
        ]
    };
    const orders=[{bookingId:1, seatIds:[], tableIds:[71], quantity:6},
                  {bookingId:2, seatIds:[15], tableIds:[73], quantity:1}];
    assert.deepEqual(inventory(venue,orders),{capacity:11,sold:7,held:0,free:1,missing:3});
    const data=indexSnapshot({map:venue,bookings:orders});
    assert.equal(data.tableOwners.get(71),1);
    assert.equal(data.areas.get(9).capacity,11);
    assert.equal(data.areas.get(9).sold,7);
    assert.equal(data.areas.get(9).missingTicketCount,3);
    assert.equal(stock(data.seats.get(14)),'available');
    assert.deepEqual(data.orders[0].locations,['VIP · Table A · 6 guests']);
    assert.deepEqual(data.orders[1].locations,['VIP · Table C · 1 guest']);
    assert.ok(matches(data.orders[0],'table a','',9,data.seats));
    assert.ok(matches(data.orders[1],'x2','',9,data.seats));
    assert.equal(venue.sections[0].capacity,0);
});

test('sums physical chairs once and adds the quantities of general admission sections', () => {
    assert.deepEqual(inventory(map, bookings), {capacity: 24, sold: 5, held: 3, free: 15, missing: 1});
    assert.deepEqual(inventory({...map, seated: false, totalSeats: 0, availableCount: 0, reservedCount: 0,
        bookedCount: 0, missingTicketCount: 0, seats: [], sections: [map.sections[2]]}, bookings),
        {capacity: 20, sold: 4, held: 2, free: 14, missing: 0});
});

test('unassigned general admission derives held and sold counts and never invents missing capacity', () => {
    const empty = {seated: false, seats: [], sections: [], totalSeats: 0, bookedCount: 0, reservedCount: 0,
        availableCount: 0, missingTicketCount: 0};
    const orders = [{bookingId: 4, bookingStatus: 'CONFIRMED', quantity: 6},
        {bookingId: 5, bookingStatus: 'PENDING_PAYMENT', quantity: 3}];
    assert.deepEqual(inventory(empty, orders, 100), {capacity: 100, sold: 6, held: 3, free: 91, missing: 0});
    assert.equal(inventory(empty, orders).free, null);
    assert.deepEqual(indexSnapshot({map: empty, bookings: orders}).orders[0].locations, ['General admission × 6']);
});

test('links mixed reservations to their exact chair and GA count without appending section IDs', () => {
    const {owners, orders} = indexSnapshot({map, bookings});
    assert.equal(owners.get(14), 7);
    assert.equal(owners.get(15), 75);
    assert.equal(owners.has(16), false);
    assert.deepEqual(orders[0].locations, ['VIP · Row A · L1', 'Balcony × 4']);
});

test('same-name sections are independent, with separate lookups by booking, row or location', () => {
    const {orders, seats} = indexSnapshot({map, bookings});
    const search = (q, status = '', id) => orders.filter(b => matches(b, q, status, id, seats)).map(b => b.bookingId);
    assert.deepEqual(search('vip'), [7, 75]);
    assert.deepEqual(search('', '', 9), [7]);
    assert.deepEqual(search('', '', 10), [75]);
    assert.deepEqual(search('#7'), [7]);
    assert.deepEqual(search('row a'), [7]);
    assert.deepEqual(search('r1'), [75]);
    assert.deepEqual(search('balcony', 'PENDING_PAYMENT', 11), [75]);
    assert.deepEqual(search('', 'CONFIRMED', 10), []);
});
