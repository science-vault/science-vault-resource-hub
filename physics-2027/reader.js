(function(){
'use strict';
const root=document.getElementById('physics-2027'); if(!root)return;
const base=new URL('.',document.currentScript.src),version='2027-photos-4';
const $$=s=>root.querySelector(s);
const status=$$('.p27-status'),list=$$('.p27-list'),page=$$('.p27-page'),controls=$$('.p27-controls'),actions=$$('.p27-actions'),heading=$$('.p27-heading'),intro=$$('.p27-intro');
const week=$$('#p27-week'),search=$$('#p27-search');
let catalogue=[],active=null,loaded=false,loading=null,request=0,selectedYear=11,selectedTerm='All strands',callbacks={},shown=false;
const cache=new Map(),thumbCache=new Map();
function setStatus(t){status.textContent=t}
function groupUrl(file){const u=new URL(file,base);u.searchParams.set('v',version);return u}
async function fetchJson(file){const r=await fetch(groupUrl(file));if(!r.ok)throw Error('Resource unavailable');return r.json()}
async function initialise(){
 if(loaded)return;if(loading)return loading;
 loading=fetchJson('catalogue.json').then(data=>{if(!Array.isArray(data))throw Error('Invalid catalogue');catalogue=data;loaded=true;}).finally(()=>loading=null);
 return loading;
}
function scopeList(){return catalogue.filter(m=>m.year===selectedYear&&window.LessonBrowse2027.matches('Physics ATAR',m,selectedTerm))}
function refreshWeeks(){window.LessonBrowse2027.topics(week,'Physics ATAR',scopeList())}function navigation(){return scopeList().filter(m=>!week.value||window.LessonBrowse2027.topic('Physics ATAR',m)===week.value)}
function thumbsFor(y,t){const key=y+'-'+t;if(!thumbCache.has(key))thumbCache.set(key,fetchJson('thumbs/y'+y+'-t'+t+'.json').catch(e=>{thumbCache.delete(key);throw e}));return thumbCache.get(key)}
async function renderList(){
 if(!shown)return;const ticket=++request;
 const query=search.value.trim().toLowerCase(),filtered=scopeList().filter(m=>(!week.value||window.LessonBrowse2027.topic('Physics ATAR',m)===week.value)&&(!query||m.title.toLowerCase().includes(query)));list.replaceChildren();callbacks.onList?.(filtered);
 const fragments=new Map();for(const m of filtered){const k=window.LessonBrowse2027.group('Physics ATAR',m,selectedTerm);let group=fragments.get(k);if(!group){group=document.createElement('section');group.className='p27-week-group';const h=document.createElement('h3');h.textContent=k;const grid=document.createElement('div');grid.className='p27-card-grid';group.append(h,grid);list.append(group);fragments.set(k,group)}
 const a=document.createElement('a');a.className='p27-card';a.href='#physics-2027:'+m.id;a.dataset.lessonId=m.id;
 const frame=document.createElement('div');frame.className='p27-thumb';if(window.LessonCover2027){frame.innerHTML=window.LessonCover2027.render(m,'Physics ATAR')}else{const placeholder=document.createElement('span');placeholder.textContent='Lesson preview';frame.append(placeholder);}
 const body=document.createElement('div');body.className='p27-card-body';const small=document.createElement('small'),b=document.createElement('strong');small.textContent='Lesson '+m.lesson;b.textContent=m.title;body.append(small,b);a.append(frame,body);group.querySelector('.p27-card-grid').append(a);
 }
 setStatus(filtered.length+' lessons'+(filtered.length?'':' match your search'));
 for(const t of [...new Set(filtered.map(m=>m.term))]){thumbsFor(selectedYear,t).then(data=>{if(ticket!==request||!shown)return;for(const m of filtered.filter(x=>x.term===t)){const item=data[m.id],frame=list.querySelector('[data-lesson-id="'+m.id+'"] .p27-thumb');if(!item||!frame)continue;const img=document.createElement('img');img.src=item.src;img.alt=item.alt||('Preview of '+m.title);img.loading='lazy';img.decoding='async';img.width=400;img.height=224;frame.replaceChildren(img)}}).catch(()=>{});}
}
async function bundle(m){if(cache.has(m.file))return cache.get(m.file);const r=await fetch(groupUrl(m.file));if(!r.ok)throw Error('Lesson unavailable');const encoded=await r.text();const bytes=Uint8Array.from(atob(encoded.trim()),c=>c.charCodeAt(0));const data=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());cache.set(m.file,data);if(cache.size>8)cache.delete(cache.keys().next().value);return data}
function recordHash(id){const u=new URL(location.href);u.searchParams.set('course','Physics ATAR');u.searchParams.set('year',selectedYear);u.searchParams.set('unit',String(selectedTerm));if(id)u.searchParams.set('topic',id);else u.searchParams.delete('topic');u.hash='physics-2027'+(id?':'+id:'');if(u.href!==location.href)history.pushState(null,'',u)}
async function openLesson(id,changeHash=true){
 if(!shown)return;await initialise();const m=catalogue.find(x=>x.year===selectedYear&&(x.id===id||x.title===id));if(!m)return false;if(!scopeList().includes(m)){selectedTerm=window.LessonBrowse2027.strand('Physics ATAR',m);const sel=document.getElementById('unit');if(sel&&[...sel.options].some(o=>o.value===selectedTerm))sel.value=selectedTerm;heading.textContent='Year '+selectedYear+' ATAR Physics · '+selectedTerm;refreshWeeks()}if(week.value&&window.LessonBrowse2027.topic('Physics ATAR',m)!==week.value)week.value='';
 const ticket=++request;active=m;controls.hidden=true;list.hidden=true;intro.hidden=true;actions.hidden=false;page.hidden=false;page.replaceChildren();setStatus('Loading '+m.title+'…');if(changeHash)recordHash(m.id);
 const items=navigation(),i=items.indexOf(m);$$('.p27-prev').disabled=i===0;$$('.p27-next').disabled=i===items.length-1;
 try{const all=await bundle(m);if(ticket!==request||!shown)return false;if(typeof all[m.id]!=='string')throw Error('Missing lesson');const h=document.createElement('h2');h.className='p27-title';h.textContent=m.title;h.tabIndex=-1;const sub=document.createElement('p');sub.textContent='Year '+m.year+' ATAR Physics · Term '+m.term+' · Week '+m.week+' · Lesson '+m.lesson;sub.className='p27-lesson-meta';const content=document.createElement('div');content.innerHTML=all[m.id];let upgraded=await window.PhysicsQuality2027?.render(content,m,all[m.id]);if(ticket!==request||!shown)return false;if(!upgraded){window.PhysicsQuality2027?.cleanup(content);if(window.LessonDepth2027){let D=window.LessonDepth2027;function sections(raw){let box=document.createElement('div');box.innerHTML=raw.replace(/<img\b[^>]*>/gi,'');let paras=[];for(let n of box.querySelectorAll('h2,p')){if(n.tagName==='H2'&&/worked examples|independent practice|check your understanding/i.test(n.textContent))break;if(n.tagName==='P'&&n.textContent.trim().length>120&&!/pre-reading|chapter|calculator|syllabus/i.test(n.textContent.slice(0,75)))paras.push(n.textContent.trim());}return paras.slice(0,5)}let base=sections(all[m.id]),cur={title:m.title,paragraphs:base},pool=catalogue.filter(x=>x.id!==m.id&&typeof all[x.id]==='string').sort((a,b)=>Math.abs(catalogue.indexOf(a)-catalogue.indexOf(m))-Math.abs(catalogue.indexOf(b)-catalogue.indexOf(m))).slice(0,5).map(x=>({title:x.title,paragraphs:sections(all[x.id])})),rel=D.pickRelated(cur,[cur,...pool],0,2),meta={scope:'science',title:m.title,key:'Physics',base,related:rel};let ref=[...content.querySelectorAll('h2')].find(x=>/worked examples/i.test(x.textContent));if(ref)ref.insertAdjacentHTML('beforebegin',D.teaching(meta));else content.insertAdjacentHTML('beforeend',D.teaching(meta));let exit=[...content.querySelectorAll('h2')].find(x=>/lesson summary|exit ticket/i.test(x.textContent));if(exit)exit.insertAdjacentHTML('beforebegin',D.practice(meta));else content.insertAdjacentHTML('beforeend',D.practice(meta));}window.LessonAnswers2027?.physics(content,m.id);}page.replaceChildren(h,sub,content);if(upgraded&&m.year===12){thumbsFor(m.year,m.term).then(data=>{if(ticket!==request||!shown)return;let photo=data[m.id],hero=content.querySelector('.qhero');if(!photo?.src||!hero||hero.querySelector('.qhero-photo'))return;let img=document.createElement('img');img.className='qhero-photo';img.src=photo.src;img.alt=photo.alt||m.title;img.loading='lazy';let credit=document.createElement('small');credit.className='qhero-photo-credit';credit.textContent='Learning Vault illustrative image';hero.append(img,credit)}).catch(()=>{});}setStatus('');callbacks.onOpen?.(m);h.focus({preventScroll:true});root.scrollIntoView({block:'start'});return true}
 catch(e){if(ticket===request)setStatus('This lesson could not load. Use Back to lessons and try again.');return false}
}
function back(update=true){++request;active=null;controls.hidden=false;list.hidden=false;intro.hidden=false;actions.hidden=true;page.hidden=true;page.replaceChildren();if(update)recordHash(null);callbacks.onClose?.();renderList()}
async function select(y,t,c={},requested=null){
 const ticket=++request;selectedYear=Number(y);selectedTerm=t||'All strands';callbacks=c;shown=true;root.hidden=false;active=null;controls.hidden=false;intro.hidden=false;list.hidden=false;actions.hidden=true;page.hidden=true;page.replaceChildren();list.replaceChildren();search.value='';
 heading.textContent='Year '+selectedYear+' ATAR Physics · '+selectedTerm;setStatus('Loading lessons…');
 try{await initialise();if(ticket!==request||!shown)return;refreshWeeks();renderList();if(requested&&!await openLesson(requested,false))setStatus('This older lesson link has been replaced. Choose a lesson from the 2027 sequence.');}
 catch(e){if(ticket===request)setStatus('Could not load the collection. Select the strand again to retry.')}
}
function hide(){shown=false;++request;active=null;root.hidden=true;page.replaceChildren();list.replaceChildren();}
week.addEventListener('change',renderList);search.addEventListener('input',renderList);
list.addEventListener('click',e=>{const a=e.target.closest('a[data-lesson-id]');if(!a)return;e.preventDefault();openLesson(a.dataset.lessonId)});
$$('.p27-back').addEventListener('click',()=>back());$$('.p27-print').addEventListener('click',()=>window.print());$$('.p27-prev').addEventListener('click',()=>{const items=navigation(),i=items.indexOf(active);if(i>0)openLesson(items[i-1].id)});$$('.p27-next').addEventListener('click',()=>{const items=navigation(),i=items.indexOf(active);if(i>=0&&i<items.length-1)openLesson(items[i+1].id)});
window.Physics2027Reader={select,hide,openLesson,back,active:()=>active};
})();
