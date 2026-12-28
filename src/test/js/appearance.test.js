const test = require('node:test');
const assert = require('node:assert/strict');
const {venueLayout, presets, effective, sameProfile} = require('../../main/resources/static/js/appearance.js');

test('the Inside preview receives room walls before the first sellable section exists', () => {
    const scene={outline:[{x:20,y:20},{x:600,y:20},{x:600,y:400},{x:20,y:400}],height:7,props:[]};
    for(const sections of [[],[{id:1,bookingMode:'EMPTY'}]]){
        const layout=venueLayout({hallDesign:{scene},sections},presets.original);
        assert.deepEqual(layout.sections,[]);
        assert.equal(layout.layoutObjects.at(-1).viewerData.hallScene,scene);
    }
});

test('one physical stand retains both sales sections in the live preview', () => {
    const stand = {key:'rear',name:'Rear',points:[],tiering:{mode:'TIERED',rise:8}};
    const layout = venueLayout({stands:[stand],sections:[{id:7},{id:8}],seats:[
        {id:12, label:'R2', standKey:'rear', sectionId:7},
        {id:4, label:'R1', standKey:'rear', sectionId:8}
    ]}, presets.original);
    assert.deepEqual(layout.layoutObjects.at(-1).viewerData.stands, [{...stand,seatIds:[4,12]}]);
    assert.deepEqual(layout.seats.map(s => s.sectionKey), ['section:7', 'section:8']);
});

test('the adverts stay in the preview when the first stand is sold as general admission', () => {
    const points = [{x:0,y:0},{x:9,y:0},{x:9,y:9}], stadiumMedia = {images:['a'], youtubeId:null};
    const stand = key => ({key, name:key, points, tiering:{mode:'TIERED',rise:8}});
    const hall = {stands:[stand('ga'),stand('vip')], stadiumMedia, sections:[
        {id:1, bookingMode:'GENERAL_ADMISSION', surfaceKey:'ga', points},
        {id:2, bookingMode:'SEATED', surfaceKey:'vip', points}
    ], seats:[{id:5, label:'A-1', standKey:'vip', sectionId:2}]};
    const stands = venueLayout(hall, presets.original).layoutObjects.at(-1).viewerData.stands;
    assert.deepEqual(stands.map(s => [s.key, s.stadiumMedia]), [['vip', stadiumMedia]]);
    assert.equal(hall.stands[1].stadiumMedia, undefined);
});

test('the adverts travel with the first section of a stadium that is general admission alone', () => {
    const points = [{x:0,y:0},{x:9,y:0},{x:9,y:9}], stadiumMedia = {images:['a'], youtubeId:null};
    const stand = key => ({key, name:key, points, tiering:{mode:'TIERED',rise:8}});
    const hall = {stands:[stand('east'),stand('west')], stadiumMedia, seats:[], sections:[
        {id:1, bookingMode:'GENERAL_ADMISSION', surfaceKey:'east', points},
        {id:2, bookingMode:'GENERAL_ADMISSION', surfaceKey:'west', points}
    ]};
    const layout = venueLayout(hall, presets.original);
    assert.equal(layout.layoutObjects.at(-1).viewerData.stands, undefined);
    assert.deepEqual(layout.sections.map(s => s.stadiumMedia), [stadiumMedia, undefined]);
    assert.equal(hall.sections[0].stadiumMedia, undefined);
    assert.equal(venueLayout({...hall, stadiumMedia:null}, presets.original).sections[0].stadiumMedia, undefined);
});

test('viewer bridge keeps exact tier keys, stage, seat and table identity', () => {
    const tier = {mode:'TIERED', setting:'INDOOR', rise:8};
    const terrace = {mode:'TERRACE', heights:{1:20}};
    const hall = {
        venueStyle:'NIGHT-GOLD', layoutWidth:456, layoutHeight:321,
        stagePoints:[{x:5,y:2},{x:10,y:5},{x:2,y:5}],
        sections:[
            {id:5,name:'East', bookingMode:'SEATED', tiering:tier},
            {id:8,name:'East', bookingMode:'GENERAL_ADMISSION', tiering:terrace},
            {id:10,name:'South', bookingMode:'SEATED', tiering:{mode:'AUTO'}}
        ],
        seats:[{id:3, label:'B-1', sectionId:5, tableKey:'alpha', layoutX:88, price:840}],
        layoutObjects:[{id:3, objectType:'TABLE', sectionId:5, tableKey:'alpha', sellingMode:'WHOLE_TABLE',
            label:'A', guestCapacity:1}, {objectType:'GATE', layoutZ:20}]
    };
    const layout = venueLayout(hall, presets.gala);
    assert.deepEqual(layout.stagePoints,hall.stagePoints);
    assert.equal(layout.layoutWidth,456);
    assert.equal(layout.seats[0].sectionKey,'section:5');
    assert.equal(layout.seats[0].seatId,3);
    assert.equal(layout.seats[0].rowLabel,'B');
    assert.equal(layout.seats[0].layoutX,88);
    assert.equal(layout.seats[0].price,undefined);
    assert.deepEqual(layout.tables,[{tableId:3, sectionId:5, label:'A', guestCapacity:1, seatIds:[3]}]);
    assert.equal(layout.layoutObjects[1].layoutZ,20);
    assert.deepEqual(layout.layoutObjects[2],{
        objectType:'SEATING_TIERS', layoutWidth:0, layoutDepth:0,
        viewerData:{sections:{'section:5':tier,'section:8':terrace}, appearance:presets.gala}
    });
    assert.equal(hall.layoutObjects.length,2);
});

test('discarding an override restores inheritance without conflating an explicit matching style', () => {
    const event = {inherited:presets.rose,settings:presets.concert};
    assert.equal(effective(event,event.settings),presets.concert);
    assert.equal(effective(event,null),presets.rose);
    assert.equal(effective({},null),presets.original);
    assert.equal(sameProfile(null,presets.original),false);
    assert.equal(sameProfile(presets.gala,{...presets.gala}),true);
    assert.equal(sameProfile(presets.gala,{...presets.gala,intensity:80}),false);
    for (const profile of Object.values(presets)) {
        assert.deepEqual(Object.keys(profile).sort(),['finish','intensity','lighting','stage','trim','upholstery']);
        assert.ok(Number.isInteger(profile.intensity) && profile.intensity >= 50 && profile.intensity <= 150);
    }
});
