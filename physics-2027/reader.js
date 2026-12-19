(function(){
'use strict';
const root=document.getElementById('physics-2027'); if(!root)return;
const base=new URL('.',document.currentScript.src);
const $$=s=>root.querySelector(s);
const status=$$('.p27-status'),list=$$('.p27-list'),page=$$('.p27-page'),controls=$$('.p27-controls'),actions=$$('.p27-actions');
const yr=$$('#p27-year'),term=$$('#p27-term'),week=$$('#p27-week'),search=$$('#p27-search');
let catalogue=[],active=null,loaded=false,loading=null,request=0;
const cache=new Map();
function setStatus(t){status.textContent=t}
function readHash(){const h=location.hash.slice(1);return h.startsWith('physics-2027:')?h.split(':')[1]:null}
function groupUrl(file){const url=new URL(file,base);url.searchParams.set('v','2027-2-utf8');return url}
async function initialise(){
 if(loaded)return;if(loading)return loading;
 loading=(async()=>{setStatus('Loading lessons…');const r=await fetch(groupUrl('catalogue.json'));if(!r.ok)throw new Error('Catalogue unavailable');catalogue=await r.json();loaded=true;refreshWeeks();renderList();const id=readHash();if(id)await openLesson(id,false);})().catch(e=>setStatus('Could not load the collection. Close and reopen this section to retry.')).finally(()=>loading=null);
 return loading;
}
function refreshWeeks(){const prior=week.value;let weeks=[...new Set(catalogue.filter(m=>m.year===+yr.value&&(!term.value||m.term===+term.value)).map(m=>m.week))].sort((a,b)=>a-b);week.replaceChildren(new Option('All weeks',''));for(const n of weeks)week.add(new Option('Week '+n,n));if(weeks.includes(+prior))week.value=prior}
function renderList(){const query=search.value.trim().toLowerCase();const filtered=catalogue.filter(m=>m.year===+yr.value&&(!term.value||m.term===+term.value)&&(!week.value||m.week===+week.value)&&(!query||m.title.toLowerCase().includes(query)));list.replaceChildren();for(const m of filtered){const li=document.createElement('li'),a=document.createElement('a'),small=document.createElement('small'),b=document.createElement('strong');a.href='#physics-2027:'+m.id;small.textContent='Term '+m.term+' · Week '+m.week+' · Lesson '+m.lesson;b.textContent=m.title;a.append(small,b);li.append(a);list.append(li)}setStatus(filtered.length+' lessons');}
async function bundle(m){if(cache.has(m.file))return cache.get(m.file);const r=await fetch(groupUrl(m.file));if(!r.ok)throw new Error('Lesson unavailable');const encoded=await r.text();const bytes=Uint8Array.from(atob(encoded.trim()),c=>c.charCodeAt(0));const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));const data=JSON.parse(await new Response(stream).text());cache.set(m.file,data);if(cache.size>8)cache.delete(cache.keys().next().value);return data}
async function openLesson(id,changeHash=true){const m=catalogue.find(x=>x.id===id);if(!m)return;const ticket=++request;active=m;controls.hidden=true;list.hidden=true;actions.hidden=false;page.hidden=false;page.replaceChildren();setStatus('Loading '+m.title+'…');if(changeHash)history.pushState(null,'','#physics-2027:'+id);$$('.p27-prev').disabled=!catalogue.some((x,i)=>x.id===id&&i>0&&catalogue[i-1].year===m.year);$$('.p27-next').disabled=!catalogue.some((x,i)=>x.id===id&&i<catalogue.length-1&&catalogue[i+1].year===m.year);
 try{const all=await bundle(m);if(ticket!==request)return;if(typeof all[id]!=='string')throw new Error('Missing lesson');const h=document.createElement('h1');h.textContent=m.title;h.tabIndex=-1;const sub=document.createElement('p');sub.textContent='Year '+m.year+' ATAR Physics · Term '+m.term+' · Week '+m.week+' · Lesson '+m.lesson;sub.className='p27-intro';const content=document.createElement('div');content.innerHTML=all[id];page.replaceChildren(h,sub,content);setStatus('');h.focus({preventScroll:true});root.scrollIntoView({block:'start'});}
 catch(e){if(ticket===request)setStatus('This lesson could not load. Use Back to lessons and try again.')}
}
function back(update=true){++request;if(active){yr.value=active.year;term.value=active.term;refreshWeeks();week.value=active.week}active=null;controls.hidden=false;list.hidden=false;actions.hidden=true;page.hidden=true;page.replaceChildren();if(update)history.pushState(null,'','#physics-2027');renderList();}
root.addEventListener('toggle',()=>{if(root.open)initialise()});yr.addEventListener('change',()=>{refreshWeeks();renderList()});term.addEventListener('change',()=>{refreshWeeks();renderList()});week.addEventListener('change',renderList);search.addEventListener('input',renderList);list.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;e.preventDefault();openLesson(a.hash.split(':')[1])});$$('.p27-back').addEventListener('click',()=>back());$$('.p27-print').addEventListener('click',()=>window.print());$$('.p27-prev').addEventListener('click',()=>{let i=catalogue.indexOf(active);if(i>0&&catalogue[i-1].year===active.year)openLesson(catalogue[i-1].id)});$$('.p27-next').addEventListener('click',()=>{let i=catalogue.indexOf(active);if(i<catalogue.length-1&&catalogue[i+1].year===active.year)openLesson(catalogue[i+1].id)});
function route(){if(location.hash.startsWith('#physics-2027')){root.open=true;initialise().then(()=>{const id=readHash();if(id&&active?.id!==id)openLesson(id,false);else if(!id&&active)back(false)})}}window.addEventListener('hashchange',route);window.addEventListener('popstate',route);route();
})();
