(function(){
'use strict';
const prompts={
'y11-t1-w01-l1':'A radius is 0.000 045 m. Express it in scientific notation and micrometres.',
'y11-t1-w01-l2':'A cyclist travels 2.40 km in 6.0 min. Convert the distance and time to SI units and calculate the speed to appropriate significant figures.',
'y11-t1-w01-l3':'A 2.0 kg object has kinetic energy 36 J. Rearrange Eₖ = ½mv² for v and calculate its speed.',
'y11-t1-w01-l4':'Repeated lengths are 12.2, 12.4, 12.3 and 12.5 cm. Calculate the mean, half-range and reported measurement. If the accepted value is 13.0 cm, discuss precision and accuracy.',
'y11-t1-w02-l1':'A spring balance shows +0.20 N before a load is applied. Loaded readings are 4.62, 4.58 and 4.60 N. Find the mean and corrected mean; distinguish random and systematic errors.',
'y11-t1-w02-l2':'A length is (0.250 ± 0.002) m; a second length is (0.050 ± 0.002) m. Calculate and compare their percentage uncertainties.',
'y11-t1-w02-l3':'Distance is (2.00 ± 0.02) m and time is (0.50 ± 0.01) s. Calculate speed and its estimated maximum uncertainty by adding fractional uncertainties.',
'y11-t1-w02-l4':'A motion trial records t = 0, 1, 2, 3 s and s = 0.2, 2.2, 4.2, 6.2 m. Find gradient and intercept of the displacement–time line and explain their meaning.',
'y11-t1-w03-l1':'A runner travels 80 m east then 30 m west. Take east as positive; calculate displacement and distance.',
'y11-t1-w03-l2':'Two displacements are 6.0 m east and 8.0 m north. Find the resultant magnitude and direction.',
'y11-t1-w03-l3':'A cart moves from x = −2.0 m to x = 5.0 m, then to x = 1.0 m. Calculate distance and displacement.',
'y11-t1-w03-l4':'A student walks 120 m east in 60 s and 40 m west in 20 s. Calculate average speed and average velocity.',
'y12-t1-w01-l1':'A 10.0 kg crate rests on a horizontal surface. A rope pulls with 40.0 N at 30° above horizontal. Calculate the weight, rope components, static friction and normal force.',
'y12-t1-w01-l3':'A horizontal beam weighs 80 N, with its centre of mass 1.5 m right of the pivot. A downward 120 N load is 0.50 m left. A vertical support force acts 2.0 m right. Calculate the support force using moments.',
'y12-t1-w01-l4':'A 2.0 kg mass is at x = 0 and a 6.0 kg mass at x = 1.2 m. Calculate the centre of mass.',
'y12-t1-w02-l1':'A massless 4.0 m beam is supported at both ends. A 120 N downward load acts 1.0 m from the left. Find both vertical support reactions.',
'y12-t1-w02-l2':'A 24 kg child sits 1.5 m left of a pivot and a 36 kg child sits on the right. Ignore beam weight. Find the distance of the second child and the pivot reaction.',
'y12-t1-w02-l3':'A simply supported 6 m bridge weighs 600 N uniformly and carries a 900 N load 4 m from the left. Find the two vertical reactions.',
'y12-t1-w02-l4':'A 100 N lamp hangs from two identical cables. Find tension in each cable when the angles above horizontal are 30° and 60°. Explain the difference.',
'y12-t1-w03-l1':'A uniform 4.0 m ladder weighing 200 N leans at 60° against a frictionless wall. Find the wall reaction, floor friction and normal reaction, and minimum coefficient of static friction.',
'y12-t1-w03-l2':'Practice data (not the assessed portfolio): L = 0.25, 0.50, 0.75 and 1.00 m; T² = 1.02, 2.03, 3.04, 4.05 s². Estimate the gradient, g and percentage difference from 9.81 m/s².',
'y12-t1-w03-l3':'General practice unrelated to the official task: a displacement–time graph passes through (1 s, 2 m) and (4 s, 8 m). Find its gradient, unit and meaning.',
'y12-t1-w03-l4':'A uniform 4 m beam weighs 100 N and is supported at both ends. A 200 N load acts 0.8 m from left and a 300 N load acts 3.0 m from left. Calculate the two vertical reactions.'
};
function words(n){return n.textContent.trim().replace(/\s+/g,' ')}
function wrap(nodes,label){
 if(!nodes.length)return;
 let first=nodes[0],d=document.createElement('details'),s=document.createElement('summary');
 d.className='lv-solution';s.textContent=label;d.append(s);first.parentNode.insertBefore(d,first);nodes.forEach(n=>d.append(n));
}
function prepare(root){
 for(const d of root.querySelectorAll('details')){
  const s=d.querySelector('summary');if(!s)continue;
  const t=words(s);
  if(d.classList.contains('lv-solution')||/answer|solution|marking|self.check|model (?:analysis|reasoning|response)|explanation/i.test(t)){
   d.removeAttribute('open');d.classList.add('lv-solution');
   if(!/^reveal\b/i.test(t))s.textContent=/^show\b/i.test(t)?t.replace(/^show/i,'Reveal'):'Reveal '+t.charAt(0).toLowerCase()+t.slice(1);
  }
 }
}
function physics(root,id){
 let nodes=Array.from(root.children),heading='';
 for(let i=0;i<nodes.length;i++){
  let n=nodes[i],t=words(n),tag=n.tagName;
  if(/^H[1-2]$/.test(tag)){heading=t;continue}
  if(tag==='DETAILS')continue;
  if(tag==='BLOCKQUOTE'&&/^(?:Check your answers|Self[- ]check)\b/i.test(t)){wrap([n],'Reveal answers');continue}
  let worked=/^(?:Additional\s+)?worked\s+(?:example|ATAR.style exam question)\s*\d/i.test(heading);
  let guided=/check your understanding/i.test(heading);
  let marker=/^(?:Worked solution|Guided solution|Model answer)\b/i.test(t) && /^(?:P|BLOCKQUOTE|H[3-6])$/.test(tag);
  let steps=/^Step\s*1\b/i.test(t)&&/^(?:P|BLOCKQUOTE|H[3-6])$/.test(tag)&&(worked||guided);
  let unlabelled=worked&&/^Worked example 1$/i.test(heading)&&tag==='BLOCKQUOTE'&&prompts[id]&&!marker&&!steps;
  let equation=worked&&tag==='P'&&n.classList.contains('equation');
  if(unlabelled){
   let p=document.createElement('p');p.textContent=prompts[id];n.parentNode.insertBefore(p,n);
  }
  if(marker||steps||unlabelled||equation){
   let group=[n],j=i+1;
   while(j<nodes.length&&!/^H[12]$/.test(nodes[j].tagName)&&nodes[j].tagName!=='DETAILS')group.push(nodes[j++]);
   wrap(group,/^Model answer/i.test(t)?'Reveal model answer and marking guidance':'Reveal worked solution');
   i=j-1;
  }
 }
 prepare(root);
}
window.LessonAnswers2027={prepare,physics};
})();