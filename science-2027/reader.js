(function(w){'use strict';
const SUBJECTS={'Chemistry ATAR':{key:'chem',data:'ChemistryATAR',visual:'ChemistryVisuals',slug:'chemistry'},'Human Biology ATAR':{key:'hb',data:'HumanBiologyATAR',visual:'HumanBiologyVisuals',slug:'human-biology'},'Biology ATAR':{key:'bio',data:'BiologyATAR',visual:'BiologyVisuals',slug:'biology'},'Psychology ATAR':{key:'psy',data:'PsychologyATAR',visual:'PsychologyVisuals',slug:'psychology'}};
const TERMS={11:[9,11,10,6],12:[10,10,10,4]}, esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), pct=(n,d)=>Math.floor(n/d), clean=s=>String(s||'').replace(/^\d+\s*[·.:-]\s*/,'').trim();
const sourceLink=c=>'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/science/'+SUBJECTS[c].slug;
const cache=new Map(); let state={}; const root=()=>document.getElementById('science-2027');
function freshModule(m,year=12){const wrap=(q,title,practice)=>({title,prompt:q?.[0],steps:Array.isArray(q?.[1])?q[1]:[q?.[1]],marks:Number(q?.[2])||undefined,practice});const questions=[wrap(m.worked,'Worked example',false),...(m.workedMore||[]).map((q,i)=>wrap(q,'Worked application '+(i+1),false)),...(m.practice||[]).map((q,i)=>wrap(q,'Application '+(i+1),true))].filter(q=>q.prompt&&q.steps?.[0]);return {...m,id:'hb'+year+'-'+m.id,title:clean(m.title),year,unit:'Unit '+m.unit,screens:(m.sections||[]).map(x=>({kind:'learn',title:x[0],text:x[1]})),questions,bank:[m.quiz,...(m.quizzes||[])].filter(q=>Array.isArray(q)&&Array.isArray(q[1])).map(q=>({q:q[0],o:q[1],a:q[2],why:q[3]}))};}
function modules(c,y,n){const cfg=SUBJECTS[c];if(c==='Human Biology ATAR'){const raw=y===11?w.HBYear11Lessons:w.HBFreshContent;if(Array.isArray(raw)&&raw.length){let a=raw.filter(m=>String(m.unit)===String(n)).map(m=>freshModule(m,y));let inq=raw.filter(m=>m.unit==='I').map(m=>freshModule(m,y));let split=Math.ceil(inq.length/2);return a.concat(n===1||n===3?inq.slice(0,split):inq.slice(split));}}let a=(w[cfg.data]||[]).filter(m=>Number(m.year)===y&&String(m.unit).startsWith('Unit '+n+' '));if(c==='Human Biology ATAR'&&y===11){let extra=(w[cfg.data]||[]).filter(m=>Number(m.year)===11&&m.unit==='Scientific Inquiry Skills');a=a.concat(n===1?extra.slice(0,2):extra.slice(2))}return c==='Biology ATAR'?a.map(updatedBio):a}
function updatedBio(m){let title=m.title,more=[];function add(t,text,diagram){more.push({kind:'learn',title:t,text,diagram})}if(/Habitats, ecological niches/.test(title))add('Keystone species and conservation trade-offs','Protecting a keystone species can benefit many other species because its interactions influence ecosystem structure. However, a single-species strategy is not always sufficient: altered fire regimes, introduced predators or changed water availability can remain important constraints. Compare population and community-level evidence before attributing an ecosystem recovery to one intervention.','keystone');if(/Human impacts, conservation/.test(title))add('Planning land and marine conservation','A protected area must conserve ecological processes while considering existing livelihoods, recreation and the rights and knowledge of First Nations peoples. Consultation and shared evidence help identify which uses are compatible with conservation objectives. Compare management alternatives using biodiversity measures and evidence about the likely effects on each stakeholder.','conservation');if(/Cell structure, organelles/.test(title))add('Technology and cell models','Improved microscopy, fluorescent markers and computer-assisted analysis allow researchers to locate structures and follow biochemical processes. Each technique has limits: sample preparation can distort structures and fluorescent signals need appropriate controls. A new image may modify a model but does not alone establish how an organelle functions.','microscopy');if(/Photosynthesis, cellular respiration/.test(title))add('Managing metabolism for food and fuels','Industrial fermentation controls substrate supply, temperature and pH to favour desired metabolic products. Algal biomass production can involve controlling light and carbon dioxide. Biological processing of organic waste uses microbial metabolism, but product yield, energy demand and environmental effects must be compared before claiming a technology is sustainable.','respiration');if(/Gene technology, DNA identification/.test(title))add('Comparative sequence databases','Researchers use digital sequence collections and computational alignment tools to compare genetic and protein information. Conserved regions can support common ancestry, while differences may help distinguish populations or species. Unequal sampling, poor sequence quality and uncertain evolutionary models can affect the inferred relationships.','dna');if(/Natural selection, gene pools/.test(title))add('Conservation of viable gene pools','Management of small populations must consider geographical separation, mating patterns and the balance between births, deaths and migration. Habitat corridors may increase gene flow, while captive breeding may improve representation of rare alleles. Evaluate genetic diversity together with demographic evidence; a large total population does not guarantee every isolated subpopulation is viable.','genepool');if(/Disease transmission, immunity/.test(title))add('Urban disease modelling and uncertainty','Models can examine the influence of mobility, crowding, access to care, environmental shifts and antimicrobial resistance on disease patterns. Greater computing capacity permits more complex simulations and comparison of intervention scenarios. Forecasts depend on the quality and assumptions of input data, and must be reassessed when surveillance observations change.','diseasemodel');return more.length?{...m,screens:[...(m.screens||[]),...more]}:m}
function teaching(m){let a=(m.screens||[]).filter(s=>s.kind==='learn'&&s.text&&!/^(Start here:|Synthesis and retrieval|Model analysis:)/i.test(s.title));return a.length?a:(m.screens||[]).filter(s=>s.kind==='learn'&&s.text)}
function calendar(y){let a=[];TERMS[y].forEach((weeks,t)=>{for(let k=1;k<=weeks;k++)for(let l=1;l<=4;l++){let term=t+1,unit=term===1||term===2&&k<=7?(y===11?1:3):(y===11?2:4);let review=term===2&&(k===6||k===7)||y===11&&term===4&&k>=4||y===12&&(term===3&&k>=9||term===4);a.push({year:y,term,week:k,lesson:l,unit,review})}});return a}
function allocate(ms,n){if(n<ms.length)throw Error('Insufficient calendar slots');let wts=ms.map(m=>Math.max(2,teaching(m).length)+(m.questions?.length||0)*.35),sum=wts.reduce((a,b)=>a+b,0),remain=n-ms.length,ratios=wts.map(w=>remain*w/sum),counts=ratios.map(r=>1+Math.floor(r)),left=n-counts.reduce((a,b)=>a+b,0);ratios.map((r,i)=>[r%1,i]).sort((a,b)=>b[0]-a[0]).slice(0,left).forEach(([,i])=>counts[i]++);return counts}
function specific(title,m){return /^(apply and explain|transfer and evaluate|worked example|worked application|application \d+|scientific clarification|connect the model|model analysis|practice|retrieval|synthesis)/i.test(title)?clean(m.title)+' — '+title:title}function topicLessons(ms,n){let counts=allocate(ms,n),out=[];ms.forEach((m,mi)=>{let a=teaching(m),qs=m.questions||[],n=counts[mi];for(let i=0;i<n;i++){let st=Math.floor(i*a.length/n),en=Math.floor((i+1)*a.length/n),chunk=a.slice(st,Math.max(st+1,en)),practice=en===st; if(!chunk.length)chunk=a.slice(-1);let primary=chunk[0],title=clean(primary?.title||m.title);if(practice)title=clean(qs[i%Math.max(1,qs.length)]?.title||title)+' — application';let extended=chunk.slice();if(extended.length===1&&a.length>1){let other=a[st+1]||a[st-1];if(other&&!extended.includes(other))extended.push(other)}out.push({m,title:specific(title,m),sections:extended,index:i,mode:practice?'application':'teaching'})}});return out}
function reviewLessons(ms,n){return Array.from({length:n},(_,i)=>{let m=ms[Math.min(ms.length-1,Math.floor(i*ms.length/n))],a=teaching(m),qs=m.questions||[],index=Math.floor(i/ms.length)+i%ms.length,q=qs[index%Math.max(qs.length,1)],sections=a.slice(Math.floor(index%Math.max(1,a.length)),Math.floor(index%Math.max(1,a.length))+2);if(sections.length<2)sections=a.slice(-2);return {m,title:specific(clean(q?.title||m.title),m)+' — consolidation',sections,index,mode:'review'}})}
function build(c,y){const ck=c+'|'+y;if(cache.has(ck))return cache.get(ck);let cal=calendar(y),all=[];for(let n of [y===11?1:3,y===11?2:4]){let ms=modules(c,y,n),slots=cal.filter(s=>s.unit===n),regular=slots.filter(s=>!s.review),review=slots.filter(s=>s.review);if(!ms.length)throw Error('Source modules unavailable for '+c+' Unit '+n);let t=topicLessons(ms,regular.length),r=reviewLessons(ms,review.length),ti=0,ri=0;slots.forEach(s=>{let item=s.review?r[ri++]:t[ti++];all.push({...s,...item,id:SUBJECTS[c].key+'-y'+y+'-t'+s.term+'-w'+String(s.week).padStart(2,'0')+'-l'+s.lesson,course:c})})}cache.set(ck,all);return all}
const CURATED=[
  {
    "title": "Asch line-judgement task",
    "subjects": "psy",
    "pattern": "\\basch\\b|line judgement|line judgment|normative influence|conformity",
    "author": "Daniel Göhler",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AAsch_conformity_experiment.png",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fe/Asch_conformity_experiment.png/881px-Asch_conformity_experiment.png",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "Chloroplast in lettuce (electron micrograph)",
    "subjects": "bio",
    "pattern": "chloroplast|photosynth|thylakoid|stroma",
    "author": "Yuv345",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3ALettuce_Chloroplast_STEM.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/Lettuce_Chloroplast_STEM.jpg/960px-Lettuce_Chloroplast_STEM.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Sagittal MRI of the human brain",
    "subjects": "hb psy",
    "pattern": "brain|neuroimaging|mri|cerebral|cortex|limbic|hippocamp",
    "author": "Nevit Dilmen",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3ABrain_MRI_0015_gs10_sag.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/a/aa/Brain_MRI_0015_gs10_sag.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "Quadrat sampling in a field investigation",
    "subjects": "bio",
    "pattern": "quadrat|transect|random sampling|systematic sampling|fieldwork",
    "author": "Yohan euan o4",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AQuadrat_sample.JPG",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/59/Quadrat_sample.JPG/960px-Quadrat_sample.JPG",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "A ball-and-stick model of water",
    "subjects": "chem",
    "pattern": "water molecule|hydrogen bond|molecular polarity|dipole|polar bond",
    "author": "MsKDinh",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AWater_Molecule_Ball_and_Stick.png",
    "src": "https://upload.wikimedia.org/wikipedia/commons/4/43/Water_Molecule_Ball_and_Stick.png",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Transmission electron micrograph of a chloroplast",
    "subjects": "bio",
    "pattern": "chloroplast|photosynth|thylakoid|stroma|electron microscopy",
    "author": "and3k and caper437",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AChloroplast_in_leaf_of_Anemone_sp_TEM_85000x.png",
    "src": "https://upload.wikimedia.org/wikipedia/commons/2/2b/Chloroplast_in_leaf_of_Anemone_sp_TEM_85000x.png",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "Daniell cell demonstration",
    "subjects": "chem",
    "pattern": "galvanic|voltaic|daniell|electrochemical cell|cell voltage|salt bridge",
    "author": "Taweetham",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3ADaniell_cell_demonstration.jpg",
    "src": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Daniell_cell_demonstration.jpg/960px-Daniell_cell_demonstration.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Acid–base titration apparatus",
    "subjects": "chem",
    "pattern": "titration|burette|standard solution|volumetric analysis",
    "author": "Goodymeraj",
    "license": "CC0 1.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AAn_Analytical_Setup.jpg",
    "src": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/An_Analytical_Setup.jpg/500px-An_Analytical_Setup.jpg",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/"
  },
  {
    "title": "Phenolphthalein at a titration endpoint",
    "subjects": "chem",
    "pattern": "titration|endpoint|indicator|equivalence point",
    "author": "384",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3APhenolphthalein_in_Flask.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f8/Phenolphthalein_in_Flask.jpg/500px-Phenolphthalein_in_Flask.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Styrene molecule model",
    "subjects": "chem",
    "pattern": "styrene|addition polymer|polystyrene|alkene|polymerisation",
    "author": "Ben Mills and Jynto",
    "license": "Public domain",
    "source": "https://commons.wikimedia.org/wiki/File%3AStyrene-3D-balls-B.png",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/14/Styrene-3D-balls-B.png/960px-Styrene-3D-balls-B.png",
    "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/"
  },
  {
    "title": "DNA gel electrophoresis",
    "subjects": "hb bio",
    "pattern": "gel electrophoresis|dna profiling|dna fingerprint|restriction enzyme",
    "author": "Microrao",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:DNA_Gel_electrophoresis.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/98/DNA_Gel_electrophoresis.jpg/960px-DNA_Gel_electrophoresis.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Mitosis in an onion root tip",
    "subjects": "bio",
    "pattern": "mitosis|mitotic|cell cycle|chromosome movement",
    "author": "staticd",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File:Onion_root_mitosis.jpg",
    "src": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Onion_root_mitosis.jpg/500px-Onion_root_mitosis.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "Stoma seen by scanning electron microscopy",
    "subjects": "bio",
    "pattern": "stoma|stomata|guard cell|transpiration|leaf gas exchange",
    "author": "Judyta Dulnik",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File:Stoma.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/58/Stoma.jpg/960px-Stoma.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Thin-layer chromatography plate under UV",
    "subjects": "chem",
    "pattern": "chromatograph|retention factor|thin.layer|rf value",
    "author": "CharacterLook8405",
    "license": "CC0 1.0",
    "source": "https://commons.wikimedia.org/wiki/File:TLC_Plate_-_Feb_2024.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b0/TLC_Plate_-_Feb_2024.jpg/960px-TLC_Plate_-_Feb_2024.jpg",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/"
  },
  {
    "title": "Sodium flame test",
    "subjects": "chem",
    "pattern": "flame test|atomic emission|emission spectr|electron transition",
    "author": "Søren Wedel Nielsen",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AFlametest--Na.swn.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e5/Flametest--Na.swn.jpg/500px-Flametest--Na.swn.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "Visible hydrogen emission lines",
    "subjects": "chem",
    "pattern": "emission spectr|hydrogen spectrum|atomic emission|electron transition|energy level",
    "author": "Merikanto and Adrignola",
    "license": "CC0 1.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AEmission_spectrum-H.svg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Emission_spectrum-H.svg/960px-Emission_spectrum-H.svg.png",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/"
  },
  {
    "title": "Copper sulfate crystals",
    "subjects": "chem",
    "pattern": "crystal|crystallisation|ionic solid|ionic lattice|copper sulfate",
    "author": "Julenfid97",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3ACuSO4_CRYSTALS.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6c/CuSO4_CRYSTALS.jpg/500px-CuSO4_CRYSTALS.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Universal indicator strip",
    "subjects": "chem",
    "pattern": "ph scale|universal indicator|acidic|alkaline|ph measurement|acid strength",
    "author": "Rupal Dugar",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AUniversal_Indicator_strip_showing_acidity.JPG",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/Universal_Indicator_strip_showing_acidity.JPG/960px-Universal_Indicator_strip_showing_acidity.JPG",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Boyle’s law experimental apparatus",
    "subjects": "chem",
    "pattern": "boyle|pressure.volume|gas pressure|gas law",
    "author": "Ppritchett",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3ABoyles_law_experiment.png",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/Boyles_law_experiment.png/960px-Boyles_law_experiment.png",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "E. coli colonies on agar",
    "subjects": "bio hb",
    "pattern": "bacteri|microbial culture|pathogen|antibiotic resistance",
    "author": "Gaurav",
    "license": "CC BY 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AColonies_of_Escherichia_coli_on_agar_plate.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/df/Colonies_of_Escherichia_coli_on_agar_plate.jpg/960px-Colonies_of_Escherichia_coli_on_agar_plate.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/"
  },
  {
    "title": "Phloem and xylem in a stem",
    "subjects": "bio",
    "pattern": "xylem|phloem|plant tissue|vascular bundle|plant transport",
    "author": "Michael Salaverry (barakplasma)",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3APhloem_and_Xylem_in_stem.svg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/1/10/Phloem_and_Xylem_in_stem.svg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "Eucalypt woodland in Lesueur National Park, WA",
    "subjects": "bio",
    "pattern": "woodland|ecosystem|habitat|biodiversity|conservation reserve|ecological organisation",
    "author": "BoundaryRider",
    "license": "CC BY-SA 3.0",
    "source": "https://commons.wikimedia.org/wiki/File%3ALesueurNationalPark_woodland.JPG",
    "src": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/LesueurNationalPark_woodland.JPG/960px-LesueurNationalPark_woodland.JPG",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/"
  },
  {
    "title": "Ammonite fossil imprint",
    "subjects": "bio",
    "pattern": "fossil record|fossil evidence|palaeontology|fossilisation|relative dating",
    "author": "Harshit SR",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AAmmonite_fossil_imprint.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/Ammonite_fossil_imprint.jpg/960px-Ammonite_fossil_imprint.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Illustrations of finch beak diversity",
    "subjects": "bio",
    "pattern": "darwin|finch|natural selection|adaptation|adaptive radiation|speciation",
    "author": "Moses J. Michelsohn",
    "license": "CC BY 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3A40013-Gould_Finches.png",
    "src": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/40013-Gould_Finches.png/960px-40013-Gould_Finches.png",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/"
  },
  {
    "title": "Stage 2 sleep EEG recording",
    "subjects": "psy",
    "pattern": "sleep stage|sleep cycle|sleep eeg|eeg|nrem|sleep spindles|sleep pattern",
    "author": "MrSandman",
    "license": "Public domain",
    "source": "https://commons.wikimedia.org/wiki/File%3ASleep_EEG_Stage_2.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/d/d8/Sleep_EEG_Stage_2.jpg",
    "licenseUrl": "https://creativecommons.org/publicdomain/mark/1.0/"
  },
  {
    "title": "Operant conditioning chamber (Skinner box)",
    "subjects": "psy",
    "pattern": "skinner|operant conditioning|reinforcement|punishment|operant",
    "author": "Artyom1226",
    "license": "CC BY-SA 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3ASkinner%27s_box.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/2/20/Skinner%27s_box.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/"
  },
  {
    "title": "Human neuron image",
    "subjects": "hb psy",
    "pattern": "neuron structure|nerve cell|neuronal structure|neuroanatomy",
    "author": "Nohara shiro",
    "license": "CC BY 4.0",
    "source": "https://commons.wikimedia.org/wiki/File%3AHuman_neuron.jpg",
    "src": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Human_neuron.jpg/500px-Human_neuron.jpg",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/"
  }
];
const STOP=new Set('the a an and or to of in on with for from by how what why when as it its is are at can using use their this into which under about reading evidence analysis application model principle models compare concepts processes process general scientific science explanation explain'.split(' '));
function words(str){return new Set(String(str||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').split(' ').map(x=>x.length>5?x.replace(/(?:s|es)$/,''):x).filter(x=>x.length>2&&!STOP.has(x)))}
function affinity(a,b){const x=words(a),y=words(b);return [...x].reduce((n,k)=>n+(y.has(k)?1:0),0)}
function visualKeys(item){const m=item.m,dict=w[SUBJECTS[item.course].visual]||{},focus=item.sections[0]?.title||item.title;let own=[...new Set([...item.sections.map(s=>s.diagram),m.diagram,...(m.screens||[]).map(s=>s.diagram)].filter(k=>k&&dict[k]))];let related=Object.keys(dict).map(k=>{let label=k+' '+dict[k].title,focusMatch=affinity(focus,label),sectionMatch=Math.max(0,...item.sections.map(s=>affinity(s.title,label))),specific=[...words(label)].some(x=>x.length>=7&&words(focus).has(x));return [k,focusMatch*6+sectionMatch*4+affinity(m.title,label)*2,focusMatch>=2||sectionMatch>=2||specific]}).filter(x=>x[2]||(!own.length&&x[1]>=4)).sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]);own=[...new Set([...own,...related])];if(!own.length&&item.course==='Psychology ATAR'&&/sleep/i.test(m.title))own=['sleepstages','circadian'].filter(k=>dict[k]);return own.sort((a,b)=>{const rank=k=>affinity(focus,k+' '+dict[k].title)*5+affinity(item.title,dict[k].title)*3+(item.sections[0]?.diagram===k?18:0)+(item.sections.some(s=>s.diagram===k)?4:0);return rank(b)-rank(a)})}
function imageKeys(item){const m=item.m,im=w.HBFreshImages||{},focus=item.sections[0]?.title||item.title;let keys=[...new Set([...(m.images||[]),m.diagram,...item.sections.map(s=>s.diagram)].filter(k=>k&&im[k]))];if(item.course==='Chemistry ATAR')return [];if(item.course==='Psychology ATAR')keys=keys.filter(k=>['nervous','brain','neuron','synapse','reflex','myelin','cortex','brainstem'].includes(k));let allow=item.course==='Human Biology ATAR'||item.course==='Biology ATAR'||item.course==='Psychology ATAR';if(allow){let candidates=Object.keys(im).filter(k=>{if(item.course==='Psychology ATAR'&&!['nervous','brain','neuron','synapse','reflex','myelin','cortex','brainstem'].includes(k))return false;if(item.course==='Biology ATAR'&&/^y11-/.test(k))return false;return affinity(focus,im[k].title)>=2});keys=[...new Set([...keys,...candidates])]}return keys.sort((a,b)=>{const rank=k=>affinity(focus,im[k].title)*5+affinity(item.title,im[k].title)*3+(item.sections[0]?.diagram===k?30:0)+(m.images||[]).includes(k)*2;return rank(b)-rank(a)})}
function curated(item,exact=false){let key=SUBJECTS[item.course].key, focus=item.title+' '+(item.sections[0]?.title||''),related=item.sections.map(x=>x.title).join(' '),module=item.m.title;return CURATED.filter(x=>x.subjects.split(' ').includes(key)).map(x=>{const re=new RegExp(x.pattern,'i');return {...x,score:re.test(focus)?12:!exact&&re.test(related)?8:!exact&&re.test(module)?3:0}}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,4)}
function diagramData(item,key){let d=(w[SUBJECTS[item.course].visual]||{})[key];if(!d||!d.svg)return '';return d.svg}
function diagram(item,key,mini=false){let d=(w[SUBJECTS[item.course].visual]||{})[key];if(!d)return '';let svg=d.svg||'';if(mini)return '<img class="s27-topic-visual" loading="lazy" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)+'" alt="'+esc(d.title)+'">';let prefix=item.id+'-'+key+'-';svg=svg.replace(/\bid="([^"]+)"/g,(_,id)=>'id="'+prefix+id+'"').replace(/url\(#([^)]*)\)/g,(_,id)=>'url(#'+prefix+id+')').replace(/aria-labelledby="([^"]+)"/g,(_,id)=>'aria-labelledby="'+prefix+id+'"');return '<figure class="s27-figure s27-model">'+svg+'<figcaption><strong>'+esc(d.title)+'</strong><span>'+esc(d.explain||'')+'</span>'+(d.limit?'<span class="s27-model-limit"><strong>Model limitation.</strong> '+esc(d.limit)+'</span>':'')+'<small>Original Learning Vault illustration</small></figcaption></figure>'}
function figRef(d){return '<a href="'+esc(d.source||d.imageSource)+'" target="_blank" rel="noopener noreferrer">'+esc(d.title)+'</a> — '+esc(d.author||'Source contributor')+(d.license?' · '+(d.licenseUrl?'<a href="'+esc(d.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(d.license)+'</a>':esc(d.license)):'')}
function imageFigure(d,mini=false){if(!d||!d.src)return '';let img='<img loading="lazy" decoding="async" src="'+esc(d.src)+'" alt="'+esc(d.alt||d.title)+'" referrerpolicy="no-referrer">';return mini?img:'<figure class="s27-figure s27-source-figure">'+img+'<figcaption><strong>'+esc(d.title)+'</strong><small>'+figRef(d)+'</small></figcaption></figure>'}
function sourceImage(key,mini=false){return imageFigure((w.HBFreshImages||{})[key],mini)}
function readingSections(i){let all=teaching(i.m),selected=[...i.sections];if(!all.length)return selected;let first=all.indexOf(i.sections[0]),focus=i.sections[0]?.title||i.title;let pool=all.map((a,j)=>({a,j,rank:affinity(focus,a.title)*5+affinity(i.title,a.title)*3-Math.abs(j-(first>=0?first:0))*.4})).filter(x=>!selected.includes(x.a));pool.sort((a,b)=>b.rank-a.rank);let limit=Math.min(all.length,i.mode==='review'?5:6);for(let p of pool){if(selected.length>=limit)break;selected.push(p.a)}return selected}
const photoTopics={chem:[/atom|electron|spectr|isoto|periodic/i,/bond|solid|ionic|metal|crystal|gas|structure/i,/acid|base|titr|solution|equilibr|concentr|calor/i,/redox|electro|oxid|corros|cell/i,/organic|polymer|ester|alk|functional|synth/i],hb:[/body|organ|endocr|homeo|muscle|respir|digest|nerve|brain|repro/i,/cell|membrane|micro|tissue/i,/dna|gene|chromos|inheri|protein|pcr|biotech/i,/blood|immune|disease|pathog|heart/i,/evol|homin|fossil|primat|biped|selection/i],bio:[/ecosystem|biodiv|classif|habitat|niche|popul|conserv/i,/field|sampl|inquiry|data|measure/i,/plant|photo|cell|membrane|water|enzyme/i,/dna|genet|inherit|mei|protein|evol/i,/animal|disease|immun|environ|adapt|homeo/i],psy:[/brain|nerve|neuron|synap|biolog|sleep/i,/memory|learn|conditioning|attention|cognit/i,/group|social|attitude|prosocial|stereo|conform/i,/research|data|study|ethic|percep|experiment/i,/wellbeing|health|motiv|stress|emotion|develop/i]};
function photoIndex(item){let k=SUBJECTS[item.course].key,arr=photoTopics[k],i=arr.findIndex(r=>r.test(item.title));if(i<0)i=arr.findIndex(r=>r.test(item.m.title));if(i<0)i=0;return ['chem','hb','bio','psy'].indexOf(k)*5+i}
const extraPhotoTopics={chem:[/metal|alloy|copper|corros/i,/gas|pressure|volume|collision/i,/calor|enthalpy|energy|thermal/i,/chromat|separation|mixture|rf value/i,/polymer|plastic|addition|condensation/i],hb:[/heart|cardio|circulat/i,/lung|alveol|ventilat|respirat/i,/kidney|nephron|water balance|excret/i,/immune|antibody|pathogen|disease|inflamm/i,/embryo|fetal|fertili|pregnan|reproduct/i],bio:[/plant|leaf|transpir|xylem|phloem|photo/i,/cell|microscop|organelle|membrane/i,/aquatic|ecology|ecosystem|water|marine/i,/conserv|extinct|biosecurity|threat/i,/dna|genet|biotech|pcr|replica/i],psy:[/attachment|infant|child|develop|lifespan/i,/survey|questionnaire|data|sample|ethic|variable/i,/operant|reinforce|reward|token|condition/i,/sleep|circadian/i,/retrieval|rehearsal|learning|processing|memory/i]};function extraIndex(item){let k=SUBJECTS[item.course].key,a=extraPhotoTopics[k],i=a.findIndex(r=>r.test(item.title));if(i<0)i=a.findIndex(r=>r.test(item.m.title));return i<0?-1:['chem','hb','bio','psy'].indexOf(k)*5+i}function photo(item,mini=false,secondary=false){let ex=extraIndex(item),i=secondary?photoIndex(item):ex>=0?ex:photoIndex(item),add=!secondary&&ex>=0;return '<div class="s27-photo'+(add?' s27-extra':'')+'" style="--px:'+((i%5)*25)+'%;--py:'+Math.floor(i/5)*100/3+'%" role="img" aria-label="Illustrative science photograph for '+esc(item.m.title)+'"></div>'}
function thumbnail(i){if(w.LessonCover2027){let a=curated(i,true),r=a.length?a[(i.lesson-1)%a.length]:null;return '<div class="s27-concept-thumb">'+w.LessonCover2027.render(i,i.course,r?.src)+'</div>'}let im=w.HBFreshImages||{},keys=visualKeys(i),imKeys=imageKeys(i),image=imKeys.find(k=>affinity(i.title+' '+(i.sections[0]?.title||''),im[k].title)>=1)||(!keys.length?imKeys[0]:null),real=curated(i,true)[0]||(!keys.length&&!image?curated(i)[0]:null),fallback=keys.length?diagram(i,keys[0],true):real&&image?sourceImage(image,true):photo(i,true);if(real||image){let img=real?imageFigure(real,true):sourceImage(image,true);return '<div class="s27-concept-thumb s27-has-image">'+img+'<div class="s27-thumb-fallback" hidden>'+fallback+'</div></div>'}return '<div class="s27-concept-thumb">'+fallback+'</div>'}
function question(q,mode){return '<div class="s27-question"><h3>'+esc(q.title||'Application')+(q.marks?' ('+q.marks+' marks)':'')+'</h3><p>'+esc(q.prompt)+'</p>'+'<details class="lv-solution"><summary>Reveal worked solution and marking guidance</summary>'+steps(q)+'</details>'+'</div>'}
function steps(q){return '<ol>'+((q.steps||[]).map(s=>'<li'+(typeof s==='string'&&s.includes(' = ')&&s.length<125?' class="s27-calculation"':'')+'>'+esc(s)+'</li>').join(''))+'</ol>'}
function qsFor(i){let qs=i.m.questions||[],worked=qs.filter(q=>!q.practice),prac=qs.filter(q=>q.practice);let focus=i.title+' '+(i.sections[0]?.title||'');const rank=q=>affinity(focus,(q.title||'')+' '+q.prompt);let sort=a=>a.slice().sort((x,y)=>rank(y)-rank(x));return {worked:sort(worked.length?worked:qs).slice(0,6),prac:sort(prac).slice(0,10)}}
function referenceList(i,usedImages){let m=i.m,refs=(m.references||[]).filter(x=>Array.isArray(x)&&/^https?:\/\//.test(x[1]));return '<section class="s27-references"><h2>References and image credits</h2><ul><li><a href="'+sourceLink(i.course)+'" target="_blank" rel="noopener noreferrer">SCSA '+esc(i.course)+' syllabus and assessment materials</a></li>'+refs.map(x=>'<li><a href="'+esc(x[1])+'" target="_blank" rel="noopener noreferrer">'+esc(x[0])+'</a></li>').join('')+(m.sourcePaths||[]).map(x=>'<li>Resource Hub presentation: '+esc(x.split('/').pop())+'</li>').join('')+'</ul>'+(usedImages.length?'<h3>Figures and photographs</h3><ol>'+usedImages.map(d=>'<li>'+figRef(d)+'</li>').join('')+'</ol>':'')+'<p>Learning Vault diagrams and ATAR-style worked questions are independently authored. External figures remain credited to their respective creators. Practice questions are not official SCSA examination questions.</p></section>'}
function lessonHTML(i){let m=i.m,sections=readingSections(i),keys=visualKeys({...i,sections}),im=w.HBFreshImages||{},images=imageKeys({...i,sections}),external=curated({...i,sections}),q=qsFor(i),bank=m.bank||[],picked=bank.slice().sort((a,b)=>affinity(i.title,b.q)-affinity(i.title,a.q)).slice(0,9),focus=i.sections[0]?.title||m.title,used=new Set(),usedImages=[],figIds=new Set();const addImage=d=>{if(!d||!d.src||figIds.has(d.src))return '';figIds.add(d.src);usedImages.push(d);return imageFigure(d)};const addDiagram=k=>{if(!k||used.has(k))return '';used.add(k);return diagram(i,k)};
let hero=external.find(x=>x.score===12)||images.map(k=>im[k]).find(d=>affinity(focus,d.title)>=1),heroContent=hero?addImage(hero):keys[0]?addDiagram(keys[0]):images[0]?addImage(im[images[0]]):'';
let html='<header class="s27-chapter-head"><div class="s27-meta">'+esc(i.course)+' · Year '+i.year+' · Term '+i.term+' Week '+i.week+' · Lesson '+i.lesson+'</div><h1>'+esc(i.title)+'</h1><p class="s27-module">'+esc(m.title)+'</p><div class="s27-chapter-goal">'+esc(m.goal||m.scope||'')+'</div></header>'+ (w.ScienceEnhanced2027?.schedule()||'') +(heroContent?'<div class="s27-feature">'+heroContent+'</div>':'')+'<nav class="s27-chapter-nav" aria-label="Lesson contents"><a href="#'+i.id+'-targets">Learning goals</a><a href="#'+i.id+'-reading">Concept instruction</a><a href="#'+i.id+'-examples">Worked examples</a><a href="#'+i.id+'-practice">Worksheet</a><a href="#'+i.id+'-credits">References</a></nav><section class="s27-goal-grid" id="'+i.id+'-targets"><div><h2>Learning intentions</h2><ul><li>'+esc(m.goal||'Understand '+focus.toLowerCase()+' in the context of '+m.title.toLowerCase())+'</li><li>Apply concepts and evidence to worked and independent problems.</li></ul></div><div><h2>Success criteria</h2><ul><li>I can explain '+esc(focus.toLowerCase())+' using precise scientific language.</li><li>I can '+(sections[1]?'relate '+esc(sections[1].title.toLowerCase())+' to the key concept':'interpret relevant evidence')+'.</li><li>I can justify my answers using the marking guidance.</li></ul></div></section><section class="s27-preread"><h2>Pre-reading and resources</h2><p>'+esc(m.prior&&!/textbook|pearson|stawa/i.test(m.prior)?m.prior:'Review prerequisite ideas for '+m.title+' and revise vocabulary from the preceding lesson.')+'</p><ul><li><a href="'+sourceLink(i.course)+'" target="_blank" rel="noopener noreferrer">SCSA syllabus and support materials</a></li></ul></section>'+(w.ScienceEnhanced2027?.daily(i)||'')+'<section class="s27-reading" id="'+i.id+'-reading"><h2>Concept instruction</h2>';
sections.forEach((s,j)=>{let text=String(s.text||'');html+='<div class="s27-subsection"><h3>'+esc(s.title)+'</h3>'+text.split(/\n{2,}/).map(x=>'<p>'+esc(x)+'</p>').join('');let k=s.diagram&&keys.includes(s.diagram)?s.diagram:keys.find(k=>!used.has(k)&&affinity(s.title,(w[SUBJECTS[i.course].visual]||{})[k]?.title)>=1);if(k)html+=addDiagram(k);let fig=external.find(x=>!figIds.has(x.src)&&new RegExp(x.pattern,'i').test(s.title))||images.map(k=>im[k]).find(d=>!figIds.has(d.src)&&affinity(s.title,d.title)>=2);if(fig)html+=addImage(fig);html+='</div>'});
let gallery='';for(let k of keys.filter(k=>!used.has(k)).slice(0,Math.max(0,4-used.size)))gallery+=addDiagram(k);for(let d of [...external,...images.map(k=>im[k])].filter(d=>d&&!figIds.has(d.src)).slice(0,Math.max(0,3-figIds.size)))gallery+=addImage(d);if(gallery)html+='<section class="s27-visual-study"><h3>Visual study</h3>'+gallery+'</section>';
if(Array.isArray(m.tables)&&m.tables.length){for(let t of m.tables.slice(0,2)){if(t&&Array.isArray(t.headers)&&Array.isArray(t.rows))html+='<h3>'+esc(t.title)+'</h3><div class="s27-table-wrap"><table><thead><tr>'+t.headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+t.rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}}
if(m.read)html+='<blockquote>'+esc(m.read)+'</blockquote>';if(m.mis)html+='<aside class="s27-misconception"><strong>Common misconception</strong><p>'+esc(m.mis)+'</p></aside>';if(w.LessonDepth2027){let D=w.LessonDepth2027,arr=[...new Map(build(i.course,i.year).filter(x=>x.unit===i.unit).map(x=>[x.m.id,x.m])).values()],rel=D.pickRelated(m,arr,0,2),questions=[];for(let r of rel){let q=(r.questions||[]).find(q=>q.practice)||r.questions?.[0];if(q?.prompt&&q.steps)questions.push({prompt:q.prompt,answer:q.steps,marks:q.marks})}let meta={scope:'science',title:m.title,key:i.course,base:sections.map(x=>x.text),related:rel,questions,figureFor:r=>{let it={...i,id:i.id+'-extension-'+r.id,m:r,title:r.title,sections:teaching(r)};let k=visualKeys(it).find(k=>!used.has(k));if(!k)return '';used.add(k);return diagram(it,k)}};html+=D.teaching(meta);i.__depth=meta;}html+=(w.ScienceEnhanced2027?.caseModel(i)||'');html+='</section><section id="'+i.id+'-examples" class="s27-examples"><h2>Worked examples and ATAR-style questions</h2>'+q.worked.map(x=>question(x,'worked')).join('')+(w.ScienceEnhanced2027?.exercises(i)||'')+'</section><section id="'+i.id+'-practice" class="s27-worksheet"><h2>Worksheet — independent practice</h2><p>Attempt the questions before opening the marking guidance. Use Print Worksheet to make a separate copy.</p>'+q.prac.map(x=>question(x,'practice')).join('')+(w.ScienceEnhanced2027?.extraPractice(i,[...q.worked,...q.prac])||'');picked.forEach((b,j)=>{html+='<div class="s27-question"><p><strong>Concept check '+(j+1)+'.</strong> '+esc(b.q)+'</p><ol type="A">'+(b.o||[]).map(o=>'<li>'+esc(o)+'</li>').join('')+'</ol><details><summary>Answer and explanation</summary><p>'+esc((b.o||[])[b.a])+' — '+esc(b.why)+'</p></details></div>'});html+='<h3>Exit ticket</h3><p>Explain '+esc(focus.toLowerCase())+' from memory. Compare your response against the explanation.</p><details><summary>Self-check</summary><p>'+esc(i.sections[0]?.text||sections[0]?.text||'Check your explanation against the lesson notes.')+'</p></details>'+(i.__depth?w.LessonDepth2027.practice(i.__depth):'')+'</section><div id="'+i.id+'-credits">'+referenceList(i,usedImages)+'</div>';return html}
function scoped(){return (state.all||[]).filter(i=>w.LessonBrowse2027.matches(state.c,i,state.t))}function navigation(){const v=root().querySelector('.s27-week').value;return scoped().filter(i=>!v||w.LessonBrowse2027.topic(state.c,i)===v)}function select(c,y,t,cb={}){const r=root();if(!r)return;state={c,y,t,cb,all:build(c,y)};r.hidden=false;r.querySelector('.s27-title').textContent='2027 '+c+' · Year '+y;r.querySelector('.s27-search').value='';let sel=r.querySelector('.s27-week');w.LessonBrowse2027.topics(sel,c,scoped());back(false);return state.all}
function list(){const r=root(),search=r.querySelector('.s27-search').value.toLowerCase().trim(),week=r.querySelector('.s27-week').value,items=scoped().filter(i=>(!week||week===w.LessonBrowse2027.topic(state.c,i))&&(!search||(i.title+' '+i.m.title).toLowerCase().includes(search)));state.visible=items;let groups=new Map();items.forEach(i=>{let k=w.LessonBrowse2027.group(state.c,i,state.t);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)});r.querySelector('.s27-status').textContent=items.length+' lessons';r.querySelector('.s27-list').innerHTML=[...groups].map(([k,ls])=>'<section class="s27-weekgroup"><h3>'+esc(k)+'</h3><div class="s27-grid">'+ls.map(i=>'<button class="s27-card" data-id="'+i.id+'" data-focus="'+esc(i.sections[0]?.title||i.title)+'" data-idea="'+esc(String(i.sections[0]?.text||i.sections[0]?.body||i.title).replace(/<[^>]+>/g,''))+'" type="button">'+thumbnail(i)+'<span class="s27-cardtext"><small>Lesson '+i.lesson+' · '+(i.mode==='review'?'Consolidation':'Unit '+i.unit)+'</small><strong>'+esc(i.title)+'</strong><span>'+esc(i.m.title)+'</span></span></button>').join('')+'</div></section>').join('')||'<p>No lessons match the search.</p>';state.cb.onList?.(items);}
function back(push=true){const r=root();if(!r||!state.all)return;r.querySelector('.s27-page').hidden=true;r.querySelector('.s27-actions').hidden=true;r.querySelector('.s27-list').hidden=false;r.querySelector('.s27-controls').hidden=false;list();state.current=null;if(push){const u=new URL(location.href);u.searchParams.delete('topic');u.searchParams.set('course',state.c);u.searchParams.set('year',state.y);u.searchParams.set('unit',state.t||'All strands');u.hash='science-2027';history.pushState(null,'',u)}state.cb.onClose?.()}
function openLesson(id,push=true){let i=state.all?.find(x=>x.id===id)||state.all?.find(x=>x.m.id===id);if(!i)return false;const r=root();if(!scoped().includes(i)){state.t=w.LessonBrowse2027.strand(state.c,i);const sel=document.getElementById('unit');if(sel&&[...sel.options].some(o=>o.value===state.t))sel.value=state.t;w.LessonBrowse2027.topics(r.querySelector('.s27-week'),state.c,scoped())}if(r.querySelector('.s27-week').value&&r.querySelector('.s27-week').value!==w.LessonBrowse2027.topic(state.c,i))r.querySelector('.s27-week').value='';state.current=i;r.querySelector('.s27-list').hidden=true;r.querySelector('.s27-controls').hidden=true;r.querySelector('.s27-actions').hidden=false;let p=r.querySelector('.s27-page');p.innerHTML=lessonHTML(i);window.LessonAnswers2027?.prepare(p);p.hidden=false;r.querySelector('.s27-status').textContent='Term '+i.term+' · Week '+i.week+' · Lesson '+i.lesson;let nav=navigation(),ix=nav.indexOf(i);r.querySelector('.s27-prev').disabled=ix===0;r.querySelector('.s27-next').disabled=ix===nav.length-1;if(push){const u=new URL(location.href);u.searchParams.set('course',i.course);u.searchParams.set('year',i.year);u.searchParams.set('unit',state.t||'All strands');u.searchParams.set('topic',i.id);u.hash='science-2027:'+i.id;history.pushState(null,'',u)}state.cb.onOpen?.(i);p.scrollIntoView({behavior:'smooth',block:'start'});return true}
function hide(){let r=root();if(r)r.hidden=true;state={}}
function init(){let r=root();if(!r)return;r.addEventListener('error',e=>{if(e.target.tagName!=='IMG')return;let wrap=e.target.closest('.s27-has-image');if(wrap){e.target.hidden=true;let fb=wrap.querySelector('.s27-thumb-fallback');if(fb)fb.hidden=false}else{let fig=e.target.closest('.s27-source-figure');if(fig){e.target.hidden=true;fig.classList.add('s27-image-unavailable')}}},true);r.addEventListener('click',e=>{let anchor=e.target.closest('.s27-chapter-nav a');if(anchor){e.preventDefault();const target=document.getElementById(anchor.getAttribute('href').slice(1));target?.scrollIntoView({behavior:'smooth',block:'start'});return}let card=e.target.closest('[data-id]');if(card){openLesson(card.dataset.id);return}if(e.target.closest('.s27-back'))back();if(e.target.closest('.s27-print')){document.body.classList.add('s27-printing');w.print();document.body.classList.remove('s27-printing')}if(e.target.closest('.s27-print-work')){document.body.classList.add('s27-printing','s27-worksheet-printing');w.print();document.body.classList.remove('s27-printing','s27-worksheet-printing')}let dx=e.target.closest('.s27-prev')?-1:e.target.closest('.s27-next')?1:0;if(dx&&state.current){let nav=navigation(),i=nav[nav.indexOf(state.current)+dx];if(i)openLesson(i.id)}});r.querySelector('.s27-week').addEventListener('change',list);r.querySelector('.s27-search').addEventListener('input',list)}
w.Science2027Reader={has:c=>c in SUBJECTS,build,select,openLesson,back,hide,lessonHTML,photoIndex,thumbnail,visualKeys,imageKeys,curated,readingSections};if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init()}
})(window);
