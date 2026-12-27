const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function row(id, seated, overridden, price) {
    const fields = {
        '[data-override]':{checked:overridden},
        '[data-selling]':{options:{length:seated ? 2 : 1}, value:'WHOLE_TABLE'},
        '[data-ticket]':{value:'PER_TABLE'},
        '[data-price]':{value:price, dataset:{default:'30'}}
    };
    for(const field of Object.values(fields)) field.addEventListener = (name, callback) => field[name] = callback;
    return {dataset:{tableId:id}, querySelector:s=>fields[s]};
}

test('only explicit overrides are sent, individual seats drop a stale price and use per-seat tickets', async () => {
    const inherited = row(2, true, false, '');
    const changed = row(3, true, true, '120');
    const chairless = row(4, false, true, '');
    const restore = row(5, true, true, '75');
    const form = {
        querySelector:()=>({disabled:true}), querySelectorAll:()=>[inherited,changed,chairless,restore],
        addEventListener:(name,fn)=>form[name]=fn
    };
    let sent;
    const context=vm.createContext({
        document:{getElementById:()=>form,querySelector:()=>({content:'csrf'})}, location:{reload(){}},
        fetch:async (url,options)=>{
            sent=options;
            return {ok:true,headers:{get:()=>'application/json'},json:async()=>[]};
        }
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../../main/resources/static/js/table-sales.js'),'utf8'),context);
    assert.ok(chairless.querySelector('[data-selling]').disabled);
    assert.ok(chairless.querySelector('[data-ticket]').disabled);
    const selling=changed.querySelector('[data-selling]');
    selling.value='INDIVIDUAL_SEATS';
    selling.change();
    const clear=restore.querySelector('[data-override]');
    clear.checked=false;
    clear.change();
    await form.submit({preventDefault(){}});
    assert.equal(sent.method,'PUT');
    assert.deepEqual(JSON.parse(sent.body).tables,[
        {tableId:3,sellingMode:'INDIVIDUAL_SEATS',ticketMode:'PER_SEAT',price:null},
        {tableId:4,sellingMode:'WHOLE_TABLE',ticketMode:'PER_TABLE',price:null}
    ]);
});
