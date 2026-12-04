import { assessmentDirectory } from './assessment-directory.mjs?v=1';
import { directoryView } from './powerpoint-directory.mjs?v=resource-tree-4';
import { applyWorksheetPlacements, getSourceUrl, normalizeCatalogue, worksheetPlacementsUrl } from './live-catalogue.mjs?v=curriculum-map-1';
import { organiseWorksheets, worksheetQuery, worksheetScore } from './worksheet-catalogue.mjs?v=1';
import { curriculumPoints, matchesCurriculumPoint } from './curriculum-map.mjs?v=1';
'use strict';

const collections = {
  assessments: ['Assessments', 'school-resource-library'],
  exams: ['Exams', 'exam-library'],
  textbooks: ['Textbooks', 'textbook-library'],
  powerpoints: ['PowerPoints', 'powerpoint-library'],
  videos: ['Videos', 'video-library'],
  worksheets: ['Worksheets', 'worksheet-vault'],
};
const filters = [...document.querySelectorAll('.filters select')].map(menu => menu.id);
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-AU');
const collator = new Intl.Collator('en-AU', { numeric: true, sensitivity: 'base' });
const collectionIcons = { all: '▦', assessments: '▤', exams: '▣', textbooks: '▥', powerpoints: '▰', videos: '▷', worksheets: '▧' };
const rows = [];
const selected = document.body.dataset.collection;
let pending = Boolean(selected);
let loadNotice = '';
let page = 1;
let powerpointView = 'grid';
let assessmentView = 'grid';
let curriculumView = false;
let curriculumYear = 7;
let curriculumArea = "Science";
let curriculumTopic = null;
let curriculumPoint = null;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function link(label, url) {
  const anchor = element('a', label);
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

const optionLabels = {
  curriculum: 'SCSA curriculum topics', extra: 'Extra Worksheets', unspecified: selected === 'worksheets' ? 'Year to review' : 'Year not specified',
  answers: 'With answers / marking key', support: 'With supporting resources', unlinked: 'Unlinked answer files',
};

function values(row, field) {
  if (field === 'year') return row.years.length || row.kind !== 'assessments' ? row.years : ['unspecified'];
  if (field === 'school') return [row.school || row.publisher].filter(Boolean);
  if (field === 'collection') return [row.collection || 'curriculum'];
  if (field === 'resourceTypes') return row.resourceTypes || [row.format || 'Worksheet'];
  if (field === 'fileFormats') return row.fileFormats || [row.format].filter(Boolean);
  if (field === 'materials') {
    return [
      (row.answer || row.integratedAnswers) && !row.unlinkedAnswer && 'answers',
      row.supportCount && row.related?.length && 'support',
      (row.unlinkedAnswer || row.role === 'Answers / marking key') && 'unlinked',
    ].filter(Boolean);
  }
  const value = row[field];
  return (Array.isArray(value) ? value : [value]).filter(value => value != null && value !== '').map(String);
}

function yearOrder(row) {
  return Number.parseInt(row.years[0], 10) || 99;
}

function compareRows(a, b, sort) {
  if (sort === 'newest') return (Date.parse(b.added) || 0) - (Date.parse(a.added) || 0);
  if (sort === 'school') return collator.compare(a.school || a.publisher || '', b.school || b.publisher || '');
  if (sort === 'year') return yearOrder(a) - yearOrder(b);
  if (sort === 'curriculum') return Number(a.collection === 'extra') - Number(b.collection === 'extra')
    || yearOrder(a) - yearOrder(b) || collator.compare(a.strand || '', b.strand || '');
  return 0;
}

function matching(pool, field) {
  const value = $(field).value;
  return value ? pool.filter(row => values(row, field).includes(value)) : pool;
}

function render() {
  let pool = rows.slice();
  if (!curriculumView) filters.forEach(field => {
    const menu = $(field);
    const old = menu.value;
    const options = [...new Set(pool.flatMap(row => values(row, field)))].sort(collator.compare);
    menu.replaceChildren(new Option(menu.dataset.all, ''), ...options.map(value =>
      new Option(field === 'year' && /^\d+$/.test(value) ? 'Year ' + value : optionLabels[value] || value, value)));
    if (options.includes(old)) menu.value = old;
    pool = matching(pool, field);
  });
  const sort = $('sort').value;
  if (selected === 'worksheets') {
    if (curriculumView) {
      pool = curriculumPoint ? pool.filter(row => matchesSelectedPoint(row, curriculumPoint))
        : curriculumTopic ? pool.filter(row => curriculumKey(row) === curriculumTopic) : [];
    }
    const query = worksheetQuery(curriculumView ? '' : $('query').value);
    pool = pool.map(row => ({ row, score: query.active ? worksheetScore(row, query) : 0 }))
      .filter(result => result.score >= 0)
      .sort((a, b) => (sort === 'curriculum' ? b.score - a.score : 0)
        || compareRows(a.row, b.row, sort) || collator.compare(a.row.title, b.row.title))
      .map(result => result.row);
  } else {
    const terms = $('query').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length) pool = pool.filter(row => terms.every(term => row.search.includes(term)));
    pool.sort((a, b) => compareRows(a, b, sort) || collator.compare(a.title, b.title));
  }
  const pageSize = Number($('pageSize')?.value) || 24;
  const totalPages = Math.max(1, Math.ceil(pool.length / pageSize));
  page = Math.min(page, totalPages);
  const start = (page - 1) * pageSize;
  const shown = pool.slice(start, start + pageSize);
  $('status').textContent = (pool.length
    ? number.format(start + 1) + '–' + number.format(start + shown.length) + ' of ' + number.format(pool.length) + ' resources'
    : curriculumView && !curriculumPoint && !curriculumTopic ? 'Select a syllabus dot point or topic.'
    : pending ? 'Loading catalogue…'
    : curriculumView ? 'No worksheets are currently mapped to this selection.'
    : 'No resources match these filters.')
    + (pending && pool.length ? ' · Loading more…' : '')
    + (loadNotice ? ' · ' + loadNotice : '');
  if (selected === 'assessments' && assessmentView === 'directory') {
    assessmentDirectory(pool, $('results'), open);
    $('status').textContent = number.format(pool.length) + ' assessments in directory' + (pending ? ' · Loading more…' : '');
    $('pages').replaceChildren();
    return;
  }
  if (selected === 'powerpoints' && powerpointView === 'directory') {
    directoryView(pool, $('results'), open);
    $('status').textContent = number.format(pool.length) + ' PowerPoints in directory' + (pending ? ' · Loading more…' : '');
    $('pages').replaceChildren();
    return;
  }
  $('results').replaceChildren(...shown.map(card));
  $('pages').replaceChildren();
  if (totalPages > 1) {
    const previous = element('button', 'Previous');
    const next = element('button', 'Next');
    previous.disabled = page === 1;
    next.disabled = page === totalPages;
    const move = offset => {
      page += offset;
      render();
      $('status').scrollIntoView({ block: 'start' });
      $('pages').querySelector(offset > 0 ? 'button:last-child:not(:disabled)' : 'button:first-child:not(:disabled)')?.focus({ preventScroll: true });
    };
    previous.onclick = () => move(-1);
    next.onclick = () => move(1);
    $('pages').append(previous, element('span', 'Page ' + page + ' of ' + totalPages), next);
  }
}

