// This state lives only while the tool is open. Simulated availability never
// enters a layout, an undo snapshot or a booking request.
class AssignmentPreviewTool {
    constructor(seats,preview,render,commit){
        this.seats=new Map(seats.map(s=>[s.key,s]));
        this.quantity=Math.min(3,seats.length);
        this.preview=preview;
        this.render=render;
        this.commit=commit;
        this.unavailable=new Set();
        this.picked=[];
        this.block=1;
        this.position=1;
        this.revision=0;
        this.invalidate();
    }
    invalidate(){
        this.revision++;
        this.busy=false;
        this.places=new Map();
        this.result=null;
        this.suggested=new Set();
        this.message='';
    }
    panel(esc){
        const action=(id,title,kind='border',off=false)=>'<button data-trial="'+id+'" class="'+kind+'" '+(off?'disabled':'')+'>'+title+'</button>';
        const field=(id,title,value,max)=>'<label>'+title+'<input type="number" data-trial-field="'+id+'" value="'+value+'" min="1" max="'+max+'"></label>';
        const manual=[...this.seats.values()].filter(s=>s.assignmentBlock);
        const count=this.seats.size-this.unavailable.size;
        let html='<section class="trial"><div class="layouts">'+
            action('simulate','Simulate',this.editing?'':'active')+action('correct','Set blocks',this.editing?'active':'')+'</div>';
        if(this.editing){
            html+='<p>Click chairs in physical order in one row or table. Use a different block across an aisle. Other chairs stay automatic.</p>'+
                '<div class="row">'+field('block','Block',this.block,5000)+field('position','First position',this.position,5000)+'</div>'+
                '<ol>'+this.picked.map((key,i)=>'<li><strong translate="no">'+esc(this.seats.get(key).label)+'</strong> · Position '+(this.position+i)+'</li>').join('')+'</ol>'+
                action('set','Apply physical order','primary',!this.picked.length)+
                action('clear','Clear selection','border',!this.picked.length)+
                action('reset','Return selection to auto','border',!this.picked.length)+
                '<p>'+manual.length+' chairs with manual positions in this section.</p>'+
                (manual.length?action('resetAll','Reset section to auto','danger'):'');
        }else{
            html+='<p>Click seats to mark them unavailable for this simulation. No reservation is made.</p>'+
                '<div class="row">'+field('quantity','Seats to assign',this.quantity,count)+'<span>'+count+' available</span></div>'+
                action('run',this.busy?'Checking…':this.result?'Try again':'Preview assignment','primary',this.busy||!count)+
                '<p class="trial-key"><i></i>Suggested <i></i>Unavailable · '+this.unavailable.size+'</p>'+
                (this.unavailable.size?action('release','Clear simulated holds'):'');
            if(this.result){
                const messages={TOGETHER:'Together',SAME_ROW:'Split in one row',SAME_TABLE:'Same table, split seats',NEARBY:'Split across groups'};
                html+='<section class="trial-result" aria-live="polite"><strong>'+messages[this.result.strategy]+'</strong><ul>'+
                    this.result.selected.map(label=>{
                        const p=this.places.get(label);
                        return '<li><b translate="no">'+esc(label)+'</b> · '+(p.table?'Table':'Block '+p.block)+' · Pos '+p.position+'</li>';
                    }).join('')+'</ul></section>';
            }
        }
        if(this.message)html+='<p role="alert">'+esc(this.message)+'</p>';
        return html+'</section>';
    }
    color(key){
        if(this.editing){
            if(this.picked.includes(key))return '#eb7206';
            if(this.seats.get(key)?.assignmentBlock)return '#6248d5';
        }else{
            if(this.unavailable.has(key))return '#c3344b';
            if(this.suggested.has(this.seats.get(key)?.label))return '#00885d';
        }
        return null;
    }
    title(key){
        const seat=this.seats.get(key);
        if(!seat)return '';
        const p=this.places.get(seat.label);
        const block=p?.block??seat.assignmentBlock;
        const position=p?.position??seat.assignmentPosition;
        return seat.label+(block?' · Block '+block+' · Position '+position:'');
    }
    field(id,value){
        this[id]=Number(value);
        this.invalidate();
    }
    clickSeat(key){
        this.invalidate();
        if(this.editing){
            if(this.picked.includes(key))this.picked=this.picked.filter(k=>k!==key);
            else if(this.picked.length&&this.seats.get(this.picked[0]).row!==this.seats.get(key).row)
                this.message='Finish this row or clear the selection first.';
            else this.picked.push(key);
        }else if(this.unavailable.has(key))this.unavailable.delete(key);
        else this.unavailable.add(key);
        this.render();
    }
    async action(id){
        this.invalidate();
        const version=this.revision;
        try{
            if(id==='run'){
                if(!Number.isInteger(this.quantity)||this.quantity<1||this.quantity>this.seats.size-this.unavailable.size)
                    throw Error('Choose a quantity within the simulated available seats.');
                this.busy=true;
                this.render();
                const result=await this.preview(this.quantity,[...this.unavailable].map(key=>this.seats.get(key).label));
                if(this.revision!==version)return;
                this.places=new Map(result.places.map(p=>[p.label,p]));
                this.suggested=new Set(result.selected);
                this.result=result;
            }else if(id==='correct'||id==='simulate'){
                this.editing=id==='correct';
                this.picked=[];
            }else if(id==='release')this.unavailable.clear();
            else if(id==='clear')this.picked=[];
            else if(['reset','resetAll','set'].includes(id)){
                const resetMessage='Reset all manual positions in this section?';
                if(id==='resetAll'&&!window.confirm(window.AdminLanguage?.t(resetMessage)??resetMessage))return;
                const updates=this.changes(id);
                this.commit(updates);
                for(const [key,patch] of updates)Object.assign(this.seats.get(key),patch);
                this.picked=[];
                this.message='';
            }
        }catch(error){
            if(this.revision!==version)return;
            this.message=error.message;
        }
        this.busy=false;
        this.render();
    }
    changes(id){
        const updates=new Map();
        if(id==='set'){
            if(![this.block,this.position].every(n=>Number.isInteger(n)&&n>=1&&n<=5000)||
                this.position+this.picked.length-1>5000)throw Error('Use a block and positions from 1 to 5,000.');
            const row=this.seats.get(this.picked[0]).row;
            for(const s of this.seats.values()){
                if(s.row===row&&s.assignmentBlock===this.block&&!this.picked.includes(s.key)&&
                    s.assignmentPosition>=this.position&&s.assignmentPosition<this.position+this.picked.length)
                    throw Error('Position '+s.assignmentPosition+' already belongs to '+s.label+'.');
            }
            this.picked.forEach((key,i)=>updates.set(key,{assignmentBlock:this.block,assignmentPosition:this.position+i}));
        }else{
            for(const [key,s] of this.seats)
                if(s.assignmentBlock&&(id==='resetAll'||this.picked.includes(key)))updates.set(key,{assignmentBlock:0,assignmentPosition:0});
        }
        return updates;
    }
}
if(typeof module!=='undefined')module.exports=AssignmentPreviewTool;
