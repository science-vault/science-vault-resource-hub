(function(){
'use strict';
const base=new URL('.',document.currentScript.src),SYL={11:'https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0009/1232856/Physics-ATAR-Year-11-Syllabus-for-teaching-from-2026_.PDF',12:'https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0006/1114692/Physics-ATAR-Year-12-Syllabus-for-teaching-from2026.PDF'},cache=new Map();
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const answer=(label,v)=>'<details><summary>'+E(label)+'</summary><div class="solution">'+v+'</div></details>';
const section=(id,time,title,body)=>'<section id="'+id+'">'+(time?'<span class="timing">'+E(time)+'</span>':'')+'<h2>'+E(title)+'</h2>'+body+'</section>';
const nav=()=>'<nav class="qnav" aria-label="Lesson sections">'+[['goals','Learning goals'],['review','Daily review'],['concepts','Concept instruction'],['examples','Worked examples'],['practice','Worksheet'],['exam','Exam practice'],['exit','Exit ticket'],['resources','Resources']].map(a=>'<button type="button" data-qjump="'+a[0]+'">'+a[1]+'</button>').join('')+'</nav>';
function get(term,year){const key=year+'-'+term;if(!cache.has(key))cache.set(key,fetch(new URL('year'+year+'-t'+term+'.json?v=1',base)).then(r=>{if(!r.ok)throw Error('Content unavailable');return r.json()}).catch(e=>{cache.delete(key);throw e}));return cache.get(key)}
function text(n){return (n?.textContent||'').replace(/\s+/g,' ').trim()}
function source(raw){let el=document.createElement('div');el.innerHTML=raw;window.PhysicsQuality2027?.cleanup(el);
 let groups=[],current={title:'',key:'',nodes:[]};groups.push(current);
 for(let n of el.children){if(n.tagName==='H2'){current={title:text(n),key:(n.id||text(n)).toLowerCase(),nodes:[]};groups.push(current)}else current.nodes.push(n)}
 return {el,groups}
}
const serialize=ns=>ns.map(n=>n.outerHTML).join('');
const select=(gs,re)=>gs.find(g=>re.test(g.key));
function goal(g,check){if(!g)return '';let items=g.nodes.flatMap(n=>n.tagName==='UL'||n.tagName==='OL'?[...n.querySelectorAll('li')].map(text):n.tagName==='P'?[text(n)]:[]).filter(t=>t&&!/^we are learning to|by the end of this lesson/i.test(t));return items.length?(check?items.map(t=>'<label class="qcheck"><input type="checkbox"> '+E(t)+'</label>').join(''):'<ul>'+items.map(t=>'<li>'+E(t)+'</li>').join('')+'</ul>'):''}
function originalExamples(gs,exam=false){
 let selected=gs.filter(g=>exam?/worked-atar-style-exam|worked atar-style exam/i.test(g.key):/^(?:additional-)?worked-example|^worked example|^additional worked example|check-your-understanding/i.test(g.key));
 return selected.map((g,i)=>{let n=g.nodes,idx=n.findIndex(x=>/^(?:worked solution|guided solution|step\s*1\b|model answer|reasoning and final check|solution\b|answer\b|worked analysis)/i.test(text(x)));
 if(idx<=0){ // Avoid displaying a model answer as a question. Keep the entire legacy worked item collapsed when boundaries are unclear.
  return '<div class="example"><div><h3>'+E(g.title)+'</h3><p>Try the relevant model before opening this additional worked scenario.</p></div>'+answer('Reveal original worked scenario',serialize(n))+'</div>';
 }
 let q=serialize(n.slice(0,idx)),s=serialize(n.slice(idx));
 return '<div class="example"><div><h3>'+E(g.title)+'</h3>'+q+'</div>'+answer('Reveal worked solution',s)+'</div>'
 }).join('');
}
function originalConcepts(gs){
 let start=gs.findIndex(g=>/^daily-review/.test(g.key));if(start<0)start=2;
 let end=gs.findIndex((g,i)=>i>start&&/(?:worked[- ]examples|worked[- ]example|detailed[- ]worked|common[- ]misconceptions|check[- ]your[- ]understanding|independent[- ]practice)/i.test(g.key));if(end<0)end=gs.length;
 return gs.slice(start+1,end).filter(g=>!/(?:applying[- ]the[- ]model|model[- ]selection[- ]and[- ]answer|worked[- ]analysis|worked[- ]solution|homework|practice[- ]data)/i.test(g.key)).map(g=>'<h3>'+E(g.title.replace(/^\d+\.\s*/,''))+'</h3>'+serialize(g.nodes.filter(n=>!/^model check|^worked solution|^answer/i.test(text(n))))).join('');
}
function review(gs,d){let g=select(gs,/^daily-review/);let ns=g?.nodes||[];let question=ns.filter(n=>n.tagName!=='BLOCKQUOTE'&&!/^check your answers|^answer/i.test(text(n)));let answers=ns.filter(n=>!question.includes(n));let orig=question.length?serialize(question):'<p>State the physical model in the learning goals and recall its units.</p>';return '<p>Answer without notes before you reveal the check.</p>'+orig+'<p><strong>Additional retrieval:</strong> '+E(d.review[0])+'</p>'+answer('Check retrieval answers',serialize(answers)+'<p>'+E(d.review[1])+'</p>')}
function quizzes(rows){return '<div class="qquiz"><h3>Check for understanding</h3>'+rows.map(q=>'<div class="qquiz-item" data-correct="'+q[2]+'" data-explain="'+E(q[3])+'"><p><b>'+E(q[0])+'</b></p><div class="qchoices">'+q[1].map((a,j)=>'<button type="button" data-qchoice="'+j+'" aria-pressed="false">'+E(a)+'</button>').join('')+'</div><p class="qfeedback" aria-live="polite"></p></div>').join('')+'</div>'}
function work(p){return '<div class="qworking">'+p.working+'</div><p class="callout"><strong>Check and interpret:</strong> '+E(p.check)+'</p>'}
function workCard(p,label,title){return '<div class="example"><div><span class="example-label">'+E(label)+'</span><h3>'+E(title)+'</h3><p>'+E(p.question)+'</p></div>'+answer('Reveal fully worked solution',work(p))+'</div>'}
function marker(p){
 const steps=p.working.split('<br>').filter(s=>/^\d+\./.test(s.trim()));
 const num=steps.length||2;
 const guide=steps.length?steps.map(s=>'<li><b>1 mark</b> — '+s.replace(/^\d+\.\s*/,'')+'</li>').join(''):'<li>1 mark — correct physical principle and model.</li><li>1 mark — correct application and reasoned conclusion.</li>';
 return '<div class="example"><div><span class="example-label">Original ATAR-style practice · '+num+' marks</span><h3>Apply the model</h3><p>'+E(p.question)+'</p><p><small>Show a clear setup, working and units. This is not an official school or WACE exam question.</small></p></div>'+answer('Reveal model solution and marking key',work(p)+'<h4>Suggested marking key</h4><ol>'+guide+'</ol><p><small>Accept equivalent correct reasoning; apply consequential error marking where appropriate.</small></p>')+'</div>'
}
function links(el){let a=[...el.querySelectorAll('a[href]')].filter(a=>/^https?:\/\//.test(a.href)&&!/(?:pearson|stawa|textbook)/i.test(a.href+' '+text(a)));return [...new Map(a.map(x=>[x.href,x])).values()].map(x=>'<li><a href="'+E(x.href)+'" target="_blank" rel="noopener">'+E(text(x))+'</a></li>').join('')}
function visuals(el){let imgs=[...el.querySelectorAll('img[src]')];let im=imgs.find(i=>i.alt?.trim().length>15);if(!im)return '';return '<figure><img loading="lazy" src="'+E(im.getAttribute('src'))+'" alt="'+E(im.alt)+'"><figcaption>'+E(im.alt)+'</figcaption></figure>'}
function modelLabel(k){return ({sigfig:'Significant figures',algebra:'Rearranging equations',fall:'Vertical motion',force:'Newton’s laws and forces',heattransfer:'Heat transfer',calorimetry:'Thermal equilibrium',ohm:'Resistance and Ohm’s law',decay:'Nuclear decay',half:'Half-life and activity',fbd:'Forces and free-body diagrams',workg:'Gravitational work and energy',circlab:'Circular-motion data analysis',bdata:'Magnetic force data analysis',efield:'Electric field',bcharge:'Force on a moving charge',bwire:'Force on a current-carrying wire',loopenergy:'Energy in vertical circles',minloop:'Limiting speed in vertical circles',photograph:'Photoelectric graphs',electroacc:'Electric acceleration',massenergy:'Mass–energy equivalence',debroglie:'de Broglie wavelength',bigbang:'Evidence and cosmology'})[k]||k.charAt(0).toUpperCase()+k.slice(1)}
function pre(d){return 'Revise the prerequisite quantities and relationships in the concept instruction below. Prepare a calculator, formula sheet and paper. '+(d.focus?E(d.focus):'Use the learning goals to identify the equations and reasoning needed for this lesson.')}
function content(d,m,raw){
 const {el,groups}=source(raw),g=goal(select(groups,/^learning-intentions/),false),c=goal(select(groups,/^success-criteria/),true);
 const modelContent=d.models.map(x=>'<h3>'+E(modelLabel(x.label.toLowerCase()))+'</h3><p>'+E(x.body)+'</p><div class="callout warning"><strong>Model limitation:</strong> '+E(x.trap)+'</div>').join('');
 const assessment=['exam','test','portfolio'].includes(d.mode),feedback=d.mode==='feedback';
 const context=d.mode==='portfolio'?'This is the scheduled portfolio session. The teacher-issued task and conditions govern the assessed activity; the practice dataset below is fictional and separate.':assessment?'This is a scheduled supervised assessment session. Follow the official school timetable and teacher instructions. No actual test or examination paper or answer key is included.':feedback?'Use your marked work only when the teacher returns it. Classify errors and retry original practice questions before revealing solutions.':d.focus||'Develop and apply the relationships that explain '+d.title.toLowerCase()+'.';
 let heading='<div class="qhero"><span>Year '+m.year+' ATAR Physics · '+(assessment?'Scheduled assessment': '60 minutes')+'</span><p>'+E(context)+'</p></div>'+nav();
 heading+=section('goals',assessment?'Before the scheduled session':'2 minutes · Learning goals','Learning intentions and success criteria','<div class="grid"><div class="panel"><h3>We are learning to</h3>'+(g||'<p>'+E(d.title)+'</p>')+'</div><div class="panel"><h3>I can</h3>'+(c||'<label class="qcheck"><input type="checkbox"> Explain the relevant model and apply it correctly.</label>')+'</div></div><p><strong>Before this lesson:</strong> '+pre(d)+'</p>');
 let body=section('review','5 minutes · Retrieval practice','Daily review',review(groups,d));
 let original=originalConcepts(groups);body+=section('concepts','18 minutes · I do','Concept instruction',(d.focus?'<div class="callout"><strong>Lesson focus:</strong> '+E(d.focus)+'</div>':'')+original+modelContent+(!original.includes('<img')?visuals(el):'')+quizzes(d.quizzes));
 const legacy=originalExamples(groups,false),lexam=originalExamples(groups,true);
 body+=section('examples','10 minutes · We do','Fully worked examples','<p>Make a diagram or identify the frame and governing model. Attempt the solution before opening the explanation.</p>'+d.examples.map((p,i)=>workCard(p,'Worked example '+(i+1),modelLabel(p.topic))).join('')+(legacy?'<details><summary>More worked scenarios from the lesson collection</summary><div class="solution">'+legacy+'</div></details>':''));
 body+=section('practice','15 minutes · You do','Independent practice worksheet','<p>Attempt each question before checking. Foundation: establish the correct model; standard: show full substitutions; extension: justify the result and model assumptions.</p>'+d.practice.map((p,i)=>workCard(p,['Foundation','Standard','Extension'][i],'Question '+(i+1)+' · '+modelLabel(p.topic))).join(''));
 body+=section('exam','7 minutes · ATAR-style practice','Exam-style application',marker(d.exam)+(lexam?'<details><summary>Additional original exam-style practice</summary><div class="solution">'+lexam+'</div></details>':''));
 body+=section('exit','3 minutes · Exit ticket','Exit ticket','<ol><li>'+E(d.review[0])+' Explain why.</li><li>State one condition or limitation you used today.</li><li>Identify one calculation or reasoning step you would check before submitting.</li></ol>'+answer('Reveal model exit responses','<p><strong>1.</strong> '+E(d.review[1])+'</p><p><strong>2.</strong> '+E(d.models[0].trap)+'</p><p><strong>3.</strong> '+E(d.examples[0].check)+'</p>'));
 if(assessment){heading+='<div class="callout warning"><strong>Assessment integrity:</strong> Close this lesson before starting a supervised assessment unless the teacher explicitly permits access. The worked practice below is unrelated to the actual task; use it before or after the scheduled assessment, not during it. The teacher determines the assessment length.</div><details><summary>Open independent 60-minute preparation / revision pack (outside the supervised assessment)</summary><div class="solution">'+body+'</div></details>'}
 else heading+=body;
 heading+=section('resources','','Learning resources and references','<ul><li><a href="'+SYL[m.year]+'" target="_blank" rel="noopener">SCSA Year '+m.year+' Physics ATAR syllabus</a> — '+E(d.refs.join('; '))+'</li>'+links(el)+'<li>Materials: scientific calculator, formula sheet, ruler and notebook; the independent practice above is the lesson worksheet. Original explanatory notes and supplementary diagrams from Learning Vault.</li></ul><button type="button" class="secondary" data-qprint>Print / save worksheet</button>');
 return heading;
}
function bind(root){root.querySelectorAll('[data-qjump]').forEach(b=>b.addEventListener('click',()=>root.querySelector('#'+b.dataset.qjump)?.scrollIntoView({behavior:'smooth',block:'start'})));root.querySelectorAll('[data-qprint]').forEach(b=>b.addEventListener('click',()=>window.print()));root.querySelectorAll('[data-qchoice]').forEach(b=>b.addEventListener('click',()=>{let q=b.closest('.qquiz-item'),f=q.querySelector('[aria-live]'),ok=b.dataset.qchoice===q.dataset.correct;q.querySelectorAll('[data-qchoice]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));f.textContent=ok?'Correct. '+q.dataset.explain:'Not quite. Recheck your model and try again.';f.className=ok?'qfeedback correct':'qfeedback retry'}))}
async function render(root,m,raw){if(![11,12].includes(m.year))return false;let data;try{data=await get(m.term,m.year)}catch(e){return false}let d=data[m.id];if(!d)return false;root.className='qphysics';root.innerHTML=content(d,m,raw);bind(root);return true;}
window.PhysicsCourse2027={render,content};
})();