function metadata(row) {
  const years = row.years.length ? row.years.map(year => /^\d+$/.test(year) ? 'Year ' + year : year).join(', ') : '';
  return [row.subject, years, row.strand, row.topic, row.pathway, row.unit, row.examYear].filter(Boolean);
}

function card(row) {
  const article = element('article', '', 'card');
  article.dataset.kind = row.kind;
  const tile = element('div', '', 'tile');
  tile.append(element('span', collectionIcons[row.kind], 'tile-icon'));
  tile.append(element('span', row.format || collections[row.kind][0], 'tile-format'));
  tile.setAttribute('aria-hidden', 'true');
  if (row.thumbnail) {
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.onerror = () => image.remove();
    image.src = row.thumbnail;
    tile.prepend(image);
    image.addEventListener('load', () => tile.classList.add('has-image'), { once: true });
  }
  const body = element('div', '', 'card-body');
  const action = element('button', row.kind === 'videos' ? 'Watch' : 'Preview');
  action.setAttribute('aria-label', action.textContent + ' ' + row.title);
  action.onclick = () => open(row);
  body.append(element('span', collections[row.kind][0], 'card-category'), element('h3', row.title), element('p', metadata(row).slice(0, 4).join(' · '), 'meta'));
  if (row.answer) body.append(element('p', ['assessments', 'exams'].includes(row.kind) ? 'Marking key included' : 'Answer key included', 'meta'));
  if (row.integratedAnswers && !row.answer) body.append(element('p', 'Answers in document', 'meta'));
  if (row.supportCount) body.append(element('p', number.format(row.supportCount) + (row.supportCount === 1 ? ' supporting file' : ' supporting files'), 'meta'));
  body.append(action);
  article.append(tile, body);
  return article;
}

