// Numbering is computed on a draft. The physical slot (source.slotKey or c)
// never changes when a ticket number, label or position is edited.
const SeatEditor=(()=>{
    'use strict';
    const number=s=>s.number??s.c;
    const label=s=>s.customLabel||s.label;
    const x=s=>s.x+s.w/2,y=s=>s.y+s.h/2;
    function rowsOf(seats){
        const groups=new Map();
        for(const s of seats){
            if(s.tableNum!=null)throw Error('Use table numbering for chairs at a table.');
            if(!groups.has(s.rowLabel))groups.set(s.rowLabel,[]);
            groups.get(s.rowLabel).push(s);
        }
        return Array.from(groups.values());
    }
    // Infer padding only when the existing suffix really is the ticket number.
    function style(s){
        const text=label(s),suffix=/\d+$/.exec(text)?.[0];
        if(!suffix||Number(suffix)!==number(s))return {template:'{row}-{n}',digits:1};
        let prefix=text.slice(0,-suffix.length);
        if(prefix.startsWith(s.rowLabel))prefix='{row}'+prefix.slice(s.rowLabel.length);
        else if(prefix.endsWith('-'+s.rowLabel+'-'))prefix=prefix.slice(0,-s.rowLabel.length-1)+'{row}-';
        return {template:prefix+'{n}',digits:suffix.startsWith('0')?suffix.length:1};
    }
    function format(s,n,{template,digits,section=''}){
        if(!Number.isInteger(n)||n<1||n>100000)throw Error('Use seat numbers from 1 to 100,000.');
        if(!Number.isInteger(digits)||digits<1||digits>6)throw Error('Use 1–6 digits.');
        if(!template.includes('{n}'))throw Error('Include {n} in the label pattern.');
        const value=template.trim().replace(/\{section\}|\{row\}|\{n\}/g,t=>t==='{section}'?section:t==='{row}'?s.rowLabel:String(n).padStart(digits,'0'));
        if(value.length>16)throw Error('Shorten the pattern. Seat labels allow 16 characters.');
        return value;
    }
    // A column is an ordinal within each physical row, even on a fan.
    function column(seats,anchor,fromRight=false){
        const rows=rowsOf(seats);
        for(const row of rows)row.sort((a,b)=>(fromRight?-1:1)*(x(a)-x(b)||y(a)-y(b)));
        const i=rows.find(row=>row.includes(anchor))?.indexOf(anchor);
        return i==null?[]:rows.map(row=>row[i]).filter(Boolean);
    }
    function plan(seats,rule,anchor){
        if(!seats.length)throw Error('Select seats to number.');
        if(![1,-1].includes(rule.step))throw Error('Choose ascending or descending numbers.');
        const order={
            left:(a,b)=>x(a)-x(b)||y(a)-y(b),right:(a,b)=>x(b)-x(a)||y(b)-y(a),
            top:(a,b)=>y(a)-y(b)||x(a)-x(b),bottom:(a,b)=>y(b)-y(a)||x(b)-x(a),
            number:(a,b)=>number(a)-number(b),reverse:(a,b)=>number(b)-number(a)
        }[rule.order];
        if(!order)throw Error('Choose a seat direction.');
        const rows=rowsOf(seats).map(row=>({
            seats:row.sort(order),index:row.find(s=>s.source?.rowIndex!=null)?.source.rowIndex,
            depth:row.reduce((sum,s)=>sum+y(s),0)/row.length
        }));
        rows.sort((a,b)=>(a.index!=null&&b.index!=null?a.index-b.index:0)||a.depth-b.depth);
        if(rule.rowOrder==='back')rows.reverse();
        const ranked=rows.flatMap(({seats})=>seats.map((seat,column)=>({seat,column})));
        // Stable sort keeps row order within a column and skips missing slots
        // in shorter rows. Works for fans and staggered blocks as well as grids.
        if(rule.scope==='continuous'&&rule.axis==='columns')ranked.sort((a,b)=>a.column-b.column);
        if(anchor&&rule.scope==='continuous'){
            const start=ranked.findIndex(p=>p.seat===anchor);
            if(start<0)throw Error('Pick a seat in this section.');
            ranked.push(...ranked.splice(0,start));
        }
        return ranked.map(({seat,column},i)=>{
            const n=rule.first+(rule.scope==='row'?column:i)*rule.step;
            return {seat,number:n,label:format(seat,n,rule)};
        });
    }
    // Validate the final state, so an exchange of two numbers is atomic.
    // Labels identify seats across the hall. Numbers only need to be unique
    // within a particular section and row.
    function validate(changes,section,otherLabels,display=label){
        const changing=new Set(changes.map(p=>p.seat));
        const key=(s,n)=>JSON.stringify([s.rowLabel.toUpperCase(),n]);
        const labels=new Set(otherLabels.map(l=>l.toUpperCase())),numbers=new Set();
        for(const s of section)if(!changing.has(s)){
            labels.add(display(s).toUpperCase());
            if(s.tableNum==null)numbers.add(key(s,number(s)));
        }
        for(const {seat,number:n,label:value} of changes){
            if(!Number.isInteger(n)||n<1||n>100000)throw Error('Use seat numbers from 1 to 100,000.');
            if(!value.trim()||value.length>16)throw Error('Enter a seat label of 1–16 characters.');
            if(labels.has(value.toUpperCase()))throw Error('Label '+value+' is already in use. Change the pattern or range.');
            if(seat.tableNum==null&&numbers.has(key(seat,n)))throw Error('Number '+n+' is taken in row '+seat.rowLabel+'.');
            labels.add(value.toUpperCase());
            numbers.add(key(seat,n));
        }
    }
    // Only close gaps created by this removal. Keep pre-existing gaps and
    // the existing direction. The default delete action changes no numbers.
    function closeGaps(section,removed){
        const gone=new Set(removed),changes=[];
        for(const row of rowsOf(section.filter(s=>s.tableNum==null))){
            let skipped=0;
            const styles=new Map();
            for(const seat of row.sort((a,b)=>number(a)-number(b))){
                const pattern=style(seat);
                // Crossing 10 → 9 in a two-digit row should produce 09.
                pattern.digits=Math.max(styles.get(pattern.template)||1,pattern.digits);
                styles.set(pattern.template,pattern.digits);
                if(gone.has(seat)){skipped++;continue;}
                if(!skipped)continue;
                const n=number(seat)-skipped;
                changes.push({seat,number:n,label:format(seat,n,pattern)});
            }
        }
        return changes;
    }
    // Interpolate along the selected path without flattening an arc or
    // moving the two end chairs. The editor verifies the new footprints.
    function distribute(seats){
        if(seats.length<3||rowsOf(seats).length!==1)throw Error('Select at least three seats in one row.');
        const row=seats.slice().sort((a,b)=>number(a)-number(b));
        const distance=[0];
        for(let i=1;i<row.length;i++){
            const a=row[i-1],b=row[i];
            distance.push(distance[i-1]+Math.hypot(x(b)-x(a),y(b)-y(a)));
        }
        const step=distance.at(-1)/(row.length-1);
        let j=1;
        return row.slice(1,-1).map((seat,i)=>{
            const d=step*(i+1);
            while(j<row.length-1&&distance[j]<d)j++;
            const a=row[j-1],b=row[j],t=(d-distance[j-1])/(distance[j]-distance[j-1]||1);
            return {seat,dx:Math.round(x(a)+t*(x(b)-x(a))-x(seat)),dy:Math.round(y(a)+t*(y(b)-y(a))-y(seat))};
        });
    }
    return {column,number,style,format,plan,validate,closeGaps,distribute};
})();
if(typeof module!=='undefined')module.exports=SeatEditor;
