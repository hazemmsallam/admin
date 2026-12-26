(()=>{
const $=id=>document.getElementById(id),seats=window.seatBlockPlan,selected=new Set();
const ar=document.documentElement.lang==='ar'||document.documentElement.dir==='rtl',tr=(en,a)=>ar?a:en;
if(ar)document.querySelectorAll('[data-ar]').forEach(e=>e.textContent=e.dataset.ar);
const zone=$('zone'),block=$('block'),row=$('row'),search=$('searchSeat'),form=$('blockForm');
let matches=[],limit=180;
const key=s=>String(s.sectionId??'-'),bk=s=>s.block||'-',rk=s=>JSON.stringify([bk(s),s.row]);
function options(el,items,title){
 el.replaceChildren(new Option(title,''));
 for(const [id,name] of new Map(items))el.add(new Option(name,id));
}
options(zone,seats.map(s=>[key(s),s.section]),tr('Choose section','اختر القسم'));
function counts(){
 const closed=matches.filter(s=>selected.has(s.id)&&s.blocked).length;
 $('selectedSeats').textContent=tr('Selected ','المحدّد ')+selected.size+' · '+tr('Closed ','مغلق ')+closed;
 form.querySelector('[value="true"][name="blocked"]').disabled=selected.size===closed;
 form.querySelector('[value="false"][name="blocked"]').disabled=!closed;
}
function render(){
 const list=$('chairs');list.replaceChildren();
 for(const s of matches.slice(0,limit)){
  const label=document.createElement('label'),box=document.createElement('input');
  label.style.cssText='display:flex;align-items:center;gap:7px;padding:10px;border-radius:8px;border:1px solid var(--line);cursor:pointer';
  box.type='checkbox';box.style.width='auto';box.checked=selected.has(s.id);box.disabled=s.occupied;
  const status=s.occupied?tr('Held / sold','محجوز'):s.blocked?tr('Closed','مغلق'):tr('Open','غير مغلق');
  if(s.blocked)label.style.background='rgba(230,90,90,.19)';
  if(s.occupied)label.style.opacity='.55';
  label.append(box,s.label+' · '+status);
  box.onchange=()=>{if(box.checked)selected.add(s.id);else selected.delete(s.id);counts()};
  list.append(label);
 }
 $('more').hidden=matches.length<=limit;
 $('summary').textContent=tr('Matches ','النتائج ')+matches.length+' · '+tr('Closed ','المغلقة ')+matches.filter(s=>s.blocked).length+' · '+tr('Held / sold ','محجوز أو مباع ')+matches.filter(s=>s.occupied).length;
 counts();
}
function update(source){
 selected.clear();limit=180;
 if(source!==search)search.value='';
 let group=seats.filter(s=>key(s)===zone.value);
 if(source===zone)options(block,group.map(s=>[bk(s),s.blockName]),tr('All blocks','كل البلوكات'));
 if(block.value)group=group.filter(s=>bk(s)===block.value);
 if(source===zone||source===block)options(row,group.map(s=>[rk(s),(block.value?'':s.blockName+' · ')+s.row]),tr('All rows','كل الصفوف'));
 matches=group.filter(s=>(!row.value||rk(s)===row.value)&&s.label.toLowerCase().includes(search.value.trim().toLowerCase()));
 render();
}
for(const el of [zone,block,row,search])el.oninput=()=>update(el);
$('more').onclick=()=>{limit+=180;render()};
$('allSeats').onclick=()=>{for(const s of matches)if(!s.occupied)selected.add(s.id);render()};
$('clearSeats').onclick=()=>{selected.clear();render()};
form.onsubmit=e=>{
 const closing=e.submitter?.value==='true';
 const ids=matches.filter(s=>selected.has(s.id)&&!s.occupied&&s.blocked!==closing).map(s=>s.id);
 if(!ids.length||!confirm((closing?tr('Close seats','إغلاق المقاعد'):tr('Reopen seats','إعادة فتح المقاعد'))+' ('+ids.length+') — '+zone.selectedOptions[0].text+'?')){e.preventDefault();return}
 $('payload').value=ids.join(',');
};
update(zone);
})();