function preview(file, provided, title, isVideo) {
  const mediaUrl = new URL(file);
  const box = $('preview');
  box.replaceChildren();
  if (isVideo && /\.(mp4|webm|ogv)$/i.test(mediaUrl.pathname)) {
    const video = element('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.poster = '';
    video.onerror = () => box.append(element('p', 'Playback is unavailable here. Use Open original to access the video.'));
    video.src = file;
    box.append(video);
    return;
  }
  let frameUrl = provided;
  if (mediaUrl.hostname === 'youtu.be' || ['www.youtube.com', 'youtube.com'].includes(mediaUrl.hostname)) {
    const id = mediaUrl.searchParams.get('v') || mediaUrl.pathname.split('/').pop();
    if (/^[\w-]{11}$/.test(id)) frameUrl = 'https://www.youtube-nocookie.com/embed/' + id;
  } else if (['vimeo.com', 'www.vimeo.com'].includes(mediaUrl.hostname)) {
    const id = mediaUrl.pathname.split('/').filter(Boolean).pop();
    if (/^\d+$/.test(id)) frameUrl = 'https://player.vimeo.com/video/' + id;
  }
  if (!frameUrl && /\.pdf$/i.test(mediaUrl.pathname)) frameUrl = file;
  if (!frameUrl && /\.(docx?|pptx?|xlsx?)$/i.test(mediaUrl.pathname)) {
    frameUrl = 'https://view.officeapps.live.com/op/embed.aspx?src=' + encodeURIComponent(file);
  }
  if (!frameUrl) {
    box.append(element('p', 'Use Open original to view this resource.'));
    return;
  }
  const frame = element('iframe');
  frame.title = title;
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.src = frameUrl;
  box.append(frame);
}

function open(row) {
  $('detail-title').textContent = row.title;
  $('detail-meta').textContent = [...metadata(row), row.role, row.publisher].filter(Boolean).join(' · ');
  const action = element('button', 'Preview resource');
  action.onclick = () => preview(row.file, row.preview, row.title, row.kind === 'videos');
  $('actions').replaceChildren(link('Open original', row.file));
  if (row.answer) {
    const name = ['assessments', 'exams'].includes(row.kind) ? 'marking key' : 'answer key';
    const key = element('button', 'Preview ' + name);
    key.onclick = () => preview(row.answer, row.answerPreview, name, false);
    $('actions').append(action, key, link('Open ' + name, row.answer));
  }
  const files = $('related-files');
  files.replaceChildren();
  files.hidden = !row.related.length;
  if (row.related.length) {
    files.append(element('h3', 'Related documents'));
    const list = element('ul');
    for (const related of row.related) {
      const item = element('li');
      const show = element('button', 'Preview');
      show.setAttribute('aria-label', 'Preview ' + related.title);
      show.onclick = () => preview(related.href, related.preview, related.title, false);
      item.append(link(related.title, related.href), ' ', show);
      list.append(item);
    }
    files.append(list);
    if (!row.answer) $('actions').append(action);
  }
  action.onclick();
  $('detail').showModal();
}

for (const [kind, [title, repo]] of Object.entries(collections)) {
  const tab = element('a', '', 'collection-tab');
  tab.href = kind + '.html';
  tab.dataset.kind = kind;
  if (kind === selected) tab.setAttribute('aria-current', 'page');
  const icon = element('span', collectionIcons[kind], 'collection-icon');
  icon.setAttribute('aria-hidden', 'true');
  tab.append(icon, element('strong', title, 'collection-caption'));
  $('collections').append(tab);
  $('sources').append(link(title, 'https://science-vault.github.io/' + repo + '/'));
}

const questionTab = element('a', '', 'collection-tab');
questionTab.href = 'questions.html';
questionTab.dataset.kind = 'questions';
const questionIcon = element('span', '▥', 'collection-icon');
questionIcon.setAttribute('aria-hidden', 'true');
questionTab.append(questionIcon, element('strong', 'Question Database', 'collection-caption'));
$('collections').append(questionTab);

const puzzleTab = element('a', '', 'collection-tab');
puzzleTab.href = 'https://puzzles-vault.jjdcruz27.chatgpt.site';
const puzzleIcon = element('span', '✦', 'collection-icon');
puzzleIcon.setAttribute('aria-hidden', 'true');
const puzzleCaption = element('strong', 'Puzzles Vault', 'collection-caption');
const puzzleCount = element('small', 'Loading count…');
puzzleCount.style.cssText = 'display:block;font-weight:400;font-size:12px;margin-top:4px;color:inherit';
puzzleCaption.append(puzzleCount);
puzzleTab.append(puzzleIcon, puzzleCaption);
$('collections').append(puzzleTab);

const builderTab = element('a', '', 'collection-tab');
builderTab.href = 'worksheet-builder.html';
const builderIcon = element('span', '▤', 'collection-icon');
builderIcon.setAttribute('aria-hidden', 'true');
builderTab.append(builderIcon, element('strong', 'Worksheet Builder', 'collection-caption'));
$('collections').append(builderTab);

function loadPuzzleCount() {
  const origin = new URL(puzzleTab.href).origin;
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = 'Puzzles Vault catalogue count';
  frame.src = origin + '/count.html?hub=' + encodeURIComponent(location.origin);
  const timeout = setTimeout(() => finish(null), 12000);

  function finish(count) {
    clearTimeout(timeout);
    window.removeEventListener('message', receive);
    frame.remove();
    puzzleCount.textContent = Number.isSafeInteger(count) && count >= 0
      ? number.format(count) + ' puzzles'
      : 'Count unavailable';
  }

  function receive(event) {
    if (event.origin !== origin || event.source !== frame.contentWindow || event.data?.type !== 'puzzles-vault-count') return;
    finish(event.data.count);
  }

  window.addEventListener('message', receive);
  document.body.append(frame);
}
loadPuzzleCount();


async function updateCollectionCounts() {
  const tabs = [...document.querySelectorAll('#collections .collection-tab[data-kind]')];
  await Promise.allSettled(tabs.map(async tab => {
    const kind = tab.dataset.kind;
    const caption = tab.querySelector('.collection-caption');
    const count = element('small', 'Loading count…');
    count.style.cssText = 'display:block;font-weight:400;font-size:12px;margin-top:4px;color:inherit';
    caption.append(count);
    try {
      let total;
      if (kind === 'questions') {
        const base = 'https://science-vault.github.io/science-vault-wa/';
        if (!window.PracticeStudioCatalog) await new Promise((resolve,reject)=>{
          const script=document.createElement('script');script.src=base+'practice-studio-catalog.js?v=2026.11.28-accounting127';script.onload=resolve;script.onerror=reject;document.head.append(script);
        });
        const results=await Promise.allSettled(window.PracticeStudioCatalog.indices.map(file=>fetchCatalogue(base+file)));
        const ids=new Set();let missing=0;
        for(const result of results){
          if(result.status!=='fulfilled'){missing++;continue;}
          const data=result.value;
          const items=Array.isArray(data)?data:data.questions||data.items||data.entries;
          if(!Array.isArray(items)){missing++;continue;}
          for(const q of items) ids.add(q.id||q.hash||JSON.stringify(q));
        }
        if(missing===results.length) throw Error('Question indices unavailable');
        total=ids.size;
        count.textContent=number.format(total)+(missing?' loaded questions (partial)':' questions');
      } else {
        try {
          total = normalizeCatalogue(kind, await fetchCatalogue(getSourceUrl(kind))).length;
          count.textContent = number.format(total) + ' resources';
        } catch (error) {
          console.warn('Live count unavailable:', kind, error);
          const counts = await (snapshotCounts ??= fetchCatalogue('catalogue-counts.json'));
          if (!Number.isInteger(counts[kind])) throw error;
          count.textContent = number.format(counts[kind]) + ' resources (saved count)';
        }
      }
    } catch(error){count.textContent='Count unavailable';console.warn(kind,error);}
  }));
}
let snapshotCounts;
if (!selected) updateCollectionCounts();

async function fetchCatalogue(url) {
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw Error('Catalogue returned HTTP ' + response.status);
  return response.json();
}

async function loadCatalogue() {
  try {
    let resources;
    try {
      const catalogue = await fetchCatalogue(getSourceUrl(selected));
      if (selected === 'worksheets') {
        try {
          applyWorksheetPlacements(catalogue, await fetchCatalogue(worksheetPlacementsUrl));
        } catch (error) { console.warn('Reviewed worksheet placements unavailable:', error); }
      }
      resources = normalizeCatalogue(selected, catalogue);
    } catch (error) {
      console.warn('Live catalogue unavailable:', error);
      if (selected === 'worksheets' && location.hostname.endsWith('.chatgpt.site')) {
        const response = await fetch('worksheets.snapshot', { signal: AbortSignal.timeout(90000) });
        if (!response.ok) throw Error('Worksheet snapshot returned HTTP ' + response.status);
        resources = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      } else {
        resources = await fetchCatalogue(selected + '.json');
      }
      if (!Array.isArray(resources)) throw Error('Invalid backup catalogue');
      if (selected === 'worksheets') resources = organiseWorksheets(resources).map(row => ({
        ...row, years: row.years.length ? row.years : ['unspecified'],
      }));
      loadNotice = 'Showing a saved copy because the live collection is unavailable';
    }
    for (const row of resources) {
      row.kind = selected;
      if (selected !== 'worksheets') row.search = [row.title, ...metadata(row), row.area, row.publisher, row.description,
        row.format, row.role, ...(row.keywords || []), row.searchText].filter(Boolean).join(' ').toLowerCase();
      rows.push(row);
    }
  } catch (error) {
    loadNotice = 'Catalogue unavailable. Refresh to try again';
    if (selected === 'powerpoints' && !location.hostname.endsWith('.chatgpt.site')) {
      $('sources').prepend(link('PowerPoints backup', 'https://science-vault-resource-hub.jjdcruz27.chatgpt.site/powerpoints.html'));
    }
    console.warn(error);
  } finally {
    pending = false;
    if (curriculumView) drawCurriculum();
    render();
  }
}

const curriculumAreas = ['English', 'Health and Physical Education', 'Humanities and Social Sciences', 'Languages',
  'Mathematics', 'Science', 'Technologies', 'The Arts'];

function curriculumKey(row) {
  if (!(row.years || []).includes(String(curriculumYear)) || row.area !== curriculumArea ||
      row.collection === 'extra' || !row.file ||
      row.resourceTypes?.every(type => /^answer[ -]?key$/i.test(type))) return null;
  const topic = row.curriculumTopic || row.topic;
  if (!topic || /^(general|uncategorised|extra worksheets)$/i.test(topic)) return null;
  return JSON.stringify([row.subject || row.area, row.pathway || '', row.unit || '', row.strand || '', topic]);
}

function showCurriculumTopics(holder) {
  const available = new Map();
  for (const row of rows) {
    const key = curriculumKey(row);
    if (key) available.set(key, (available.get(key) || 0) + 1);
  }
  if (!available.size) {
    holder.replaceChildren(element('p', pending ? 'Loading worksheet topics…' : 'No catalogue topics are available for this year and learning area.'));
    return;
  }
  const groups = new Map();
  for (const [key, count] of [...available.entries()].sort(([a], [b]) => collator.compare(a, b))) {
    const [subject, pathway, unit, strand, topic] = JSON.parse(key);
    const name = [subject, pathway].filter(Boolean).join(' · ');
    if (!groups.has(name)) groups.set(name, new Map());
    const sections = groups.get(name);
    const label = [unit && (/^\d+$/.test(unit) ? 'Unit ' + unit : unit), strand].filter(Boolean).join(' · ');
    if (!sections.has(label)) sections.set(label, []);
    sections.get(label).push({ key, topic, count });
  }
  holder.replaceChildren(...Array.from(groups, ([name, sections]) => {
    const details = element('details', '', 'curriculum-strand');
    details.open = groups.size === 1 || [...sections.values()].some(items => items.some(item => item.key === curriculumTopic));
    details.append(element('summary', name));
    for (const [section, items] of sections) {
      if (section) details.append(element('h4', section));
      for (const { key, topic, count } of items) {
        const button = element('button', topic + ' (' + number.format(count) + ')', 'curriculum-dot');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(curriculumTopic === key));
        button.onclick = () => {
          $('curriculumStrands').querySelector('.curriculum-dot[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
          curriculumTopic = key;
          curriculumPoint = null;
          page = 1;
          render();
          $('status').scrollIntoView({ block: 'start' });
        };
        details.append(button);
      }
    }
    return details;
  }));
}

// Paraphrased from SCSA Mathematics scope and sequence, 2026, Understanding number and Calculating with number.
const mathematicsPoints = [
  [
    7,
    "Understanding number",
    "Represent equivalent fractions using diagrams and numbers, including when denominators are unrelated.",
    "equivalent fractions?|fraction equivalen"
  ],
  [
    7,
    "Understanding number",
    "Explain and convert between percentages, fractions and decimals.",
    "fractions.{0,30}decimals.{0,30}percent|convert.{0,40}(fractions?|percentages?|decimals?)"
  ],
  [
    7,
    "Understanding number",
    "Use number lines and comparison signs to order integers, fractions, terminating decimals and percentages.",
    "order.{0,30}(numbers|fractions|integers|decimals)|compare.{0,30}(numbers|fractions|integers|decimals)|number line"
  ],
  [
    7,
    "Understanding number",
    "Extend addition and subtraction to negative integers and use one operation to check the other.",
    "(add|subtract).{0,35}(integers|negative numbers)|integer.{0,10}(addition|subtraction)"
  ],
  [
    8,
    "Understanding number",
    "Distinguish rational and irrational numbers and represent terminating, recurring and rounded decimals with suitable notation.",
    "rational.{0,20}numbers|irrational|recurring decimals?"
  ],
  [
    8,
    "Understanding number",
    "Place rational and irrational numbers on a number line and compare them, including percentages and powers.",
    "ordering real numbers|compare.{0,30}(rational|irrational|real numbers)|number line|order.{0,20}(fractions|decimals|percentages)"
  ],
  [
    8,
    "Understanding number",
    "Use number patterns and inverse relationships to explain multiplication and division involving negative integers.",
    "(multiplication|multiply|division|divide).{0,30}(negative|integers)|integer.{0,12}(multiplication|division)"
  ],
  [
    8,
    "Understanding number",
    "Justify mental and written methods for the four operations on rational numbers using number properties and inverse operations.",
    "rational.{0,12}numbers|order of operations|distributive law|commutative law|associative law"
  ],
  [
    9,
    "Understanding number",
    "Express very small and very large numbers in exact or rounded scientific notation as the context requires.",
    "scientific notation|standard form|standard index form"
  ],
  [
    9,
    "Understanding number",
    "Classify and order real numbers, including values in scientific notation, and compare them using equality and inequality signs.",
    "real number|rational.{0,16}irrational|compar.{0,30}scientific notation"
  ],
  [
    9,
    "Understanding number",
    "Optional · Develop a method for converting between recurring decimals and fractions.",
    "recurring decimals?|repeating decimals?"
  ],
  [
    10,
    "Understanding number",
    "Translate real-number inequalities between words, algebraic notation and number-line diagrams.",
    "inequalit"
  ],
  [7,"Calculating with number","Convert between fractions, decimals and percentages using efficient methods.","fractions.{0,30}decimals.{0,30}percent|convert.{0,35}(fractions?|percentages?|decimals?)"],
  [7,"Calculating with number","Find a percentage of a quantity and express one amount as a percentage of another.","percent(age)? of (a |an )?(quantity|amount|number)|as a percentage of|calculat.{0,20}percentages"],
  [7,"Calculating with number","Choose efficient strategies for adding and subtracting positive and negative integers.","(add|subtract).{0,35}(integers|negative numbers)|integer.{0,12}(addition|subtraction)"],
  [7,"Calculating with number","Add and subtract positive fractions with common or different denominators.","(add|subtract).{0,25}fractions|fraction.{0,14}(addition|subtraction)"],
  [7,"Calculating with number","Multiply and divide positive fractions using efficient strategies.","(multipl|divid).{0,26}fractions|fraction.{0,14}(multiplication|division)"],
  [7,"Calculating with number","Multiply and divide positive decimals using efficient strategies.","(multipl|divid).{0,25}decimals|decimal.{0,14}(multiplication|division)"],
  [7,"Calculating with number","Check whether an answer is reasonable by using rounding, estimation and the context of the problem.","rounding and estimation|estimating calculations|reasonableness|round.{0,22}estimat"],
  [8,"Calculating with number","Work out percentage increases and decreases using equivalent fractions or decimals when helpful.","percentage (increase|decrease|change)|increase and decrease.{0,20}percent|percent(age)? multiplier"],
  [8,"Calculating with number","Choose efficient strategies for multiplying and dividing integers.","(multipl|divid).{0,25}(integers|negative numbers)|integer.{0,14}(multiplication|division)"],
  [8,"Calculating with number","Use all four operations with rational numbers, including powers, and check answers through estimation or context.","operations.{0,24}rational numbers|order of operations|rational number operations"],
  [9,"Calculating with number","Calculate with real numbers using all four operations and give exact or approximate results as appropriate.","operations.{0,24}real numbers|exact.{0,25}approximat|exact value.{0,30}(surd|pi)|calculat.{0,20}surds"],
  [10,"Calculating with number","Measure how approximations affect results by calculating absolute error and percentage error.","absolute (and percentage )?error|percentage error|percent error"],
  [7,"Algebraic techniques","Expand, evaluate and compare powers, including powers of ten.","index notation|exponents?|powers of (ten|10)"],
  [7,"Algebraic techniques","Write natural numbers as products of prime factors, using powers for repeated factors.","prime factor"],
  [7,"Algebraic techniques","Connect squares and cubes to their roots by considering repeated factors.","square and cube roots|square root|cube root|square and cube numbers"],
  [7,"Algebraic techniques","Use letters for unknown quantities, write simple expressions and evaluate them by substitution.","algebraic expressions|substitut.{0,30}(expressions|values|algebra)"],
  [7,"Algebraic techniques","Apply commutative and associative laws when working with variables.","commutative|associative"],
  [8,"Algebraic techniques","Develop and use the laws of indices for numerical bases with positive whole-number powers and zero.","index laws|laws of indices|zero (power|exponent|index)"],
  [8,"Algebraic techniques","Create and simplify expressions involving the four operations by applying number laws and order of operations.","simplif.{0,25}algebraic expressions|like terms|algebraic techniques"],
  [8,"Algebraic techniques","Expand and factorise expressions with a common numerical factor using the distributive law.","distributive law|expand.{0,24}factor|common (numerical )?factor"],
  [9,"Algebraic techniques","Simplify expressions with variable bases using positive-integer and zero index laws.","index laws|laws of indices|zero (power|exponent|index)"],
  [9,"Algebraic techniques","Apply negative powers to base ten and connect those powers to fractions and decimals.","negative (powers|indices|exponents)|powers of (ten|10)"],
  [9,"Algebraic techniques","Expand and factorise expressions with a common algebraic factor, collecting like terms where needed.","common (algebraic )?factor|expand.{0,24}factor|factorising expressions"],
  [9,"Algebraic techniques","Expand pairs of binomials and simplify by collecting like terms.","binomial product|expand.{0,28}(binomial|double brackets)|double brackets"],
  [9,"Algebraic techniques","Optional · Simplify algebraic fractions whose denominators are whole numbers using the four operations.","algebraic fractions"],
  [10,"Algebraic techniques","Apply the index laws to variable bases with negative as well as positive integer powers.","negative (powers|indices|exponents)|index laws|laws of indices"],
  [10,"Algebraic techniques","Substitute values into practical linear, quadratic and simple exponential formulas with digital tools.","substitut.{0,30}(formula|equation)|evaluat.{0,25}formula"],
  [10,"Algebraic techniques","Optional · Simplify products and quotients involving integer and fractional powers.","fractional (powers|indices|exponents)|rational exponents"],
  [10,"Algebraic techniques","Optional · Relate fractional powers to surds and carry out arithmetic with surds.","surds?|fractional (indices|exponents)"],
  [10,"Algebraic techniques","Optional · Interpret base-ten logarithmic scales in practical graphs.","logarithmic scale|log scale"],
  [10,"Algebraic techniques","Use binomial expansion to explain how to factorise monic quadratics.","monic quadratic|factoris.{0,28}quadratic"],
  [10,"Algebraic techniques","Optional · Factorise monic and non-monic quadratics using methods such as completing the square, difference of squares and grouping.","factoris.{0,28}quadratic|completing the square|difference of squares|factor.{0,16}grouping"],
  [10,"Algebraic techniques","Optional · Simplify algebraic fractions with expressions in the numerator or denominator, using factorisation where useful.","algebraic fractions|rational expressions"],
  [7,"Linear and non-linear equations and inequalities","Solve linear equations with one or two operations and check the result by substitution.","two.step equations|one.step equations|solv.{0,20}linear equations"],
  [8,"Linear and non-linear equations and inequalities","Solve linear equations with up to three operations, including negative coefficients or like terms, and check by substitution.","three.step equations|solv.{0,20}linear equations|negative coefficients"],
  [8,"Linear and non-linear equations and inequalities","Explain why a squared variable equal to a positive constant gives two real solutions.","solv.{0,22}quadratic|square root method"],
  [9,"Linear and non-linear equations and inequalities","Solve and check linear equations that contain brackets or a variable on both sides.","equations.{0,30}(brackets|both sides)|solv.{0,20}linear equations"],
  [9,"Linear and non-linear equations and inequalities","Explain why a simple quadratic equation involving a squared term can have up to two real solutions.","solv.{0,22}quadratic|square root method"],
  [9,"Linear and non-linear equations and inequalities","Optional · Solve and check linear equations containing algebraic fractions with numerical denominators.","equations.{0,28}fractions|linear equations.{0,20}denominators"],
  [9,"Linear and non-linear equations and inequalities","Optional · Solve factorised quadratics using the null factor theorem and check solutions.","null factor theorem|zero product|solv.{0,20}quadratic"],
  [10,"Linear and non-linear equations and inequalities","Solve one-variable linear inequalities, plot solutions on a number line and check them by substitution.","solv.{0,22}inequalit|inequalit.{0,28}number line"],
  [10,"Linear and non-linear equations and inequalities","Solve pairs of linear equations graphically and check the intersection by substitution.","simultaneous equations|systems of linear equations"],
  [10,"Linear and non-linear equations and inequalities","Optional · Solve simultaneous linear equations algebraically and check the result.","simultaneous equations|systems of linear equations"],
  [10,"Linear and non-linear equations and inequalities","Optional · Identify the part of the Cartesian plane described by linear inequalities.","graph.{0,25}linear inequalities|shade.{0,25}(region|inequalit)"],
  [10,"Linear and non-linear equations and inequalities","Optional · Solve monic and non-monic quadratics graphically and algebraically, and verify the solutions.","quadratic formula|solv.{0,24}quadratic"],
  [10,"Linear and non-linear equations and inequalities","Optional · Solve exponential equations whose bases are related.","exponential equations|same base"],
  [10,"Linear and non-linear equations and inequalities","Optional · Solve simple power-form or factorised cubic equations.","cubic equations|solv.{0,22}cubic"],
  [7,"Linear and non-linear patterns and relationships","Describe and graph growing patterns from practical situations, including linear and non-linear patterns, and use tables to find missing values.","growing patterns?|linear patterns?|number patterns?|pattern rules?"],
  [8,"Linear and non-linear patterns and relationships","Translate between a straight-line graph, a table and y = mx + c. Compare several lines on one set of axes.","linear graph|straight.line graph|gradient.{0,25}intercept|linear relationship"],
  [9,"Linear and non-linear patterns and relationships","Find the distance, midpoint and gradient between points on the Cartesian plane.","midpoint|distance between.{0,12}points|gradient between"],
  [9,"Linear and non-linear patterns and relationships","Connect a line’s equation to its gradient and intercept and graph lines given in standard form.","gradient.{0,24}intercept|straight.line graph|linear graph|equation of a line"],
  [9,"Linear and non-linear patterns and relationships","Optional · Develop and use coordinate formulas for distance, midpoint and gradient.","midpoint formula|distance formula|gradient formula|coordinate geometry"],
  [9,"Linear and non-linear patterns and relationships","Optional · Rearrange formulas to make a different variable the subject.","change the subject|rearrang.{0,16}formul|subject of a formul"],
  [9,"Linear and non-linear patterns and relationships","Represent direct proportion with equations and graphs, then use the rate to predict unknown quantities.","direct proportion|direct variation|constant of proportionality"],
  [9,"Linear and non-linear patterns and relationships","Graph y = ax² from a table, describe its features and use it to interpret solutions of ax² = k.","quadratic graph|parabol|graph.{0,24}quadratic"],
  [9,"Linear and non-linear patterns and relationships","Optional · Represent inverse proportion with equations and graphs and use them to find missing values.","inverse proportion|indirect proportion|inverse variation"],
  [10,"Linear and non-linear patterns and relationships","Graph y = ax² + c from a table, connect its features with solutions of ax² + c = k, and use technology to explore other quadratics.","quadratic graph|parabol|graph.{0,24}quadratic"],
  [10,"Linear and non-linear patterns and relationships","Graph y = aˣ for positive bases using a table, explain its features and use graphs to solve related equations.","exponential function|exponential graph|exponential growth|exponential decay"],
  [10,"Linear and non-linear patterns and relationships","Distinguish linear, quadratic and exponential functions from equations, tables or graphs.","linear.{0,25}quadratic|quadratic.{0,25}exponential|second differences|compare.{0,20}functions"],
  [10,"Linear and non-linear patterns and relationships","Optional · Use points and gradients to find equations of parallel and perpendicular lines.","parallel.{0,20}perpendicular|perpendicular.{0,20}lines"],
  [10,"Linear and non-linear patterns and relationships","Optional · Graph and transform general quadratics in expanded or vertex form, and relate graph features to equations and solutions.","quadratic transformation|vertex form|transform.{0,20}(parabol|quadratic)|quadratic graph"],
  [10,"Linear and non-linear patterns and relationships","Optional · Find a quadratic rule that fits a given graph or table of values.","quadratic model|quadratic regression|equation.{0,24}parabola|rule.{0,18}quadratic"],
  [10,"Linear and non-linear patterns and relationships","Optional · Use technology to explore transformations of circles and rectangular hyperbolas, and connect their equations and graphs.","rectangular hyperbola|equation of a circle|circle equations|hyperbola"],
  [7,"Financial mathematics","Read transaction records, check charges and explain why accurate financial records matter.","bank statements?|transaction statements?|financial records?|verify transactions"],
  [8,"Financial mathematics","Compare ways to pay for goods and services, including fees, interest and penalties.","payment methods?|transaction fees?|credit cards?|late fees|buy now pay later"],
  [9,"Financial mathematics","Calculate income and interpret a payslip, including tax deductions and employer superannuation.","pay slips?|payslips?|gross pay|net pay|overtime|commission|superannuation"],
  [9,"Financial mathematics","Develop and apply the simple interest formula to compare saving or borrowing situations.","simple interest"],
  [9,"Financial mathematics","Optional · Compare savings accounts by rate, fees and access, or compare goods and services by price, quality and terms.","savings accounts?|compare.{0,20}(plans|subscriptions)|phone plans?"],
  [10,"Financial mathematics","Use tax tables and income information to calculate income tax.","income tax|tax tables?|tax brackets?"],
  [10,"Financial mathematics","Build the compound interest formula from repeated growth and use it to compare saving and borrowing options.","compound interest|compounding"],
  [10,"Financial mathematics","Optional · Explore factors affecting superannuation balances, or compare insurance features and how risk affects premiums.","superannuation|insurance premiums?|car insurance|travel insurance"],
  [7,"Modelling with number and algebra","Model a practical problem involving numbers, simple linear equations, patterns or financial transactions. Choose a representation, solve it and explain the result and assumptions.","mathematical modell?ing|problem.solving|word problems?|real.world problems?"],
  [8,"Modelling with number and algebra","Model a practical problem involving ratios, rates, percentage changes, equations, relationships or payment costs. Explain the method, result and assumptions.","mathematical modell?ing|ratio.{0,20}word problems?|percentage.{0,20}word problems?|linear.{0,20}word problems?"],
  [9,"Modelling with number and algebra","Model a practical problem involving scientific notation, equations, direct proportion, income or simple interest. Interpret the answer and state constraints.","mathematical modell?ing|direct proportion.{0,25}problems?|simple interest.{0,25}problems?|linear.{0,20}word problems?"],
  [10,"Modelling with number and algebra","Model a practical problem involving measurement error, systems of equations, quadratic or exponential functions, tax or compound interest. Explain results in context and identify assumptions.","mathematical modell?ing|quadratic.{0,20}word problems?|compound interest.{0,25}problems?|simultaneous equations.{0,20}word problems?"],
  [7,"Two-dimensional space and structures","Find the perimeter and area of irregular shapes made from rectangles or squares.","composite (area|shapes)|area of rectangles|perimeter of composite","Measurement and geometry"],
  [7,"Two-dimensional space and structures","Use geometric notation to name and label points, lines, angles and polygons.","geometric notation|types of angles|naming angles|geometry vocabulary","Measurement and geometry"],
  [7,"Two-dimensional space and structures","Use angle relationships at intersections and on parallel lines to find unknown angles and explain the reasoning.","parallel lines|alternate angles|corresponding angles|co.interior","Measurement and geometry"],
  [7,"Two-dimensional space and structures","Classify triangles by sides and angles and use their angle properties to solve problems.","classif.{0,14}triangles|angles in (a )?triangle|triangle angle sum","Measurement and geometry"],
  [8,"Two-dimensional space and structures","Use efficient methods to calculate perimeter and area of quadrilaterals.","area of (quadrilaterals|trapezi|parallelogram|rhomb)|area and perimeter","Measurement and geometry"],
  [8,"Two-dimensional space and structures","Relate radius, diameter and circumference and use the relationships to calculate circle area and perimeter.","circumference|area of (a )?circles?","Measurement and geometry"],
  [8,"Two-dimensional space and structures","Use Pythagoras’ theorem to find missing sides in right-angled triangles.","pythagor","Measurement and geometry"],
  [8,"Two-dimensional space and structures","Classify quadrilaterals and use their angle and side properties to determine unknown measurements.","quadrilateral.{0,20}propert|angles in quadrilaterals|classif.{0,18}quadrilaterals","Measurement and geometry"],
  [8,"Two-dimensional space and structures","Use rigid transformations to show congruence and identify corresponding sides and angles.","congruent figures|rigid transformations|translation.{0,25}rotation","Measurement and geometry"],
  [9,"Two-dimensional space and structures","Calculate areas and perimeters of composite shapes, including shapes with circular sectors.","composite (area|shapes)|sector area|arc length","Measurement and geometry"],
  [9,"Two-dimensional space and structures","Apply Pythagoras’ theorem when finding the perimeter or area of shapes containing right-angled triangles.","pythagor.{0,26}(area|perimeter)|right.angle.{0,24}(perimeter|area)","Measurement and geometry"],
  [9,"Two-dimensional space and structures","Apply triangle congruence conditions to find missing sides or angles and justify the result.","congruent triangles|triangle congruence|sas congruence","Measurement and geometry"],
  [9,"Two-dimensional space and structures","Enlarge and reduce figures, and use corresponding measurements to explain similarity.","scale factor|enlargement|similar figures","Measurement and geometry"],
  [9,"Two-dimensional space and structures","Derive and apply sine, cosine and tangent ratios in right-angled triangles.","trigonometric ratios|soh.?cah.?toa|right.angle.{0,20}trigonometry","Measurement and geometry"],
  [9,"Two-dimensional space and structures","Use similarity to interpret dimensions on scale maps, plans, drawings and photographs.","scale drawings|scale maps|map scales|similar.{0,16}scale","Measurement and geometry"],
  [9,"Two-dimensional space and structures","Optional · Apply right-triangle geometry when representing simple three-dimensional situations in two dimensions.","3d trigonometry|three.dimensional.{0,20}trigonometry|three.dimensional pythagor","Measurement and geometry"],
  [10,"Two-dimensional space and structures","Use Pythagoras’ theorem and trigonometry in problems involving angles of elevation and depression.","angles? of (elevation|depression)|trigonometric applications","Measurement and geometry"],
  [10,"Two-dimensional space and structures","Use triangle similarity conditions to find and justify unknown side lengths and angles.","similar triangles|triangle similarity","Measurement and geometry"],
  [10,"Two-dimensional space and structures","Explain how scaling affects the perimeter and area of figures.","area scale factor|perimeter.{0,24}scale factor|effect of enlargement","Measurement and geometry"],
  [10,"Two-dimensional space and structures","Optional · Connect sine and cosine on the unit circle to their values through a full rotation.","unit circle|reference angles","Measurement and geometry"],
  [10,"Two-dimensional space and structures","Optional · Graph trigonometric functions and solve basic trigonometric equations, checking the solutions.","trigonometric graphs|trig graphs|trigonometric equations|sine graph|cosine graph","Measurement and geometry"],
  [10,"Two-dimensional space and structures","Optional · Use deductive reasoning to prove triangle congruence or similarity and establish circle properties.","circle theorems?|congruence proof|proof.{0,20}triangles|circle geometry","Measurement and geometry"],
  [7,"Three-dimensional space and structures","Build and draw rectangular prisms and combinations of them from different views.","views of solids|prism views|isometric draw|front.{0,10}side.{0,10}top","Measurement and geometry"],
  [7,"Three-dimensional space and structures","Relate layers of unit cubes to the volume of a rectangular prism.","volume of rectangular prisms|unit cubes|cubic units","Measurement and geometry"],
  [8,"Three-dimensional space and structures","Draw cross-sections of solids and use uniform cross-sections to identify prisms.","cross.sections|identify prisms","Measurement and geometry"],
  [8,"Three-dimensional space and structures","Use cross-sectional area and prism length to calculate volume.","volume of prisms|volume of a prism|cross.section.{0,24}volume","Measurement and geometry"],
  [8,"Three-dimensional space and structures","Convert between volume units and between volume and capacity.","volume and capacity|capacity conversion|convert.{0,24}volume","Measurement and geometry"],
  [9,"Three-dimensional space and structures","Calculate volume, surface area and capacity for cylinders using suitable units.","volume of cylinders|surface area of cylinders|cylinder volume","Measurement and geometry"],
  [9,"Three-dimensional space and structures","Use the faces of a right prism to calculate its surface area.","surface area of.{0,20}prism|prism surface area","Measurement and geometry"],
  [10,"Three-dimensional space and structures","Calculate volume, capacity and surface area of composite objects.","composite solids|composite volume|surface area.{0,16}composite","Measurement and geometry"],
  [10,"Three-dimensional space and structures","Assess how measurement errors affect calculations and conclusions.","measurement error|accuracy in measurement|percentage error","Measurement and geometry"],
  [10,"Three-dimensional space and structures","Determine how a change in scale affects surface area and volume.","volume scale factor|surface area scale|similar solids","Measurement and geometry"],
  [10,"Three-dimensional space and structures","Optional · Use geometry software and transformations of plane shapes to construct three-dimensional objects.","dynamic geometry|three.dimensional construction|3d transformations","Measurement and geometry"],
  [10,"Three-dimensional space and structures","Optional · Calculate surface area and volume for pyramids, cones, spheres and composites of these solids.","volume.{0,20}(cones|pyramids|spheres)|surface area.{0,22}(cones|pyramids|spheres)","Measurement and geometry"],
  [7,"Non-spatial measurement","Calculate local times across Australian time zones using 12-hour and 24-hour notation and account for seasonal changes.","australian time zones|time zones|daylight saving","Measurement and geometry"],
  [8,"Non-spatial measurement","Interpret national and international time zones and calculate elapsed time across them.","time zones|international time|elapsed time","Measurement and geometry"],
  [7,"Modelling with measurement and geometry","Model a practical problem involving area, perimeter, angles, prisms or Australian time zones. State assumptions and interpret the answer.","measurement investigation|geometry investigation|perimeter.{0,16}word problems?","Measurement and geometry"],
  [8,"Modelling with measurement and geometry","Model a practical problem involving circles, quadrilaterals, Pythagoras, prism measurements or world time zones. Explain the solution in context.","geometry investigation|pythagor.{0,22}word problems?|time zone.{0,20}problems?","Measurement and geometry"],
  [9,"Modelling with measurement and geometry","Model a practical problem involving composite areas, similar figures, trigonometry, prisms or cylinders. Explain assumptions and accuracy.","measurement investigation|trigonometry.{0,20}word problems?|cylinder.{0,22}word problems?","Measurement and geometry"],
  [10,"Modelling with measurement and geometry","Model a practical problem involving elevation, scale, composite solids or measurement error. Explain constraints and interpret the result.","measurement investigation|trigonometry.{0,20}word problems?|composite solids.{0,20}problems?","Measurement and geometry"],
  [7,"Probability and statistics","List single-stage chance outcomes, assign probabilities and predict frequencies for a stated number of trials.","sample space|single.stage|expected frequencies|simple probability","Probability and statistics"],
  [7,"Probability and statistics","Simulate repeated single-stage trials and compare observed frequencies with predictions.","experimental probability|chance experiment|probability simulation","Probability and statistics"],
  [7,"Probability and statistics","Calculate mean, median, mode and range and choose a suitable summary for the context.","mean.{0,30}median|median.{0,24}mode|measures of centre","Probability and statistics"],
  [7,"Probability and statistics","Use Venn diagrams to represent data and interpret relative frequencies.","venn diagrams?|relative frequenc","Probability and statistics"],
  [7,"Probability and statistics","Use stem-and-leaf plots, dot plots and column graphs to compare shape, spread and unusual values.","stem.and.leaf|dot plots?|column graphs?","Probability and statistics"],
  [8,"Probability and statistics","List outcomes for two events and calculate probabilities for conjunctions, complements and different meanings of ‘or’.","sample space|compound events|probability.{0,26}tree diagram","Probability and statistics"],
  [8,"Probability and statistics","Use the fact that complementary probabilities total one to find missing probabilities.","complementary events|complement rule","Probability and statistics"],
  [8,"Probability and statistics","Simulate two-event experiments and discuss variation between estimated and predicted probabilities.","experimental probability|compound probability|probability simulation","Probability and statistics"],
  [8,"Probability and statistics","Calculate measures of centre and range from plots and frequency tables and discuss the effect of outliers.","outliers?|frequency tables?|mean.{0,30}median","Probability and statistics"],
  [8,"Probability and statistics","Read two-way tables and Venn diagrams to find probabilities and identify mutually exclusive events.","two.way tables?|venn diagrams?|mutually exclusive","Probability and statistics"],
  [8,"Probability and statistics","Compare the shapes and distributions of data using back-to-back stem-and-leaf plots.","back.to.back.{0,20}stem","Probability and statistics"],
  [9,"Probability and statistics","Build sample spaces for two-stage experiments with or without replacement and discuss event dependence.","with.{0,18}without replacement|two.stage|dependent events","Probability and statistics"],
  [9,"Probability and statistics","Simulate two-stage experiments and compare relative frequencies for compound events with and without replacement.","probability simulation|experimental probability|without replacement","Probability and statistics"],
  [9,"Probability and statistics","Optional · Use sample spaces and multiplication to identify independent events and calculate their joint probability.","independent events|multiplication rule","Probability and statistics"],
  [9,"Probability and statistics","Analyse several variables in tables using relative frequencies and summary measures to draw inferences.","relative frequenc|multivariate|frequency tables?","Probability and statistics"],
  [9,"Probability and statistics","Choose and explain an appropriate graph for the data, purpose and audience.","choose.{0,20}graphs|statistical displays|data representation","Probability and statistics"],
  [9,"Probability and statistics","Compare same-size random samples from one population and explain how chance variation affects conclusions.","sampling variation|random samples|population and sample","Probability and statistics"],
  [10,"Probability and statistics","Assign conditional probabilities in multi-stage experiments with and without replacement using sample spaces or weighted tree diagrams.","conditional probability|weighted tree diagrams?|three.stage","Probability and statistics"],
  [10,"Probability and statistics","Simulate conditional events and compare the estimated probabilities across trials.","conditional probability|probability simulation","Probability and statistics"],
  [10,"Probability and statistics","Use proportions in two-way tables to discuss association between categorical variables.","two.way tables?|categorical association","Probability and statistics"],
  [10,"Probability and statistics","Calculate conditional probabilities from Venn diagrams and two-way tables.","conditional probability|two.way tables?|venn diagrams?","Probability and statistics"],
  [10,"Probability and statistics","Draw and interpret scatter plots and trend lines, describe association and justify the limits of predictions.","scatter plots?|line of best fit|bivariate data|correlation","Probability and statistics"],
  [10,"Probability and statistics","Calculate the mean and standard deviation and explain the effect of outliers.","standard deviation","Probability and statistics"],
  [7,"Modelling with probability and statistics","Investigate a practical question with single-stage chance data or a simple statistical display, and communicate findings in context.","probability investigation|statistical investigation|statistics project","Probability and statistics"],
  [8,"Modelling with probability and statistics","Investigate a practical question using two-event simulations or sampled data. Consider reliability and chance variation.","probability investigation|statistical investigation|sampling investigation","Probability and statistics"],
  [9,"Modelling with probability and statistics","Model a practical probability or statistics question using sampling, comparisons or experiments with and without replacement.","probability investigation|statistical investigation|sampling investigation|compare datasets","Probability and statistics"],
  [10,"Modelling with probability and statistics","Investigate a question with conditional probability, multi-stage experiments, box plots or bivariate data. Justify the analysis and explain its limits.","statistical investigation|bivariate investigation|probability investigation","Probability and statistics"],
  [10,"Modelling with probability and statistics","Optional · Design and run a chance experiment, simulation or statistical investigation on a chosen topic.","design.{0,20}experiment|statistical investigation|probability investigation","Probability and statistics"]
].map(([year, strand, statement, terms, group = 'Number and algebra']) => ({
  year, strand, statement, terms: new RegExp(terms, 'i'), group, area: 'Mathematics'
}));

function matchesSelectedPoint(row, point) {
  if (point.area !== 'Mathematics') return matchesCurriculumPoint(row, point);
  return Boolean(curriculumKey(row)) && row.subject === 'Mathematics' &&
    [row.title, row.topic, row.curriculumTopic, ...(row.keywords || []), row.searchText].some(value => point.terms.test(value || ''));
}

function drawCurriculum() {
  const years = $('curriculumYears');
  years.replaceChildren(...[7, 8, 9, 10, 11, 12].map(year => {
    const button = element('button', 'Year ' + year);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(year === curriculumYear));
    button.onclick = () => {
      if (curriculumYear === year) return;
      curriculumYear = year;
      curriculumPoint = null;
      curriculumTopic = null;
      page = 1;
      drawCurriculum();
      years.querySelector('[aria-pressed="true"]').focus();
      render();
    };
    return button;
  }));

  const maths = curriculumYear <= 10 && curriculumArea === 'Mathematics';
  const officialPoints = curriculumYear <= 10 && (curriculumArea === 'Science' || maths);
  const guide = $('curriculumGuide');
  guide.textContent = maths ? 'Select a mapped SCSA dot point by strand and sub-strand. Other topics are available in the catalogue below the strand. ' : officialPoints
    ? 'Choose a SCSA syllabus dot point to see matching worksheets. '
    : 'Browse worksheet catalogue topics. Individual SCSA dot points are available for Years 7–10 Science and part of Mathematics. ';
  const source = element('a', 'Official SCSA curriculum');
  source.href = curriculumYear >= 11 ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials'
    : maths ? 'https://k10outline.scsa.wa.edu.au/__data/assets/pdf_file/0004/1229467/Mathematics_Scope-and-sequence_7-10__For-implementation-in-2026.PDF'
    : 'https://k10outline.scsa.wa.edu.au/home/wa-curriculum/learning-areas';
  guide.append(source);
  if (!officialPoints) {
    showCurriculumTopics($('curriculumStrands'));
    return;
  }

  const strands = new Map();
  for (const point of (maths ? mathematicsPoints : curriculumPoints).filter(point => point.year === curriculumYear)) {
    if (!strands.has(point.group)) strands.set(point.group, new Map());
    const subStrands = strands.get(point.group);
    if (!subStrands.has(point.strand)) subStrands.set(point.strand, []);
    subStrands.get(point.strand).push(point);
  }
  const holder = $('curriculumStrands');
  holder.replaceChildren(...Array.from(strands, ([strand, subStrands]) => {
    const section = element('details', '', 'curriculum-strand');
    section.open = maths || strand === 'Science understanding' || strand === curriculumPoint?.group;
    section.append(element('summary', strand));
    for (const [subStrand, points] of subStrands) {
      section.append(element('h4', subStrand));
      for (const point of points) {
        const button = element('button', point.statement, 'curriculum-dot');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(point === curriculumPoint));
        button.onclick = () => {
          holder.querySelector('.curriculum-dot[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
          curriculumPoint = point;
          curriculumTopic = null;
          page = 1;
          render();
          $('status').scrollIntoView({ block: 'start' });
        };
        section.append(button);
      }
    }
    return section;
  }));
  if (maths) {
    const more = element('details', '', 'curriculum-strand');
    const topics = element('div');
    more.open = Boolean(curriculumTopic);
    more.append(element('summary', 'Mathematics catalogue topics'), topics);
    holder.append(more);
    showCurriculumTopics(topics);
  }
}

function setWorksheetView(showMap) {
  curriculumView = showMap;
  page = 1;
  $('worksheetListView').setAttribute('aria-pressed', String(!showMap));
  $('worksheetMapView').setAttribute('aria-pressed', String(showMap));
  $('worksheetCurriculum').hidden = !showMap;
  document.querySelector('.filters').hidden = showMap;
  $('query').closest('.search-box').hidden = showMap;
  if (showMap) drawCurriculum();
  render();
}

if (selected) {
if (selected === 'worksheets') {
  const areas = $('curriculumArea');
  areas.replaceChildren(...curriculumAreas.map(area => new Option(area, area)));
  areas.value = curriculumArea;
  areas.onchange = () => {
    curriculumArea = areas.value;
    curriculumPoint = null;
    curriculumTopic = null;
    page = 1;
    drawCurriculum();
    render();
  };
  $('worksheetListView').onclick = () => setWorksheetView(false);
  $('worksheetMapView').onclick = () => setWorksheetView(true);
  if (new URLSearchParams(location.search).get('view') === 'curriculum') setWorksheetView(true);
}
if (selected === 'assessments') {
  $('viewMode').addEventListener('change', event => { assessmentView = event.target.value; render(); });
}
if (selected === 'powerpoints') {
  $('viewMode').addEventListener('change', event => {
    powerpointView = event.target.value;
    render();
  });
}
$('detail').addEventListener('close', () => $('preview').replaceChildren());
for (const id of ['query', ...filters, 'sort', ...($('pageSize') ? ['pageSize'] : [])]) $(id).addEventListener(id === 'query' ? 'input' : 'change', () => {
  page = 1;
  render();
});
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented ||
      curriculumView || event.target.closest('input, select, textarea, [contenteditable]') || $('detail').open) return;
  event.preventDefault();
  $('query').focus();
});
$('clear').onclick = () => {
  for (const id of ['query', ...filters]) $(id).value = '';
  page = 1;
  render();
};
render();
loadCatalogue();
}
