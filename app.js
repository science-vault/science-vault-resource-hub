import { assessmentDirectory } from './assessment-directory.mjs?v=folder-zip-1';
import { directoryView } from './powerpoint-directory.mjs?v=resource-tree-4';
import { applyWorksheetPlacements, getSourceUrl, normalizeCatalogue, worksheetFileURL, worksheetPlacementsUrl } from './live-catalogue.mjs?v=worksheet-files-1';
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
    assessmentDirectory(pool, $('results'), open, pending);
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

let worksheetPreview;
const worksheetRepository = 'https://raw.githubusercontent.com/science-vault/worksheet-vault/main/';
function worksheetSource(file) {
  return file.startsWith(worksheetRepository)
    ? 'https://github.com/science-vault/worksheet-vault/blob/main/' + file.slice(worksheetRepository.length)
    : file;
}
async function loadWorksheetFile(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.blob();
}

async function preview(file, provided, title, isVideo) {
  worksheetPreview?.abort();
  worksheetPreview = undefined;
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
  if (frameUrl.startsWith(worksheetRepository) && /\.pdf$/i.test(new URL(frameUrl).pathname)) {
    const controller = new AbortController();
    worksheetPreview = controller;
    box.append(element('p', 'Loading PDF preview…'));
    try {
      const blob = await loadWorksheetFile(frameUrl, AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]));
      if (!(await blob.slice(0, 1024).text()).includes('%PDF-')) throw Error('Invalid PDF');
      if (controller.signal.aborted) return;
      frameUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      controller.signal.addEventListener('abort', () => URL.revokeObjectURL(frameUrl), { once: true });
      box.replaceChildren();
    } catch {
      if (!controller.signal.aborted) box.replaceChildren(element('p', 'Preview unavailable.'), link('Open file on GitHub', worksheetSource(file)));
      return;
    }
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
  $('actions').replaceChildren(link('Open original', worksheetSource(row.file)));
  if (row.kind === 'worksheets') {
    const download = element('button', 'Download worksheet');
    const status = element('span');
    status.setAttribute('role', 'status');
    download.onclick = async () => {
      download.disabled = true;
      status.textContent = 'Downloading…';
      try {
        const blob = await loadWorksheetFile(row.file, AbortSignal.timeout(45000));
        const href = URL.createObjectURL(blob);
        const anchor = element('a');
        anchor.href = href;
        anchor.download = row.downloadName || row.originalFilename || 'worksheet';
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(href), 60000);
        status.textContent = '';
      } catch {
        status.textContent = 'Download unavailable. Try Open original.';
      } finally {
        download.disabled = false;
      }
    };
    $('actions').append(download, status);
  }
  if (row.answer) {
    const name = ['assessments', 'exams'].includes(row.kind) ? 'marking key' : 'answer key';
    const key = element('button', 'Preview ' + name);
    key.onclick = () => preview(row.answer, row.answerPreview, name, false);
    $('actions').append(action, key, link('Open ' + name, worksheetSource(row.answer)));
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

let catalogueAvailable = false;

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
        file: worksheetFileURL(row.file),
        preview: worksheetFileURL(row.preview),
        answer: worksheetFileURL(row.answer),
        answerPreview: worksheetFileURL(row.answerPreview),
      }));
      loadNotice = 'Showing a saved copy because the live collection is unavailable';
    }
    for (const row of resources) {
      row.kind = selected;
      if (selected !== 'worksheets') row.search = [row.title, ...metadata(row), row.area, row.publisher, row.description,
        row.format, row.role, ...(row.keywords || []), row.searchText].filter(Boolean).join(' ').toLowerCase();
      rows.push(row);
    }
    catalogueAvailable = true;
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
const englishPoints = [
  ['Language', 'Language for interacting with others', 'WA7ELAI1', 'Explain how language choices express and shape personal and group identities.', 'language and identity|social identity|language choices.{0,30}identity|sociolect'],
  ['Language', 'Language for interacting with others', 'WA7ELAI2', 'Recognise evaluative language and support judgements about written, visual and multimodal texts with evidence.', 'evaluative language|text evidence|textual evidence|book reviews?|film reviews?'],
  ['Language', 'Text structure, organisation and features', 'WA7ELAT1', 'Describe how authors vary text structures and language to suit different purposes.', 'text structures?|text types?|text purpose|purpose and audience'],
  ['Language', 'Text structure, organisation and features', 'WA7ELAT2', 'Explain how overviews, opening and concluding paragraphs, and other signposts make texts cohesive.', 'cohesion|topic sentences?|text connectives|paragraph structure|signposting'],
  ['Language', 'Language for expressing and developing ideas', 'WA7ELALA1', 'Use complex and compound-complex sentences to develop and explain ideas.', 'complex sentences?|sentence types?|subordinate clauses?'],
  ['Language', 'Language for expressing and developing ideas', 'WA7ELALA2', 'Keep verb tense consistent across clauses to make sentences clear.', 'verb tense|tense consistency|verb groups?|consistent tense'],
  ['Language', 'Language for expressing and developing ideas', 'WA7ELALA3', 'Analyse how framing, angles and vectors shape a viewpoint in visual and multimodal texts.', 'visual techniques?|visual literacy|camera angles?|framing|vectors'],
  ['Language', 'Language for expressing and developing ideas', 'WA7ELALA4', 'Explore specialist vocabulary, including words with everyday and technical meanings.', 'technical vocabulary|specialist vocabulary|subject.specific vocabulary|technical language'],
  ['Language', 'Language for expressing and developing ideas', 'WA7ELALA5', 'Use punctuation, including brackets and colons, to make meaning clear.', 'punctuation|parentheses|brackets|colons'],
  ['Language', 'Word knowledge', 'WA7ELAW1', 'Use spelling patterns, word roots and affixes to learn and spell unfamiliar words.', 'spelling|word origins?|word roots?|prefixes?|suffixes?|morphology'],
  ['Literature', 'Literature and contexts', 'WA7ELICO1', 'Explore how cultural, social and historical contexts shape works by First Nations, other Australian and world authors.', 'literary context|cultural context|first nations literature|aboriginal literature|australian literature'],
  ['Literature', 'Engaging with and responding to literature', 'WA7ELIEN1', 'Justify a response to characters, settings or events and compare it with other readers’ views.', 'personal response|reader response|character response|literature discussion'],
  ['Literature', 'Engaging with and responding to literature', 'WA7ELIEN2', 'Explain how dialogue, literary devices, visuals and sound build character and influence audience reactions.', 'characterisation|characterization|dialogue|sound effects|audio features'],
  ['Literature', 'Engaging with and responding to literature', 'WA7ELIEN3', 'Use literary terminology to discuss the artistic and social value of texts.', 'literary metalanguage|literary terminology|aesthetic value|social value'],
  ['Literature', 'Examining literature', 'WA7ELIEX1', 'Explain how characters, setting and events work together to create meaning in a narrative.', 'narrative elements|plot and setting|story elements|narrative structure'],
  ['Literature', 'Examining literature', 'WA7ELIEX2', 'Explain how literary devices add layers of meaning, including in poetry.', 'poetic devices|figurative language|poetry analysis|literary devices|imagery'],
  ['Literature', 'Creating literature', 'WA7ELICR1', 'Write and revise imaginative texts that experiment with techniques from literature.', 'creative writing|imaginative writing|narrative writing|writing fiction'],
  ['Literacy', 'Texts in context', 'WA7ELYT1', 'Explain how digital technology changes how people read, create and respond to texts, including media.', 'digital texts?|digital media|social media|media literacy|vlogs?'],
  ['Literacy', 'Interacting with others', 'WA7ELYI1', 'Use discussion and presentation skills to share ideas and evaluate spoken texts.', 'discussion skills|active listening|oral communication|spoken texts?|oral presentation'],
  ['Literacy', 'Analysing, interpreting and evaluating', 'WA7ELYA1', 'Analyse how language choices shape meaning for a particular purpose and audience.', 'purpose and audience|audience and purpose|language (features|choices)'],
  ['Literacy', 'Analysing, interpreting and evaluating', 'WA7ELYA2', 'Explain how writers organise ideas using structures such as classification, cause and effect, metaphor or chronology.', 'text structures?|cause and effect|chronolog|extended metaphor|classification text'],
  ['Literacy', 'Analysing, interpreting and evaluating', 'WA7ELYA3', 'Apply comprehension strategies to analyse and summarise what you hear, read or view.', 'reading comprehension|listening comprehension|inferenc|summaris|summariz|predicting'],
  ['Literacy', 'Creating texts', 'WA7ELYC1', 'Plan, draft, edit and publish written or multimodal texts using features that suit the intended purpose.', 'writing process|writing planner|persuasive writing|informative writing|reflective writing|multimodal writing'],
  ['Literacy', 'Creating texts', 'WA7ELYC2', 'Plan, practise and deliver presentations, adapting voice, language and visuals to audience and purpose.', 'presentation skills|public speaking|speech writing|oral presentation|multimodal presentation'],
  ['Literacy', 'Creating texts', 'WA7ELYC3', 'Develop clear, fluent handwriting that can be sustained for extended writing.', 'handwriting|penmanship'],
  ['Literacy', 'Creating texts', 'WA7ELYC4', 'Choose digital tools and features that suit the texts being created and their intended audiences.', 'digital publishing|digital authoring|digital storytelling|word processing'],
  ["Language", "Language for interacting with others", "WA8ELAI1", "Explain how language choices shape relationships and social roles.", "language and relationships|register|social roles"],
  ["Language", "Language for interacting with others", "WA8ELAI2", "Explain how similes and metaphors layer meaning and convey evaluations.", "similes?|metaphors?|evaluative language"],
  ["Language", "Text structure, organisation and features", "WA8ELAT1", "Explain how purpose shapes texts and how hybrid texts blend genres.", "hybrid texts?|genres?|text structures?"],
  ["Language", "Text structure, organisation and features", "WA8ELAT2", "Strengthen paragraph cohesion with supporting examples, quotations and evidence.", "paragraph cohesion|paragraph structure|supporting evidence|quotations?"],
  ["Language", "Language for expressing and developing ideas", "WA8ELALA1", "Examine how embedded and other clauses add detail and develop ideas.", "embedded clauses?|relative clauses?|clause structures?"],
  ["Language", "Language for expressing and developing ideas", "WA8ELALA2", "Explain how nominalisation affects meaning and style.", "nominali[sz]ation"],
  ["Language", "Language for expressing and developing ideas", "WA8ELALA3", "Investigate how references to other texts add meaning in visual and multimodal works.", "intertextuality|intertextual references?"],
  ["Language", "Language for expressing and developing ideas", "WA8ELALA4", "Recognise and use vocabulary suited to academic writing.", "academic vocabulary|academic word list"],
  ["Language", "Language for expressing and developing ideas", "WA8ELALA5", "Use semicolons and dashes to connect or extend ideas clearly.", "semicolons?|punctuation.{0,20}dashes"],
  ["Language", "Word knowledge", "WA8ELAW1", "Apply knowledge of words and proofreading strategies to spell unfamiliar words accurately.", "spelling|proofreading|word roots?"],
  ["Literature", "Literature and contexts", "WA8ELICO1", "Explain how literary perspectives convey group and individual values in works by First Nations, Australian and world creators.", "literary context|cultural values|first nations literature|aboriginal literature"],
  ["Literature", "Engaging with and responding to literature", "WA8ELIEN1", "Discuss how structure, language and literary techniques contribute to a work’s style.", "literary style|author.s style|literary devices"],
  ["Literature", "Engaging with and responding to literature", "WA8ELIEN2", "Explain how language, images or sound position audiences to respond or adopt a perspective.", "audience positioning|visual techniques|sound techniques"],
  ["Literature", "Examining literature", "WA8ELIEX1", "Explain how recognising references to other works changes how readers appreciate a literary text.", "intertextuality|intertextual references?"],
  ["Literature", "Examining literature", "WA8ELIEX2", "Analyse how sentence patterns, imagery and other choices establish tone and create effects.", "imagery|sentence patterns?|tone and mood"],
  ["Literature", "Creating literature", "WA8ELICR1", "Write and revise literary texts that experiment with techniques to achieve a chosen effect.", "creative writing|imaginative writing|literary devices"],
  ["Literacy", "Texts in context", "WA8ELYT1", "Identify connections between texts and the circumstances in which they were produced or read.", "text and context|texts in context|historical context"],
  ["Literacy", "Interacting with others", "WA8ELYI1", "Use discussion or presentation skills to support or challenge what a speaker states or implies.", "discussion skills|debate|spoken texts?"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA8ELYA1", "Evaluate how audience and purpose shape language choices and assess how writers use sources and quotations.", "audience and purpose|quotations?|source evaluation"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA8ELYA2", "Analyse how creators organise ideas and develop meaning through text structure.", "text structures?|organising ideas"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA8ELYA3", "Use comprehension strategies to interpret and evaluate ideas in spoken, written and visual texts.", "reading comprehension|inferenc|predicting|summaris"],
  ["Literacy", "Creating texts", "WA8ELYC1", "Plan, develop, revise and publish written and multimodal texts for chosen audiences and purposes.", "writing process|multimodal writing|writing planner"],
  ["Literacy", "Creating texts", "WA8ELYC2", "Prepare and deliver presentations, adapting voice, ideas and visual features to formal or informal settings.", "oral presentation|public speaking|formal and informal"],
  ["Literacy", "Creating texts", "WA8ELYC3", "Sustain legible and fluent handwriting across extended writing tasks.", "handwriting|penmanship"],
  ["Literacy", "Creating texts", "WA8ELYC4", "Adapt features of digital tools to produce texts suited to different audiences and purposes.", "digital publishing|digital authoring|word processing"],
  ["Language", "Language for interacting with others", "WA9ELAI1", "Recognise how language can give people influence in relationships and roles.", "language and power|language and relationships"],
  ["Language", "Language for interacting with others", "WA9ELAI2", "Explain how allusion, metaphor and evocative words convey direct or implied judgements.", "allusion|metaphor|evaluative language"],
  ["Language", "Text structure, organisation and features", "WA9ELAT1", "Examine how creators experiment with combining spoken, written and visual modes and adapting genre conventions.", "multimodal texts?|genre conventions|hybrid texts?"],
  ["Language", "Text structure, organisation and features", "WA9ELAT2", "Investigate how nominalisation and connectives condense information and link or develop ideas.", "nominali[sz]ation|text connectives|cohesive devices"],
  ["Language", "Language for expressing and developing ideas", "WA9ELALA1", "Identify deliberate variations in sentence structure, including fragments, and explain their effects.", "sentence fragments?|sentence structure|dependent clauses?"],
  ["Language", "Language for expressing and developing ideas", "WA9ELALA2", "Use abstract nouns and nominalisation to condense ideas.", "abstract nouns?|nominali[sz]ation"],
  ["Language", "Language for expressing and developing ideas", "WA9ELALA3", "Analyse how symbols extend meaning in visual and multimodal texts.", "visual symbolism|visual literacy|symbolism"],
  ["Language", "Language for expressing and developing ideas", "WA9ELALA4", "Analyse how word choice shapes style, mood and tone.", "word choice|mood and tone|diction"],
  ["Language", "Language for expressing and developing ideas", "WA9ELALA5", "Apply punctuation conventions used when citing and referencing others’ work.", "referencing|citations?|quotation marks"],
  ["Language", "Word knowledge", "WA9ELAW1", "Apply conventional spelling and recognise deliberate departures for effect.", "spelling|dialect writing|nonstandard spelling"],
  ["Literature", "Literature and contexts", "WA9ELICO1", "Analyse portrayals of people and places in works by First Nations, Australian and world creators in their contexts.", "representation|literary context|first nations literature|aboriginal literature"],
  ["Literature", "Engaging with and responding to literature", "WA9ELIEN1", "Compare an initial reaction with a considered interpretation of the complete literary work.", "reader response|personal response|literary interpretation"],
  ["Literature", "Engaging with and responding to literature", "WA9ELIEN2", "Analyse how textual features affect which literary works readers prefer.", "reader preferences?|literary features|reader response"],
  ["Literature", "Examining literature", "WA9ELIEX1", "Evaluate the aesthetic qualities and appeal of a creator’s literary style.", "literary style|aesthetic qualities|author.s style"],
  ["Literature", "Examining literature", "WA9ELIEX2", "Analyse the effects of structure and techniques such as allegory, metonymy, symbolism and extended metaphor.", "allegory|metonymy|symbolism|extended metaphor|intertextuality"],
  ["Literature", "Creating literature", "WA9ELICR1", "Write and revise literary or hybrid works, experimenting with structure and technique for a chosen audience.", "creative writing|hybrid texts?|imaginative writing"],
  ["Literacy", "Texts in context", "WA9ELYT1", "Analyse how representations of people, places, events and concepts reflect their context.", "representation|texts in context|media portrayal"],
  ["Literacy", "Interacting with others", "WA9ELYI1", "Analyse how spoken texts position listeners, then discuss and present a reasoned opinion.", "spoken texts?|audience positioning|discussion skills"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA9ELYA1", "Evaluate how language choices present a particular viewpoint about an issue, event or group.", "point of view|perspective|language choices|bias"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA9ELYA2", "Evaluate how structures within paragraphs and extended texts shape ideas and meaning.", "paragraph structure|text structures?|essay structure"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA9ELYA3", "Use comprehension strategies to compare ideas and opinions within and across texts.", "comparative reading|reading comprehension|compare and contrast"],
  ["Literacy", "Creating texts", "WA9ELYC1", "Develop, revise and publish written or multimodal texts, adapting ideas and techniques to their audiences and purposes.", "writing process|multimodal writing|writing planner"],
  ["Literacy", "Creating texts", "WA9ELYC2", "Prepare and deliver presentations, developing ideas and adapting vocal and literary techniques for purpose and audience.", "oral presentation|speech writing|public speaking"],
  ["Literacy", "Creating texts", "WA9ELYC3", "Sustain a fluent and legible handwriting style for extended tasks.", "handwriting|penmanship"],
  ["Literacy", "Creating texts", "WA9ELYC4", "Experiment with digital features to make texts for different audiences and purposes.", "digital publishing|digital authoring|digital storytelling"],
  ["Language", "Language for interacting with others", "WA10ELAI1", "Explain how language can include, exclude, empower or disempower people.", "inclusive language|language and power|discriminatory language"],
  ["Language", "Language for interacting with others", "WA10ELAI2", "Identify the values revealed by explicit or implied evaluative language.", "evaluative language|implicit values|explicit values"],
  ["Language", "Text structure, organisation and features", "WA10ELAT1", "Evaluate how well a text’s structure and language choices achieve its purpose.", "text structures?|language features|author.s purpose"],
  ["Language", "Text structure, organisation and features", "WA10ELAT2", "Vary paragraph organisation and integrate visuals to create cohesion for different purposes.", "paragraph cohesion|paragraph structure|visual features"],
  ["Language", "Language for expressing and developing ideas", "WA10ELALA1", "Evaluate how particular sentence patterns help writers express and craft ideas.", "sentence structures?|sentence patterns?|sentence variety"],
  ["Language", "Language for expressing and developing ideas", "WA10ELALA2", "Analyse how syntax contributes to meaning and style.", "syntax|sentence structure"],
  ["Language", "Language for expressing and developing ideas", "WA10ELALA3", "Evaluate which visual and multimodal choices shape representations and how.", "visual analysis|multimodal analysis|visual representation"],
  ["Language", "Language for expressing and developing ideas", "WA10ELALA4", "Use precise technical and academic words in academic writing.", "academic vocabulary|technical vocabulary|academic writing"],
  ["Language", "Language for expressing and developing ideas", "WA10ELALA5", "Analyse authors’ conventional and experimental uses of punctuation.", "punctuation|experimental punctuation"],
  ["Language", "Word knowledge", "WA10ELAW1", "Maintain standard spelling and vary it deliberately to create effects.", "spelling|nonstandard spelling|dialect writing"],
  ["Literature", "Literature and contexts", "WA10ELICO1", "Evaluate how portrayals of individuals, groups and places relate to context in works by First Nations, Australian and world creators.", "representation|literary context|first nations literature|aboriginal literature"],
  ["Literature", "Engaging with and responding to literature", "WA10ELIEN1", "Reflect on literary interpretations offered by others and develop them further.", "literary interpretation|reader response|literature discussion"],
  ["Literature", "Engaging with and responding to literature", "WA10ELIEN2", "Analyse how aesthetic features and the context of reception affect the audience’s response.", "aesthetic qualities|audience response|reception context"],
  ["Literature", "Engaging with and responding to literature", "WA10ELIEN3", "Evaluate the social, moral and ethical viewpoints that literary texts present.", "ethical perspectives|moral perspectives|social commentary"],
  ["Literature", "Examining literature", "WA10ELIEX1", "Analyse how structure, literary devices, language and intertextual links shape interpretations.", "literary analysis|intertextuality|literary devices"],
  ["Literature", "Examining literature", "WA10ELIEX2", "Compare how literary voice evokes emotions in forms such as poems, novels and films.", "literary voice|narrative voice|poetic voice"],
  ["Literature", "Examining literature", "WA10ELIEX3", "Analyse and assess what contributes to a text’s aesthetic qualities.", "aesthetic qualities|aesthetic analysis|literary style"],
  ["Literature", "Creating literature", "WA10ELICR1", "Write and revise literary texts with a sustained voice, adapting features for purpose and audience.", "creative writing|narrative voice|imaginative writing"],
  ["Literacy", "Texts in context", "WA10ELYT1", "Evaluate how texts portray people, places, events and concepts in relation to context.", "media representation|text and context|representation"],
  ["Literacy", "Interacting with others", "WA10ELYI1", "Analyse the structures and language in spoken texts, then discuss and present a judgement about them.", "spoken texts?|speech analysis|discussion skills"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA10ELYA1", "Evaluate how language conveys values, beliefs and attitudes directly or by implication.", "values and attitudes|implicit meaning|language and ideology"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA10ELYA2", "Evaluate how authors organise ideas through text structure to achieve their purpose.", "text structures?|author.s purpose|organising ideas"],
  ["Literacy", "Analysing, interpreting and evaluating", "WA10ELYA3", "Combine comprehension strategies to interpret complex and abstract ideas across modes.", "critical reading|reading comprehension|inference"],
  ["Literacy", "Creating texts", "WA10ELYC1", "Develop and publish written or multimodal texts, experimenting with structures and techniques to suit specific audiences.", "writing process|multimodal writing|critical writing"],
  ["Literacy", "Creating texts", "WA10ELYC2", "Prepare and deliver presentations that use rhetorical techniques and organisation to engage audiences.", "rhetorical devices|speech writing|public speaking"],
  ["Literacy", "Creating texts", "WA10ELYC3", "Maintain a clear and automatic handwriting style throughout extended tasks.", "handwriting|penmanship"],
  ["Literacy", "Creating texts", "WA10ELYC4", "Adapt and experiment with digital tools to create texts for a range of audiences and purposes.", "digital publishing|digital authoring|digital storytelling"]
].map(([group, strand, code, description, terms]) => ({
  year: Number(code.match(/^WA(\d+)/)[1]), area: 'English', group, strand, code, statement: code + ' · ' + description, terms: new RegExp(terms, 'i')
}));

const seniorEnglishPoints = [
  [1, "Language, context and meaning", "Explain how circumstances influence the production and intended use of a text.", "text and context|production context"],
  [1, "Language, context and meaning", "Analyse language choices for different purposes and contexts using relevant terminology.", "language choices|metalanguage"],
  [1, "Language, context and meaning", "Evaluate how the chosen mode, including digital formats, influences audience response.", "digital texts?|multimodal|audience response"],
  [1, "Imaginative, interpretive and persuasive texts", "Explain how conventions, structure and language express ideas and viewpoints.", "text conventions|perspective"],
  [1, "Imaginative, interpretive and persuasive texts", "Compare how different text types use structure, language and style.", "text types?|text styles?"],
  [1, "Imaginative, interpretive and persuasive texts", "Analyse how word choice, idioms and rhetorical techniques serve a purpose in context.", "idioms?|rhetoric|word choice"],
  [1, "Imaginative, interpretive and persuasive texts", "Evaluate the effects of descriptive language and imagery.", "imagery|descriptive language"],
  [1, "Responses to texts", "Evaluate how differing views about a text’s purpose influence responses.", "author.s purpose|reader response"],
  [1, "Responses to texts", "Analyse how personal, cultural and social circumstances shape responses.", "cultural context|reader response"],
  [1, "Responses to texts", "Evaluate how imaginative, interpretive and persuasive techniques shape responses.", "persuasive techniques|literary techniques"],
  [1, "Creating texts", "Adapt form, content, style and tone for audiences and purposes in actual or imagined situations.", "writing for audience|writing style|tone"],
  [1, "Creating texts", "Use a range of technologies to create texts.", "digital publishing|digital authoring"],
  [1, "Creating texts", "Combine written, spoken and visual elements where appropriate.", "multimodal composition|multimodal writing"],
  [1, "Creating texts", "Build arguments supported by evidence.", "argument writing|evidence.based argument"],
  [1, "Creating texts", "Use appropriate quotation and citation methods.", "quotations?|referencing"],
  [1, "Creating texts", "Plan, draft, edit and proofread texts.", "drafting|proofreading|writing process"],
  [1, "Creating texts", "Use spelling, punctuation, syntax and subject terminology accurately.", "proofreading|syntax|metalanguage"],
  [1, "Reflecting on texts", "Use textual evidence to assess the purpose and context of a text.", "textual evidence|text and context"],
  [1, "Reflecting on texts", "Question how people have responded to texts.", "reader response|audience response"],
  [1, "Reflecting on texts", "Investigate the purposes and effects of imaginative, interpretive and persuasive writing.", "text purpose|persuasive writing|imaginative writing"],
  [2, "Comparing texts", "Explain connections between a text’s purpose and context.", "purpose and context|text and context"],
  [2, "Comparing texts", "Analyse style and structure across texts and modes.", "comparative analysis|text structures?"],
  [2, "Comparing texts", "Evaluate how hybrid texts combine forms and conventions.", "hybrid texts?|genre blending"],
  [2, "Representation", "Analyse how stylistic, structural and language choices shape perspectives and readings.", "representation|stylistic choices"],
  [2, "Representation", "Evaluate how rhetorical devices work.", "rhetorical devices|rhetoric"],
  [2, "Representation", "Analyse the effects of digital and multimodal features.", "digital texts?|multimodal analysis"],
  [2, "Representation", "Analyse how textual choices build mood and convey attitude.", "mood and tone|attitude and mood"],
  [2, "Responses to texts", "Analyse how structure and language shape your interpretation and others’ interpretations.", "text interpretation|reader response"],
  [2, "Responses to texts", "Analyse how portrayals of ideas, attitudes and voices affect responses.", "representation|narrative voice"],
  [2, "Responses to texts", "Examine how imaginative, interpretive and persuasive techniques work together.", "hybrid texts?|persuasive techniques"],
  [2, "Responses to texts", "Explain how responses change across periods and cultures.", "reception context|cultural context"],
  [2, "Creating texts", "Use imaginative, interpretive and persuasive elements for varied contexts, purposes and audiences.", "imaginative writing|persuasive writing|interpretive writing"],
  [2, "Creating texts", "Experiment with structure, language and multimodal techniques.", "multimodal composition|experimental writing"],
  [2, "Creating texts", "Develop a consistent voice, tone and style.", "writer.s voice|tone and style"],
  [2, "Creating texts", "Select textual evidence that supports an argument.", "textual evidence|argument writing"],
  [2, "Creating texts", "Plan, draft, revise and proofread.", "writing process|proofreading"],
  [2, "Creating texts", "Apply accurate spelling, punctuation, syntax and analytical terminology.", "syntax|metalanguage|proofreading"],
  [2, "Creating texts", "Use appropriate quotation and referencing conventions.", "quotations?|referencing"],
  [2, "Reflecting on texts", "Analyse the values and attitudes communicated by texts.", "values and attitudes"],
  [2, "Reflecting on texts", "Evaluate how effectively texts portray voices, ideas and attitudes.", "representation|narrative voice"],
  [2, "Reflecting on texts", "Examine how and why texts position readers and viewers.", "audience positioning|reader positioning"],
  [3, "Comparing texts", "Compare language, structure and style across texts from different or similar genres and contexts.", "comparative analysis|stylistic choices"],
  [3, "Comparing texts", "Explain how texts follow or challenge the conventions of genres and modes.", "genre conventions|subvert.{0,20}genre"],
  [3, "Comparing texts", "Evaluate treatments of similar themes and issues across different texts.", "comparative themes|comparative analysis"],
  [3, "Genre features", "Compare techniques and conventions across genres and modes.", "genre conventions|compare genres"],
  [3, "Genre features", "Consider how writers can adapt or manipulate genre conventions.", "genre conventions|genre adaptation"],
  [3, "Genre features", "Examine how genres and their conventions change over time.", "genre evolution|genre conventions"],
  [3, "Responses to genre", "Analyse how patterns in language generate meaning.", "language patterns|repetition and effect"],
  [3, "Responses to genre", "Evaluate the effect of fulfilling or disrupting audience expectations for a genre.", "genre expectations|genre conventions"],
  [3, "Responses to genre", "Analyse how responses to genres change across historical and cultural contexts.", "reception context|cultural context"],
  [3, "Creating texts", "Adapt existing texts for new purposes, audiences and contexts.", "text transformation|text adaptation"],
  [3, "Creating texts", "Use language features inventively to create new texts.", "creative writing|imaginative writing"],
  [3, "Creating texts", "Experiment with genre-specific structures and language for intended effects.", "genre writing|genre conventions"],
  [3, "Creating texts", "Sustain a line of analysis and argument.", "analytical essay|argument writing"],
  [3, "Creating texts", "Quote and reference sources using appropriate conventions.", "quotations?|referencing"],
  [3, "Creating texts", "Plan, draft, edit and proofread.", "writing process|proofreading"],
  [3, "Creating texts", "Apply accurate spelling, punctuation, syntax and analytical terminology.", "syntax|metalanguage|proofreading"],
  [3, "Reflecting on texts", "Evaluate how different texts represent similar ideas in different ways.", "comparative representation|comparative analysis"],
  [3, "Reflecting on texts", "Compare the effects of language features across genres and texts.", "language features|comparative analysis"],
  [3, "Reflecting on texts", "Consider how audiences help construct a text’s meaning.", "reader response|audience reception"],
  [4, "Texts and contexts", "Conduct a close analysis of a text.", "close reading|close analysis"],
  [4, "Texts and contexts", "Examine how a text relates to the contexts in which it is situated.", "text and context|cultural context"],
  [4, "Texts and contexts", "Compare the circumstances in which texts are produced and received.", "reception context|production context"],
  [4, "Perspectives, attitudes and values", "Analyse what a text communicates, its purpose and its language choices.", "text purpose|language choices"],
  [4, "Perspectives, attitudes and values", "Analyse the effects of voice and narrative viewpoint.", "narrative voice|narrative point of view"],
  [4, "Perspectives, attitudes and values", "Consider alternative interpretations and contextual evidence to develop an argument.", "alternative interpretations|critical interpretations"],
  [4, "How texts convey perspectives", "Evaluate how genre, mode and text type communicate a perspective.", "genre conventions|multimodal analysis"],
  [4, "How texts convey perspectives", "Evaluate how texts portray viewpoints and values.", "representation|values and attitudes"],
  [4, "How texts convey perspectives", "Analyse language choices that encourage empathy or provoke controversy.", "emotive language|audience positioning"],
  [4, "Creating texts", "Choose language and style that sustain a personal voice and perspective.", "writer.s voice|personal voice"],
  [4, "Creating texts", "Use precise, nuanced language.", "nuanced language|precise vocabulary"],
  [4, "Creating texts", "Combine ideas and views in a developed argument.", "synthesis|argument writing"],
  [4, "Creating texts", "Support interpretations and judgements with textual evidence.", "textual evidence|analytical essay"],
  [4, "Creating texts", "Apply suitable quotation and referencing conventions.", "quotations?|referencing"],
  [4, "Creating texts", "Plan, draft, edit and proofread.", "writing process|proofreading"],
  [4, "Creating texts", "Use accurate spelling, punctuation, syntax and metalanguage.", "syntax|metalanguage|proofreading"],
  [4, "Reflecting on texts", "Evaluate the perspectives and attitudes underpinning texts.", "values and attitudes|critical literacy"],
  [4, "Reflecting on texts", "Question assumptions and values in texts.", "assumptions and values|critical literacy"],
  [4, "Reflecting on texts", "Identify what a text emphasises, includes, omits or marginalises.", "marginali[sz]ation|bias|omissions?"],
  [4, "Reflecting on texts", "Discuss and evaluate differing interpretations.", "alternative interpretations|critical interpretations"]
].map(([unit, strand, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'English', subject: 'English', pathway: 'ATAR',
  group: 'English ATAR · Unit ' + unit, strand, statement, terms: new RegExp(terms, 'i')
}));

const generalEnglishPoints = [
  [1, "Comprehension strategies", "Predict meaning from structural, written, visual or audio cues.", "predicting|comprehension strategies"],
  [1, "Comprehension strategies", "Connect texts with personal experience and with other texts.", "text.to.self|text.to.text|making connections"],
  [1, "Comprehension strategies", "Ask and answer questions to clarify and deepen understanding.", "questioning|reading comprehension"],
  [1, "Language and textual analysis", "Explain how purpose, audience and context shape a text.", "audience and purpose|text and context"],
  [1, "Language and textual analysis", "Analyse how structural and language choices convey information and influence responses.", "text structures?|audience response"],
  [1, "Language and textual analysis", "Recognise narrative devices such as characterisation and point of view.", "characterisation|narrative point of view"],
  [1, "Using information", "Find relevant information through skimming and scanning.", "skimming|scanning"],
  [1, "Using information", "Explain how texts organise and convey information.", "information texts?|text structures?"],
  [1, "Using information", "Collect and process information using tools such as graphic organisers.", "graphic organi[sz]ers?|note taking"],
  [1, "Creating texts", "Choose suitable words and sentence patterns and apply accurate spelling, punctuation and grammar.", "spelling|punctuation|sentence structures?"],
  [1, "Creating texts", "Practise literacy skills for future study, training and employment.", "workplace literacy|functional literacy"],
  [1, "Creating texts", "Adapt content, language and mode to different audiences and everyday or workplace purposes.", "workplace writing|audience and purpose"],
  [1, "Creating texts", "Use structures and features that communicate ideas in written, spoken and multimodal forms.", "multimodal composition|text structures?"],
  [1, "Creating texts", "Plan and proofread texts and acknowledge sources.", "proofreading|referencing"],
  [1, "Communicating and interacting with others", "Communicate information and ideas clearly.", "communication skills|oral communication"],
  [1, "Communicating and interacting with others", "Adjust listening behaviours to suit purpose and situation.", "active listening|listening skills"],
  [1, "Communicating and interacting with others", "Work cooperatively with others.", "teamwork|collaboration"],
  [2, "Comprehension strategies", "Consolidate comprehension strategies across texts.", "reading comprehension|comprehension strategies"],
  [2, "Comprehension strategies", "Distinguish facts, opinions, evidence and bias.", "fact and opinion|bias|evaluating evidence"],
  [2, "Comprehension strategies", "Infer meaning from content, structure and language choices.", "inference|reading between the lines"],
  [2, "Comprehension strategies", "Summarise the information and ideas in a text.", "summaris|summariz"],
  [2, "Comprehension strategies", "Compare your response to a text with other people’s responses.", "reader response|personal response"],
  [2, "Language and textual analysis", "Explain how texts present central ideas, values and supporting details.", "main idea|supporting details|values"],
  [2, "Language and textual analysis", "Analyse how text types and structures affect audiences.", "text structures?|audience response"],
  [2, "Language and textual analysis", "Explain how written, audio or visual features influence responses.", "visual techniques|audience positioning|sound techniques"],
  [2, "Using information", "Find relevant information from varied sources and acknowledge them.", "research skills|referencing"],
  [2, "Using information", "Assess each source’s usefulness and relevance for the task.", "source evaluation|relevance"],
  [2, "Using information", "Apply several strategies to find information.", "research strategies|search strategies"],
  [2, "Creating texts", "Use suitable vocabulary and sentence patterns with accurate spelling, punctuation and grammar.", "spelling|grammar|sentence structures?"],
  [2, "Creating texts", "Use persuasive techniques across modes to engage an audience.", "persuasive techniques|multimodal persuasion"],
  [2, "Creating texts", "Organise ideas using introductions, conclusions, paragraphs, topic sentences and transitions.", "paragraph structure|topic sentences|connectives"],
  [2, "Creating texts", "Plan, draft and present information or arguments for a particular audience and purpose.", "argument writing|writing process"],
  [2, "Communicating and interacting with others", "Speak clearly and confidently for different audiences and purposes.", "public speaking|oral presentation"],
  [2, "Communicating and interacting with others", "Consider other people’s approaches to learning and thinking.", "collaboration|discussion skills"],
  [2, "Communicating and interacting with others", "Evaluate the effectiveness of your contribution to a group task.", "peer reflection|group work"],
  [2, "Communicating and interacting with others", "Interact confidently with other people.", "interaction skills|communication skills"],
  [3, "Comprehension strategies", "Choose reading strategies that fit the task, including reviewing, skimming, scanning and activating prior knowledge.", "skimming|scanning|prior knowledge"],
  [3, "Comprehension strategies", "Distinguish between viewpoints on a text’s main ideas.", "different perspectives|main ideas?"],
  [3, "Comprehension strategies", "Identify fact, opinion, evidence and bias.", "fact and opinion|bias|evaluating evidence"],
  [3, "Comprehension strategies", "Explain how texts communicate attitudes and values.", "values and attitudes|attitudes and values"],
  [3, "Comprehension strategies", "Explain changes in tone and viewpoint and how language choices affect audiences.", "tone shift|perspective|audience response"],
  [3, "Language and textual analysis", "Relate context, purpose and audience across different texts.", "audience and purpose|text and context"],
  [3, "Language and textual analysis", "Analyse how structures and features such as data, fonts and colour shape meaning.", "visual literacy|text structures?|advertising techniques"],
  [3, "Language and textual analysis", "Recognise narrative choices such as characterisation and point of view.", "characterisation|narrative point of view"],
  [3, "Using information", "Gather different viewpoints through interviews, surveys or research.", "interviews?|surveys?|research skills"],
  [3, "Using information", "Group and combine ideas and evidence on an issue.", "synthesis|categorising information"],
  [3, "Using information", "Acknowledge sources and avoid plagiarism and collusion.", "plagiarism|academic integrity|referencing"],
  [3, "Creating texts", "Choose suitable vocabulary, spelling and sentence structures.", "spelling|vocabulary|sentence structures?"],
  [3, "Creating texts", "Use personal voice and different viewpoints to influence audiences.", "personal voice|point of view"],
  [3, "Creating texts", "Choose structures and written, visual or audio features suited to context and purpose.", "multimodal composition|text structures?"],
  [3, "Creating texts", "Plan, draft, revise, proofread and reference sources appropriately.", "writing process|proofreading|referencing"],
  [3, "Communicating and interacting with others", "Speak coherently about ideas, opinions and experiences in different situations.", "oral presentation|public speaking"],
  [3, "Communicating and interacting with others", "Share responsibility for planning and completing small-group projects, including with digital tools.", "teamwork|group project|digital collaboration"],
  [3, "Communicating and interacting with others", "Listen actively and express your own views assertively.", "active listening|assertive communication"],
  [3, "Communicating and interacting with others", "Apply critical thinking and solve problems cooperatively.", "critical thinking|problem solving|teamwork"],
  [4, "Comprehension strategies", "Analyse issues and ideas in texts and explain the perspectives offered.", "issue analysis|perspectives"],
  [4, "Comprehension strategies", "Evaluate the evidence supporting competing viewpoints.", "evaluating evidence|source evaluation"],
  [4, "Comprehension strategies", "Explain how language appeals to an audience’s beliefs, attitudes and values.", "persuasive appeals|audience positioning"],
  [4, "Comprehension strategies", "Discuss how texts present information and ideas.", "information texts?|text analysis"],
  [4, "Language and textual analysis", "Examine local or global issues across texts.", "global issues|local issues|media analysis"],
  [4, "Language and textual analysis", "Analyse how text types, structures and language features convey assumptions or attitudes.", "text structures?|language features|assumptions"],
  [4, "Language and textual analysis", "Identify whose perspectives are foregrounded, marginalised or silenced.", "marginali[sz]ation|whose voices|bias"],
  [4, "Using information", "Assess source material for relevance to the topic and context.", "source evaluation|research skills"],
  [4, "Using information", "Synthesize ideas and gather appropriate evidence from multiple sources.", "synthesis|research skills"],
  [4, "Using information", "Credit sources and avoid plagiarism and collusion.", "plagiarism|academic integrity|referencing"],
  [4, "Creating texts", "Use appropriate vocabulary, spelling and sentence structures.", "spelling|vocabulary|sentence structures?"],
  [4, "Creating texts", "Present a logical viewpoint on an issue, idea or event across modes.", "argument writing|reasoned argument"],
  [4, "Creating texts", "Combine text structures and features to engage and persuade audiences.", "persuasive techniques|audience engagement"],
  [4, "Creating texts", "Edit texts and apply appropriate referencing.", "editing|referencing"],
  [4, "Creating texts", "Adapt structures and language features to convey ideas effectively.", "text structures?|language choices"],
  [4, "Communicating and interacting with others", "Create spoken texts that convey ideas and perspectives.", "oral presentation|speech writing"],
  [4, "Communicating and interacting with others", "Decide when independent work or collaboration suits a task.", "group work|independent work|collaboration"],
  [4, "Communicating and interacting with others", "Use appropriate language in negotiation, problem solving and conflict resolution.", "negotiation|conflict resolution|problem solving"]
].map(([unit, strand, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'English', subject: 'English', pathway: 'General',
  group: 'English General · Unit ' + unit, strand, statement, terms: new RegExp(terms, 'i')
}));

const additionalEnglishPoints = [
  ["English Foundation", [1, 2, 3, 4], "Reading texts", "Explain how texts use structure, techniques and conventions to suit a particular form.", "text structures?|genre conventions"],
  ["English Foundation", [1, 2, 3, 4], "Reading texts", "Explain how language choices suit purpose and audience and convey attitudes or values.", "audience and purpose|values and attitudes"],
  ["English Foundation", [1, 2, 3, 4], "Reading texts", "Use literary and language terms to discuss how texts work and why interpretations differ.", "metalanguage|text interpretation"],
  ["English Foundation", [1, 2, 3, 4], "Producing texts", "Apply spelling, pronunciation, punctuation and grammar conventions when producing texts.", "spelling|punctuation|grammar|pronunciation"],
  ["English Foundation", [1, 2, 3, 4], "Producing texts", "Brainstorm and organise ideas, then select a form, vocabulary and conventions that fit the audience and purpose.", "mind ?maps?|writing planner|text conventions"],
  ["English Foundation", [1, 2, 3, 4], "Producing texts", "Use texts to communicate or challenge values and reflect on how effectively your choices work across audiences and cultures.", "values and attitudes|writing reflection|cultural context"],
  ["English Foundation", [1, 2, 3, 4], "Speaking and listening", "Structure oral texts for particular purposes and audiences, and adapt delivery and listening to the situation.", "oral presentation|active listening|public speaking"],
  ["English Preliminary", [1, 2], "Conventions", "Use familiar vocabulary, signs, images, objects and body language to identify people, places, actions and feelings.", "visual vocabulary|body language|emotion cards|communication symbols"],
  ["English Preliminary", [1, 2], "Conventions", "Sequence ideas and practise questions, greetings, choices, requests and farewells.", "sequencing|social communication|greetings|making choices"],
  ["English Preliminary", [1, 2], "Contextual understanding", "Listen and respond in familiar settings, adapting language or communication aids to purpose and audience.", "communication aids|functional communication|audience"],
  ["English Preliminary", [1, 2], "Processes and strategies", "Ask for what you need, take turns, locate familiar texts and express ideas in an accessible mode.", "turn taking|expressing needs|communication symbols"],
  ["English Preliminary", [1, 2], "Processes and strategies", "Attend to relevant information, retell familiar events, ask questions and consider feedback on communication.", "retell|sequencing|communication feedback"],
  ["English Preliminary", [3, 4], "Conventions", "Build everyday vocabulary and use expression, body language, tone and volume to communicate.", "functional vocabulary|body language|tone of voice"],
  ["English Preliminary", [3, 4], "Conventions", "Sequence ideas, ask different kinds of questions, and understand requests, instructions and directions.", "sequencing|following instructions|asking questions"],
  ["English Preliminary", [3, 4], "Contextual understanding", "Communicate in familiar and new situations, share practical information and adapt language to audience and purpose.", "personal information|social communication|functional literacy"],
  ["English Preliminary", [3, 4], "Processes and strategies", "Locate texts and information, take turns and clarify meaning through speech, symbols, images or writing.", "finding information|turn taking|communication aids"],
  ["English Preliminary", [3, 4], "Processes and strategies", "Retell and record ideas, interpret labels or stories using prediction and sight words, and ask for help when needed.", "sight words|prediction|retell|functional reading"],
  ["English Preliminary", [3, 4], "Processes and strategies", "Reflect on communication, respond to feedback and edit with visual or word prompts.", "communication feedback|picture prompts|word lists"],
  ["Literature ATAR", [1], "Reading literary texts", "Compare personal and studied readings, considering how experience, context, conventions and reading practices affect interpretation.", "literary interpretation|reading practices"],
  ["Literature ATAR", [1], "Distinctive literary features", "Analyse characterisation, narrative voice, figurative language, structural choices and sound or visual devices.", "unreliable narrator|characterisation|figurative language|sound devices"],
  ["Literature ATAR", [1], "Creating analytical texts", "Build an interpretation using evidence and literary terminology, and experiment with modes and forms.", "literary essay|close reading|textual evidence"],
  ["Literature ATAR", [1], "Creating imaginative texts", "Draw on real and imagined experience and experiment with storytelling, style and literary form.", "creative writing|literary form"],
  ["Literature ATAR", [2], "Authors, readers, texts and contexts", "Analyse how context, genre expectations, intertextuality and reading strategies shape interpretations.", "genre conventions|intertextuality|reading practices"],
  ["Literature ATAR", [2], "Form, language and content", "Compare literary devices, appropriation, parody and the blending of genres across forms.", "parody|appropriation|genre blending|literary devices"],
  ["Literature ATAR", [2], "Creating analytical texts", "Use critical terms and relevant evidence to compare texts and organise arguments in varied forms.", "comparative essay|textual evidence|literary analysis"],
  ["Literature ATAR", [2], "Creating imaginative texts", "Transform a studied text across modes or genres and reflect on the effects of adaptation.", "text adaptation|text transformation|creative response"],
  ["Literature ATAR", [3], "Culture and identity", "Evaluate how literature represents culture, place and identity, including Australian experiences, and supports or challenges ideologies.", "australian identity|cultural representation|ideology"],
  ["Literature ATAR", [3], "Representations of culture and identity", "Compare representations across time and discourse, accounting for style, intertextuality and the reader’s social position.", "discourse|intertextuality|cultural representation"],
  ["Literature ATAR", [3], "Creating analytical texts", "Develop and evaluate independent interpretations through close observation, critical terminology and textual evidence.", "close reading|literary interpretation|textual evidence"],
  ["Literature ATAR", [3], "Creating imaginative texts", "Experiment with language, style, form and medium to shape content and representation.", "creative writing|literary form"],
  ["Literature ATAR", [4], "Authors, audiences and contexts", "Evaluate how literary traditions, cultural change, historical perspectives and audiences shape readings.", "literary traditions|reception context|historical context"],
  ["Literature ATAR", [4], "Interpretations of literary texts", "Compare critical readings and analyse how form, conventions and language communicate values and assumptions.", "critical readings|literary interpretations?|values and assumptions"],
  ["Literature ATAR", [4], "Creating analytical texts", "Sustain and justify an informed interpretation and evaluate other readings using close textual analysis.", "close reading|critical analysis|literary essay"],
  ["Literature ATAR", [4], "Creating imaginative texts", "Adapt medium, viewpoint, voice and literary conventions for a particular audience and effect.", "narrative voice|text adaptation|creative writing"],
  ["EAL/D Foundation", [1], "Communication skills and strategies", "Use everyday expressions, forms of address, non-verbal cues and turn-taking, and practise clarification and pronunciation.", "greetings|turn taking|pronunciation|phonics"],
  ["EAL/D Foundation", [1], "Comprehension skills and strategies", "Use images, home language, sound cues and reference tools to identify familiar words and retell simple texts.", "picture dictionary|retell|phonics|main ideas?"],
  ["EAL/D Foundation", [1], "Language and text analysis", "Recognise the purposes and features of simple communication and everyday texts.", "text types?|functional literacy"],
  ["EAL/D Foundation", [1], "Creating texts", "Use models and supports to produce short written, spoken or visual texts about familiar needs and experiences.", "modelled writing|personal recount|functional writing"],
  ["EAL/D Foundation", [2], "Communication skills and strategies", "Use polite exchanges, request repetition or clarification and apply sound–symbol knowledge when decoding.", "polite requests|pronunciation|phonics"],
  ["EAL/D Foundation", [2], "Comprehension skills and strategies", "Retell familiar stories, identify essential information and use organisers and reference tools.", "retell|graphic organi[sz]ers?|bilingual dictionary"],
  ["EAL/D Foundation", [2], "Language and text analysis", "Identify purpose, audience and order of information, and expand everyday and subject vocabulary.", "text structures?|audience and purpose|subject vocabulary"],
  ["EAL/D Foundation", [2], "Creating texts", "Create simple reports, recounts and spoken or multimedia texts on familiar topics.", "simple report|personal recount|multimodal writing"],
  ["EAL/D Foundation", [3], "Communication skills and strategies", "Speak intelligibly, rephrase ideas, use common colloquial expressions and collaborate with others.", "pronunciation|colloquial expressions|collaboration"],
  ["EAL/D Foundation", [3], "Comprehension skills and strategies", "Use context to infer word meaning, describe narrative details and retrieve information with organisers and dictionaries.", "context clues|plot details|retrieval chart"],
  ["EAL/D Foundation", [3], "Language and text analysis", "Distinguish common genres and registers and recognise persuasive features and cultural differences in language use.", "register|text genres?|simple persuasion"],
  ["EAL/D Foundation", [3], "Creating texts", "Create texts using familiar structures and language for different purposes, with planning and revision support.", "text structures?|writing process|modelled writing"],
  ["EAL/D Foundation", [4], "Communication skills and strategies", "Begin, sustain and close conversations across modes, using stress, intonation, idiom and clarification strategies.", "conversation skills|intonation|idioms?"],
  ["EAL/D Foundation", [4], "Comprehension skills and strategies", "Infer meaning, identify supporting details and cohesive references, and record information from varied sources.", "inference|supporting details|cohesion|note taking"],
  ["EAL/D Foundation", [4], "Language and text analysis", "Explain how text features, tone, register and cultural values shape meaning and persuasion.", "tone and register|persuasive language|cultural values"],
  ["EAL/D Foundation", [4], "Creating texts", "Produce and revise spoken, written and digital texts adapted to audience and purpose.", "multimodal writing|proofreading|audience and purpose"],
  ["EAL/D General", [1], "Communication skills and strategies", "Share ideas, rephrase when needed, listen actively and use forms of address and familiar idioms appropriately.", "rephrasing|active listening|idioms?|pronunciation"],
  ["EAL/D General", [1], "Comprehension skills and strategies", "Use context, translation, notes and sources to locate main ideas, plot details and cultural references.", "context clues|note taking|main ideas?|cultural references"],
  ["EAL/D General", [1], "Language and textual analysis", "Identify purposes of texts, narrative perspectives and differences between spoken and written English.", "text purpose|narrative perspective|spoken and written language"],
  ["EAL/D General", [1], "Creating texts", "Create texts for everyday and educational settings using suitable forms, vocabulary and revision strategies.", "functional writing|academic writing|writing process"],
  ["EAL/D General", [2], "Communication skills and strategies", "Sustain spoken, written and digital exchanges using clarification, active listening and Standard Australian English conventions.", "clarification|active listening|communication conventions"],
  ["EAL/D General", [2], "Comprehension skills and strategies", "Use structure to find information, infer main ideas and identify cohesion, figurative language and cultural references.", "inference|cohesion|figurative language"],
  ["EAL/D General", [2], "Language and textual analysis", "Explain how structures, language choices and modes suit purpose and audience.", "text structures?|audience and purpose|register"],
  ["EAL/D General", [2], "Creating texts", "Organise and revise spoken, written and multimodal texts for particular audiences and settings.", "multimodal writing|writing process|oral presentation"],
  ["EAL/D General", [3], "Communication skills and strategies", "Adapt interaction, pronunciation, register and repair strategies to social and learning settings.", "register|pronunciation|clarification"],
  ["EAL/D General", [3], "Comprehension skills and strategies", "Identify and interpret perspectives, evidence, implied meanings and cultural cues across texts.", "implied meaning|textual evidence|perspectives"],
  ["EAL/D General", [3], "Language and textual analysis", "Analyse how structure, language and context shape representations and audience response.", "audience positioning|representation|text and context"],
  ["EAL/D General", [3], "Creating texts", "Plan and produce texts that use an appropriate voice, structure and language for a defined audience.", "writer.s voice|writing process|audience and purpose"],
  ["EAL/D General", [4], "Communication skills and strategies", "Participate in discussions and presentations, adjust register and use collaboration and feedback skills.", "discussion skills|oral presentation|register"],
  ["EAL/D General", [4], "Comprehension skills and strategies", "Compare ideas and viewpoints, evaluate evidence and draw on sources to explain interpretations.", "comparative reading|evaluating evidence|source evaluation"],
  ["EAL/D General", [4], "Language and textual analysis", "Examine how language choices, cultural assumptions and rhetorical strategies influence audiences.", "rhetorical devices|cultural assumptions|audience positioning"],
  ["EAL/D General", [4], "Creating texts", "Develop, support and revise a viewpoint across written, spoken or multimodal forms.", "argument writing|multimodal composition|writing process"],
  ["EAL/D ATAR", [1], "Communication skills and strategies", "Seek clarification, use intelligible pronunciation and non-verbal cues, and collaborate using active listening.", "pronunciation|clarification|active listening"],
  ["EAL/D ATAR", [1], "Comprehension skills and strategies", "Predict and interpret content, distinguish main ideas and evidence, and use reference tools and source evaluation.", "main ideas?|source evaluation|comprehension strategies"],
  ["EAL/D ATAR", [1], "Language and textual analysis", "Analyse register, purpose, cultural beliefs, imagery and representations of identity.", "register|imagery|cultural beliefs|identity"],
  ["EAL/D ATAR", [1], "Creating texts", "Create and revise texts that apply suitable structures, language and evidence to social or academic purposes.", "academic writing|writing process|textual evidence"],
  ["EAL/D ATAR", [2], "Communication skills and strategies", "Manage turn-taking and spoken presentation, using stress, register, tone and non-verbal cues to build rapport.", "turn taking|intonation|register|oral presentation"],
  ["EAL/D ATAR", [2], "Comprehension skills and strategies", "Explain narratives and nonfiction arguments, interpret implicit cultural meanings and synthesise sources.", "narrative analysis|implied meaning|synthesis"],
  ["EAL/D ATAR", [2], "Language and textual analysis", "Analyse assumptions, shifts in style and point of view, intertextual connections and visual representations of data.", "point of view|intertextuality|visual literacy"],
  ["EAL/D ATAR", [2], "Creating texts", "Adapt voice, form and language when writing or presenting and support claims using well-selected information.", "argument writing|voice and tone|presentation skills"],
  ["EAL/D ATAR", [3], "Communication skills and strategies", "Participate in prepared and impromptu exchanges, using prosody, non-verbal cues and appropriate register.", "impromptu speaking|intonation|register"],
  ["EAL/D ATAR", [3], "Comprehension skills and strategies", "Compare texts across cultures and periods, evaluate facts and opinions and synthesise evidence around research questions.", "comparative reading|fact and opinion|research questions"],
  ["EAL/D ATAR", [3], "Language and textual analysis", "Evaluate persuasion, humour, imagery, evidence and layout, considering how context and culture influence interpretation.", "persuasive techniques|visual layout|figurative language|cultural context"],
  ["EAL/D ATAR", [3], "Creating texts", "Create texts for different audiences and purposes, drawing on research, perspectives and language choices.", "research writing|audience and purpose|writing process"],
  ["EAL/D ATAR", [4], "Communication skills and strategies", "Manage collaborative exchanges and use prosody, register, non-verbal cues and persuasion for particular effects.", "discussion skills|intonation|understatement|exaggeration"],
  ["EAL/D ATAR", [4], "Comprehension skills and strategies", "Compare purposes, values and bias, analyse rhetoric and connotations, and integrate and evaluate interpretations.", "bias|connotations|rhetorical devices|synthesis"],
  ["EAL/D ATAR", [4], "Language and textual analysis", "Analyse context, positioning, stereotypes, cultural representations and appraisal in texts.", "audience positioning|stereotypes?|appraisal language|representation"],
  ["EAL/D ATAR", [4], "Creating texts", "Develop and refine sustained positions for different readers or listeners using rhetorical, stylistic and structural choices.", "argument writing|rhetorical devices|writing process"]
].flatMap(([course, units, strand, statement, terms]) => {
  const pathway = course.split(' ').at(-1);
  const subject = course.slice(0, -(pathway.length + 1));
  return units.map(unit => ({
    year: unit < 3 ? 11 : 12, area: 'English', subject, pathway,
    group: course + ' · Unit ' + unit, strand, statement, terms: new RegExp(terms, 'i')
  }));
});

const hassKnowledgePoints = [
  [7, "Civics and Citizenship · Australian Constitution", "Explain why Australia has a Constitution and what it does.", "australian constitution|constitutional government"],
  [7, "Civics and Citizenship · Australian Constitution", "Distinguish the powers of the legislature, executive and judiciary.", "separation of powers|branches of government"],
  [7, "Civics and Citizenship · Australian Constitution", "Compare the roles of the House of Representatives and the Senate.", "bicameral|house of representatives|senate"],
  [7, "Civics and Citizenship · Australian Constitution", "Explain how referendums can change the Constitution and examine past proposals.", "referendum|constitutional change"],
  [7, "Civics and Citizenship · Australia’s legal system", "Explain how the rule of law, presumption of innocence, burden of proof and fair trials support justice.", "rule of law|presumption of innocence|burden of proof|fair trials?"],
  [7, "Civics and Citizenship · Australia’s legal system", "Describe what judges, lawyers, courts and court officials do in a trial.", "court officials?|roles? of judges|courtroom roles?"],
  [7, "Civics and Citizenship · Australia’s legal system", "Explain how jurors and witnesses help the courts administer justice.", "jury duty|jurors?|witnesses"],
  [8, "Civics and Citizenship · Freedom and democracy", "Explain how legal freedoms of speech, association, assembly, religion and movement support democratic participation.", "freedom of (speech|association|assembly|religion|movement)|civil liberties"],
  [8, "Civics and Citizenship · Freedom and democracy", "Explain how elections work and how governments are formed.", "electoral process|forming government|australian elections?"],
  [8, "Civics and Citizenship · Freedom and democracy", "Investigate how people can vote, contact representatives, lobby or take direct action.", "civic participation|lobby groups?|direct action"],
  [8, "Civics and Citizenship · Law and order", "Explain how parliaments enact statute law.", "statute law|how laws are made|passing a bill"],
  [8, "Civics and Citizenship · Law and order", "Explain how court decisions develop common law.", "common law|judicial precedent"],
  [8, "Civics and Citizenship · Law and order", "Distinguish criminal and civil law and describe the place of First Nations customary law.", "criminal law|civil law|customary law"],
  [8, "Civics and Citizenship · Law and order", "Describe young people’s rights and responsibilities in encounters with law enforcement.", "youth justice|police powers|rights and responsibilities.{0,20}police"],
  [9, "Civics and Citizenship · Shaping voter decisions", "Explain the roles of political parties and independent representatives in Australian government.", "political parties|independent representatives?"],
  [9, "Civics and Citizenship · Shaping voter decisions", "Investigate what influences citizens’ choices during elections.", "voter decisions?|voting behaviour|election campaigns?"],
  [9, "Civics and Citizenship · Shaping voter decisions", "Examine how social media and emerging technologies shape understanding of political issues.", "political social media|social media.{0,30}(politic|election)|digital campaigning"],
  [9, "Civics and Citizenship · Shaping voter decisions", "Describe ways young people can contribute to civic life in Australia and act as global citizens.", "youth civic participation|global citizenship|civic engagement"],
  [9, "Civics and Citizenship · Australian court system", "Explain how Australian courts operate and distinguish their jurisdictions.", "court hierarchy|court jurisdiction|australian court system"],
  [9, "Civics and Citizenship · Australian court system", "Explain equality before the law, judicial independence and the right of appeal.", "judicial independence|right of appeal|equality before the law"],
  [9, "Civics and Citizenship · Australian court system", "Investigate factors that can prevent principles of justice from being applied fairly.", "access to justice|barriers to justice|miscarriage of justice"],
  [10, "Civics and Citizenship · Protecting democracy", "Compare Australia’s system of government and its values with another Asia–Pacific system.", "comparative government|asia.pacific.{0,25}government|systems of government"],
  [10, "Civics and Citizenship · Protecting democracy", "Examine threats to democratic government in Australia and elsewhere.", "threats to democracy|democratic backsliding|political disinformation"],
  [10, "Civics and Citizenship · Protecting democracy", "Explain how democratic safeguards, shared values and lawful dissent protect Australian society.", "democratic safeguards|right to dissent|protecting democracy"],
  [10, "Civics and Citizenship · Protecting democracy", "Explain the role of the High Court in interpreting the Constitution.", "high court|constitutional interpretation"],
  [10, "Civics and Citizenship · Australia as a global citizen", "Describe Australia’s responsibilities and roles internationally.", "australia.{0,20}global citizen|international responsibilities|foreign aid"],
  [10, "Civics and Citizenship · Australia as a global citizen", "Explain how ratified agreements can shape Australian law and policy, including Australia’s response to UNDRIP.", "undrip|rights of indigenous peoples|international agreements|treaties"],
  [7, "Economics and Business · Consumers and businesses", "Explain opportunity cost when making choices.", "opportunity cost"],
  [7, "Economics and Business · Consumers and businesses", "Explain how consumers and businesses depend on each other.", "consumers and businesses|economic interdependence"],
  [7, "Economics and Business · Consumers and businesses", "Explain how firms respond to changing consumer demand.", "consumer demand|consumer preferences"],
  [7, "Economics and Business · Consumers and businesses", "Investigate how businesses decide prices.", "price setting|pricing strategies"],
  [7, "Economics and Business · Innovation and enterprise", "Distinguish forms of business ownership.", "business ownership|sole trader|partnership"],
  [7, "Economics and Business · Innovation and enterprise", "Explain innovation and entrepreneurial activity.", "innovation|entrepreneurship"],
  [7, "Economics and Business · Innovation and enterprise", "Identify characteristics of entrepreneurs.", "entrepreneurial characteristics|entrepreneur skills"],
  [7, "Economics and Business · Innovation and enterprise", "Investigate how businesses develop new ideas.", "business innovation|product development"],
  [8, "Economics and Business · Australia’s mixed market economy", "Explain how Australian markets operate.", "mixed market economy|australian markets"],
  [8, "Economics and Business · Australia’s mixed market economy", "Use demand and supply to explain prices and quantities.", "supply and demand|market equilibrium"],
  [8, "Economics and Business · Australia’s mixed market economy", "Explain how Australia taxes households and businesses and uses tax revenue.", "australian taxation|tax revenue"],
  [8, "Economics and Business · Australia’s mixed market economy", "Explain government participation in a mixed market economy.", "government intervention|mixed market economy"],
  [8, "Economics and Business · Work and financial decision-making", "Explain why people work and investigate different types of work.", "types of employment|reasons people work"],
  [8, "Economics and Business · Work and financial decision-making", "Identify factors that influence major financial decisions.", "financial decision.making|consumer choices"],
  [8, "Economics and Business · Work and financial decision-making", "Explain how individuals plan financially for the future.", "financial planning|budgeting|saving"],
  [8, "Economics and Business · Work and financial decision-making", "Explain consumer rights and responsibilities in Australia.", "consumer rights|consumer law"],
  [9, "Economics and Business · Australia in the global economy", "Trace links among households, firms, governments and overseas economies.", "circular flow|economic interdependence"],
  [9, "Economics and Business · Australia in the global economy", "Identify Australia’s trading partners, imports and exports.", "australian trade|imports and exports"],
  [9, "Economics and Business · Australia in the global economy", "Explain why and how economic participants engage in trade.", "international trade|trade benefits"],
  [9, "Economics and Business · Opportunities, risks and rewards", "Explain how businesses develop and maintain competitive advantage.", "competitive advantage|business strategy"],
  [9, "Economics and Business · Opportunities, risks and rewards", "Investigate how First Nations businesses develop opportunities.", "indigenous business|first nations enterprise"],
  [9, "Economics and Business · Opportunities, risks and rewards", "Explain how people manage personal financial risks.", "financial risk|risk management|insurance"],
  [9, "Economics and Business · Opportunities, risks and rewards", "Investigate responsible consumer and financial choices.", "responsible consumption|ethical consumption"],
  [9, "Economics and Business · Opportunities, risks and rewards", "Assess ethical considerations in economic and business decisions.", "business ethics|ethical decision.making"],
  [10, "Economics and Business · Economic performance and living standards", "Explain economic fluctuations using the business cycle.", "business cycle"],
  [10, "Economics and Business · Economic performance and living standards", "Interpret indicators of economic performance.", "economic indicators|inflation|unemployment|gross domestic product"],
  [10, "Economics and Business · Economic performance and living standards", "Explain links between economic performance and living standards.", "living standards|economic performance"],
  [10, "Economics and Business · Economic performance and living standards", "Investigate income distribution and wealth inequality.", "income distribution|wealth inequality"],
  [10, "Economics and Business · Economic performance and living standards", "Explain how government policies affect economic performance and living standards.", "economic policy|fiscal policy"],
  [10, "Economics and Business · The changing world of business", "Investigate how businesses respond to changes in the economy.", "business adaptation|changing business environment"],
  [10, "Economics and Business · The changing world of business", "Explain how technological and other changes reshape work.", "future of work|changing workplace"],
  [7, "Geography · Water in Australia", "Classify environmental resources by whether and how they renew.", "renewable and non.renewable|natural resources"],
  [7, "Geography · Water in Australia", "Describe where water resources occur and how their availability varies.", "water distribution|water resources"],
  [7, "Geography · Water in Australia", "Explain causes of water scarcity and investigate ways to manage it.", "water scarcity|water management"],
  [7, "Geography · Place and liveability", "Investigate factors that affect how people judge the liveability of a place.", "liveability|liveability factors"],
  [7, "Geography · Place and liveability", "Explain how access to services and facilities affects liveability.", "service accessibility|access to services"],
  [7, "Geography · Place and liveability", "Explain how environmental quality affects where people want to live.", "environmental quality|liveability"],
  [7, "Geography · Place and liveability", "Compare ways to improve liveability in different places.", "improving liveability|urban planning"],
  [8, "Geography · Landforms, landscapes and hazards", "Identify landscape types and describe how landforms are distributed.", "landforms?|landscape types?"],
  [8, "Geography · Landforms, landscapes and hazards", "Examine the cultural, spiritual and aesthetic significance of landscapes, including for First Nations peoples.", "cultural landscapes|spiritual significance|connection to country"],
  [8, "Geography · Landforms, landscapes and hazards", "Explain the causes, distribution and effects of geomorphic hazards.", "geomorphic hazards|earthquakes?|volcanoes?|landslides?"],
  [8, "Geography · Landforms, landscapes and hazards", "Investigate how responses can reduce the effects of a geomorphic hazard.", "hazard mitigation|disaster management"],
  [8, "Geography · Changing nations", "Explain causes and consequences of urbanisation.", "urbani[sz]ation"],
  [8, "Geography · Changing nations", "Explain why people move within countries and assess the effects.", "internal migration"],
  [8, "Geography · Changing nations", "Explain why people move between countries and assess the effects.", "international migration"],
  [9, "Geography · Biomes and food security", "Describe key biomes and explain their global distribution.", "biomes?|biome distribution"],
  [9, "Geography · Biomes and food security", "Explain how people change biomes to produce food and other goods.", "biome modification|agricultural land use"],
  [9, "Geography · Biomes and food security", "Investigate challenges to food production and food security.", "food security|food production challenges"],
  [9, "Geography · Biomes and food security", "Assess how world population growth affects food production and supply.", "population growth|global food supply"],
  [9, "Geography · Geographies of interconnections", "Explain how perceptions influence people’s connections to places.", "perception of place|sense of place"],
  [9, "Geography · Geographies of interconnections", "Examine how transport and digital communications link people and places.", "transport networks?|digital connectivity"],
  [9, "Geography · Geographies of interconnections", "Trace connections created by the production and consumption of goods and services.", "global supply chains?|production and consumption"],
  [9, "Geography · Geographies of interconnections", "Investigate how travel, recreation and trade affect places.", "tourism impacts?|travel impacts|trade connections"],
  [10, "Geography · Environmental change and management", "Investigate environmental changes caused by human activity.", "environmental change|human impacts?"],
  [10, "Geography · Environmental change and management", "Compare environmental world views and First Nations approaches to caring for Country.", "environmental worldviews?|caring for country"],
  [10, "Geography · Environmental change and management", "Explain causes and consequences of change in selected environments.", "environmental degradation|environmental change"],
  [10, "Geography · Environmental change and management", "Evaluate responses to manage environmental change.", "environmental management|conservation strategies"],
  [10, "Geography · Geographies of human wellbeing", "Compare indicators and methods for measuring human wellbeing.", "human wellbeing|human development index"],
  [10, "Geography · Geographies of human wellbeing", "Explain geographical differences in wellbeing across and within countries.", "spatial inequality|wellbeing disparities"],
  [10, "Geography · Geographies of human wellbeing", "Compare wellbeing issues in Australia and a less economically developed country.", "development comparison|wellbeing issues"],
  [10, "Geography · Geographies of human wellbeing", "Examine how governments and international organisations respond to wellbeing disparities.", "development aid|non.government organi[sz]ation|wellbeing policy"],
  [7, "History · Deep Time History of Australia", "Place major historical periods in sequence, including Australia’s Deep Time.", "deep time|historical chronology"],
  [7, "History · Deep Time History of Australia", "Examine evidence for the continuity of First Nations cultures across Deep Time.", "deep time|first nations history|continuous cultures"],
  [7, "History · Deep Time History of Australia", "Investigate early First Nations innovations and their significance.", "indigenous technology|first nations innovations"],
  [7, "History · Deep Time History of Australia", "Explain why conserving and interpreting First Nations heritage matters.", "cultural heritage|heritage conservation"],
  [7, "History · The ancient world", "Locate and date a selected ancient society from Egypt, Greece, Rome, India or China.", "ancient (egypt|greece|rome|india|china)"],
  [7, "History · The ancient world", "Explain how the physical environment shaped the society.", "ancient geography|nile river|ancient environment"],
  [7, "History · The ancient world", "Investigate significant beliefs, values and practices in the selected society.", "ancient beliefs|ancient religion|ancient society"],
  [7, "History · The ancient world", "Assess the role of a significant individual in the selected society.", "ancient leaders?|pharaohs?|ancient rulers?"],
  [8, "History · Investigating medieval Europe", "Describe how feudal society organised work, power and daily life.", "feudalism|medieval europe"],
  [8, "History · Investigating medieval Europe", "Explain continuity and change in medieval society.", "medieval society|continuity and change"],
  [8, "History · Investigating medieval Europe", "Investigate a significant medieval person, event or development.", "medieval europe|medieval history"],
  [8, "History · Investigating medieval Europe", "Explain how developments such as the Black Death and scientific advances changed medieval society.", "black death|medieval science"],
  [8, "History · Industrial Revolution", "Explain conditions and developments that led to industrialisation.", "industrial revolution|industrialisation"],
  [8, "History · Industrial Revolution", "Compare the experiences of men, women and children during industrialisation.", "factory workers?|child labour|industrial revolution"],
  [8, "History · Industrial Revolution", "Evaluate short- and long-term effects of industrialisation.", "industrialisation impacts?|industrial revolution effects"],
  [9, "History · Australian history (1750–1914)", "Explain causes of European expansion and colonisation in Australia.", "european imperialism|colonisation of australia"],
  [9, "History · Australian history (1750–1914)", "Analyse how colonisation affected Aboriginal and Torres Strait Islander peoples.", "frontier conflict|colonisation impacts|dispossession"],
  [9, "History · Australian history (1750–1914)", "Investigate significant individuals and events in colonial Australia.", "colonial australia|australian federation"],
  [9, "History · Australian history (1750–1914)", "Compare First Nations experiences of colonisation and responses to it.", "first nations resistance|aboriginal resistance|frontier conflict"],
  [9, "History · Investigating World War I", "Explain causes of World War I and why Australians enlisted.", "causes of world war i|enlistment|world war one"],
  [9, "History · Investigating World War I", "Locate the places where Australians served, including Gallipoli.", "gallipoli|western front|australian imperial force"],
  [9, "History · Investigating World War I", "Analyse effects of the war on the Australian home front and returning personnel, including First Nations people.", "home front|returned soldiers|indigenous servicemen"],
  [9, "History · Investigating World War I", "Examine how World War I is commemorated and debate interpretations of the Anzac tradition.", "anzac legend|anzac day|war commemoration"],
  [10, "History · Investigating World War II", "Explain causes of World War II.", "causes of world war ii|rise of fascism|appeasement"],
  [10, "History · Investigating World War II", "Investigate Australian service experiences in World War II.", "kokoda|australian service|prisoners of war"],
  [10, "History · Investigating World War II", "Analyse the effects of World War II on Australia, including Darwin and changing roles for women.", "bombing of darwin|australian home front|women in world war ii"],
  [10, "History · Investigating World War II", "Investigate significant events of World War II.", "holocaust|world war ii turning points|atomic bombing"],
  [10, "History · Investigating rights and freedoms", "Explain the origins and significance of the Universal Declaration of Human Rights and Australia’s role.", "universal declaration of human rights|udhr"],
  [10, "History · Investigating rights and freedoms", "Describe the background to First Nations rights campaigns in Australia.", "stolen generations|assimilation policies|aboriginal rights"],
  [10, "History · Investigating rights and freedoms", "Examine significant events and individuals in First Nations campaigns for rights and freedoms.", "freedom ride|1967 referendum|mabo|aboriginal rights"],
  [10, "History · Investigating rights and freedoms", "Assess continuing efforts to advance equality in Australia and in another country.", "civil rights|rights and freedoms|equality movements"]
].map(([year, strand, statement, terms]) => ({
  year, area: 'Humanities and Social Sciences', group: 'Knowledge and understanding',
  strand, statement, terms: new RegExp(terms, 'i')
}));

const hassSkills = [
  ['Questioning and researching', 'Identify prior knowledge, gaps and perspectives, then frame questions or hypotheses for an inquiry.', 'research questions?|hypothes[ie]s|inquiry planning'],
  ['Questioning and researching', 'Collect and organise relevant evidence from sources or fieldwork and use appropriate ethical protocols.', 'fieldwork|research methods?|research ethics|data collection'],
  ['Questioning and researching', 'Distinguish primary and secondary sources and examine their origin, purpose and context.', 'primary sources?|secondary sources?|source provenance'],
  ['Analysing', 'Assess the reliability, relevance, currency and bias of sources.', 'source evaluation|source reliability|source bias'],
  ['Analysing', 'Interpret patterns, trends, relationships and perspectives, and transform evidence into useful formats.', 'interpret.{0,15}data|data analysis|historical perspectives|spatial patterns'],
  ['Evaluating', 'Draw evidence-based conclusions, compare alternatives and justify responses while considering different perspectives.', 'evidence.based conclusions?|cost.benefit|evaluating evidence'],
  ['Communicating and reflecting', 'Use evidence and subject terminology to communicate findings in formats suited to purpose and audience.', 'research report|presenting findings|evidence.based writing'],
  ['Communicating and reflecting', 'Reflect on findings and limitations, justify a course of action and consider possible consequences.', 'research reflection|research limitations|recommendations']
];
const hassPoints = [...hassKnowledgePoints, ...[7, 8, 9, 10].flatMap(year =>
  hassSkills.map(([strand, statement, terms]) => ({
    year, area: 'Humanities and Social Sciences', group: 'Humanities and Social Sciences skills',
    strand, statement, terms: new RegExp(terms, 'i')
  }))
)];

const seniorHassPoints = [
  ["Economics", "ATAR", 1, "Microeconomics", "Foundations", "Distinguish microeconomics from macroeconomics and explain why economists use models.", "microeconomics|macroeconomics|economic models?"],
  ["Economics", "ATAR", 1, "Microeconomics", "Foundations", "Use scarcity, opportunity cost and marginal analysis to explain economic choices.", "scarcity|opportunity cost|marginal (benefits?|costs?)"],
  ["Economics", "ATAR", 1, "Microeconomics", "Foundations", "Use a production possibilities frontier to illustrate trade-offs and productive capacity.", "production possibilit|PPF"],
  ["Economics", "ATAR", 1, "Microeconomics", "Foundations", "Describe the features of a market economy.", "market economy|price mechanism"],
  ["Economics", "ATAR", 1, "Microeconomics", "Demand", "Use the law of demand to construct individual and market schedules and curves.", "law of demand|demand (curves?|schedules?)"],
  ["Economics", "ATAR", 1, "Microeconomics", "Demand", "Distinguish movements along a demand curve from shifts caused by income, preferences, population, related prices and expectations.", "demand shifts?|quantity demanded|normal and inferior|substitutes and complements"],
  ["Economics", "ATAR", 1, "Microeconomics", "Supply", "Use the law of supply to construct individual and market schedules and curves.", "law of supply|supply (curves?|schedules?)"],
  ["Economics", "ATAR", 1, "Microeconomics", "Supply", "Distinguish movements along a supply curve from shifts caused by costs, technology, supplier numbers, expectations or supply disruptions.", "supply shifts?|quantity supplied|production costs?|supply shocks?"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market equilibrium", "Use a market diagram to explain equilibrium, shortages and surpluses.", "market equilibrium|market clearing|shortages and surpluses"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market equilibrium", "Predict market outcomes when demand, supply or both change.", "simultaneous shifts?|demand and supply|comparative statics"],
  ["Economics", "ATAR", 1, "Microeconomics", "Elasticity", "Calculate price elasticity of demand, identify its determinants and classify the result.", "elasticity of demand|elastic demand|inelastic demand"],
  ["Economics", "ATAR", 1, "Microeconomics", "Elasticity", "Explain how elasticity affects total revenue and business or government decisions.", "elasticity.{0,28}revenue|total revenue test"],
  ["Economics", "ATAR", 1, "Microeconomics", "Elasticity", "Calculate and interpret price elasticity of supply and explain its determinants.", "elasticity of supply|elastic supply|inelastic supply"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market efficiency", "Calculate consumer surplus, producer surplus, total surplus and deadweight loss.", "consumer surplus|producer surplus|deadweight loss"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market efficiency", "Explain when competitive equilibrium maximises total surplus and how overproduction or underproduction creates losses.", "market efficiency|allocative efficiency|total surplus"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market efficiency", "Evaluate the market effects of taxes, subsidies, price floors and price ceilings.", "price floor|price ceiling|tax incidence|market subsidies"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market failure", "Explain imperfect competition and analyse causes and consequences of market power and policy responses.", "market power|imperfect competition|deregulation"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market failure", "Analyse positive and negative externalities and compare tax or subsidy responses.", "externalit|pigouvian"],
  ["Economics", "ATAR", 1, "Microeconomics", "Market failure", "Classify goods using rivalry and excludability and explain free riding and the tragedy of the commons.", "public goods?|free rid|excludab|tragedy of the commons"],
  ["Economics", "ATAR", 1, "Microeconomics", "Economic skills", "Use diagrams and market data to predict outcomes, support conclusions and recommend policies.", "microeconomic data|market policy|market analysis"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Circular flow and GDP", "Relate total spending, output and income using the five-sector circular flow model.", "circular flow|aggregate income"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Circular flow and GDP", "Explain how leakages and injections affect circular-flow equilibrium.", "leakages|injections"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Circular flow and GDP", "Calculate GDP using the expenditure approach.", "expenditure approach|calculate.{0,16}gdp"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Economic growth", "Measure growth and distinguish nominal GDP, real GDP and real GDP per person.", "real gdp|nominal gdp|GDP per capita"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Economic growth", "Assess GDP as a welfare measure and compare the costs and benefits of growth.", "economic welfare|limitations of gdp|costs of economic growth"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Economic growth", "Model growth with the production possibilities frontier and aggregate production function.", "aggregate production function|production possibilit"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Economic growth", "Explain drivers of growth and interpret recent Australian growth trends.", "economic growth determinants|australian economic growth"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Inflation", "Calculate inflation with CPI and distinguish headline and underlying inflation.", "consumer price index|headline inflation|underlying inflation"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Inflation", "Explain demand-pull and cost-push inflation and assess their effects and recent Australian trends.", "demand.pull|cost.push|inflation trends"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Unemployment", "Calculate unemployment and participation rates and explain full employment and the NAIRU.", "participation rate|unemployment rate|NAIRU"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Unemployment", "Distinguish cyclical, structural and frictional unemployment and explain the GDP gap.", "cyclical unemployment|structural unemployment|frictional unemployment|GDP gap"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Unemployment", "Use the Phillips curve to analyse inflation and unemployment and interpret recent Australian labour-market trends.", "phillips curve|unemployment trends"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Business cycle", "Identify business-cycle phases and use economic indicators to interpret recent Australian conditions.", "business cycle|economic indicators"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Income distribution", "Distinguish income from wealth and interpret the Lorenz curve and Gini coefficient.", "lorenz curve|gini coefficient|income distribution"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Government in the macroeconomy", "Describe Commonwealth revenue and spending, and distinguish major tax types and structures.", "commonwealth budget|progressive tax|regressive tax|indirect taxation"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Government in the macroeconomy", "Calculate average and marginal tax rates and explain Australian macroeconomic objectives.", "marginal tax rate|average tax rate|macroeconomic objectives"],
  ["Economics", "ATAR", 2, "Macroeconomics", "Economic skills", "Use models and Australian data to assess economic trends, justify conclusions and recommend policy responses.", "macroeconomic data|demand management|economic data analysis"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "International trade", "Explain the scale, composition and direction of Australian trade and connections through tourism, investment and migration.", "australian trade|trade intensity|trade composition"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "International trade", "Describe Australia’s trade policy and distinguish bilateral and regional agreements.", "free trade agreements?|trade policy"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Free trade and protection", "Calculate opportunity-cost ratios, distinguish absolute and comparative advantage, and model gains from specialisation.", "absolute advantage|comparative advantage|opportunity.cost ratio"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Free trade and protection", "Compare arguments for protection and liberalisation and analyse tariffs, subsidies and quotas.", "trade protection|tariffs?|trade quotas?|trade liberali[sz]ation"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Balance of payments", "Record transactions using double entry and distinguish Australia’s balance-of-payments accounts.", "balance of payments|double.entry.{0,30}payments"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Balance of payments", "Calculate balances and relate the current account to trade, income flows and the saving–investment gap.", "current account|income balance|sav.{0,15}investment gap"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Balance of payments", "Interpret recent trends in Australia’s current and financial accounts.", "financial account|current account trends"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Terms of trade", "Calculate the terms-of-trade index and explain how commodity prices influence it.", "terms.of.trade|commodity prices"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Terms of trade", "Use Australian data to explain trends and effects of terms-of-trade changes.", "terms.of.trade trends|terms.of.trade effects"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Exchange rates", "Interpret the Australian dollar exchange rate and trade-weighted index.", "exchange rate calculations?|trade.weighted index"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Exchange rates", "Use currency demand and supply to explain exchange-rate movements and links with external accounts.", "foreign exchange market|currency demand|currency appreciation|currency depreciation"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Exchange rates", "Evaluate effects and recent trends in Australia’s exchange rate.", "exchange rate effects|exchange rate trends"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Foreign investment", "Distinguish direct and portfolio investment and relate capital flows to the current account.", "foreign direct investment|portfolio investment"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Foreign investment", "Evaluate foreign investment benefits, costs and trends and interpret the international investment position.", "international investment position|foreign assets|foreign liabilities"],
  ["Economics", "ATAR", 3, "Australia and the global economy", "Economic skills", "Use trade models, data and diagrams to predict outcomes and justify external economic policies.", "trade data|trade modelling|international trade policy"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Business cycle", "Explain business-cycle turning points and use indicators to interpret Australian economic performance.", "business cycle|economic indicators"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Aggregate expenditure", "Explain components of aggregate expenditure and relate spending and saving to the consumption function.", "aggregate expenditure|consumption function|marginal propensity"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Aggregate expenditure", "Determine equilibrium using the aggregate expenditure model and explain inventory changes.", "aggregate expenditure model|unplanned inventories|income equilibrium"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Aggregate expenditure", "Calculate the multiplier and analyse the effect of spending changes on equilibrium output.", "expenditure multiplier|multiplier effect"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Aggregate demand and supply", "Distinguish movements and shifts in aggregate demand, short-run supply and long-run supply.", "aggregate demand|aggregate supply|SRAS|LRAS"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Aggregate demand and supply", "Use AD–AS equilibrium to analyse changes in prices and output and explain the business cycle.", "AD.AS|macroeconomic equilibrium|aggregate supply shocks?"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Fiscal policy", "Distinguish budget outcomes and explain differences between planned and actual outcomes, deficit financing and debt.", "budget deficit|budget surplus|government debt"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Fiscal policy", "Compare automatic stabilisers and discretionary policy and model expansionary or contractionary fiscal effects.", "automatic stabili[sz]ers|discretionary fiscal|expansionary fiscal"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Fiscal policy", "Evaluate fiscal policy strengths, limitations and recent Australian policy stances.", "fiscal policy|fiscal stance"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Monetary policy", "Explain RBA objectives, cash-rate decisions and conventional and unconventional monetary tools.", "RBA objectives|cash rate|quantitative easing"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Monetary policy", "Explain the transmission mechanism and use models to evaluate different monetary policy stances.", "monetary transmission|expansionary monetary|contractionary monetary"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Monetary policy", "Assess monetary policy strengths, limitations and recent Australian decisions.", "monetary policy|RBA decisions?"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Labour productivity", "Measure labour productivity and explain how human capital, physical capital and other factors affect it.", "labour productivity|human capital|capital deepening"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Labour productivity", "Assess productivity policies and model their impact on long-run growth using AD–AS and the aggregate production function.", "productivity policy|potential output|aggregate production function"],
  ["Economics", "ATAR", 4, "Macroeconomic theory and economic policy", "Economic skills", "Apply quantitative techniques and interpret models and indicators to recommend policies for Australian economic objectives.", "economic policy analysis|macroeconomic modelling|economic indicators"],
  ["Geography", "ATAR", 1, "Natural and ecological hazards", "Hazard processes", "Explain physical or ecological processes and the spatial distribution of selected hazards.", "natural hazards?|ecological hazards?|hazard distribution|drought and bushfires"],
  ["Geography", "ATAR", 1, "Natural and ecological hazards", "Impacts and management", "Compare vulnerability, impacts and responses using hazard case studies.", "hazard management|disaster risk|vulnerability"],
  ["Geography", "ATAR", 2, "Global networks and interconnections", "Networks and flows", "Analyse global networks and flows connecting places, people and businesses.", "global networks?|global interconnections?|global flows|regional and global links|global tourism|global wine industry"],
  ["Geography", "ATAR", 2, "Global networks and interconnections", "Impacts", "Evaluate how global interconnections affect places and how stakeholders respond.", "globalisation impacts?|globalization impacts?|supply chains?"],
  ["Geography", "ATAR", 3, "Global environmental change", "Changing land cover", "Analyse causes and spatial patterns of land cover change.", "land cover change|deforestation|land use change"],
  ["Geography", "ATAR", 3, "Global environmental change", "Impacts and responses", "Evaluate environmental and social consequences of land cover change and responses to it.", "land cover management|environmental change|land degradation"],
  ["Geography", "ATAR", 4, "Planning sustainable places", "Urban challenges", "Investigate the distribution and causes of challenges facing urban settlements.", "urban challenges|urban growth|urban sprawl|urbani[sz]ation"],
  ["Geography", "ATAR", 4, "Planning sustainable places", "Planning responses", "Evaluate planning strategies that improve the sustainability of selected places.", "sustainable cities|urban planning|sustainable places"],
  ["Geography", "General", 1, "Geography of environments at risk", "Environments at risk", "Explain how physical and human processes affect selected environments at risk.", "environments at risk|environmental degradation|desertification|deforestation|soils and salinity"],
  ["Geography", "General", 1, "Geography of environments at risk", "Management", "Investigate strategies for protecting or managing threatened environments.", "environmental management|ecosystem management"],
  ["Geography", "General", 2, "Geography of people and places", "Population and settlement", "Investigate how people are distributed and how settlements develop and change.", "population distribution|settlement patterns?|demographic characteristics|population change"],
  ["Geography", "General", 2, "Geography of people and places", "Connections to place", "Investigate how human and environmental factors influence places and people’s choices.", "people and places|liveability|sense of place"],
  ["Geography", "General", 3, "Natural and ecological hazards", "Hazard processes", "Describe the distribution, causes and development of selected hazards.", "natural hazards?|ecological hazards?|drought and bushfires"],
  ["Geography", "General", 3, "Natural and ecological hazards", "Hazard impacts and responses", "Investigate hazard effects and compare responses that reduce risk.", "hazard impacts?|disaster management|hazard mitigation"],
  ["Geography", "General", 4, "Global networks and interconnections", "Networks and flows", "Investigate how flows of goods, information or people connect places.", "global networks?|global interconnections?|global flows|regional and global links|global tourism|global wine industry"],
  ["Geography", "General", 4, "Global networks and interconnections", "Impacts on places", "Investigate the effects of global connections on communities and environments.", "globalisation|globalization|global supply chains?"],
  ["Modern History", "ATAR", 1, "Understanding the modern world", "Historical context", "Explain the conditions, people and developments that drove change in the historical study selected for this unit.", "modern world|industrialisation|capitalism|revolution"],
  ["Modern History", "ATAR", 1, "Understanding the modern world", "Evidence and interpretations", "Use evidence to evaluate historical causes, consequences, continuity and change.", "historical evidence|historical interpretations?|continuity and change"],
  ["Modern History", "ATAR", 2, "Movements for change in the 20th century", "Origins and aims", "Explain why a selected twentieth-century movement emerged and what its participants sought to change.", "movements for change|civil rights movement|women.s movement"],
  ["Modern History", "ATAR", 2, "Movements for change in the 20th century", "Methods and outcomes", "Analyse a movement’s strategies, opposition and effects using historical sources.", "protest movements?|social movements?|historical sources?"],
  ["Modern History", "ATAR", 3, "Modern nations in the 20th century", "Nation and society", "Analyse developments, turning points and social change in the selected twentieth-century nation.", "modern nations|twentieth.century nation|political change"],
  ["Modern History", "ATAR", 3, "Modern nations in the 20th century", "Power and interpretations", "Evaluate the role of leaders, groups and ideas using competing interpretations and evidence.", "historical interpretations?|modern history|primary sources?"],
  ["Modern History", "ATAR", 4, "The modern world since 1945", "International developments", "Explain significant postwar developments and relationships in the selected historical study.", "postwar|cold war|decolonisation|decolonization"],
  ["Modern History", "ATAR", 4, "The modern world since 1945", "Continuity and change", "Evaluate causes, consequences and interpretations of changes since 1945 using evidence.", "since 1945|postwar change|historical interpretations?"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Democratic principles", "Distinguish separation and division of powers, parliamentary sovereignty, constitutionalism and judicial independence.", "separation of powers|division of powers|parliamentary sovereignty|constitutionalism|judicial independence"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Democratic principles", "Explain representative and responsible government, federalism and Westminster conventions.", "responsible government|representative government|westminster|federalism"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Democratic principles", "Explain how political equality, majority rule, participation and freedom operate in a liberal democracy.", "liberal democracy|majority rule|political freedoms?"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Australian institutions", "Describe Australia’s constitutional monarchy and common law system and distinguish legislative, executive and judicial functions.", "constitutional monarchy|branches of government|common law"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Australian institutions", "Trace Westminster, English common law, American and Canadian federalism and Swiss referendums as influences on Australia.", "westminster|swiss referendum|canadian federalism|american federalism"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Comparative systems", "Compare democratic and non-democratic systems using the principles of liberal democracy.", "non.democratic systems?|comparative government|authoritarianism"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Law-making", "Distinguish statute law, common law and delegated legislation, and explain how a bill becomes law.", "statute law|common law|delegated legislation|passing a bill"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Courts and trials", "Explain court hierarchy, precedent and approaches to statutory interpretation.", "court hierarchy|precedent|statutory interpretation"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Courts and trials", "Trace pre-trial, trial and post-trial processes for civil and criminal cases in WA.", "western australia.{0,20}trials?|civil procedure|criminal procedure"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Courts and trials", "Compare key procedures of an inquisitorial system with Australian trial processes.", "inquisitorial|adversarial"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Case studies", "Investigate contemporary issues involving Australian legislative and judicial processes.", "legislative process|judicial process|legal case stud"],
  ["Politics and Law", "ATAR", 1, "Democracy and the rule of law", "Political and legal inquiry", "Analyse legal sources, compare explanations, propose solutions and communicate a referenced argument.", "legal source analysis|political inquiry|legal research"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Representation", "Explain the principles of fair elections and how individuals, parties and pressure groups participate.", "fair elections|political participation|pressure groups?"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Electoral systems", "Distinguish compulsory voting, franchise, preferential voting and proportional voting in WA and Commonwealth elections.", "compulsory voting|franchise|preferential voting|proportional voting"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Electoral systems", "Evaluate advantages and disadvantages of Australian electoral systems and investigate a recent reform.", "electoral reform|electoral systems?"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Electoral systems", "Compare Australian electoral processes with those of another country.", "comparative elections?|electoral systems?"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Justice", "Explain natural justice and evaluate WA’s adversarial civil and criminal processes.", "natural justice|adversarial|wa.{0,14}civil law"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Justice", "Evaluate a recent proposed or implemented reform to WA civil or criminal procedure.", "criminal justice reform|civil procedure reform|legal reform"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Justice", "Evaluate strengths and weaknesses of a non-common-law system’s procedures.", "inquisitorial|comparative law"],
  ["Politics and Law", "ATAR", 2, "Representation and justice", "Case studies", "Analyse contemporary issues involving representation and justice, using sources and a reasoned argument.", "representation case stud|justice case stud|legal inquiry"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Constitutional powers", "Apply the principles of responsible and representative government, separation and division of powers and Westminster conventions.", "responsible government|division of powers|westminster"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Commonwealth Parliament", "Analyse the constitutional powers and practical functions of Parliament, including House and Senate composition and law-making powers.", "commonwealth parliament|section (7|24|51)\\b|parliamentary powers"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Executive", "Analyse constitutional and reserve powers of the Governor-General and the effect of conventions.", "governor.general|reserve powers"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Executive", "Distinguish the powers of the Prime Minister, Cabinet, Ministry, Opposition and shadow ministry.", "prime minister|shadow ministry|cabinet powers"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Political mandates", "Evaluate political mandates and competing claims to a mandate.", "political mandates?|competing mandates"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Law-making", "Assess how individuals, parties and pressure groups influence law-making in Parliament and courts.", "pressure groups?|lawmaking|legislative influence"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "High Court", "Analyse the High Court’s constitutional role, composition and original and appellate jurisdiction.", "high court|original jurisdiction|appellate jurisdiction"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Federalism", "Distinguish exclusive, concurrent and residual powers and evaluate Commonwealth financial influence, including tied grants.", "exclusive powers|concurrent powers|residual powers|tied grants"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Federalism", "Evaluate how funding arrangements, Court decisions and political developments shifted the federal balance.", "grants commission|federal balance|vertical fiscal imbalance"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Constitutional change", "Compare section 128 referendums, court interpretation, referrals of power and unchallenged legislation.", "section 128|constitutional change|referral of powers"],
  ["Politics and Law", "ATAR", 3, "Political and legal power", "Case studies", "Evaluate a constitutional reform proposal and contemporary examples of political and legal power.", "constitutional reform|republic referendum|section 44"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Good governance", "Explain how participation, the rule of law, human rights, open government and natural justice underpin accountability.", "good governance|open government|natural justice"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Parliamentary accountability", "Evaluate elections, privileges committees, parliamentary procedure and judicial review as checks on Parliament.", "privileges committees?|parliamentary accountability|judicial review"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Executive accountability", "Distinguish individual and collective ministerial responsibility and evaluate Senate Estimates and other committees.", "ministerial responsibility|senate estimates|parliamentary committees?"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Executive accountability", "Evaluate oversight by the Auditor-General, Administrative Review Tribunal and courts.", "auditor.general|administrative review tribunal|judicial review"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Governor-General accountability", "Evaluate appointment and removal as checks, using the 1975 crisis and Hollingworth affair.", "1975 crisis|hollingworth|governor.general"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Court accountability", "Assess appeals, transparency, parliamentary scrutiny and judicial censure or removal, including section 72.", "judicial accountability|judicial removal|section 72|appeals process"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Protection of rights", "Compare constitutional, common-law and statutory rights protections in Australia with those in another country.", "human rights protections?|charter of rights|bill of rights"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Protection of rights", "Explain how ratified treaties and international covenants affect rights protections in Australia.", "international covenants?|human rights treaties|treaty obligations"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Protection of rights", "Compare how Australia and another country uphold or undermine judicial independence, participation and natural justice.", "judicial independence|human rights comparison|natural justice"],
  ["Politics and Law", "ATAR", 4, "Accountability and rights", "Case studies", "Use evidence to evaluate the changing political and legal rights of a selected group.", "rights case stud|political rights|rights movements?"],
  ["Aboriginal and Intercultural Studies", "ATAR", 1, "First Nations identities", "Syllabus overview", "Investigate the diversity and continuity of First Nations cultures and responses to colonisation.", "first nations identity|cultural continuity|colonisation"],
  ["Aboriginal and Intercultural Studies", "ATAR", 2, "Cultural expression", "Syllabus overview", "Analyse how cultural expressions sustain and revitalise knowledge, and apply cultural and intellectual property protocols.", "cultural expression|cultural protocols|indigenous intellectual property"],
  ["Aboriginal and Intercultural Studies", "ATAR", 3, "Country and heritage", "Syllabus overview", "Evaluate the effects of policy on access to Country and the role of heritage repatriation in reconciliation.", "connection to country|repatriation|land rights"],
  ["Aboriginal and Intercultural Studies", "ATAR", 4, "Truth-telling and reconciliation", "Syllabus overview", "Analyse the Stolen Generations, the Aborigines Act 1905 (WA), and perspectives on reconciliation.", "stolen generations|aborigines act|truth.telling|reconciliation"],
  ["Aboriginal and Intercultural Studies", "General", 1, "First Nations identities", "Syllabus overview", "Explore diverse First Nations identities, perspectives and ways of knowing across communities.", "first nations identity|ways of knowing|cultural diversity"],
  ["Aboriginal and Intercultural Studies", "General", 2, "Cultural expression", "Syllabus overview", "Examine the materials and technologies used in cultural expressions and how cultural protocols protect knowledge.", "cultural expression|cultural protocols|traditional technologies"],
  ["Aboriginal and Intercultural Studies", "General", 3, "Country and environment", "Syllabus overview", "Investigate relationships among Country, environmental knowledge, cultural practices and wellbeing.", "connection to country|traditional ecological knowledge|caring for country"],
  ["Aboriginal and Intercultural Studies", "General", 4, "Self-determination and reconciliation", "Syllabus overview", "Explore activism, resilience and ways communities contribute to self-determination and reconciliation.", "self.determination|indigenous activism|reconciliation"],
  ["Accounting and Finance", "ATAR", 1, "Double-entry accounting", "Finance and ownership", "Compare non-equity finance, lending criteria and the characteristics of sole traders, partnerships and small companies.", "sources of finance|lending criteria|business ownership"],
  ["Accounting and Finance", "ATAR", 1, "Double-entry accounting", "Accounting principles", "Apply fundamental accounting concepts and explain the elements and purpose of financial statements.", "accounting concepts|financial statement elements|accounting principles"],
  ["Accounting and Finance", "ATAR", 1, "Double-entry accounting", "GST", "Calculate GST receivable or payable and record GST in transactions.", "GST|goods and services tax"],
  ["Accounting and Finance", "ATAR", 1, "Double-entry accounting", "Inventory", "Compare periodic and perpetual inventory records.", "perpetual inventory|periodic inventory"],
  ["Accounting and Finance", "ATAR", 1, "Double-entry accounting", "Double entry", "Record transactions in the general journal and ledger and prepare a trial balance.", "double.entry|general journal|general ledger|trial balance"],
  ["Accounting and Finance", "ATAR", 2, "Accrual accounting", "Cash and accrual accounting", "Compare cash and accrual accounting and apply recognition and classification rules.", "cash and accrual|recognition criteria|classified accounts"],
  ["Accounting and Finance", "ATAR", 2, "Accrual accounting", "Balance-day adjustments", "Record accruals, prepayments, depreciation and other relevant balance-day adjustments.", "balance.day adjustments?|accrued expenses|prepayments?|depreciation"],
  ["Accounting and Finance", "ATAR", 2, "Accrual accounting", "Depreciation and disposals", "Calculate depreciation and account for the sale of a non-current asset.", "asset disposal|depreciation methods?|non.current assets?"],
  ["Accounting and Finance", "ATAR", 2, "Accrual accounting", "Financial statements", "Prepare closing entries, a trial balance and classified financial statements for a sole trader.", "closing entries|classified statements?|trial balance"],
  ["Accounting and Finance", "ATAR", 2, "Accrual accounting", "Financial analysis", "Interpret profitability and stability ratios from business reports.", "profitability ratios?|stability ratios?|financial ratios?"],
  ["Accounting and Finance", "ATAR", 2, "Accrual accounting", "Digital accounting", "Evaluate electronic processing and use a chart of accounts to maintain double-entry records.", "electronic accounting|accounting software|chart of accounts"],
  ["Accounting and Finance", "ATAR", 3, "Internal management", "Management accounting", "Distinguish internal management accounting and external reporting requirements.", "management accounting|financial accounting"],
  ["Accounting and Finance", "ATAR", 3, "Internal management", "Cost classification", "Classify materials, labour and overheads and distinguish cost behaviours.", "direct materials|factory overheads?|variable costs?|fixed costs?"],
  ["Accounting and Finance", "ATAR", 3, "Internal management", "Job costing", "Calculate the cost, markup and selling price of a job.", "job order costing|mark.?up|unit price"],
  ["Accounting and Finance", "ATAR", 3, "Internal management", "Cost-volume-profit", "Use cost-volume-profit analysis for single- and multiple-product decisions.", "break.even|cost.volume.profit|contribution margin"],
  ["Accounting and Finance", "ATAR", 3, "Internal management", "Master budget", "Prepare a cash budget with schedules for debtors and creditors and interpret performance against budget.", "master budget|cash budget|debtors? schedule|creditors? schedule"],
  ["Accounting and Finance", "ATAR", 3, "Internal management", "Capital investment", "Apply the time value of money and evaluate investment options in managing assets.", "time value of money|capital investment|asset management"],
  ["Accounting and Finance", "ATAR", 4, "Reporting entities", "Corporate reporting", "Explain the characteristics and regulation of reporting entities and apply accounting standards and the Conceptual Framework.", "reporting entities|AASB|conceptual framework|corporations act"],
  ["Accounting and Finance", "ATAR", 4, "Reporting entities", "Equity transactions", "Record share issues, dividends, reserve transfers and changes in retained earnings.", "share issues?|cash dividends?|retained earnings|general reserve"],
  ["Accounting and Finance", "ATAR", 4, "Reporting entities", "Financial statements", "Prepare company financial statements, relevant notes and adjustments such as non-depreciable asset revaluations.", "company financial statements|asset revaluation|notes to accounts"],
  ["Accounting and Finance", "ATAR", 4, "Reporting entities", "Cash flows", "Prepare and interpret a statement of cash flows and classify operating, investing and financing activities.", "statement of cash flows|AASB 107"],
  ["Accounting and Finance", "ATAR", 4, "Reporting entities", "Corporate finance and ethics", "Evaluate sources of corporate finance, profitability, stability and social disclosure.", "corporate finance|financial stability|corporate social disclosure"],
  ["Accounting and Finance", "General", 1, "Personal finance", "Banking and debt", "Compare financial institutions, personal bank accounts, borrowing options, youth debt and credit ratings.", "bank accounts?|credit ratings?|personal borrowing|youth debt"],
  ["Accounting and Finance", "General", 1, "Personal finance", "Personal transactions", "Interpret personal finance documents, maintain records and prepare bank reconciliations.", "personal financial documents|personal bank reconciliation|financial records"],
  ["Accounting and Finance", "General", 1, "Personal finance", "Planning and tax", "Prepare a personal budget, set short- and long-term goals and calculate personal tax payable as specified.", "personal budgets?|financial goals|personal income tax"],
  ["Accounting and Finance", "General", 1, "Personal finance", "Investment and insurance", "Compare investments, risk, return, compounding, insurance and ways to recognise scams or misleading contract terms.", "compound interest|risk and return|insurance|financial scams?"],
  ["Accounting and Finance", "General", 2, "Small cash entities", "Cash entities", "Explain the financial needs and records of small cash entities and incorporated not-for-profits.", "cash entities|incorporated associations?|not.for.profit accounting"],
  ["Accounting and Finance", "General", 2, "Small cash entities", "Source documents and recording", "Use business documents and single-entry cash books to record transactions and apply the accounting equation.", "cash book|source documents?|single.entry|accounting equation"],
  ["Accounting and Finance", "General", 2, "Small cash entities", "Payroll and petty cash", "Prepare payroll and petty cash records.", "payroll records?|petty cash"],
  ["Accounting and Finance", "General", 2, "Small cash entities", "Cash planning and reporting", "Prepare and interpret cash budgets, simple reports and bank reconciliation statements.", "cash budgets?|bank reconciliation|unclassified reports?"],
  ["Accounting and Finance", "General", 3, "Double-entry accounting", "Finance and ownership", "Compare non-equity finance, lending criteria and the characteristics of sole traders, partnerships and small companies.", "sources of finance|lending criteria|business ownership"],
  ["Accounting and Finance", "General", 3, "Double-entry accounting", "Accounting principles", "Apply fundamental accounting concepts and explain the elements and purpose of financial statements.", "accounting concepts|financial statement elements|accounting principles"],
  ["Accounting and Finance", "General", 3, "Double-entry accounting", "GST", "Calculate GST receivable or payable and record GST in transactions.", "GST|goods and services tax"],
  ["Accounting and Finance", "General", 3, "Double-entry accounting", "Inventory", "Compare periodic and perpetual inventory records.", "perpetual inventory|periodic inventory"],
  ["Accounting and Finance", "General", 3, "Double-entry accounting", "Double entry", "Record transactions in the general journal and ledger and prepare a trial balance.", "double.entry|general journal|general ledger|trial balance"],
  ["Accounting and Finance", "General", 4, "Accrual accounting", "Cash and accrual accounting", "Compare cash and accrual accounting and apply recognition and classification rules.", "cash and accrual|recognition criteria|classified accounts"],
  ["Accounting and Finance", "General", 4, "Accrual accounting", "Balance-day adjustments", "Record accruals, prepayments, depreciation and other relevant balance-day adjustments.", "balance.day adjustments?|accrued expenses|prepayments?|depreciation"],
  ["Accounting and Finance", "General", 4, "Accrual accounting", "Depreciation and disposals", "Calculate depreciation and account for the sale of a non-current asset.", "asset disposal|depreciation methods?|non.current assets?"],
  ["Accounting and Finance", "General", 4, "Accrual accounting", "Financial statements", "Prepare closing entries, a trial balance and classified financial statements for a sole trader.", "closing entries|classified statements?|trial balance"],
  ["Accounting and Finance", "General", 4, "Accrual accounting", "Financial analysis", "Interpret profitability and stability ratios from business reports.", "profitability ratios?|stability ratios?|financial ratios?"],
  ["Accounting and Finance", "General", 4, "Accrual accounting", "Digital accounting", "Evaluate electronic processing and use a chart of accounts to maintain double-entry records.", "electronic accounting|accounting software|chart of accounts"],
  ["Agribusiness", "ATAR", 1, "Agribusiness and value chains", "Syllabus overview", "Explain the role of agribusiness in Australia, tracing food and fibre value chains and internal business decisions.", "agribusiness|value chains?|food and fibre"],
  ["Agribusiness", "ATAR", 2, "Markets and innovation", "Syllabus overview", "Apply scarcity, supply and demand, and investigate risks and innovation in agricultural markets.", "supply and demand|agribusiness innovation|agricultural markets?"],
  ["Agribusiness", "ATAR", 3, "Management and planning", "Syllabus overview", "Evaluate management, stakeholder engagement, marketing and business planning using PESTEL.", "PESTEL|agribusiness management|agricultural marketing"],
  ["Agribusiness", "ATAR", 4, "Trade, finance and sustainability", "Syllabus overview", "Use comparative advantage, financial statements and risk analysis to evaluate sustainable business decisions.", "comparative advantage|farm finance|agribusiness risk|sustainable agriculture"],
  ["Ancient History", "ATAR", 1, "Ancient societies", "Syllabus overview", "Investigate institutions, social structures, significant events and individuals in a selected ancient society.", "ancient society|ancient institutions|ancient social structure"],
  ["Ancient History", "ATAR", 2, "Investigating the Ancient World", "Syllabus overview", "Evaluate how artefacts, authentication, conservation and source interpretation shape representations of the ancient world.", "archaeolog|artefacts?|source authentication|ancient evidence"],
  ["Ancient History", "ATAR", 3, "Power and authority", "Syllabus overview", "Analyse structures and individuals through which power was exercised in a selected ancient society.", "ancient authority|ancient power|ancient leadership"],
  ["Ancient History", "ATAR", 4, "Reconstructing the Ancient World", "Syllabus overview", "Use written and archaeological sources to evaluate historical reconstructions and interpretations.", "historiography|archaeological sources?|historical reconstruction"],
  ["Ancient History", "General", 1, "Ancient civilisations and cultures", "Syllabus overview", "Investigate institutions, beliefs and legacies of an early civilisation.", "ancient civilisations?|ancient beliefs|ancient legacies"],
  ["Ancient History", "General", 2, "Power in the ancient world", "Syllabus overview", "Investigate how significant individuals acquired and used power and how their societies responded.", "ancient rulers?|ancient power|ancient leadership"],
  ["Ancient History", "General", 3, "Societies and change", "Syllabus overview", "Compare forces for continuity and change and evaluate how groups responded in a selected society.", "continuity and change|ancient society"],
  ["Ancient History", "General", 4, "Confrontation and resolution", "Syllabus overview", "Examine causes and consequences of confrontation and how ancient groups resolved or extended conflict.", "ancient conflict|ancient warfare|confrontation and resolution"],
  ["Business Management and Enterprise", "ATAR", 1, "National business success", "Syllabus overview", "Analyse marketing campaigns, diversification and business planning for national success.", "marketing campaign|diversification|marketing plan"],
  ["Business Management and Enterprise", "ATAR", 2, "National business growth", "Syllabus overview", "Examine national expansion, intellectual property, staff motivation and business planning.", "intellectual property|employee motivation|business expansion"],
  ["Business Management and Enterprise", "ATAR", 3, "Strategic international growth", "Syllabus overview", "Evaluate drivers and opportunities for global expansion and the role of change management.", "international expansion|change management|global markets?"],
  ["Business Management and Enterprise", "ATAR", 4, "Global business operations", "Syllabus overview", "Analyse strategic planning, management and competitive advantage in global business.", "competitive advantage|global operations|strategic planning"],
  ["Business Management and Enterprise", "General", 1, "Establishing a small business", "Syllabus overview", "Develop an entrepreneurial idea and evaluate its feasibility in a business plan.", "small business start.up|business plan|entrepreneurship"],
  ["Business Management and Enterprise", "General", 2, "Operating a small business", "Syllabus overview", "Investigate marketing, consumer decisions, competitive advantage and employer and employee obligations.", "consumer decisions|small business marketing|employer responsibilities"],
  ["Business Management and Enterprise", "General", 3, "National business success", "Syllabus overview", "Investigate marketing campaigns, product expansion, market share and diversification.", "market share|marketing plan|diversification"],
  ["Business Management and Enterprise", "General", 4, "National business growth", "Syllabus overview", "Examine intellectual property, staff motivation and planning for business expansion.", "intellectual property|employee motivation|business expansion"],
  ["Business Management and Enterprise", "Preliminary", 1, "Exploring a product or service", "Syllabus overview", "Identify customers and design a product or service for a suitable market.", "customer needs|product ideas?|target market"],
  ["Business Management and Enterprise", "Preliminary", 2, "Creating or trialling a product or service", "Syllabus overview", "Trial production or service delivery and use basic purchasing and ordering records.", "purchase orders?|product trial|production costs?"],
  ["Business Management and Enterprise", "Preliminary", 3, "Preparing to sell", "Syllabus overview", "Promote a product or service and set a selling price that allows for a profit.", "selling price|product promotion|profit"],
  ["Business Management and Enterprise", "Preliminary", 4, "Selling and providing a service", "Syllabus overview", "Practise sales and cash handling and compare money spent with money received.", "cash handling|sales records?|cash reconciliation"],
  ["Careers and Employability", "General", 1, "Exploring careers", "Syllabus overview", "Use reliable career information and personal interests, values and skills to plan learning and work pathways.", "career pathways?|career information|career planning"],
  ["Careers and Employability", "General", 2, "Work readiness", "Syllabus overview", "Set achievable goals, audit employability skills and assemble a career portfolio.", "career portfolio|employability skills|goal setting"],
  ["Careers and Employability", "General", 3, "Securing and maintaining work", "Syllabus overview", "Interpret labour market information and use job-search tools to find suitable opportunities.", "labour market|job search|job applications?"],
  ["Careers and Employability", "General", 4, "Workplace participation", "Syllabus overview", "Apply collaboration, problem-solving and lifelong learning to workplace decisions and career development.", "workplace collaboration|workplace problem.solving|lifelong learning"],
  ["Humanities and Social Sciences in Action", "General", 1, "All humans have rights", "Syllabus overview", "Trace the development of human rights and propose ways to improve access for marginalised groups.", "human rights|civil rights movements?|UDHR"],
  ["Humanities and Social Sciences in Action", "General", 2, "A sense of community", "Syllabus overview", "Investigate a community issue and develop an evidence-based proposal to raise awareness or improve local outcomes.", "community issue|community action|local advocacy"],
  ["Humanities and Social Sciences in Action", "General", 3, "People, planet, prosperity", "Syllabus overview", "Evaluate resource use, stakeholder decisions and actions that improve sustainability.", "resource allocation|sustainable consumption|sustainability"],
  ["Humanities and Social Sciences in Action", "General", 4, "Disruptions", "Syllabus overview", "Investigate how disruption and innovation can change society and propose a response that benefits a community.", "disruptive innovation|social change|community innovation"],
  ["Philosophy and Ethics", "ATAR", 1, "Reason and persons", "How do we know?", "Identify premises and conclusions, evaluate arguments and apply modus ponens and modus tollens.", "modus ponens|modus tollens|premises and conclusions"],
  ["Philosophy and Ethics", "ATAR", 1, "Reason and persons", "How do we know?", "Distinguish empirical evidence, rational proof, deductive and inductive reasoning, and use dialectic and thought experiments.", "deductive|inductive|thought experiments?|dialectic"],
  ["Philosophy and Ethics", "ATAR", 1, "Reason and persons", "How do we know?", "Explain how reason, perception, reflection and imagination contribute to interpretations.", "reason and imagination|perception|rational reflection"],
  ["Philosophy and Ethics", "ATAR", 1, "Reason and persons", "What is real?", "Compare ideas about mind, body, personhood and human nature.", "mind.body|personhood|human nature"],
  ["Philosophy and Ethics", "ATAR", 1, "Reason and persons", "What is real?", "Examine agency, causation, intentions, motives, free will and determinism.", "free will|determinism|agency|causation"],
  ["Philosophy and Ethics", "ATAR", 1, "Reason and persons", "How should we live?", "Examine personal ethics and choices in light of accounts of agency and responsibility.", "personal ethics|moral responsibility"],
  ["Philosophy and Ethics", "ATAR", 2, "Reason and culture", "How do we know?", "Evaluate arguments and identify informal fallacies and the formal errors of affirming the consequent and denying the antecedent.", "informal fallac|affirming the consequent|denying the antecedent"],
  ["Philosophy and Ethics", "ATAR", 2, "Reason and culture", "How do we know?", "Explain the roles of observation, hypotheses, metaphor, analogy and hermeneutics in inquiry.", "hermeneutics|analogy|hypotheses"],
  ["Philosophy and Ethics", "ATAR", 2, "Reason and culture", "How do we know?", "Evaluate interpretations of art and literature for coherence, consistency and scope.", "interpretation of art|aesthetic interpretation|literary interpretation"],
  ["Philosophy and Ethics", "ATAR", 2, "Reason and culture", "What is real?", "Analyse beauty, taste, symbols and representation, including disputes about realism and subjectivity.", "aesthetics|semiosis|realism|subjectivity"],
  ["Philosophy and Ethics", "ATAR", 2, "Reason and culture", "How should we live?", "Explore relationships between culture, emotion, intuition and friendship.", "friendship|intuition|ethics of relationships"],
  ["Philosophy and Ethics", "ATAR", 3, "Reason and society", "How do we know?", "Map serial and linked arguments, evaluate premises and inferences, and identify fallacies and ambiguous wording.", "argument maps?|serial arguments?|weasel words|false dichotomy"],
  ["Philosophy and Ethics", "ATAR", 3, "Reason and society", "How do we know?", "Compare falsification, sceptical doubt, phenomenology and other methods used in inquiry.", "falsification|sceptical doubt|phenomenology"],
  ["Philosophy and Ethics", "ATAR", 3, "Reason and society", "What is real?", "Analyse the relationship between science and society and compare humanism, secular society and religion.", "science and society|humanism|secular society"],
  ["Philosophy and Ethics", "ATAR", 3, "Reason and society", "How should we live?", "Evaluate accounts of justice, liberty, rights, equality, tolerance and the common good.", "common good|political philosophy|justice and fairness"],
  ["Philosophy and Ethics", "ATAR", 3, "Reason and society", "How should we live?", "Compare ideals for good societies and governments, using utopian and dystopian thought as examples.", "utopia|dystopia|good society"],
  ["Philosophy and Ethics", "ATAR", 4, "Reason and meaning", "How do we know?", "Map and evaluate complex arguments, including conditionals, connectives and difficult propositions.", "complex arguments?|argument mapping|conditionals?"],
  ["Philosophy and Ethics", "ATAR", 4, "Reason and meaning", "How do we know?", "Identify fallacies and distinguish analytic and synthetic statements.", "non sequitur|post hoc|analytic and synthetic"],
  ["Philosophy and Ethics", "ATAR", 4, "Reason and meaning", "How do we know?", "Compare empiricism, rationalism, intuitionism and existential inquiry.", "empiricism|rationalism|intuitionism|existentialism"],
  ["Philosophy and Ethics", "ATAR", 4, "Reason and meaning", "What is real?", "Evaluate interpretations of religious and scientific experience and compare theism, naturalism, materialism, atheism and agnosticism.", "religious experience|theism|naturalism|materialism|agnosticism"],
  ["Philosophy and Ethics", "ATAR", 4, "Reason and meaning", "What is real?", "Examine evolution as scientific theorising and compare religious and non-religious accounts of meaning.", "darwin|evolution and religion|meaning of life"],
  ["Philosophy and Ethics", "ATAR", 4, "Reason and meaning", "How should we live?", "Evaluate reasoned positions on ethical questions involving life and death.", "bioethics|life and death|applied ethics"],
  ["Religion and Life", "ATAR", 1, "Religion in society", "Syllabus overview", "Analyse people’s responses to religion and religion’s place in society.", "religion in society|religious participation"],
  ["Religion and Life", "ATAR", 2, "Religious identity and purpose", "Syllabus overview", "Examine how religion shapes identity and how people express belonging, beliefs and purpose.", "religious identity|religious belonging|religious beliefs"],
  ["Religion and Life", "ATAR", 3, "Past and present experiences of religion", "Syllabus overview", "Analyse how social change influences engagement with religion over time.", "religious change|religious history|seculari[sz]ation"],
  ["Religion and Life", "ATAR", 4, "Interplay between religion and life", "Syllabus overview", "Evaluate how religious groups and individuals respond to issues in society.", "religious responses|religion and society|religious ethics"],
  ["Religion and Life", "General", 1, "Religion as a human activity", "Syllabus overview", "Investigate how people search for meaning and express religious beliefs and practices.", "search for meaning|religious practices|religious beliefs"],
  ["Religion and Life", "General", 2, "Religion in society", "Syllabus overview", "Investigate how religion responds to people and issues in society.", "religion in society|religious responses"],
  ["Religion and Life", "General", 3, "Religion in people’s lives", "Syllabus overview", "Investigate how people interact with and respond to religion.", "religion and daily life|religious participation|religious practices"],
  ["Religion and Life", "General", 4, "Religious identity", "Syllabus overview", "Explain how religion influences identity and how religious people engage with society.", "religious identity|religious belonging"],
  ["Career and Enterprise", "Foundation", 1, "Core modules", "C11.1 Exploring work", "Investigate workplaces, employment options and the role of work.", "types of work|employment options"],
  ["Career and Enterprise", "Foundation", 1, "Core modules", "C11.2 Work health and safety", "Identify workplace hazards and explain safe practices and responsibilities.", "work health and safety|workplace hazards"],
  ["Career and Enterprise", "Foundation", 2, "Core modules", "C11.3 Work behaviours", "Practise professional behaviours appropriate to a workplace.", "workplace behaviour|professional conduct"],
  ["Career and Enterprise", "Foundation", 2, "Core modules", "C11.4 Designing your future", "Set career goals and plan pathways and experiences for future work.", "career pathways?|career goals"],
  ["Career and Enterprise", "Foundation", 3, "Core modules", "C12.1 Where are all the jobs?", "Locate employment opportunities and interpret information about jobs.", "job search|labour market"],
  ["Career and Enterprise", "Foundation", 3, "Core modules", "C12.2 Gaining a job", "Prepare suitable applications and supporting documents for a job.", "job applications?|resume writing|cover letters?"],
  ["Career and Enterprise", "Foundation", 4, "Core modules", "C12.3 The job interview", "Prepare and practise responses for an interview.", "job interviews?|interview skills"],
  ["Career and Enterprise", "Foundation", 4, "Core modules", "C12.4 Planning a career", "Develop a career plan that reflects interests, skills and available pathways.", "career plans?|career portfolio"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore workplace communication in an applied work or career context.", "workplace communication"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore personal organisation in an applied work or career context.", "personal organisation"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore rights and responsibilities in an applied work or career context.", "rights and responsibilities"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore team work in an applied work or career context.", "team work"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore workplace numeracy in an applied work or career context.", "workplace numeracy"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore technological literacy in an applied work or career context.", "technological literacy"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore lifelong learning in an applied work or career context.", "lifelong learning"],
  ["Career and Enterprise", "Foundation", 1, "Elective modules", "Explore workplace experience in an applied work or career context.", "workplace experience"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore workplace communication in an applied work or career context.", "workplace communication"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore personal organisation in an applied work or career context.", "personal organisation"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore rights and responsibilities in an applied work or career context.", "rights and responsibilities"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore team work in an applied work or career context.", "team work"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore workplace numeracy in an applied work or career context.", "workplace numeracy"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore technological literacy in an applied work or career context.", "technological literacy"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore lifelong learning in an applied work or career context.", "lifelong learning"],
  ["Career and Enterprise", "Foundation", 2, "Elective modules", "Explore workplace experience in an applied work or career context.", "workplace experience"],
  ["Career and Enterprise", "Foundation", 3, "Elective modules", "Explore work/life balance in an applied work or career context.", "work|life balance"],
  ["Career and Enterprise", "Foundation", 3, "Elective modules", "Explore financial management in an applied work or career context.", "financial management"],
  ["Career and Enterprise", "Foundation", 3, "Elective modules", "Explore independent living in an applied work or career context.", "independent living"],
  ["Career and Enterprise", "Foundation", 3, "Elective modules", "Explore workplace issues and problem solving in an applied work or career context.", "workplace issues and problem solving"],
  ["Career and Enterprise", "Foundation", 3, "Elective modules", "Explore workplace numeracy in an applied work or career context.", "workplace numeracy"],
  ["Career and Enterprise", "Foundation", 3, "Elective modules", "Explore volunteering/experiencing work in an applied work or career context.", "volunteering|experiencing work"],
  ["Career and Enterprise", "Foundation", 4, "Elective modules", "Explore work/life balance in an applied work or career context.", "work|life balance"],
  ["Career and Enterprise", "Foundation", 4, "Elective modules", "Explore financial management in an applied work or career context.", "financial management"],
  ["Career and Enterprise", "Foundation", 4, "Elective modules", "Explore independent living in an applied work or career context.", "independent living"],
  ["Career and Enterprise", "Foundation", 4, "Elective modules", "Explore workplace issues and problem solving in an applied work or career context.", "workplace issues and problem solving"],
  ["Career and Enterprise", "Foundation", 4, "Elective modules", "Explore workplace numeracy in an applied work or career context.", "workplace numeracy"],
  ["Career and Enterprise", "Foundation", 4, "Elective modules", "Explore volunteering/experiencing work in an applied work or career context.", "volunteering|experiencing work"],
  ["Modern History", "General", 1, "People, place and time", "Syllabus overview", "Investigate how people and events shaped a selected place and period.", "historical context|modern history|historical chronology"],
  ["Modern History", "General", 2, "Power and authority", "Syllabus overview", "Analyse how individuals and groups gained, used or challenged power.", "power and authority|political leadership|resistance"],
  ["Modern History", "General", 3, "Societies and change", "Syllabus overview", "Investigate competing influences on continuity and change in a selected society.", "continuity and change|social change"],
  ["Modern History", "General", 4, "Historical trends and movements", "Syllabus overview", "Investigate the origins, development and effects of a historical movement or trend.", "historical movements?|social movements?|historical trends?"],
  ["Religion and Life", "Foundation", 1, "Experiencing religion", "Syllabus overview", "Identify religious practices and explore how people experience religion.", "religious practices|rituals?|religious experiences?"],
  ["Religion and Life", "Foundation", 2, "Religion in people’s lives", "Syllabus overview", "Describe ways religion can shape daily life and personal choices.", "religion and daily life|religious beliefs"],
  ["Religion and Life", "Foundation", 3, "Influence of religion", "Syllabus overview", "Compare ways religion influences communities in the past and present.", "religion and community|religious influence"],
  ["Religion and Life", "Foundation", 4, "Religious groups and their actions", "Syllabus overview", "Investigate the activities of religious groups and their effects on society.", "religious groups|community service|religious organisations?"],
  ["Geography", "ATAR", 1, "Natural and ecological hazards", "Topic", "Natural and ecological processes", "natural[\\s-]+and[\\s-]+ecological[\\s-]+processes"],
  ["Geography", "ATAR", 1, "Natural and ecological hazards", "Topic", "Spatial distribution of hazards", "spatial[\\s-]+distribution[\\s-]+of[\\s-]+hazards"],
  ["Geography", "ATAR", 1, "Natural and ecological hazards", "Topic", "Vulnerability and hazard responses", "vulnerability[\\s-]+and[\\s-]+hazard[\\s-]+responses"],
  ["Geography", "ATAR", 2, "Global networks and interconnections", "Topic", "Globalisation and flows", "globalisation[\\s-]+and[\\s-]+flows"],
  ["Geography", "ATAR", 2, "Global networks and interconnections", "Topic", "Transport, communications and trade networks", "transport,[\\s-]+communications[\\s-]+and[\\s-]+trade[\\s-]+networks"],
  ["Geography", "ATAR", 2, "Global networks and interconnections", "Topic", "Impacts of interconnected places", "impacts[\\s-]+of[\\s-]+interconnected[\\s-]+places"],
  ["Geography", "ATAR", 3, "Global environmental change", "Topic", "Land cover distribution", "land[\\s-]+cover[\\s-]+distribution"],
  ["Geography", "ATAR", 3, "Global environmental change", "Topic", "Causes and consequences of land cover change", "causes[\\s-]+and[\\s-]+consequences[\\s-]+of[\\s-]+land[\\s-]+cover[\\s-]+change"],
  ["Geography", "ATAR", 3, "Global environmental change", "Topic", "Responses to environmental change", "responses[\\s-]+to[\\s-]+environmental[\\s-]+change"],
  ["Geography", "ATAR", 4, "Planning sustainable places", "Topic", "Urban land use and growth", "urban[\\s-]+land[\\s-]+use[\\s-]+and[\\s-]+growth"],
  ["Geography", "ATAR", 4, "Planning sustainable places", "Topic", "Challenges facing urban places", "challenges[\\s-]+facing[\\s-]+urban[\\s-]+places"],
  ["Geography", "ATAR", 4, "Planning sustainable places", "Topic", "Sustainable urban planning", "sustainable[\\s-]+urban[\\s-]+planning"],
  ["Geography", "General", 1, "Geography of environments at risk", "Topic", "Processes shaping environments", "processes[\\s-]+shaping[\\s-]+environments"],
  ["Geography", "General", 1, "Geography of environments at risk", "Topic", "Threats to selected environments", "threats[\\s-]+to[\\s-]+selected[\\s-]+environments"],
  ["Geography", "General", 1, "Geography of environments at risk", "Topic", "Environmental management", "environmental[\\s-]+management"],
  ["Geography", "General", 2, "Geography of people and places", "Topic", "Population distribution", "population[\\s-]+distribution"],
  ["Geography", "General", 2, "Geography of people and places", "Topic", "Settlement patterns", "settlement[\\s-]+patterns"],
  ["Geography", "General", 2, "Geography of people and places", "Topic", "People’s connections to places", "people’s[\\s-]+connections[\\s-]+to[\\s-]+places"],
  ["Geography", "General", 3, "Natural and ecological hazards", "Topic", "Causes and distribution of hazards", "causes[\\s-]+and[\\s-]+distribution[\\s-]+of[\\s-]+hazards"],
  ["Geography", "General", 3, "Natural and ecological hazards", "Topic", "Impacts of hazards", "impacts[\\s-]+of[\\s-]+hazards"],
  ["Geography", "General", 3, "Natural and ecological hazards", "Topic", "Strategies to reduce risk", "strategies[\\s-]+to[\\s-]+reduce[\\s-]+risk"],
  ["Geography", "General", 4, "Global networks and interconnections", "Topic", "Global networks and flows", "global[\\s-]+networks[\\s-]+and[\\s-]+flows"],
  ["Geography", "General", 4, "Global networks and interconnections", "Topic", "Trade, tourism and communications", "trade,[\\s-]+tourism[\\s-]+and[\\s-]+communications"],
  ["Geography", "General", 4, "Global networks and interconnections", "Topic", "Local impacts of global interconnections", "local[\\s-]+impacts[\\s-]+of[\\s-]+global[\\s-]+interconnections"],
  ["Modern History", "ATAR", 1, "Understanding the modern world", "Topic", "Historical context of the modern world", "historical[\\s-]+context[\\s-]+of[\\s-]+the[\\s-]+modern[\\s-]+world"],
  ["Modern History", "ATAR", 1, "Understanding the modern world", "Topic", "Causes and consequences of change", "causes[\\s-]+and[\\s-]+consequences[\\s-]+of[\\s-]+change"],
  ["Modern History", "ATAR", 1, "Understanding the modern world", "Topic", "Primary sources and historical interpretations", "primary[\\s-]+sources[\\s-]+and[\\s-]+historical[\\s-]+interpretations"],
  ["Modern History", "ATAR", 2, "Movements for change in the 20th century", "Topic", "Origins of a twentieth-century movement", "origins[\\s-]+of[\\s-]+a[\\s-]+twentieth[-\\s]+century[\\s-]+movement"],
  ["Modern History", "ATAR", 2, "Movements for change in the 20th century", "Topic", "Strategies, leadership and opposition", "strategies,[\\s-]+leadership[\\s-]+and[\\s-]+opposition"],
  ["Modern History", "ATAR", 2, "Movements for change in the 20th century", "Topic", "Outcomes and historical significance", "outcomes[\\s-]+and[\\s-]+historical[\\s-]+significance"],
  ["Modern History", "ATAR", 3, "Modern nations in the 20th century", "Topic", "Modern nation and historical context", "modern[\\s-]+nation[\\s-]+and[\\s-]+historical[\\s-]+context"],
  ["Modern History", "ATAR", 3, "Modern nations in the 20th century", "Topic", "Leadership and turning points", "leadership[\\s-]+and[\\s-]+turning[\\s-]+points"],
  ["Modern History", "ATAR", 3, "Modern nations in the 20th century", "Topic", "Social and political change", "social[\\s-]+and[\\s-]+political[\\s-]+change"],
  ["Modern History", "ATAR", 4, "The modern world since 1945", "Topic", "Postwar international developments", "postwar[\\s-]+international[\\s-]+developments"],
  ["Modern History", "ATAR", 4, "The modern world since 1945", "Topic", "Continuity and change since 1945", "continuity[\\s-]+and[\\s-]+change[\\s-]+since[\\s-]+1945"],
  ["Modern History", "ATAR", 4, "The modern world since 1945", "Topic", "Competing historical interpretations", "competing[\\s-]+historical[\\s-]+interpretations"],
  ["Aboriginal and Intercultural Studies", "ATAR", 1, "First Nations identities", "Topic", "Cultural continuity", "cultural[\\s-]+continuity"],
  ["Aboriginal and Intercultural Studies", "ATAR", 1, "First Nations identities", "Topic", "First Nations identity", "first[\\s-]+nations[\\s-]+identity"],
  ["Aboriginal and Intercultural Studies", "ATAR", 1, "First Nations identities", "Topic", "Impacts of colonisation", "impacts[\\s-]+of[\\s-]+colonisation"],
  ["Aboriginal and Intercultural Studies", "ATAR", 2, "Cultural expression", "Topic", "Cultural expression", "cultural[\\s-]+expression"],
  ["Aboriginal and Intercultural Studies", "ATAR", 2, "Cultural expression", "Topic", "Cultural revitalisation", "cultural[\\s-]+revitalisation"],
  ["Aboriginal and Intercultural Studies", "ATAR", 2, "Cultural expression", "Topic", "Indigenous intellectual property", "indigenous[\\s-]+intellectual[\\s-]+property"],
  ["Aboriginal and Intercultural Studies", "ATAR", 3, "Country and heritage", "Topic", "Connection to Country", "connection[\\s-]+to[\\s-]+country"],
  ["Aboriginal and Intercultural Studies", "ATAR", 3, "Country and heritage", "Topic", "Land rights", "land[\\s-]+rights"],
  ["Aboriginal and Intercultural Studies", "ATAR", 3, "Country and heritage", "Topic", "Repatriation of cultural heritage", "repatriation[\\s-]+of[\\s-]+cultural[\\s-]+heritage"],
  ["Aboriginal and Intercultural Studies", "ATAR", 4, "Truth-telling and reconciliation", "Topic", "Stolen Generations", "stolen[\\s-]+generations"],
  ["Aboriginal and Intercultural Studies", "ATAR", 4, "Truth-telling and reconciliation", "Topic", "Aborigines Act 1905", "aborigines[\\s-]+act[\\s-]+1905"],
  ["Aboriginal and Intercultural Studies", "ATAR", 4, "Truth-telling and reconciliation", "Topic", "Truth-telling and reconciliation", "truth[-\\s]+telling[\\s-]+and[\\s-]+reconciliation"],
  ["Aboriginal and Intercultural Studies", "General", 1, "First Nations identities", "Topic", "Diversity of First Nations cultures", "diversity[\\s-]+of[\\s-]+first[\\s-]+nations[\\s-]+cultures"],
  ["Aboriginal and Intercultural Studies", "General", 1, "First Nations identities", "Topic", "First Nations identity", "first[\\s-]+nations[\\s-]+identity"],
  ["Aboriginal and Intercultural Studies", "General", 1, "First Nations identities", "Topic", "Ways of knowing", "ways[\\s-]+of[\\s-]+knowing"],
  ["Aboriginal and Intercultural Studies", "General", 2, "Cultural expression", "Topic", "Cultural expression", "cultural[\\s-]+expression"],
  ["Aboriginal and Intercultural Studies", "General", 2, "Cultural expression", "Topic", "Traditional materials and technologies", "traditional[\\s-]+materials[\\s-]+and[\\s-]+technologies"],
  ["Aboriginal and Intercultural Studies", "General", 2, "Cultural expression", "Topic", "Cultural protocols", "cultural[\\s-]+protocols"],
  ["Aboriginal and Intercultural Studies", "General", 3, "Country and environment", "Topic", "Connection to Country", "connection[\\s-]+to[\\s-]+country"],
  ["Aboriginal and Intercultural Studies", "General", 3, "Country and environment", "Topic", "Environmental knowledge", "environmental[\\s-]+knowledge"],
  ["Aboriginal and Intercultural Studies", "General", 3, "Country and environment", "Topic", "Caring for Country", "caring[\\s-]+for[\\s-]+country"],
  ["Aboriginal and Intercultural Studies", "General", 4, "Self-determination and reconciliation", "Topic", "Self-determination", "self[-\\s]+determination"],
  ["Aboriginal and Intercultural Studies", "General", 4, "Self-determination and reconciliation", "Topic", "First Nations activism", "first[\\s-]+nations[\\s-]+activism"],
  ["Aboriginal and Intercultural Studies", "General", 4, "Self-determination and reconciliation", "Topic", "Reconciliation", "reconciliation"],
  ["Agribusiness", "ATAR", 1, "Agribusiness and value chains", "Topic", "Food and fibre production", "food[\\s-]+and[\\s-]+fibre[\\s-]+production"],
  ["Agribusiness", "ATAR", 1, "Agribusiness and value chains", "Topic", "Agribusiness value chains", "agribusiness[\\s-]+value[\\s-]+chains"],
  ["Agribusiness", "ATAR", 1, "Agribusiness and value chains", "Topic", "Internal business decisions", "internal[\\s-]+business[\\s-]+decisions"],
  ["Agribusiness", "ATAR", 2, "Markets and innovation", "Topic", "Scarcity and resource allocation", "scarcity[\\s-]+and[\\s-]+resource[\\s-]+allocation"],
  ["Agribusiness", "ATAR", 2, "Markets and innovation", "Topic", "Agricultural supply and demand", "agricultural[\\s-]+supply[\\s-]+and[\\s-]+demand"],
  ["Agribusiness", "ATAR", 2, "Markets and innovation", "Topic", "Agribusiness innovation and risk", "agribusiness[\\s-]+innovation[\\s-]+and[\\s-]+risk"],
  ["Agribusiness", "ATAR", 3, "Management and planning", "Topic", "Consumer preferences", "consumer[\\s-]+preferences"],
  ["Agribusiness", "ATAR", 3, "Management and planning", "Topic", "Stakeholder engagement", "stakeholder[\\s-]+engagement"],
  ["Agribusiness", "ATAR", 3, "Management and planning", "Topic", "PESTEL analysis and marketing", "pestel[\\s-]+analysis[\\s-]+and[\\s-]+marketing"],
  ["Agribusiness", "ATAR", 4, "Trade, finance and sustainability", "Topic", "Comparative advantage in agriculture", "comparative[\\s-]+advantage[\\s-]+in[\\s-]+agriculture"],
  ["Agribusiness", "ATAR", 4, "Trade, finance and sustainability", "Topic", "Farm finance", "farm[\\s-]+finance"],
  ["Agribusiness", "ATAR", 4, "Trade, finance and sustainability", "Topic", "Risk and sustainability", "risk[\\s-]+and[\\s-]+sustainability"],
  ["Ancient History", "ATAR", 1, "Ancient societies", "Topic", "Social and political structures", "social[\\s-]+and[\\s-]+political[\\s-]+structures"],
  ["Ancient History", "ATAR", 1, "Ancient societies", "Topic", "Economic and military institutions", "economic[\\s-]+and[\\s-]+military[\\s-]+institutions"],
  ["Ancient History", "ATAR", 1, "Ancient societies", "Topic", "Religion and beliefs", "religion[\\s-]+and[\\s-]+beliefs"],
  ["Ancient History", "ATAR", 2, "Investigating the Ancient World", "Topic", "Archaeological evidence", "archaeological[\\s-]+evidence"],
  ["Ancient History", "ATAR", 2, "Investigating the Ancient World", "Topic", "Source authentication and reliability", "source[\\s-]+authentication[\\s-]+and[\\s-]+reliability"],
  ["Ancient History", "ATAR", 2, "Investigating the Ancient World", "Topic", "Preservation and conservation", "preservation[\\s-]+and[\\s-]+conservation"],
  ["Ancient History", "ATAR", 3, "Power and authority", "Topic", "Political authority", "political[\\s-]+authority"],
  ["Ancient History", "ATAR", 3, "Power and authority", "Topic", "Military and religious power", "military[\\s-]+and[\\s-]+religious[\\s-]+power"],
  ["Ancient History", "ATAR", 3, "Power and authority", "Topic", "Significant individuals and change", "significant[\\s-]+individuals[\\s-]+and[\\s-]+change"],
  ["Ancient History", "ATAR", 4, "Reconstructing the Ancient World", "Topic", "Historiography", "historiography"],
  ["Ancient History", "ATAR", 4, "Reconstructing the Ancient World", "Topic", "Written and archaeological sources", "written[\\s-]+and[\\s-]+archaeological[\\s-]+sources"],
  ["Ancient History", "ATAR", 4, "Reconstructing the Ancient World", "Topic", "Reconstructing ancient societies", "reconstructing[\\s-]+ancient[\\s-]+societies"],
  ["Ancient History", "General", 1, "Ancient civilisations and cultures", "Topic", "Ancient governance and law", "ancient[\\s-]+governance[\\s-]+and[\\s-]+law"],
  ["Ancient History", "General", 1, "Ancient civilisations and cultures", "Topic", "Ancient values and beliefs", "ancient[\\s-]+values[\\s-]+and[\\s-]+beliefs"],
  ["Ancient History", "General", 1, "Ancient civilisations and cultures", "Topic", "Legacies of ancient civilisations", "legacies[\\s-]+of[\\s-]+ancient[\\s-]+civilisations"],
  ["Ancient History", "General", 2, "Power in the ancient world", "Topic", "Acquisition of power", "acquisition[\\s-]+of[\\s-]+power"],
  ["Ancient History", "General", 2, "Power in the ancient world", "Topic", "Exercise of power", "exercise[\\s-]+of[\\s-]+power"],
  ["Ancient History", "General", 2, "Power in the ancient world", "Topic", "Responses to leaders", "responses[\\s-]+to[\\s-]+leaders"],
  ["Ancient History", "General", 3, "Societies and change", "Topic", "Continuity and change", "continuity[\\s-]+and[\\s-]+change"],
  ["Ancient History", "General", 3, "Societies and change", "Topic", "Beliefs and social identity", "beliefs[\\s-]+and[\\s-]+social[\\s-]+identity"],
  ["Ancient History", "General", 3, "Societies and change", "Topic", "Responses to change", "responses[\\s-]+to[\\s-]+change"],
  ["Ancient History", "General", 4, "Confrontation and resolution", "Topic", "Causes of ancient conflict", "causes[\\s-]+of[\\s-]+ancient[\\s-]+conflict"],
  ["Ancient History", "General", 4, "Confrontation and resolution", "Topic", "Use of power in conflict", "use[\\s-]+of[\\s-]+power[\\s-]+in[\\s-]+conflict"],
  ["Ancient History", "General", 4, "Confrontation and resolution", "Topic", "Consequences of resolution", "consequences[\\s-]+of[\\s-]+resolution"],
  ["Business Management and Enterprise", "ATAR", 1, "National business success", "Topic", "Marketing campaigns", "marketing[\\s-]+campaigns"],
  ["Business Management and Enterprise", "ATAR", 1, "National business success", "Topic", "National market growth", "national[\\s-]+market[\\s-]+growth"],
  ["Business Management and Enterprise", "ATAR", 1, "National business success", "Topic", "Diversification", "diversification"],
  ["Business Management and Enterprise", "ATAR", 2, "National business growth", "Topic", "Intellectual property", "intellectual[\\s-]+property"],
  ["Business Management and Enterprise", "ATAR", 2, "National business growth", "Topic", "Employee motivation", "employee[\\s-]+motivation"],
  ["Business Management and Enterprise", "ATAR", 2, "National business growth", "Topic", "Business expansion plans", "business[\\s-]+expansion[\\s-]+plans"],
  ["Business Management and Enterprise", "ATAR", 3, "Strategic international growth", "Topic", "International expansion", "international[\\s-]+expansion"],
  ["Business Management and Enterprise", "ATAR", 3, "Strategic international growth", "Topic", "Global business opportunities", "global[\\s-]+business[\\s-]+opportunities"],
  ["Business Management and Enterprise", "ATAR", 3, "Strategic international growth", "Topic", "Change management", "change[\\s-]+management"],
  ["Business Management and Enterprise", "ATAR", 4, "Global business operations", "Topic", "Global business operations", "global[\\s-]+business[\\s-]+operations"],
  ["Business Management and Enterprise", "ATAR", 4, "Global business operations", "Topic", "Strategic planning", "strategic[\\s-]+planning"],
  ["Business Management and Enterprise", "ATAR", 4, "Global business operations", "Topic", "Competitive advantage", "competitive[\\s-]+advantage"],
  ["Business Management and Enterprise", "General", 1, "Establishing a small business", "Topic", "Entrepreneurship", "entrepreneurship"],
  ["Business Management and Enterprise", "General", 1, "Establishing a small business", "Topic", "Start-up opportunities", "start[-\\s]+up[\\s-]+opportunities"],
  ["Business Management and Enterprise", "General", 1, "Establishing a small business", "Topic", "Small business planning", "small[\\s-]+business[\\s-]+planning"],
  ["Business Management and Enterprise", "General", 2, "Operating a small business", "Topic", "Consumer decisions", "consumer[\\s-]+decisions"],
  ["Business Management and Enterprise", "General", 2, "Operating a small business", "Topic", "Small business marketing", "small[\\s-]+business[\\s-]+marketing"],
  ["Business Management and Enterprise", "General", 2, "Operating a small business", "Topic", "Employer and employee responsibilities", "employer[\\s-]+and[\\s-]+employee[\\s-]+responsibilities"],
  ["Business Management and Enterprise", "General", 3, "National business success", "Topic", "Marketing plans", "marketing[\\s-]+plans"],
  ["Business Management and Enterprise", "General", 3, "National business success", "Topic", "Product expansion", "product[\\s-]+expansion"],
  ["Business Management and Enterprise", "General", 3, "National business success", "Topic", "Market share and diversification", "market[\\s-]+share[\\s-]+and[\\s-]+diversification"],
  ["Business Management and Enterprise", "General", 4, "National business growth", "Topic", "Intellectual property", "intellectual[\\s-]+property"],
  ["Business Management and Enterprise", "General", 4, "National business growth", "Topic", "Staff motivation", "staff[\\s-]+motivation"],
  ["Business Management and Enterprise", "General", 4, "National business growth", "Topic", "Planning national expansion", "planning[\\s-]+national[\\s-]+expansion"],
  ["Business Management and Enterprise", "Preliminary", 1, "Exploring a product or service", "Topic", "Identifying customers", "identifying[\\s-]+customers"],
  ["Business Management and Enterprise", "Preliminary", 1, "Exploring a product or service", "Topic", "Choosing a product or service", "choosing[\\s-]+a[\\s-]+product[\\s-]+or[\\s-]+service"],
  ["Business Management and Enterprise", "Preliminary", 1, "Exploring a product or service", "Topic", "Gathering market information", "gathering[\\s-]+market[\\s-]+information"],
  ["Business Management and Enterprise", "Preliminary", 2, "Creating or trialling a product or service", "Topic", "Trialling production or service delivery", "trialling[\\s-]+production[\\s-]+or[\\s-]+service[\\s-]+delivery"],
  ["Business Management and Enterprise", "Preliminary", 2, "Creating or trialling a product or service", "Topic", "Purchase orders", "purchase[\\s-]+orders"],
  ["Business Management and Enterprise", "Preliminary", 2, "Creating or trialling a product or service", "Topic", "Production costs", "production[\\s-]+costs"],
  ["Business Management and Enterprise", "Preliminary", 3, "Preparing to sell", "Topic", "Product promotion", "product[\\s-]+promotion"],
  ["Business Management and Enterprise", "Preliminary", 3, "Preparing to sell", "Topic", "Setting a selling price", "setting[\\s-]+a[\\s-]+selling[\\s-]+price"],
  ["Business Management and Enterprise", "Preliminary", 3, "Preparing to sell", "Topic", "Handling money", "handling[\\s-]+money"],
  ["Business Management and Enterprise", "Preliminary", 4, "Selling and providing a service", "Topic", "Making a sale", "making[\\s-]+a[\\s-]+sale"],
  ["Business Management and Enterprise", "Preliminary", 4, "Selling and providing a service", "Topic", "Recording spending and receipts", "recording[\\s-]+spending[\\s-]+and[\\s-]+receipts"],
  ["Business Management and Enterprise", "Preliminary", 4, "Selling and providing a service", "Topic", "Recycling resources", "recycling[\\s-]+resources"],
  ["Careers and Employability", "General", 1, "Exploring careers", "Topic", "Career information", "career[\\s-]+information"],
  ["Careers and Employability", "General", 1, "Exploring careers", "Topic", "Skills, values and interests", "skills,[\\s-]+values[\\s-]+and[\\s-]+interests"],
  ["Careers and Employability", "General", 1, "Exploring careers", "Topic", "Education and work pathways", "education[\\s-]+and[\\s-]+work[\\s-]+pathways"],
  ["Careers and Employability", "General", 2, "Work readiness", "Topic", "Career portfolios", "career[\\s-]+portfolios"],
  ["Careers and Employability", "General", 2, "Work readiness", "Topic", "Goal setting", "goal[\\s-]+setting"],
  ["Careers and Employability", "General", 2, "Work readiness", "Topic", "Employability skills audit", "employability[\\s-]+skills[\\s-]+audit"],
  ["Careers and Employability", "General", 3, "Securing and maintaining work", "Topic", "Labour market information", "labour[\\s-]+market[\\s-]+information"],
  ["Careers and Employability", "General", 3, "Securing and maintaining work", "Topic", "Growth industries", "growth[\\s-]+industries"],
  ["Careers and Employability", "General", 3, "Securing and maintaining work", "Topic", "Job applications", "job[\\s-]+applications"],
  ["Careers and Employability", "General", 4, "Workplace participation", "Topic", "Workplace decision-making", "workplace[\\s-]+decision[-\\s]+making"],
  ["Careers and Employability", "General", 4, "Workplace participation", "Topic", "Collaboration and conflict resolution", "collaboration[\\s-]+and[\\s-]+conflict[\\s-]+resolution"],
  ["Careers and Employability", "General", 4, "Workplace participation", "Topic", "Lifelong learning", "lifelong[\\s-]+learning"],
  ["Humanities and Social Sciences in Action", "General", 1, "All humans have rights", "Topic", "Universal Declaration of Human Rights", "universal[\\s-]+declaration[\\s-]+of[\\s-]+human[\\s-]+rights"],
  ["Humanities and Social Sciences in Action", "General", 1, "All humans have rights", "Topic", "Civil and human rights movements", "civil[\\s-]+and[\\s-]+human[\\s-]+rights[\\s-]+movements"],
  ["Humanities and Social Sciences in Action", "General", 1, "All humans have rights", "Topic", "Barriers to accessing rights", "barriers[\\s-]+to[\\s-]+accessing[\\s-]+rights"],
  ["Humanities and Social Sciences in Action", "General", 2, "A sense of community", "Topic", "Community participation", "community[\\s-]+participation"],
  ["Humanities and Social Sciences in Action", "General", 2, "A sense of community", "Topic", "Investigating local issues", "investigating[\\s-]+local[\\s-]+issues"],
  ["Humanities and Social Sciences in Action", "General", 2, "A sense of community", "Topic", "Advocacy and community proposals", "advocacy[\\s-]+and[\\s-]+community[\\s-]+proposals"],
  ["Humanities and Social Sciences in Action", "General", 3, "People, planet, prosperity", "Topic", "Resource allocation", "resource[\\s-]+allocation"],
  ["Humanities and Social Sciences in Action", "General", 3, "People, planet, prosperity", "Topic", "Environmental effects of consumption", "environmental[\\s-]+effects[\\s-]+of[\\s-]+consumption"],
  ["Humanities and Social Sciences in Action", "General", 3, "People, planet, prosperity", "Topic", "Stakeholder responses to sustainability", "stakeholder[\\s-]+responses[\\s-]+to[\\s-]+sustainability"],
  ["Humanities and Social Sciences in Action", "General", 4, "Disruptions", "Topic", "Social and technological disruption", "social[\\s-]+and[\\s-]+technological[\\s-]+disruption"],
  ["Humanities and Social Sciences in Action", "General", 4, "Disruptions", "Topic", "Disruptive innovation", "disruptive[\\s-]+innovation"],
  ["Humanities and Social Sciences in Action", "General", 4, "Disruptions", "Topic", "Taking action for community benefit", "taking[\\s-]+action[\\s-]+for[\\s-]+community[\\s-]+benefit"],
  ["Religion and Life", "ATAR", 1, "Religion in society", "Topic", "Religion in society", "religion[\\s-]+in[\\s-]+society"],
  ["Religion and Life", "ATAR", 1, "Religion in society", "Topic", "Responses to religion", "responses[\\s-]+to[\\s-]+religion"],
  ["Religion and Life", "ATAR", 1, "Religion in society", "Topic", "Religious structures and processes", "religious[\\s-]+structures[\\s-]+and[\\s-]+processes"],
  ["Religion and Life", "ATAR", 2, "Religious identity and purpose", "Topic", "Religious identity and belonging", "religious[\\s-]+identity[\\s-]+and[\\s-]+belonging"],
  ["Religion and Life", "ATAR", 2, "Religious identity and purpose", "Topic", "Beliefs and practices", "beliefs[\\s-]+and[\\s-]+practices"],
  ["Religion and Life", "ATAR", 2, "Religious identity and purpose", "Topic", "Religion and purpose", "religion[\\s-]+and[\\s-]+purpose"],
  ["Religion and Life", "ATAR", 3, "Past and present experiences of religion", "Topic", "Past and present experiences of religion", "past[\\s-]+and[\\s-]+present[\\s-]+experiences[\\s-]+of[\\s-]+religion"],
  ["Religion and Life", "ATAR", 3, "Past and present experiences of religion", "Topic", "Social change and religion", "social[\\s-]+change[\\s-]+and[\\s-]+religion"],
  ["Religion and Life", "ATAR", 3, "Past and present experiences of religion", "Topic", "Historical religious inquiry", "historical[\\s-]+religious[\\s-]+inquiry"],
  ["Religion and Life", "ATAR", 4, "Interplay between religion and life", "Topic", "Religious responses to social issues", "religious[\\s-]+responses[\\s-]+to[\\s-]+social[\\s-]+issues"],
  ["Religion and Life", "ATAR", 4, "Interplay between religion and life", "Topic", "Religion and public life", "religion[\\s-]+and[\\s-]+public[\\s-]+life"],
  ["Religion and Life", "ATAR", 4, "Interplay between religion and life", "Topic", "Evaluating evidence about religious responses", "evaluating[\\s-]+evidence[\\s-]+about[\\s-]+religious[\\s-]+responses"],
  ["Religion and Life", "General", 1, "Religion as a human activity", "Topic", "The search for meaning", "the[\\s-]+search[\\s-]+for[\\s-]+meaning"],
  ["Religion and Life", "General", 1, "Religion as a human activity", "Topic", "Religious beliefs", "religious[\\s-]+beliefs"],
  ["Religion and Life", "General", 1, "Religion as a human activity", "Topic", "Religious practices", "religious[\\s-]+practices"],
  ["Religion and Life", "General", 2, "Religion in society", "Topic", "Religion’s role in society", "religion’s[\\s-]+role[\\s-]+in[\\s-]+society"],
  ["Religion and Life", "General", 2, "Religion in society", "Topic", "Religious responses to issues", "religious[\\s-]+responses[\\s-]+to[\\s-]+issues"],
  ["Religion and Life", "General", 2, "Religion in society", "Topic", "Communicating findings about religion", "communicating[\\s-]+findings[\\s-]+about[\\s-]+religion"],
  ["Religion and Life", "General", 3, "Religion in people’s lives", "Topic", "Religion in daily life", "religion[\\s-]+in[\\s-]+daily[\\s-]+life"],
  ["Religion and Life", "General", 3, "Religion in people’s lives", "Topic", "Ways people respond to religion", "ways[\\s-]+people[\\s-]+respond[\\s-]+to[\\s-]+religion"],
  ["Religion and Life", "General", 3, "Religion in people’s lives", "Topic", "Researching religion and life", "researching[\\s-]+religion[\\s-]+and[\\s-]+life"],
  ["Religion and Life", "General", 4, "Religious identity", "Topic", "Religious identity", "religious[\\s-]+identity"],
  ["Religion and Life", "General", 4, "Religious identity", "Topic", "Belonging and participation", "belonging[\\s-]+and[\\s-]+participation"],
  ["Religion and Life", "General", 4, "Religious identity", "Topic", "Religion and social interaction", "religion[\\s-]+and[\\s-]+social[\\s-]+interaction"],
  ["Modern History", "General", 1, "People, place and time", "Topic", "People in historical context", "people[\\s-]+in[\\s-]+historical[\\s-]+context"],
  ["Modern History", "General", 1, "People, place and time", "Topic", "Place and period", "place[\\s-]+and[\\s-]+period"],
  ["Modern History", "General", 1, "People, place and time", "Topic", "Historical evidence", "historical[\\s-]+evidence"],
  ["Modern History", "General", 2, "Power and authority", "Topic", "Acquisition and exercise of power", "acquisition[\\s-]+and[\\s-]+exercise[\\s-]+of[\\s-]+power"],
  ["Modern History", "General", 2, "Power and authority", "Topic", "Challenges to authority", "challenges[\\s-]+to[\\s-]+authority"],
  ["Modern History", "General", 2, "Power and authority", "Topic", "Consequences of rule", "consequences[\\s-]+of[\\s-]+rule"],
  ["Modern History", "General", 3, "Societies and change", "Topic", "Causes of social change", "causes[\\s-]+of[\\s-]+social[\\s-]+change"],
  ["Modern History", "General", 3, "Societies and change", "Topic", "Experiences of different groups", "experiences[\\s-]+of[\\s-]+different[\\s-]+groups"],
  ["Modern History", "General", 3, "Societies and change", "Topic", "Continuity and change", "continuity[\\s-]+and[\\s-]+change"],
  ["Modern History", "General", 4, "Historical trends and movements", "Topic", "Origins of historical movements", "origins[\\s-]+of[\\s-]+historical[\\s-]+movements"],
  ["Modern History", "General", 4, "Historical trends and movements", "Topic", "Strategies and participants", "strategies[\\s-]+and[\\s-]+participants"],
  ["Modern History", "General", 4, "Historical trends and movements", "Topic", "Impacts and legacies", "impacts[\\s-]+and[\\s-]+legacies"],
  ["Religion and Life", "Foundation", 1, "Experiencing religion", "Topic", "Experiences of religion", "experiences[\\s-]+of[\\s-]+religion"],
  ["Religion and Life", "Foundation", 1, "Experiencing religion", "Topic", "Religious practices", "religious[\\s-]+practices"],
  ["Religion and Life", "Foundation", 1, "Experiencing religion", "Topic", "Recognising religious symbols", "recognising[\\s-]+religious[\\s-]+symbols"],
  ["Religion and Life", "Foundation", 2, "Religion in people’s lives", "Topic", "Religion in daily life", "religion[\\s-]+in[\\s-]+daily[\\s-]+life"],
  ["Religion and Life", "Foundation", 2, "Religion in people’s lives", "Topic", "Personal beliefs and choices", "personal[\\s-]+beliefs[\\s-]+and[\\s-]+choices"],
  ["Religion and Life", "Foundation", 2, "Religion in people’s lives", "Topic", "Communicating about religion", "communicating[\\s-]+about[\\s-]+religion"],
  ["Religion and Life", "Foundation", 3, "Influence of religion", "Topic", "Religion and community", "religion[\\s-]+and[\\s-]+community"],
  ["Religion and Life", "Foundation", 3, "Influence of religion", "Topic", "Religion in the past and present", "religion[\\s-]+in[\\s-]+the[\\s-]+past[\\s-]+and[\\s-]+present"],
  ["Religion and Life", "Foundation", 3, "Influence of religion", "Topic", "Finding information about religious influence", "finding[\\s-]+information[\\s-]+about[\\s-]+religious[\\s-]+influence"],
  ["Religion and Life", "Foundation", 4, "Religious groups and their actions", "Topic", "Religious groups", "religious[\\s-]+groups"],
  ["Religion and Life", "Foundation", 4, "Religious groups and their actions", "Topic", "Community work", "community[\\s-]+work"],
  ["Religion and Life", "Foundation", 4, "Religious groups and their actions", "Topic", "Social effects of religious groups", "social[\\s-]+effects[\\s-]+of[\\s-]+religious[\\s-]+groups"],
  ["Career and Enterprise", "Foundation", 1, "Core modules", "Work options", "Identify paid, unpaid, full-time and part-time work.", "paid work|unpaid work|part.time work|employment types?"],
  ["Career and Enterprise", "Foundation", 1, "Core modules", "Identifying hazards", "Recognise workplace hazards, assess risk and identify safe work practices.", "workplace hazards?|risk assessments?|safe work practices"],
  ["Career and Enterprise", "Foundation", 2, "Core modules", "Workplace conduct", "Practise punctuality, reliability and appropriate workplace communication.", "punctuality|professional conduct|workplace communication"],
  ["Career and Enterprise", "Foundation", 2, "Core modules", "Planning next steps", "Connect interests and strengths with learning and work pathways.", "career pathways?|career planning|personal strengths"],
  ["Career and Enterprise", "Foundation", 3, "Core modules", "Finding job opportunities", "Compare sources of job information and identify job requirements.", "job searches?|job advertisements?|job requirements"],
  ["Career and Enterprise", "Foundation", 3, "Core modules", "Job application documents", "Prepare a résumé or cover letter tailored to a vacancy.", "résumé|resume|cover letters?|job applications?"],
  ["Career and Enterprise", "Foundation", 4, "Core modules", "Interview preparation", "Practise interview responses and prepare questions for employers.", "job interviews?|interview preparation"],
  ["Career and Enterprise", "Foundation", 4, "Core modules", "Career portfolio", "Record work and learning experiences and review a career plan.", "career portfolio|career plans?|work experience"],
].map(([subject, pathway, unit, title, strand, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'Humanities and Social Sciences', subject, pathway,
  group: subject + ' ' + pathway, strand: 'Unit ' + unit + ' · ' + title + ' · ' + strand,
  statement, terms: new RegExp(terms, 'i')
}));

const physicsPoints = [
  [1, "Linear motion", "Distinguish position, displacement, distance, speed, velocity and acceleration.", "kinematics|displacement|velocity and acceleration"],
  [1, "Linear motion", "Interpret displacement–time, velocity–time and acceleration–time graphs.", "motion graphs?|velocity.time|displacement.time|acceleration.time"],
  [1, "Linear motion", "Apply constant-acceleration equations, including free fall.", "suvat|constant acceleration|free fall"],
  [1, "Forces", "Draw free-body diagrams, resolve forces and calculate the net force.", "free.body diagrams?|net force|resultant force"],
  [1, "Forces", "Apply Newton’s laws to motion and distinguish interaction pairs.", "newton.s laws|newton.s (first|second|third)|force pairs?"],
  [1, "Forces", "Analyse normal force, tension, friction and weight on horizontal surfaces and slopes.", "normal force|inclined plane|friction|tension"],
  [1, "Momentum", "Apply impulse and momentum relationships to analyse changes in motion.", "impulse|change in momentum"],
  [1, "Momentum", "Use conservation of momentum to analyse one-dimensional interactions and collisions.", "conservation of momentum|elastic collisions?|inelastic collisions?"],
  [1, "Mechanical energy", "Relate work, energy transfer and power and calculate efficiency.", "work and energy|work done|mechanical power|efficiency"],
  [1, "Mechanical energy", "Use kinetic and gravitational potential energy to analyse conservation and energy losses.", "kinetic energy|gravitational potential energy|conservation of energy"],
  [1, "Thermal physics", "Use the particle model to distinguish temperature, internal energy and heat transfer.", "particle model|internal energy|temperature and heat"],
  [1, "Thermal physics", "Explain conduction, convection and radiation in thermal systems.", "conduction|convection|thermal radiation"],
  [1, "Thermal physics", "Calculate thermal energy changes using specific heat capacity and latent heat.", "specific heat|latent heat|calorimetry"],
  [2, "Waves", "Distinguish transverse and longitudinal waves and relate frequency, period, wavelength and wave speed.", "transverse waves?|longitudinal waves?|wave equation|wavelength"],
  [2, "Waves", "Analyse reflection, refraction, diffraction and superposition in wave systems.", "superposition|wave reflection|wave refraction|diffraction"],
  [2, "Sound", "Use models of sound and standing waves to explain resonance and harmonics.", "standing waves?|harmonics?|resonance|sound waves?"],
  [2, "Sound", "Relate pitch and loudness to wave properties and describe the behaviour of sound in different media.", "pitch and loudness|sound intensity|speed of sound"],
  [2, "Nuclear physics", "Describe isotopes and nuclear stability and represent alpha, beta and gamma decay.", "radioactive decay|nuclear equations?|alpha decay|beta decay|gamma radiation"],
  [2, "Nuclear physics", "Use half-life to predict changes in the activity or amount of a radioactive sample.", "half.life|radioactive activity"],
  [2, "Nuclear physics", "Compare penetration and ionising ability of nuclear radiation and examine uses and risks.", "ionising radiation|radiation shielding|radiation risks?"],
  [2, "Nuclear physics", "Explain nuclear fission and fusion and relate changes in mass to energy released.", "nuclear fission|nuclear fusion|mass defect|binding energy"],
  [2, "Electric circuits", "Relate charge, current, potential difference and resistance in simple circuits.", "electric current|potential difference|ohm.s law"],
  [2, "Electric circuits", "Use current, voltage and resistance rules to analyse series and parallel circuits.", "series circuits?|parallel circuits?|kirchhoff"],
  [2, "Electric circuits", "Calculate power and electrical energy transfer and interpret current–voltage characteristics.", "electrical power|electrical energy|current.voltage|ohmic"],
  [3, "Equilibrium", "Calculate torques and apply conditions for static equilibrium.", "torque|static equilibrium|moments?"],
  [3, "Equilibrium", "Locate the centre of mass and explain its effect on stability.", "centre of mass|center of mass|stability"],
  [3, "Gravity", "Use Newton’s law of gravitation to calculate forces and gravitational field strength.", "universal gravitation|gravitational field|newton.s law of gravitation"],
  [3, "Gravity", "Relate circular motion to centripetal acceleration and force.", "centripetal acceleration|centripetal force|circular motion"],
  [3, "Gravity", "Analyse orbital motion using gravitational and centripetal forces.", "orbital motion|satellites?|kepler"],
  [3, "Motion in a gravitational field", "Separate horizontal and vertical components to analyse projectile motion.", "projectiles?|horizontal and vertical motion"],
  [3, "Special relativity", "Explain the postulates of special relativity and compare inertial frames.", "inertial frames?|postulates of relativity|special relativity"],
  [3, "Special relativity", "Calculate time dilation and length contraction and identify proper measurements.", "time dilation|length contraction|proper time|proper length"],
  [3, "Special relativity", "Interpret relativistic energy and momentum and apply mass–energy equivalence.", "relativistic energy|relativistic momentum|mass.energy equivalence"],
  [4, "Electric and magnetic fields", "Analyse forces on charges using electric fields and Coulomb’s law.", "coulomb.s law|electric field"],
  [4, "Electric and magnetic fields", "Explain forces on moving charges and current-carrying conductors in magnetic fields.", "magnetic forces?|lorentz force|current.carrying conductor"],
  [4, "Electromagnetic induction", "Calculate magnetic flux and use Faraday’s and Lenz’s laws to predict an induced emf.", "magnetic flux|faraday.s law|lenz.s law|induced emf"],
  [4, "Applications of electromagnetism", "Explain operation of motors, generators and transformers using field models.", "electric motors?|generators?|transformers?"],
  [4, "Light and quantum physics", "Use interference and diffraction as evidence for the wave model of light.", "double.slit|light diffraction|interference patterns?"],
  [4, "Light and quantum physics", "Apply the photon model and explain the photoelectric effect, including threshold frequency and work function.", "photoelectric effect|work function|threshold frequency|photon energy"],
  [4, "Light and quantum physics", "Explain matter waves and apply the de Broglie relationship.", "de broglie|matter waves?|electron diffraction"],
  [4, "Atomic physics", "Relate quantised energy levels to line spectra and calculate photon energies for transitions.", "line spectr|energy levels?|atomic spectra"],
  [4, "Particle physics", "Describe the Standard Model, fundamental particles and interactions.", "standard model|quarks?|leptons?|fundamental interactions?"],
  [4, "Particle physics", "Apply conservation laws to particle reactions and explain particle–antiparticle interactions.", "particle reactions?|antimatter|annihilation|pair production"]
].map(([unit, strand, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'Science', subject: 'Physics', pathway: 'ATAR',
  group: 'Physics ATAR · Unit ' + unit, strand, statement, terms: new RegExp(terms, 'i')
}));

const chemistryPoints = [
  [1, "Atomic structure", "Describe atoms and ions using protons, neutrons, electrons and atomic and mass numbers.", "atomic structure|mass number|subatomic particles"],
  [1, "Atomic structure", "Explain isotopes and calculate relative atomic mass from isotope abundance.", "relative atomic mass|isotopic abundance|isotopes?"],
  [1, "Atomic structure", "Use electron configurations and valence electrons to explain periodic position and reactivity.", "electron configuration|valence electrons|electron shells?"],
  [1, "Periodicity", "Explain periodic trends in atomic radius, ionisation energy and electronegativity.", "periodic trends?|ionisation energy|electronegativity|atomic radius"],
  [1, "Bonding and materials", "Explain ionic bonding and use ion charges to write and name ionic compounds.", "ionic bonding|ionic compounds?|polyatomic ions?"],
  [1, "Bonding and materials", "Use Lewis structures to represent covalent bonds and distinguish molecular and network structures.", "lewis structures?|covalent bonding|covalent networks?"],
  [1, "Bonding and materials", "Explain metallic bonding and relate it to conductivity and malleability.", "metallic bonding|malleability"],
  [1, "Bonding and materials", "Relate bonding, structure and particle interactions to physical properties of materials.", "structure and properties|bonding and properties|conductivity"],
  [1, "Chemical reactions", "Use balanced equations to represent reactions and conserve atoms.", "balanc.{0,15}equations|chemical equations?"],
  [1, "Chemical reactions", "Recognise common reaction types and predict products in straightforward cases.", "types of reactions?|combustion|decomposition reactions?"],
  [1, "Energy changes", "Distinguish exothermic and endothermic reactions and interpret energy profiles.", "exothermic|endothermic|energy profiles?"],
  [1, "Chemical quantities", "Use amount of substance, molar mass and Avogadro’s constant to convert between mass and number of particles.", "molar mass|avogadro|mole calculations?"],
  [1, "Chemical quantities", "Calculate reacting masses from balanced equations and identify limiting reactants.", "reacting masses?|stoichiometry|limiting reactants?"],
  [1, "Chemical quantities", "Calculate empirical and molecular formulae from composition data.", "empirical formula|molecular formula|percentage composition"],
  [2, "Molecular interactions", "Predict molecular shape and polarity from bonding and electron-pair arrangements.", "molecular shape|VSEPR|molecular polarity"],
  [2, "Molecular interactions", "Identify dispersion forces, dipole interactions and hydrogen bonds and explain their effects on physical properties.", "intermolecular forces|dispersion forces|hydrogen bonding|dipole.dipole"],
  [2, "Water and solutions", "Explain water’s distinctive properties and its interactions with dissolved substances.", "properties of water|water polarity|hydration"],
  [2, "Water and solutions", "Use solubility rules and interpret solubility data to predict whether a precipitate forms.", "solubility rules|precipitation|solubility curves?"],
  [2, "Water and solutions", "Write ionic equations and identify spectator ions in aqueous reactions.", "ionic equations?|spectator ions?"],
  [2, "Water and solutions", "Calculate concentration, perform dilution calculations and relate solute amount to solution volume.", "concentration calculations?|dilution|molarity"],
  [2, "Acids and bases", "Identify common acids and bases and compare properties, strength and concentration.", "acids? and bases?|strong and weak acids?|acid strength"],
  [2, "Acids and bases", "Write equations for neutralisation and reactions of acids with metals and carbonates.", "neutrali[sz]ation|acid.{0,20}carbonates?|acid.{0,20}metals?"],
  [2, "Solution stoichiometry", "Use balanced equations to calculate amounts, concentrations and volumes in aqueous reactions.", "solution stoichiometry|volumetric calculations?"],
  [2, "Rates of reaction", "Use collision theory and activation energy to explain reaction rates.", "collision theory|activation energy"],
  [2, "Rates of reaction", "Explain how temperature, concentration, surface area and catalysts affect rates and interpret rate data.", "rates? of reaction|reaction rates?|catalysts?"],
  [3, "Chemical equilibrium", "Explain dynamic equilibrium in a closed system and interpret changes in forward and reverse reaction rates.", "dynamic equilibrium|reversible reactions?"],
  [3, "Chemical equilibrium", "Construct equilibrium expressions and interpret equilibrium constants and their dependence on temperature.", "equilibrium constants?|equilibrium expressions?|Kc"],
  [3, "Chemical equilibrium", "Apply Le Châtelier’s principle to changes in concentration, pressure and temperature and explain catalyst effects.", "le chatelier|equilibrium shifts?"],
  [3, "Acid–base equilibria", "Identify Brønsted–Lowry acids, bases, conjugate pairs and amphiprotic species.", "bronsted|brønsted|conjugate pairs?|amphiprotic"],
  [3, "Acid–base equilibria", "Relate acid or base strength to ionisation and interpret equilibrium constants for weak species.", "acid dissociation|weak acid equilibr|ionisation constant|Ka and Kb"],
  [3, "Acid–base equilibria", "Calculate pH and relate hydronium and hydroxide concentrations using the ion product of water.", "pH calculations?|ion product of water|hydronium|pOH"],
  [3, "Acid–base equilibria", "Explain buffer action and identify suitable acid–base components.", "buffer solutions?|buffer action"],
  [3, "Acid–base analysis", "Select indicators, interpret titration curves and calculate unknown concentrations.", "titration curves?|indicators?|acid.base titration|volumetric analysis"],
  [3, "Redox reactions", "Assign oxidation numbers, distinguish oxidation and reduction and balance half-equations.", "oxidation numbers?|half.equations?|redox balancing"],
  [3, "Redox reactions", "Use standard reduction potentials to predict reactions and compare oxidants and reductants.", "reduction potentials?|electrochemical series|redox prediction"],
  [3, "Electrochemistry", "Explain galvanic cells, electrode processes and the roles of the external circuit and salt bridge.", "galvanic cells?|voltaic cells?|salt bridge"],
  [3, "Electrochemistry", "Predict products of electrolysis and compare electrolytic and galvanic cells.", "electrolysis|electrolytic cells?"],
  [3, "Electrochemistry", "Apply redox concepts to corrosion and methods of protection.", "corrosion|sacrificial protection"],
  [4, "Organic structure", "Identify functional groups and use systematic names and structural formulae for organic compounds.", "functional groups?|organic nomenclature|iupac naming"],
  [4, "Organic structure", "Distinguish types of isomerism relevant to organic structures.", "structural isomers?|stereoisomers?|geometric isomers?"],
  [4, "Organic properties", "Link functional groups and intermolecular forces to organic boiling points and solubility.", "organic solubility|organic boiling point|intermolecular forces"],
  [4, "Organic reactions", "Predict products and conditions for key substitution and addition reactions.", "substitution reactions?|addition reactions?|alkene reactions?"],
  [4, "Organic reactions", "Represent oxidation of alcohols and reactions of carboxylic acids and their derivatives.", "oxidation of alcohols|carboxylic acids?|alcohol oxidation"],
  [4, "Organic reactions", "Represent ester formation and hydrolysis and identify products and reagents.", "esterification|ester hydrolysis"],
  [4, "Polymers and biomolecules", "Relate monomers to polymer structures and distinguish addition and condensation polymerisation.", "polymerisation|polymerization|monomers?"],
  [4, "Polymers and biomolecules", "Relate functional groups and condensation reactions to the formation and properties of peptides and related biomolecules.", "amino acids?|peptides?|proteins?"],
  [4, "Chemical synthesis", "Plan a synthesis route, select reagents and compare pathways using yield and atom economy.", "chemical synthesis|reaction pathways?|atom economy|percentage yield"],
  [4, "Chemical synthesis", "Evaluate process design choices, including reaction conditions, waste, energy use and safety.", "green chemistry|sustainable chemistry|chemical process design"]
].map(([unit, strand, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'Science', subject: 'Chemistry', pathway: 'ATAR',
  group: 'Chemistry ATAR · Unit ' + unit, strand, statement, terms: new RegExp(terms, 'i')
}));

const biologyPoints = [
  ["Biology", 1, "Ecosystems and biodiversity", "Biodiversity", "Distinguish genetic, species and ecosystem diversity and interpret measures of biodiversity.", "species richness|biodiversity|species evenness"],
  ["Biology", 1, "Ecosystems and biodiversity", "Classification", "Use taxonomic hierarchies, scientific names and keys to classify organisms.", "classification|dichotomous keys?|taxonomy"],
  ["Biology", 1, "Ecosystems and biodiversity", "Ecological relationships", "Explain how abiotic factors and interactions such as competition and predation affect populations.", "abiotic factors?|biotic factors?|competition|predation"],
  ["Biology", 1, "Ecosystems and biodiversity", "Ecosystem energy", "Use food webs and ecological pyramids to trace energy transfer and trophic relationships.", "food webs?|trophic levels?|ecological pyramids?"],
  ["Biology", 1, "Ecosystems and biodiversity", "Matter cycles", "Explain how matter moves through ecosystems in biogeochemical cycles.", "carbon cycle|nitrogen cycle|nutrient cycling"],
  ["Biology", 1, "Ecosystems and biodiversity", "Population change", "Explain how limiting factors and carrying capacity affect population growth.", "carrying capacity|population growth|limiting factors?"],
  ["Biology", 1, "Ecosystems and biodiversity", "Ecological change", "Explain succession, disturbance and changes in species composition.", "ecological succession|primary succession|secondary succession"],
  ["Biology", 1, "Ecosystems and biodiversity", "Conservation", "Evaluate threats to biodiversity and compare conservation strategies.", "habitat fragmentation|conservation strategies|invasive species|biodiversity threats?"],
  ["Biology", 1, "Ecosystems and biodiversity", "Fieldwork", "Use quadrats, transects and population sampling to investigate species abundance and distribution.", "quadrats?|transects?|population sampling"],
  ["Biology", 2, "From single cells to multicellular organisms", "Cells", "Compare prokaryotic and eukaryotic cells and link organelles to functions.", "prokaryot|eukaryot|organelles?"],
  ["Biology", 2, "From single cells to multicellular organisms", "Membranes", "Use the fluid mosaic model to explain selective permeability.", "fluid mosaic|cell membranes?|selective permeability"],
  ["Biology", 2, "From single cells to multicellular organisms", "Transport", "Distinguish diffusion, osmosis, facilitated diffusion and active transport.", "osmosis|facilitated diffusion|active transport"],
  ["Biology", 2, "From single cells to multicellular organisms", "Surface area", "Explain how surface area to volume ratio affects exchange and cell size.", "surface area.{0,18}volume"],
  ["Biology", 2, "From single cells to multicellular organisms", "Enzymes", "Explain enzyme specificity and the effects of temperature and pH on reaction rates.", "enzymes?|enzyme activity|denaturation"],
  ["Biology", 2, "From single cells to multicellular organisms", "Cellular energy", "Compare photosynthesis and cellular respiration as processes that transfer energy.", "photosynthesis|cellular respiration|ATP"],
  ["Biology", 2, "From single cells to multicellular organisms", "Plant systems", "Relate plant exchange and transport to stomata, xylem, phloem and transpiration.", "xylem|phloem|transpiration|stomata"],
  ["Biology", 2, "From single cells to multicellular organisms", "Animal systems", "Explain how specialised surfaces and transport systems support exchange in multicellular animals.", "gas exchange|exchange surfaces?|circulatory systems?"],
  ["Biology", 2, "From single cells to multicellular organisms", "Cell organisation", "Relate specialised cells, tissues and organs to the functions of multicellular organisms.", "cell specialisation|cell specialization|tissues and organs"],
  ["Biology", 3, "Continuity of species", "DNA and protein synthesis", "Describe DNA structure and explain the relationship between genes, transcription, translation and proteins.", "dna structure|transcription|translation|protein synthesis"],
  ["Biology", 3, "Continuity of species", "Cell division", "Compare mitosis and meiosis and explain how meiosis generates variation.", "mitosis|meiosis|crossing over"],
  ["Biology", 3, "Continuity of species", "Inheritance", "Use genetic crosses and pedigrees to predict or interpret patterns of inheritance.", "punnett|pedigrees?|genetic crosses?"],
  ["Biology", 3, "Continuity of species", "Variation", "Explain how mutation and recombination contribute to genetic variation.", "genetic variation|recombination|mutation"],
  ["Biology", 3, "Continuity of species", "Evolution", "Explain changes in allele frequencies through natural selection, genetic drift and gene flow.", "natural selection|genetic drift|gene flow|allele frequenc"],
  ["Biology", 3, "Continuity of species", "Speciation", "Explain reproductive isolation and compare evidence used to infer evolutionary relationships.", "speciation|reproductive isolation|evolutionary evidence|phylogen"],
  ["Biology", 4, "Surviving in a changing environment", "Homeostasis", "Use negative feedback models to explain how organisms regulate internal conditions.", "homeostasis|negative feedback"],
  ["Biology", 4, "Surviving in a changing environment", "Thermoregulation", "Compare behavioural and physiological responses to changes in temperature.", "thermoregulation|ectotherm|endotherm"],
  ["Biology", 4, "Surviving in a changing environment", "Water balance", "Explain adaptations that help organisms maintain water and salt balance.", "osmoregulation|water balance|salt balance"],
  ["Biology", 4, "Surviving in a changing environment", "Disease", "Distinguish infectious and non-infectious disease and interpret patterns of spread.", "infectious disease|non.infectious disease|disease transmission"],
  ["Biology", 4, "Surviving in a changing environment", "Defence", "Compare physical barriers and innate and adaptive immune responses.", "innate immunity|adaptive immunity|immune response"],
  ["Biology", 4, "Surviving in a changing environment", "Disease management", "Explain how vaccination and public health measures reduce disease impacts.", "vaccination|public health|disease prevention"],
  ["Human Biology", 1, "The functioning human body", "Cells and tissues", "Relate cell organelles, specialisation and tissue organisation to functions of the body.", "organelles?|cell specialisation|human tissues?"],
  ["Human Biology", 1, "The functioning human body", "Membrane transport", "Explain diffusion, osmosis and active transport in human cells.", "diffusion|osmosis|active transport"],
  ["Human Biology", 1, "The functioning human body", "Enzymes and metabolism", "Explain enzyme function and factors affecting metabolism and cellular respiration.", "enzymes?|metabolism|cellular respiration"],
  ["Human Biology", 1, "The functioning human body", "Digestion", "Trace digestion and absorption and explain the roles of digestive enzymes.", "digestive systems?|digestive enzymes?|absorption|villi"],
  ["Human Biology", 1, "The functioning human body", "Gas exchange", "Relate ventilation, alveoli and diffusion to gas exchange.", "alveoli|ventilation|gas exchange"],
  ["Human Biology", 1, "The functioning human body", "Circulation", "Explain heart structure, blood flow, blood vessels and the functions of blood components.", "cardiovascular|heart structure|blood vessels?|blood components?"],
  ["Human Biology", 1, "The functioning human body", "Excretion", "Explain filtration, reabsorption and secretion in the nephron.", "nephron|kidneys?|urinary system"],
  ["Human Biology", 1, "The functioning human body", "Movement", "Relate bone, joints and skeletal muscle to body support and movement.", "musculoskeletal|skeletal muscle|joints?"],
  ["Human Biology", 2, "Reproduction and inheritance", "Cell division", "Compare mitosis and meiosis and explain chromosome behaviour in each.", "mitosis|meiosis|chromosomes?"],
  ["Human Biology", 2, "Reproduction and inheritance", "Reproductive systems", "Relate male and female reproductive anatomy to gamete production and transport.", "reproductive systems?|gametogenesis|spermatogenesis|oogenesis"],
  ["Human Biology", 2, "Reproduction and inheritance", "Hormonal regulation", "Explain hormonal regulation of the ovarian and uterine cycles.", "menstrual cycle|ovarian cycle|uterine cycle"],
  ["Human Biology", 2, "Reproduction and inheritance", "Fertilisation and development", "Trace fertilisation, implantation and prenatal development, including the role of the placenta.", "fertili[sz]ation|implantation|placenta|prenatal development"],
  ["Human Biology", 2, "Reproduction and inheritance", "Reproductive health", "Compare contraception and assisted reproductive approaches at a conceptual level.", "contraception|assisted reproduction|IVF"],
  ["Human Biology", 2, "Reproduction and inheritance", "DNA and inheritance", "Relate DNA, genes and chromosomes to protein production and inherited traits.", "dna|transcription|translation"],
  ["Human Biology", 2, "Reproduction and inheritance", "Inheritance patterns", "Use crosses and pedigrees to interpret dominant, recessive and sex-linked inheritance.", "punnett|pedigrees?|sex.linked|inheritance patterns?"],
  ["Human Biology", 3, "Homeostasis and disease", "Nervous system", "Describe nervous system organisation and compare sensory, relay and motor pathways.", "nervous system|neurons?|reflex arcs?"],
  ["Human Biology", 3, "Homeostasis and disease", "Nerve signalling", "Explain action potentials, synapses and neurotransmitter signalling.", "action potential|synapses?|neurotransmitters?"],
  ["Human Biology", 3, "Homeostasis and disease", "Endocrine system", "Relate endocrine glands, hormones and target cells to responses.", "endocrine|hormones?|target cells?"],
  ["Human Biology", 3, "Homeostasis and disease", "Feedback and temperature", "Explain negative feedback and responses to changes in body temperature.", "negative feedback|thermoregulation"],
  ["Human Biology", 3, "Homeostasis and disease", "Glucose regulation", "Explain insulin and glucagon responses and their role in blood glucose regulation.", "blood glucose|insulin|glucagon|diabetes"],
  ["Human Biology", 3, "Homeostasis and disease", "Water balance", "Explain the role of ADH and kidneys in regulating water balance.", "ADH|osmoregulation|water balance"],
  ["Human Biology", 3, "Homeostasis and disease", "Protection against disease", "Distinguish barriers, inflammation and specific immune responses.", "innate immunity|inflammation|immune response"],
  ["Human Biology", 3, "Homeostasis and disease", "Immunity", "Explain roles of lymphocytes, antibodies, immune memory and vaccination.", "lymphocytes?|antibodies|immune memory|vaccination"],
  ["Human Biology", 4, "Human variation and evolution", "Genetic variation", "Explain sources of genetic variation and how inherited variation affects populations.", "genetic variation|mutation|recombination"],
  ["Human Biology", 4, "Human variation and evolution", "Population change", "Use natural selection, genetic drift and gene flow to explain allele-frequency changes.", "natural selection|genetic drift|gene flow|allele frequenc"],
  ["Human Biology", 4, "Human variation and evolution", "Speciation and evidence", "Explain isolation and speciation and evaluate fossil and molecular evidence.", "speciation|fossil record|molecular evidence"],
  ["Human Biology", 4, "Human variation and evolution", "Primate relationships", "Compare primate characteristics and interpret evidence for evolutionary relationships.", "primate characteristics|phylogen|comparative anatomy"],
  ["Human Biology", 4, "Human variation and evolution", "Hominin evolution", "Compare traits such as bipedalism, dentition and cranial capacity across hominins.", "hominins?|bipedalism|cranial capacity|dentition"],
  ["Human Biology", 4, "Human variation and evolution", "Human dispersal", "Evaluate evidence for the origin and dispersal of modern humans and the role of cultural change.", "out of africa|human migration|cultural evolution"]
].map(([subject, unit, title, category, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'Science', subject, pathway: 'ATAR',
  group: subject + ' ATAR · Unit ' + unit, strand: title + ' · ' + category,
  statement, terms: new RegExp(terms, 'i')
}));

const additionalSeniorSciencePoints = [
  ["Chemistry", "General", 1, "Everyday materials", "Classify common materials using physical properties.", "properties of materials|physical properties"],
  ["Chemistry", "General", 1, "Changes of state", "Use the particle model to explain melting, evaporation and condensation.", "changes? of state|particle model"],
  ["Chemistry", "General", 1, "Solubility", "Investigate factors that affect dissolving and interpret observations.", "solubility|dissolving"],
  ["Chemistry", "General", 1, "Everyday reactions", "Distinguish physical and chemical changes and recognise evidence of rusting, cooking and decomposition.", "chemical change|rusting|decomposition"],
  ["Chemistry", "General", 1, "Reaction rates", "Compare how temperature, concentration and other variables affect reaction speed.", "reaction rates?|rates? of reaction"],
  ["Chemistry", "General", 2, "Chemical language", "Interpret symbols and formulae for familiar elements and compounds.", "chemical symbols?|chemical formulae?|elements and compounds"],
  ["Chemistry", "General", 2, "Chemical waste", "Compare options for recycling and disposing of community chemical wastes.", "chemical waste|recycling"],
  ["Chemistry", "General", 2, "Environmental chemistry", "Explain how chemical knowledge supports conservation and environmental management.", "environmental chemistry|resource conservation"],
  ["Chemistry", "General", 3, "Crude oil", "Describe crude oil as a mixture and explain the purpose of fractional distillation.", "crude oil|fractional distillation"],
  ["Chemistry", "General", 3, "Hydrocarbons", "Recognise common hydrocarbons and relate properties to uses as fuels and materials.", "hydrocarbons?|alkanes?|alkenes?"],
  ["Chemistry", "General", 3, "Polymers and waste", "Compare uses of plastics and consider recycling and biodegradable alternatives.", "plastics?|biodegradable|polymer"],
  ["Chemistry", "General", 4, "Metals option", "Test physical and chemical properties of metals and relate them to uses.", "metal properties|metal reactivity"],
  ["Chemistry", "General", 4, "Metals option", "Explain why different extraction and purification methods are used for metals.", "metal extraction|metal purification|ores?"],
  ["Chemistry", "General", 4, "Metals option", "Compare metals and alloys and explain factors that affect corrosion.", "alloys?|corrosion"],
  ["Chemistry", "General", 4, "Biochemistry option", "Relate the structure and functions of carbohydrates and proteins to their roles in the body.", "carbohydrates?|proteins?|biochemistry"],
  ["Chemistry", "General", 4, "Biochemistry option", "Explain the role of ATP in energy transfer during exercise.", "ATP|adenosine triphosphate"],
  ["Chemistry", "General", 4, "Biochemistry option", "Explain how changing conditions affect enzyme activity.", "enzyme activity|enzymes?"],
  ["Human Biology", "General", 1, "Cells", "Relate cell structures and specialised cells to their roles in maintaining life.", "cell structures?|specialised cells?|organelles?"],
  ["Human Biology", "General", 1, "Digestion", "Trace food through the digestive system and identify where nutrients are absorbed.", "digestion|digestive system|nutrient absorption"],
  ["Human Biology", "General", 1, "Musculoskeletal system", "Relate bones, joints and muscles to support and movement.", "musculoskeletal|bones and joints|skeletal muscle"],
  ["Human Biology", "General", 1, "Diet", "Explain how dietary choices influence nutrient supply and body function.", "balanced diet|nutrition|nutrients?"],
  ["Human Biology", "General", 2, "Circulation", "Explain how the heart, vessels and blood transport materials.", "circulatory system|blood vessels?|heart structure"],
  ["Human Biology", "General", 2, "Respiration", "Relate breathing and the structure of the lungs to gas exchange.", "respiratory system|alveoli|gas exchange"],
  ["Human Biology", "General", 2, "Urinary system", "Describe how kidneys remove waste and regulate the composition of body fluids.", "urinary system|kidneys?|nephron"],
  ["Human Biology", "General", 2, "Health monitoring", "Describe how health checks can help prevent or manage medical problems.", "health checks?|blood pressure|health screening"],
  ["Human Biology", "General", 3, "Reproductive systems", "Identify reproductive structures and relate them to fertilisation and implantation.", "reproductive systems?|fertili[sz]ation|implantation"],
  ["Human Biology", "General", 3, "Development", "Describe embryo and foetal development and the role of the placenta.", "foetal development|fetal development|placenta"],
  ["Human Biology", "General", 3, "Reproductive health", "Explain how lifestyle can influence fertility and compare contraception and assisted reproduction at a conceptual level.", "fertility|contraception|assisted reproduction"],
  ["Human Biology", "General", 4, "Disease", "Distinguish disease causes and describe common routes by which infections spread.", "infectious disease|disease transmission"],
  ["Human Biology", "General", 4, "Body defences", "Explain the roles of protective barriers and the immune response.", "body defences?|immune response|immunity"],
  ["Human Biology", "General", 4, "Public health", "Explain how vaccination and coordinated prevention reduce the impact of infectious disease.", "vaccination|public health|disease prevention"],
  ["Earth and Environmental Science", "ATAR", 1, "Earth systems", "Describe interactions between the atmosphere, hydrosphere, biosphere and geosphere.", "earth systems?|geosphere|hydrosphere"],
  ["Earth and Environmental Science", "ATAR", 1, "Matter and energy", "Trace matter cycling and the transfer of energy between Earth’s systems.", "biogeochemical cycles?|carbon cycle|earth energy"],
  ["Earth and Environmental Science", "ATAR", 1, "Earth materials", "Use properties to distinguish minerals and rocks and explain transformations in the rock cycle.", "minerals?|rock cycle|igneous|sedimentary|metamorphic"],
  ["Earth and Environmental Science", "ATAR", 1, "Earth history", "Use relative dating, radiometric evidence and geological records to interpret Earth history.", "geological time|relative dating|radiometric dating"],
  ["Earth and Environmental Science", "ATAR", 2, "Plate tectonics", "Use evidence to explain plate movement and features at different plate boundaries.", "plate tectonics|plate boundaries|continental drift"],
  ["Earth and Environmental Science", "ATAR", 2, "Surface processes", "Explain how weathering, erosion, transportation and deposition shape landforms.", "weathering|erosion|deposition"],
  ["Earth and Environmental Science", "ATAR", 2, "Earth structure", "Interpret evidence about Earth’s internal structure and the processes that drive geological activity.", "earth.s interior|seismic waves?|mantle convection"],
  ["Earth and Environmental Science", "ATAR", 3, "Earth resources", "Distinguish renewable and non-renewable resources and explain factors shaping their distribution.", "renewable resources|non.renewable resources|resource distribution"],
  ["Earth and Environmental Science", "ATAR", 3, "Mineral and energy resources", "Explain how geological processes concentrate useful resources and evaluate extraction impacts.", "ore deposits?|mineral resources?|resource extraction"],
  ["Earth and Environmental Science", "ATAR", 3, "Water and land management", "Evaluate strategies for managing water, soils and other resources sustainably.", "water management|soil management|resource management"],
  ["Earth and Environmental Science", "ATAR", 4, "Earth hazards", "Explain causes and effects of geological hazards and evaluate methods for assessing or reducing risk.", "geological hazards?|earthquake risks?|volcanic hazards?"],
  ["Earth and Environmental Science", "ATAR", 4, "Climate processes", "Explain energy balance, greenhouse effects and natural and human influences on climate.", "greenhouse effect|energy balance|climate forcing"],
  ["Earth and Environmental Science", "ATAR", 4, "Climate evidence and responses", "Interpret evidence of climate change and compare mitigation and adaptation responses.", "climate evidence|climate change|climate adaptation"],
  ["Psychology", "ATAR", 1, "Biological psychology", "Relate brain structures and nervous-system processes to behaviour.", "brain structures?|nervous system|biological psychology"],
  ["Psychology", "ATAR", 1, "Lifespan psychology", "Compare explanations of development and investigate influences across the lifespan.", "lifespan development|developmental psychology|attachment"],
  ["Psychology", "ATAR", 1, "Psychological inquiry", "Identify variables, evaluate study designs and explain ethical requirements for research.", "research methods?|research ethics|independent variable"],
  ["Psychology", "ATAR", 2, "Attitudes", "Describe components and formation of attitudes and examine links to behaviour.", "attitude formation|attitudes and behaviour"],
  ["Psychology", "ATAR", 2, "Stereotypes", "Distinguish stereotypes, prejudice and discrimination and examine social influences on them.", "stereotypes?|prejudice|discrimination"],
  ["Psychology", "ATAR", 2, "Social influence", "Explain and compare conformity, obedience and other ways groups influence behaviour.", "conformity|obedience|social influence"],
  ["Psychology", "ATAR", 3, "Sensation and perception", "Explain roles of sensation, perception and attention in forming memories.", "sensation and perception|selective attention"],
  ["Psychology", "ATAR", 3, "Memory", "Compare models of memory and explain encoding, storage, retrieval and forgetting.", "memory models?|encoding|retrieval|forgetting"],
  ["Psychology", "ATAR", 3, "Learning", "Compare classical conditioning, operant conditioning and observational learning.", "classical conditioning|operant conditioning|observational learning"],
  ["Psychology", "ATAR", 4, "Motivation", "Compare models of motivation and explain influences on goal-directed behaviour.", "motivation|goal setting"],
  ["Psychology", "ATAR", 4, "Stress and sleep", "Explain relationships among stress, sleep and wellbeing.", "stress and sleep|sleep cycles?|stress response"],
  ["Psychology", "ATAR", 4, "Wellbeing", "Evaluate psychological models and evidence-based strategies relating to wellbeing.", "wellbeing|well.being|positive psychology"],
  ["Agricultural Science and Technology", "ATAR", 1, "Syllabus topics", "Intensive and extensive farming", "intensive[\\s-]+and[\\s-]+extensive[\\s-]+farming"],
  ["Agricultural Science and Technology", "ATAR", 1, "Syllabus topics", "Resource conservation in food and fibre production", "resource[\\s-]+conservation[\\s-]+in[\\s-]+food[\\s-]+and[\\s-]+fibre[\\s-]+production"],
  ["Agricultural Science and Technology", "ATAR", 1, "Syllabus topics", "Plant structure and growing media", "plant[\\s-]+structure[\\s-]+and[\\s-]+growing[\\s-]+media"],
  ["Agricultural Science and Technology", "ATAR", 2, "Syllabus topics", "Animal digestion and reproduction", "animal[\\s-]+digestion[\\s-]+and[\\s-]+reproduction"],
  ["Agricultural Science and Technology", "ATAR", 2, "Syllabus topics", "Crop and livestock pest management", "crop[\\s-]+and[\\s-]+livestock[\\s-]+pest[\\s-]+management"],
  ["Agricultural Science and Technology", "ATAR", 2, "Syllabus topics", "Agricultural biosecurity", "agricultural[\\s-]+biosecurity"],
  ["Agricultural Science and Technology", "ATAR", 3, "Syllabus topics", "Food and fibre security", "food[\\s-]+and[\\s-]+fibre[\\s-]+security"],
  ["Agricultural Science and Technology", "ATAR", 3, "Syllabus topics", "Climate adaptation in agriculture", "climate[\\s-]+adaptation[\\s-]+in[\\s-]+agriculture"],
  ["Agricultural Science and Technology", "ATAR", 3, "Syllabus topics", "Plant growth and development", "plant[\\s-]+growth[\\s-]+and[\\s-]+development"],
  ["Agricultural Science and Technology", "ATAR", 4, "Syllabus topics", "Livestock nutrition", "livestock[\\s-]+nutrition"],
  ["Agricultural Science and Technology", "ATAR", 4, "Syllabus topics", "Integrated pest management", "integrated[\\s-]+pest[\\s-]+management"],
  ["Agricultural Science and Technology", "ATAR", 4, "Syllabus topics", "Emerging agricultural technologies", "emerging[\\s-]+agricultural[\\s-]+technologies"],
  ["Animal Production Systems", "General", 1, "Syllabus topics", "Animal enterprises and livestock selection", "animal[\\s-]+enterprises[\\s-]+and[\\s-]+livestock[\\s-]+selection"],
  ["Animal Production Systems", "General", 1, "Syllabus topics", "Animal growth and development", "animal[\\s-]+growth[\\s-]+and[\\s-]+development"],
  ["Animal Production Systems", "General", 1, "Syllabus topics", "Livestock nutrition and welfare", "livestock[\\s-]+nutrition[\\s-]+and[\\s-]+welfare"],
  ["Animal Production Systems", "General", 2, "Syllabus topics", "Animal physiology", "animal[\\s-]+physiology"],
  ["Animal Production Systems", "General", 2, "Syllabus topics", "Feed requirements and stocking rates", "feed[\\s-]+requirements[\\s-]+and[\\s-]+stocking[\\s-]+rates"],
  ["Animal Production Systems", "General", 2, "Syllabus topics", "Natural resource stewardship", "natural[\\s-]+resource[\\s-]+stewardship"],
  ["Animal Production Systems", "General", 3, "Syllabus topics", "Livestock digestive systems", "livestock[\\s-]+digestive[\\s-]+systems"],
  ["Animal Production Systems", "General", 3, "Syllabus topics", "Feed rations and animal condition", "feed[\\s-]+rations[\\s-]+and[\\s-]+animal[\\s-]+condition"],
  ["Animal Production Systems", "General", 3, "Syllabus topics", "Animal production marketing", "animal[\\s-]+production[\\s-]+marketing"],
  ["Animal Production Systems", "General", 4, "Syllabus topics", "Breeding cycles and programs", "breeding[\\s-]+cycles[\\s-]+and[\\s-]+programs"],
  ["Animal Production Systems", "General", 4, "Syllabus topics", "Livestock genetics", "livestock[\\s-]+genetics"],
  ["Animal Production Systems", "General", 4, "Syllabus topics", "Sustainable livestock production", "sustainable[\\s-]+livestock[\\s-]+production"],
  ["Aviation", "ATAR", 1, "Syllabus topics", "Lift, drag and aircraft stability", "lift,[\\s-]+drag[\\s-]+and[\\s-]+aircraft[\\s-]+stability"],
  ["Aviation", "ATAR", 1, "Syllabus topics", "Aircraft controls and flight instruments", "aircraft[\\s-]+controls[\\s-]+and[\\s-]+flight[\\s-]+instruments"],
  ["Aviation", "ATAR", 1, "Syllabus topics", "Weather, maps and navigation", "weather,[\\s-]+maps[\\s-]+and[\\s-]+navigation"],
  ["Aviation", "ATAR", 2, "Syllabus topics", "Aircraft piston engines", "aircraft[\\s-]+piston[\\s-]+engines"],
  ["Aviation", "ATAR", 2, "Syllabus topics", "Fixed-pitch propellers and aircraft systems", "fixed[-\\s]+pitch[\\s-]+propellers[\\s-]+and[\\s-]+aircraft[\\s-]+systems"],
  ["Aviation", "ATAR", 2, "Syllabus topics", "Aircraft performance and mass balance", "aircraft[\\s-]+performance[\\s-]+and[\\s-]+mass[\\s-]+balance"],
  ["Aviation", "ATAR", 3, "Syllabus topics", "Rotary-wing aerodynamics", "rotary[-\\s]+wing[\\s-]+aerodynamics"],
  ["Aviation", "ATAR", 3, "Syllabus topics", "Visual navigation and flight planning", "visual[\\s-]+navigation[\\s-]+and[\\s-]+flight[\\s-]+planning"],
  ["Aviation", "ATAR", 3, "Syllabus topics", "Aviation meteorology and safety management", "aviation[\\s-]+meteorology[\\s-]+and[\\s-]+safety[\\s-]+management"],
  ["Aviation", "ATAR", 4, "Syllabus topics", "Turbine engines and propeller design", "turbine[\\s-]+engines[\\s-]+and[\\s-]+propeller[\\s-]+design"],
  ["Aviation", "ATAR", 4, "Syllabus topics", "Aircraft performance charts", "aircraft[\\s-]+performance[\\s-]+charts"],
  ["Aviation", "ATAR", 4, "Syllabus topics", "Cockpit displays and navigation systems", "cockpit[\\s-]+displays[\\s-]+and[\\s-]+navigation[\\s-]+systems"],
  ["Aviation", "General", 1, "Syllabus topics", "Aircraft types and roles", "aircraft[\\s-]+types[\\s-]+and[\\s-]+roles"],
  ["Aviation", "General", 1, "Syllabus topics", "Flight forces and stability", "flight[\\s-]+forces[\\s-]+and[\\s-]+stability"],
  ["Aviation", "General", 1, "Syllabus topics", "Flight instruments and compass principles", "flight[\\s-]+instruments[\\s-]+and[\\s-]+compass[\\s-]+principles"],
  ["Aviation", "General", 2, "Syllabus topics", "Aircraft engines and systems", "aircraft[\\s-]+engines[\\s-]+and[\\s-]+systems"],
  ["Aviation", "General", 2, "Syllabus topics", "Performance and balance charts", "performance[\\s-]+and[\\s-]+balance[\\s-]+charts"],
  ["Aviation", "General", 2, "Syllabus topics", "Aviation radios and communication", "aviation[\\s-]+radios[\\s-]+and[\\s-]+communication"],
  ["Aviation", "General", 3, "Syllabus topics", "Aerodynamics and maps", "aerodynamics[\\s-]+and[\\s-]+maps"],
  ["Aviation", "General", 3, "Syllabus topics", "Visual navigation", "visual[\\s-]+navigation"],
  ["Aviation", "General", 3, "Syllabus topics", "Weather and aviation safety", "weather[\\s-]+and[\\s-]+aviation[\\s-]+safety"],
  ["Aviation", "General", 4, "Syllabus topics", "Rotary-wing and turbine principles", "rotary[-\\s]+wing[\\s-]+and[\\s-]+turbine[\\s-]+principles"],
  ["Aviation", "General", 4, "Syllabus topics", "Propeller operation", "propeller[\\s-]+operation"],
  ["Aviation", "General", 4, "Syllabus topics", "Aircraft performance and cockpit displays", "aircraft[\\s-]+performance[\\s-]+and[\\s-]+cockpit[\\s-]+displays"],
  ["Engineering Studies", "ATAR", 1, "Syllabus topics", "Design briefs and research", "design[\\s-]+briefs[\\s-]+and[\\s-]+research"],
  ["Engineering Studies", "ATAR", 1, "Syllabus topics", "Concept drawings and materials", "concept[\\s-]+drawings[\\s-]+and[\\s-]+materials"],
  ["Engineering Studies", "ATAR", 1, "Syllabus topics", "Prototype selection and planning", "prototype[\\s-]+selection[\\s-]+and[\\s-]+planning"],
  ["Engineering Studies", "ATAR", 2, "Syllabus topics", "Project production", "project[\\s-]+production"],
  ["Engineering Studies", "ATAR", 2, "Syllabus topics", "Engineering theory and product behaviour", "engineering[\\s-]+theory[\\s-]+and[\\s-]+product[\\s-]+behaviour"],
  ["Engineering Studies", "ATAR", 2, "Syllabus topics", "Testing and evaluation", "testing[\\s-]+and[\\s-]+evaluation"],
  ["Engineering Studies", "ATAR", 3, "Syllabus topics", "Major project design brief", "major[\\s-]+project[\\s-]+design[\\s-]+brief"],
  ["Engineering Studies", "ATAR", 3, "Syllabus topics", "Engineering materials and components", "engineering[\\s-]+materials[\\s-]+and[\\s-]+components"],
  ["Engineering Studies", "ATAR", 3, "Syllabus topics", "Modelling and analysing concepts", "modelling[\\s-]+and[\\s-]+analysing[\\s-]+concepts"],
  ["Engineering Studies", "ATAR", 4, "Syllabus topics", "Project manufacture and refinement", "project[\\s-]+manufacture[\\s-]+and[\\s-]+refinement"],
  ["Engineering Studies", "ATAR", 4, "Syllabus topics", "Applying core and specialist theory", "applying[\\s-]+core[\\s-]+and[\\s-]+specialist[\\s-]+theory"],
  ["Engineering Studies", "ATAR", 4, "Syllabus topics", "Performance testing and evaluation", "performance[\\s-]+testing[\\s-]+and[\\s-]+evaluation"],
  ["Engineering Studies", "General", 1, "Syllabus topics", "Interpreting design briefs", "interpreting[\\s-]+design[\\s-]+briefs"],
  ["Engineering Studies", "General", 1, "Syllabus topics", "Concept development and communication", "concept[\\s-]+development[\\s-]+and[\\s-]+communication"],
  ["Engineering Studies", "General", 1, "Syllabus topics", "Core and specialist engineering theory", "core[\\s-]+and[\\s-]+specialist[\\s-]+engineering[\\s-]+theory"],
  ["Engineering Studies", "General", 2, "Syllabus topics", "Automation", "automation"],
  ["Engineering Studies", "General", 2, "Syllabus topics", "Technical innovation and impacts", "technical[\\s-]+innovation[\\s-]+and[\\s-]+impacts"],
  ["Engineering Studies", "General", 2, "Syllabus topics", "Design and prototype development", "design[\\s-]+and[\\s-]+prototype[\\s-]+development"],
  ["Engineering Studies", "General", 3, "Syllabus topics", "Energy sources and transformations", "energy[\\s-]+sources[\\s-]+and[\\s-]+transformations"],
  ["Engineering Studies", "General", 3, "Syllabus topics", "Student-developed design briefs", "student[-\\s]+developed[\\s-]+design[\\s-]+briefs"],
  ["Engineering Studies", "General", 3, "Syllabus topics", "Engineering project development", "engineering[\\s-]+project[\\s-]+development"],
  ["Engineering Studies", "General", 4, "Syllabus topics", "Product function and specialist theory", "product[\\s-]+function[\\s-]+and[\\s-]+specialist[\\s-]+theory"],
  ["Engineering Studies", "General", 4, "Syllabus topics", "Product obsolescence", "product[\\s-]+obsolescence"],
  ["Engineering Studies", "General", 4, "Syllabus topics", "Project refinement and evaluation", "project[\\s-]+refinement[\\s-]+and[\\s-]+evaluation"],
  ["Marine and Maritime Studies", "ATAR", 1, "Syllabus topics", "Seawater properties and WA ecosystems", "seawater[\\s-]+properties[\\s-]+and[\\s-]+wa[\\s-]+ecosystems"],
  ["Marine and Maritime Studies", "ATAR", 1, "Syllabus topics", "Hull design", "hull[\\s-]+design"],
  ["Marine and Maritime Studies", "ATAR", 1, "Syllabus topics", "Maritime exploration and archaeology", "maritime[\\s-]+exploration[\\s-]+and[\\s-]+archaeology"],
  ["Marine and Maritime Studies", "ATAR", 2, "Syllabus topics", "Marine matter cycles and interdependence", "marine[\\s-]+matter[\\s-]+cycles[\\s-]+and[\\s-]+interdependence"],
  ["Marine and Maritime Studies", "ATAR", 2, "Syllabus topics", "Ocean and atmospheric circulation", "ocean[\\s-]+and[\\s-]+atmospheric[\\s-]+circulation"],
  ["Marine and Maritime Studies", "ATAR", 2, "Syllabus topics", "Fisheries and shipwreck heritage", "fisheries[\\s-]+and[\\s-]+shipwreck[\\s-]+heritage"],
  ["Marine and Maritime Studies", "ATAR", 3, "Syllabus topics", "Plankton and coral communities", "plankton[\\s-]+and[\\s-]+coral[\\s-]+communities"],
  ["Marine and Maritime Studies", "ATAR", 3, "Syllabus topics", "Water quality and fisheries impacts", "water[\\s-]+quality[\\s-]+and[\\s-]+fisheries[\\s-]+impacts"],
  ["Marine and Maritime Studies", "ATAR", 3, "Syllabus topics", "Shipwreck location and artefact conservation", "shipwreck[\\s-]+location[\\s-]+and[\\s-]+artefact[\\s-]+conservation"],
  ["Marine and Maritime Studies", "ATAR", 4, "Syllabus topics", "Climate effects and coastal erosion", "climate[\\s-]+effects[\\s-]+and[\\s-]+coastal[\\s-]+erosion"],
  ["Marine and Maritime Studies", "ATAR", 4, "Syllabus topics", "Coastal engineering and marine management", "coastal[\\s-]+engineering[\\s-]+and[\\s-]+marine[\\s-]+management"],
  ["Marine and Maritime Studies", "ATAR", 4, "Syllabus topics", "Batavia maritime history", "batavia[\\s-]+maritime[\\s-]+history"],
  ["Marine and Maritime Studies", "General", 1, "Syllabus topics", "Water testing", "water[\\s-]+testing"],
  ["Marine and Maritime Studies", "General", 1, "Syllabus topics", "Tides, waves and WA currents", "tides,[\\s-]+waves[\\s-]+and[\\s-]+wa[\\s-]+currents"],
  ["Marine and Maritime Studies", "General", 1, "Syllabus topics", "WA fisheries management", "wa[\\s-]+fisheries[\\s-]+management"],
  ["Marine and Maritime Studies", "General", 2, "Syllabus topics", "Ocean zones and adaptations", "ocean[\\s-]+zones[\\s-]+and[\\s-]+adaptations"],
  ["Marine and Maritime Studies", "General", 2, "Syllabus topics", "Classification and marine food webs", "classification[\\s-]+and[\\s-]+marine[\\s-]+food[\\s-]+webs"],
  ["Marine and Maritime Studies", "General", 2, "Syllabus topics", "Marine parks and sanctuary zones", "marine[\\s-]+parks[\\s-]+and[\\s-]+sanctuary[\\s-]+zones"],
  ["Marine and Maritime Studies", "General", 3, "Syllabus topics", "Estuaries and mangroves", "estuaries[\\s-]+and[\\s-]+mangroves"],
  ["Marine and Maritime Studies", "General", 3, "Syllabus topics", "Coral reefs and seagrass meadows", "coral[\\s-]+reefs[\\s-]+and[\\s-]+seagrass[\\s-]+meadows"],
  ["Marine and Maritime Studies", "General", 3, "Syllabus topics", "Aquaculture and fisheries", "aquaculture[\\s-]+and[\\s-]+fisheries"],
  ["Marine and Maritime Studies", "General", 4, "Syllabus topics", "Ocean circulation and climate change", "ocean[\\s-]+circulation[\\s-]+and[\\s-]+climate[\\s-]+change"],
  ["Marine and Maritime Studies", "General", 4, "Syllabus topics", "Coastal erosion and coastal engineering", "coastal[\\s-]+erosion[\\s-]+and[\\s-]+coastal[\\s-]+engineering"],
  ["Marine and Maritime Studies", "General", 4, "Syllabus topics", "Marine tourism and ecotourism", "marine[\\s-]+tourism[\\s-]+and[\\s-]+ecotourism"],
  ["Plant Production Systems", "General", 1, "Syllabus topics", "Plant structures and processes", "plant[\\s-]+structures[\\s-]+and[\\s-]+processes"],
  ["Plant Production Systems", "General", 1, "Syllabus topics", "WA crops and plant enterprises", "wa[\\s-]+crops[\\s-]+and[\\s-]+plant[\\s-]+enterprises"],
  ["Plant Production Systems", "General", 1, "Syllabus topics", "Safe use of equipment", "safe[\\s-]+use[\\s-]+of[\\s-]+equipment"],
  ["Plant Production Systems", "General", 2, "Syllabus topics", "Optimum growing conditions", "optimum[\\s-]+growing[\\s-]+conditions"],
  ["Plant Production Systems", "General", 2, "Syllabus topics", "Market specifications and profit", "market[\\s-]+specifications[\\s-]+and[\\s-]+profit"],
  ["Plant Production Systems", "General", 2, "Syllabus topics", "Production calendars and resources", "production[\\s-]+calendars[\\s-]+and[\\s-]+resources"],
  ["Plant Production Systems", "General", 3, "Syllabus topics", "Plant growth and marketable products", "plant[\\s-]+growth[\\s-]+and[\\s-]+marketable[\\s-]+products"],
  ["Plant Production Systems", "General", 3, "Syllabus topics", "Soils and plant nutrition", "soils[\\s-]+and[\\s-]+plant[\\s-]+nutrition"],
  ["Plant Production Systems", "General", 3, "Syllabus topics", "Sustainable pest management", "sustainable[\\s-]+pest[\\s-]+management"],
  ["Plant Production Systems", "General", 4, "Syllabus topics", "Fertiliser and soil management", "fertiliser[\\s-]+and[\\s-]+soil[\\s-]+management"],
  ["Plant Production Systems", "General", 4, "Syllabus topics", "Plant breeding and genetics", "plant[\\s-]+breeding[\\s-]+and[\\s-]+genetics"],
  ["Plant Production Systems", "General", 4, "Syllabus topics", "Sustainable production risks", "sustainable[\\s-]+production[\\s-]+risks"],
  ["Psychology", "General", 1, "Syllabus topics", "Personality theories", "personality[\\s-]+theories"],
  ["Psychology", "General", 1, "Syllabus topics", "Intelligence and cultural influences", "intelligence[\\s-]+and[\\s-]+cultural[\\s-]+influences"],
  ["Psychology", "General", 1, "Syllabus topics", "Environmental influences on behaviour", "environmental[\\s-]+influences[\\s-]+on[\\s-]+behaviour"],
  ["Psychology", "General", 2, "Syllabus topics", "Brain structures and behaviour", "brain[\\s-]+structures[\\s-]+and[\\s-]+behaviour"],
  ["Psychology", "General", 2, "Syllabus topics", "Heredity and environmental influences", "heredity[\\s-]+and[\\s-]+environmental[\\s-]+influences"],
  ["Psychology", "General", 2, "Syllabus topics", "Lifespan development and Erikson", "lifespan[\\s-]+development[\\s-]+and[\\s-]+erikson"],
  ["Psychology", "General", 3, "Syllabus topics", "Learning theories and behaviour", "learning[\\s-]+theories[\\s-]+and[\\s-]+behaviour"],
  ["Psychology", "General", 3, "Syllabus topics", "Personality, motivation and performance", "personality,[\\s-]+motivation[\\s-]+and[\\s-]+performance"],
  ["Psychology", "General", 3, "Syllabus topics", "Consciousness, sensation and perception", "consciousness,[\\s-]+sensation[\\s-]+and[\\s-]+perception"],
  ["Psychology", "General", 4, "Syllabus topics", "Cerebral lobes and brain imaging", "cerebral[\\s-]+lobes[\\s-]+and[\\s-]+brain[\\s-]+imaging"],
  ["Psychology", "General", 4, "Syllabus topics", "Piaget and Kohlberg", "piaget[\\s-]+and[\\s-]+kohlberg"],
  ["Psychology", "General", 4, "Syllabus topics", "Conformity, prejudice and the bystander effect", "conformity,[\\s-]+prejudice[\\s-]+and[\\s-]+the[\\s-]+bystander[\\s-]+effect"],
  ["Science in Practice", "General", 1, "Syllabus topics", "Scientific questions and variables", "scientific[\\s-]+questions[\\s-]+and[\\s-]+variables"],
  ["Science in Practice", "General", 1, "Syllabus topics", "Safe practical work", "safe[\\s-]+practical[\\s-]+work"],
  ["Science in Practice", "General", 1, "Syllabus topics", "Recording observations and measurements", "recording[\\s-]+observations[\\s-]+and[\\s-]+measurements"],
  ["Science in Practice", "General", 2, "Syllabus topics", "Fair testing and evidence", "fair[\\s-]+testing[\\s-]+and[\\s-]+evidence"],
  ["Science in Practice", "General", 2, "Syllabus topics", "Workplace health and safety", "workplace[\\s-]+health[\\s-]+and[\\s-]+safety"],
  ["Science in Practice", "General", 2, "Syllabus topics", "Interpreting results", "interpreting[\\s-]+results"],
  ["Science in Practice", "General", 3, "Syllabus topics", "Planning and evaluating an investigation", "planning[\\s-]+and[\\s-]+evaluating[\\s-]+an[\\s-]+investigation"],
  ["Science in Practice", "General", 3, "Syllabus topics", "Workplace risk assessment", "workplace[\\s-]+risk[\\s-]+assessment"],
  ["Science in Practice", "General", 3, "Syllabus topics", "Scientific literacy and communication", "scientific[\\s-]+literacy[\\s-]+and[\\s-]+communication"],
  ["Science in Practice", "General", 4, "Syllabus topics", "Applying science in a selected context", "applying[\\s-]+science[\\s-]+in[\\s-]+a[\\s-]+selected[\\s-]+context"],
  ["Science in Practice", "General", 4, "Syllabus topics", "Analysing data and drawing conclusions", "analysing[\\s-]+data[\\s-]+and[\\s-]+drawing[\\s-]+conclusions"],
  ["Science in Practice", "General", 4, "Syllabus topics", "Evaluating evidence and communicating findings", "evaluating[\\s-]+evidence[\\s-]+and[\\s-]+communicating[\\s-]+findings"]
].map(([subject, pathway, unit, strand, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'Science', subject, pathway,
  group: subject + ' ' + pathway + ' · Unit ' + unit, strand, statement, terms: new RegExp(terms, 'i')
}));

const healthAndPhysicalEducationPoints = [
  [7, "Personal, social and community health", "Personal identity and change", "Use self-talk and help-seeking strategies to manage transitions and explain changes associated with puberty.", "self.talk|transition to secondary|puberty"],
  [7, "Personal, social and community health", "Staying safe", "Find reliable health information and practise protective behaviours, online safety and help-seeking.", "online safety|protective behaviours?|help.seeking"],
  [7, "Personal, social and community health", "Staying safe", "Practise assertive communication when asking for, giving or declining consent.", "consent|assertive communication"],
  [7, "Personal, social and community health", "Healthy and active communities", "Make informed health choices and explain preventive health practices and the benefits of recreation.", "preventive health|health choices|benefits of physical activity"],
  [7, "Personal, social and community health", "Healthy and active communities", "Explain how media and influential people shape attitudes and behaviour.", "media influence|influencers?"],
  [7, "Personal, social and community health", "Interacting with others", "Explain how relationships, empathy and gender stereotypes affect wellbeing and decisions.", "empathy|respectful relationships|gender stereotypes"],
  [7, "Personal, social and community health", "Interacting with others", "Recognise factors that influence emotions and behaviour.", "emotional responses?|emotional regulation"],
  [7, "Movement and physical activity", "Movement skills", "Apply movement sequences, tactics for creating space and physical activity in natural settings.", "movement sequences?|creating space|outdoor activity"],
  [7, "Movement and physical activity", "Understanding movement", "Explain benefits of regular activity and identify ways to increase participation.", "physical activity levels?|fitness benefits|active lifestyle"],
  [7, "Movement and physical activity", "Interpersonal skills", "Use communication to support team cohesion, leadership, inclusion and fair play.", "team cohesion|fair play|inclusion in sport"],
  [8, "Personal, social and community health", "Personal identity and change", "Use strategies for managing transitions and examine how feelings and attractions form part of identity.", "life transitions?|sexual identity|managing change"],
  [8, "Personal, social and community health", "Staying safe", "Identify credible health information and strategies for maintaining wellbeing across settings.", "credible health information|health literacy|wellbeing strategies"],
  [8, "Personal, social and community health", "Staying safe", "Explain influences on substance-use decisions and practise responding to pressure.", "peer pressure|substance use|refusal skills"],
  [8, "Personal, social and community health", "Staying safe", "Practise assertive communication about consent.", "consent|assertive communication"],
  [8, "Personal, social and community health", "Healthy and active communities", "Explain the benefits of diversity and inclusion and examine youth health-promotion initiatives.", "diversity and inclusion|health promotion"],
  [8, "Personal, social and community health", "Interacting with others", "Manage changing relationships and examine the impacts of bullying, harassment, power and coercion.", "bullying|harassment|coercion|changing relationships"],
  [8, "Personal, social and community health", "Interacting with others", "Explain personal, social and cultural influences on emotions and behaviour.", "emotional responses?|cultural influences"],
  [8, "Movement and physical activity", "Movement skills", "Perform sequences with balance and stability and select tactics for different environments.", "balance and stability|movement sequences?|movement tactics"],
  [8, "Movement and physical activity", "Understanding movement", "Measure heart rate and breathing during activity and compare ways to improve wellbeing through recreation.", "heart rate|breathing rate|active recreation"],
  [8, "Movement and physical activity", "Interpersonal skills", "Respond to group cues and modify rules or equipment to improve safety, fairness and inclusion.", "team communication|modifying rules|inclusive games"],
  [9, "Personal, social and community health", "Personal identity and change", "Analyse influences on identity and adolescent health and apply strategies for transitions.", "personal identity|adolescent health|life transitions?"],
  [9, "Personal, social and community health", "Staying safe", "Evaluate online health information and practise refusal, assertiveness and contingency planning.", "reliable health information|refusal skills|contingency plans?"],
  [9, "Personal, social and community health", "Staying safe", "Communicate choices, needs and consent in respectful relationships.", "consent|respectful relationships"],
  [9, "Personal, social and community health", "Healthy and active communities", "Examine outside influences on sexual health, substance use and risk-taking and their effects on communities.", "sexual health|substance use|risk.taking"],
  [9, "Personal, social and community health", "Interacting with others", "Identify how respectful relationships help prevent abuse and practise resolving conflict and managing emotions.", "conflict resolution|emotional regulation|respectful relationships"],
  [9, "Movement and physical activity", "Movement skills", "Improve speed, accuracy, efficiency and complexity, and test tactics in challenging movement situations.", "movement accuracy|movement efficiency|sport tactics"],
  [9, "Movement and physical activity", "Understanding movement", "Assess flexibility, strength, balance and endurance and use activities to improve fitness and wellbeing.", "fitness testing|flexibility|muscular strength|endurance"],
  [9, "Movement and physical activity", "Interpersonal skills", "Apply leadership, teamwork, motivation, ethical decisions and fair play.", "sports leadership|teamwork|fair play|team motivation"],
  [10, "Personal, social and community health", "Personal identity and change", "Analyse how social and cultural influences shape identity and health behaviour.", "personal identity|social influences|health behaviours?"],
  [10, "Personal, social and community health", "Staying safe", "Evaluate health claims about substances, body image, food, roads and relationships.", "body image|road safety|processed foods?|health claims"],
  [10, "Personal, social and community health", "Staying safe", "Practise risk-management, emergency responses and communication about consent.", "emergency response|risk management|consent"],
  [10, "Personal, social and community health", "Healthy and active communities", "Evaluate health services and promotion and explain how social, economic and environmental factors affect health.", "health promotion|health services|health determinants?"],
  [10, "Personal, social and community health", "Interacting with others", "Apply skills for respectful relationships and explain influences on sexual health and emotional responses.", "respectful relationships|sexual health|emotional regulation"],
  [10, "Movement and physical activity", "Movement skills", "Transfer complex movement skills between activities and evaluate tactical responses to changing conditions.", "skill transfer|movement strategies|sport tactics"],
  [10, "Movement and physical activity", "Understanding movement", "Measure perceived exertion and develop a personal plan for sustained physical activity.", "perceived exertion|fitness plan|activity plan"],
  [10, "Movement and physical activity", "Interpersonal skills", "Improve team performance through participation management and ethical application of rules.", "team performance|officiating|fair play"]
].map(([year, group, strand, statement, terms]) => ({
  year, area: 'Health and Physical Education', group, strand, statement, terms: new RegExp(terms, 'i')
}));

const seniorHealthAndPhysicalEducationPoints = [
  ["Physical Education Studies", "ATAR", 1, "Functional anatomy", "functional[\\s-]+anatomy"],
  ["Physical Education Studies", "ATAR", 1, "Physiological responses to exercise", "physiological[\\s-]+responses[\\s-]+to[\\s-]+exercise"],
  ["Physical Education Studies", "ATAR", 1, "Skill and tactics", "skill[\\s-]+and[\\s-]+tactics"],
  ["Physical Education Studies", "ATAR", 2, "Biomechanics", "biomechanics"],
  ["Physical Education Studies", "ATAR", 2, "Movement analysis and feedback", "movement[\\s-]+analysis[\\s-]+and[\\s-]+feedback"],
  ["Physical Education Studies", "ATAR", 2, "Sport psychology", "sport[\\s-]+psychology"],
  ["Physical Education Studies", "ATAR", 3, "Functional anatomy and movement", "functional[\\s-]+anatomy[\\s-]+and[\\s-]+movement"],
  ["Physical Education Studies", "ATAR", 3, "Energy systems and training", "energy[\\s-]+systems[\\s-]+and[\\s-]+training"],
  ["Physical Education Studies", "ATAR", 3, "Motor learning", "motor[\\s-]+learning"],
  ["Physical Education Studies", "ATAR", 4, "Applied biomechanics", "applied[\\s-]+biomechanics"],
  ["Physical Education Studies", "ATAR", 4, "Psychological factors in performance", "psychological[\\s-]+factors[\\s-]+in[\\s-]+performance"],
  ["Physical Education Studies", "ATAR", 4, "Performance evaluation", "performance[\\s-]+evaluation"],
  ["Physical Education Studies", "General", 1, "Anatomy and physical activity", "anatomy[\\s-]+and[\\s-]+physical[\\s-]+activity"],
  ["Physical Education Studies", "General", 1, "Physiology and physical performance", "physiology[\\s-]+and[\\s-]+physical[\\s-]+performance"],
  ["Physical Education Studies", "General", 1, "Movement skills", "movement[\\s-]+skills"],
  ["Physical Education Studies", "General", 2, "Body responses to physical activity", "body[\\s-]+responses[\\s-]+to[\\s-]+physical[\\s-]+activity"],
  ["Physical Education Studies", "General", 2, "Individual performance", "individual[\\s-]+performance"],
  ["Physical Education Studies", "General", 2, "Team performance", "team[\\s-]+performance"],
  ["Physical Education Studies", "General", 3, "Movement and motor learning", "movement[\\s-]+and[\\s-]+motor[\\s-]+learning"],
  ["Physical Education Studies", "General", 3, "Biomechanics and functional anatomy", "biomechanics[\\s-]+and[\\s-]+functional[\\s-]+anatomy"],
  ["Physical Education Studies", "General", 3, "Exercise physiology and psychology", "exercise[\\s-]+physiology[\\s-]+and[\\s-]+psychology"],
  ["Physical Education Studies", "General", 4, "Movement competency", "movement[\\s-]+competency"],
  ["Physical Education Studies", "General", 4, "Training principles and nutrition", "training[\\s-]+principles[\\s-]+and[\\s-]+nutrition"],
  ["Physical Education Studies", "General", 4, "Goal setting", "goal[\\s-]+setting"],
  ["Health Studies", "ATAR", 1, "Determinants of health", "determinants[\\s-]+of[\\s-]+health"],
  ["Health Studies", "ATAR", 1, "Health promotion", "health[\\s-]+promotion"],
  ["Health Studies", "ATAR", 1, "Attitudes and health decisions", "attitudes[\\s-]+and[\\s-]+health[\\s-]+decisions"],
  ["Health Studies", "ATAR", 2, "Community development", "community[\\s-]+development"],
  ["Health Studies", "ATAR", 2, "Community participation in health", "community[\\s-]+participation[\\s-]+in[\\s-]+health"],
  ["Health Studies", "ATAR", 2, "Health priority areas", "health[\\s-]+priority[\\s-]+areas"],
  ["Health Studies", "ATAR", 3, "Population health disparities", "population[\\s-]+health[\\s-]+disparities"],
  ["Health Studies", "ATAR", 3, "Social justice in health", "social[\\s-]+justice[\\s-]+in[\\s-]+health"],
  ["Health Studies", "ATAR", 3, "Health promotion models", "health[\\s-]+promotion[\\s-]+models"],
  ["Health Studies", "ATAR", 4, "Global health inequities", "global[\\s-]+health[\\s-]+inequities"],
  ["Health Studies", "ATAR", 4, "Social determinants of health", "social[\\s-]+determinants[\\s-]+of[\\s-]+health"],
  ["Health Studies", "ATAR", 4, "Barriers to better health", "barriers[\\s-]+to[\\s-]+better[\\s-]+health"],
  ["Health Studies", "General", 1, "Personal health and wellbeing", "personal[\\s-]+health[\\s-]+and[\\s-]+wellbeing"],
  ["Health Studies", "General", 1, "Health goals and action plans", "health[\\s-]+goals[\\s-]+and[\\s-]+action[\\s-]+plans"],
  ["Health Studies", "General", 1, "Consumer health", "consumer[\\s-]+health"],
  ["Health Studies", "General", 2, "Health determinants", "health[\\s-]+determinants"],
  ["Health Studies", "General", 2, "Prevention and health decisions", "prevention[\\s-]+and[\\s-]+health[\\s-]+decisions"],
  ["Health Studies", "General", 2, "Personal and community health", "personal[\\s-]+and[\\s-]+community[\\s-]+health"],
  ["Health Studies", "General", 3, "Health promotion frameworks", "health[\\s-]+promotion[\\s-]+frameworks"],
  ["Health Studies", "General", 3, "Behaviour change", "behaviour[\\s-]+change"],
  ["Health Studies", "General", 3, "Health literacy", "health[\\s-]+literacy"],
  ["Health Studies", "General", 4, "Community participation and empowerment", "community[\\s-]+participation[\\s-]+and[\\s-]+empowerment"],
  ["Health Studies", "General", 4, "Chronic conditions", "chronic[\\s-]+conditions"],
  ["Health Studies", "General", 4, "Health social marketing", "health[\\s-]+social[\\s-]+marketing"],
  ["Outdoor Education", "ATAR", 1, "Short expeditions", "short[\\s-]+expeditions"],
  ["Outdoor Education", "ATAR", 1, "Outdoor leadership and decision-making", "outdoor[\\s-]+leadership[\\s-]+and[\\s-]+decision\\-making"],
  ["Outdoor Education", "ATAR", 1, "Responsibilities in the outdoors", "responsibilities[\\s-]+in[\\s-]+the[\\s-]+outdoors"],
  ["Outdoor Education", "ATAR", 2, "Expedition planning", "expedition[\\s-]+planning"],
  ["Outdoor Education", "ATAR", 2, "Navigation and roping", "navigation[\\s-]+and[\\s-]+roping"],
  ["Outdoor Education", "ATAR", 2, "Outdoor independence and fitness", "outdoor[\\s-]+independence[\\s-]+and[\\s-]+fitness"],
  ["Outdoor Education", "ATAR", 3, "Risk assessment and emergency response", "risk[\\s-]+assessment[\\s-]+and[\\s-]+emergency[\\s-]+response"],
  ["Outdoor Education", "ATAR", 3, "Logistics for extended expeditions", "logistics[\\s-]+for[\\s-]+extended[\\s-]+expeditions"],
  ["Outdoor Education", "ATAR", 3, "Outdoor program development", "outdoor[\\s-]+program[\\s-]+development"],
  ["Outdoor Education", "ATAR", 4, "Facilitating outdoor experiences", "facilitating[\\s-]+outdoor[\\s-]+experiences"],
  ["Outdoor Education", "ATAR", 4, "Outdoor instruction and group needs", "outdoor[\\s-]+instruction[\\s-]+and[\\s-]+group[\\s-]+needs"],
  ["Outdoor Education", "ATAR", 4, "Outdoor program evaluation", "outdoor[\\s-]+program[\\s-]+evaluation"],
  ["Outdoor Education", "General", 1, "Outdoor adventure skills", "outdoor[\\s-]+adventure[\\s-]+skills"],
  ["Outdoor Education", "General", 1, "Safe participation", "safe[\\s-]+participation"],
  ["Outdoor Education", "General", 1, "Planning outdoor activities", "planning[\\s-]+outdoor[\\s-]+activities"],
  ["Outdoor Education", "General", 2, "Outdoor challenges", "outdoor[\\s-]+challenges"],
  ["Outdoor Education", "General", 2, "Expedition resources", "expedition[\\s-]+resources"],
  ["Outdoor Education", "General", 2, "Risk assessment", "risk[\\s-]+assessment"],
  ["Outdoor Education", "General", 3, "Outdoor expedition planning", "outdoor[\\s-]+expedition[\\s-]+planning"],
  ["Outdoor Education", "General", 3, "Navigation and outdoor skills", "navigation[\\s-]+and[\\s-]+outdoor[\\s-]+skills"],
  ["Outdoor Education", "General", 3, "Environmental responsibility", "environmental[\\s-]+responsibility"],
  ["Outdoor Education", "General", 4, "Outdoor activity leadership", "outdoor[\\s-]+activity[\\s-]+leadership"],
  ["Outdoor Education", "General", 4, "Outdoor risk management", "outdoor[\\s-]+risk[\\s-]+management"],
  ["Outdoor Education", "General", 4, "Sustainable outdoor recreation", "sustainable[\\s-]+outdoor[\\s-]+recreation"],
  ["Health, Physical and Outdoor Education", "Foundation", 1, "Fitness components", "fitness[\\s-]+components"],
  ["Health, Physical and Outdoor Education", "Foundation", 1, "Fitness assessment", "fitness[\\s-]+assessment"],
  ["Health, Physical and Outdoor Education", "Foundation", 1, "Fitness program planning", "fitness[\\s-]+program[\\s-]+planning"],
  ["Health, Physical and Outdoor Education", "Foundation", 2, "Consumer health", "consumer[\\s-]+health"],
  ["Health, Physical and Outdoor Education", "Foundation", 2, "Preventive healthcare", "preventive[\\s-]+healthcare"],
  ["Health, Physical and Outdoor Education", "Foundation", 2, "Health literacy", "health[\\s-]+literacy"],
  ["Health, Physical and Outdoor Education", "Foundation", 3, "Healthy lifestyles", "healthy[\\s-]+lifestyles"],
  ["Health, Physical and Outdoor Education", "Foundation", 3, "Nutrition and physical activity", "nutrition[\\s-]+and[\\s-]+physical[\\s-]+activity"],
  ["Health, Physical and Outdoor Education", "Foundation", 3, "Personal health planning", "personal[\\s-]+health[\\s-]+planning"],
  ["Health, Physical and Outdoor Education", "Foundation", 4, "Determinants of health", "determinants[\\s-]+of[\\s-]+health"],
  ["Health, Physical and Outdoor Education", "Foundation", 4, "Health promotion", "health[\\s-]+promotion"],
  ["Health, Physical and Outdoor Education", "Foundation", 4, "Attitudes and health behaviours", "attitudes[\\s-]+and[\\s-]+health[\\s-]+behaviours"],
  ["Health, Physical and Outdoor Education", "Preliminary", 1, "Fundamental movement skills", "fundamental[\\s-]+movement[\\s-]+skills"],
  ["Health, Physical and Outdoor Education", "Preliminary", 1, "Basic activity rules", "basic[\\s-]+activity[\\s-]+rules"],
  ["Health, Physical and Outdoor Education", "Preliminary", 1, "Personal health practices", "personal[\\s-]+health[\\s-]+practices"],
  ["Health, Physical and Outdoor Education", "Preliminary", 2, "Modified games", "modified[\\s-]+games"],
  ["Health, Physical and Outdoor Education", "Preliminary", 2, "Safe participation", "safe[\\s-]+participation"],
  ["Health, Physical and Outdoor Education", "Preliminary", 2, "Health decision-making", "health[\\s-]+decision\\-making"],
  ["Health, Physical and Outdoor Education", "Preliminary", 3, "Rules and recreation", "rules[\\s-]+and[\\s-]+recreation"],
  ["Health, Physical and Outdoor Education", "Preliminary", 3, "Healthy relationships", "healthy[\\s-]+relationships"],
  ["Health, Physical and Outdoor Education", "Preliminary", 3, "Healthy eating and disease prevention", "healthy[\\s-]+eating[\\s-]+and[\\s-]+disease[\\s-]+prevention"],
  ["Health, Physical and Outdoor Education", "Preliminary", 4, "Recreational movement skills", "recreational[\\s-]+movement[\\s-]+skills"],
  ["Health, Physical and Outdoor Education", "Preliminary", 4, "Basic injury prevention", "basic[\\s-]+injury[\\s-]+prevention"],
  ["Health, Physical and Outdoor Education", "Preliminary", 4, "Communicating and finding health information", "communicating[\\s-]+and[\\s-]+finding[\\s-]+health[\\s-]+information"]
].map(([subject, pathway, unit, statement, terms]) => ({
  year: unit < 3 ? 11 : 12, area: 'Health and Physical Education', subject, pathway,
  group: subject + ' ' + pathway, strand: 'Unit ' + unit, statement, terms: new RegExp(terms, 'i')
}));

const additionalLearningAreaPoints = [
  ["Technologies", "Digital Technologies", 7, "Digital systems", "Identify the functions of hardware and how connected devices exchange data.", "digital systems|hardware|networks?"],
  ["Technologies", "Digital Technologies", 7, "Data representation", "Represent data digitally and interpret binary representations.", "data representation|binary"],
  ["Technologies", "Digital Technologies", 7, "Data analysis", "Acquire and organise data to answer questions.", "data collection|spreadsheets?"],
  ["Technologies", "Digital Technologies", 7, "Privacy and security", "Apply privacy and security practices when using digital systems.", "privacy|password security"],
  ["Technologies", "Digital Technologies", 7, "Digital implementation", "Use algorithms and programming to build and test digital solutions.", "algorithms?|programming"],
  ["Technologies", "Design and Technologies", 7, "Technologies and society", "Investigate how designed products meet community needs.", "design and society|community needs"],
  ["Technologies", "Design and Technologies", 7, "Investigating and defining", "Identify a need and document a design brief.", "design briefs?"],
  ["Technologies", "Design and Technologies", 7, "Designing", "Generate and communicate design ideas using sketches or models.", "annotated sketches?|design ideas"],
  ["Technologies", "Design and Technologies", 7, "Producing and implementing", "Select materials, tools and processes to produce a design safely.", "materials selection|workshop safety"],
  ["Technologies", "Design and Technologies", 7, "Evaluating and managing projects", "Evaluate a product against criteria and manage project tasks.", "evaluation criteria|project management"],
  ["Technologies", "Digital Technologies", 8, "Digital systems", "Explain how components and networks work together to transmit data.", "digital networks?|data transmission"],
  ["Technologies", "Digital Technologies", 8, "Data representation", "Compare representations of text, images and other digital data.", "digital images?|data representation"],
  ["Technologies", "Digital Technologies", 8, "Data analysis", "Use software to manage and analyse datasets.", "data analysis|spreadsheets?"],
  ["Technologies", "Digital Technologies", 8, "Privacy and security", "Evaluate practices that protect data and accounts.", "multifactor authentication|data security"],
  ["Technologies", "Digital Technologies", 8, "Digital implementation", "Design and implement algorithms with selection and repetition.", "selection|iteration|loops?"],
  ["Technologies", "Design and Technologies", 8, "Technologies and society", "Assess social and environmental considerations in design choices.", "sustainable design|environmental impacts?"],
  ["Technologies", "Design and Technologies", 8, "Investigating and defining", "Research users and constraints to define a design problem.", "user needs|design constraints"],
  ["Technologies", "Design and Technologies", 8, "Designing", "Develop and communicate design options, including models and prototypes.", "prototyping|technical drawing"],
  ["Technologies", "Design and Technologies", 8, "Producing and implementing", "Use appropriate materials, tools and production processes safely.", "production processes|workshop safety"],
  ["Technologies", "Design and Technologies", 8, "Evaluating and managing projects", "Plan production and evaluate results against design criteria.", "production plan|design evaluation"],
  ["Technologies", "Digital Technologies", 9, "Digital systems", "Explain how networked digital systems and their components support different purposes.", "digital systems|network architecture"],
  ["Technologies", "Digital Technologies", 9, "Data representation", "Explain how different media are represented and stored.", "binary encoding|data representation"],
  ["Technologies", "Digital Technologies", 9, "Data analysis", "Validate, manage and visualise data for a defined purpose.", "data validation|data visuali[sz]ation"],
  ["Technologies", "Digital Technologies", 9, "Privacy and security", "Assess privacy risks and ways to protect personal data.", "privacy risks?|data protection"],
  ["Technologies", "Digital Technologies", 9, "Digital implementation", "Develop and test modular programs using appropriate data and control structures.", "modular programming|data structures?"],
  ["Technologies", "Design and Technologies", 9, "Technologies and society", "Analyse effects of technology on people and environments.", "design impacts?|sustainability"],
  ["Technologies", "Design and Technologies", 9, "Investigating and defining", "Investigate complex needs and develop criteria for assessing solutions.", "design criteria|needs analysis"],
  ["Technologies", "Design and Technologies", 9, "Designing", "Iterate designs using technical communication and testing.", "design iteration|prototyping"],
  ["Technologies", "Design and Technologies", 9, "Producing and implementing", "Choose and justify materials and production techniques.", "materials selection|production techniques"],
  ["Technologies", "Design and Technologies", 9, "Evaluating and managing projects", "Evaluate solutions and manage project resources and risks.", "project management|risk assessment"],
  ["Technologies", "Digital Technologies", 10, "Digital systems", "Evaluate design trade-offs in connected digital systems.", "network design|digital systems"],
  ["Technologies", "Digital Technologies", 10, "Data representation", "Compare digital data formats and their implications for storage or transmission.", "file formats?|data compression"],
  ["Technologies", "Digital Technologies", 10, "Data analysis", "Analyse and visualise datasets to communicate findings and limitations.", "data visuali[sz]ation|data analysis"],
  ["Technologies", "Digital Technologies", 10, "Privacy and security", "Evaluate security and privacy approaches for digital solutions.", "security controls?|privacy and security"],
  ["Technologies", "Digital Technologies", 10, "Digital implementation", "Develop, test and refine software to meet user requirements.", "software testing|program design"],
  ["Technologies", "Design and Technologies", 10, "Technologies and society", "Evaluate ethical and sustainability factors in design and technology.", "design ethics|sustainable design"],
  ["Technologies", "Design and Technologies", 10, "Investigating and defining", "Investigate stakeholder needs and define a design opportunity.", "stakeholder needs|design opportunity"],
  ["Technologies", "Design and Technologies", 10, "Designing", "Refine and communicate competing concepts with evidence.", "design concepts?|technical drawings?"],
  ["Technologies", "Design and Technologies", 10, "Producing and implementing", "Plan and implement safe production and quality checks.", "quality control|production planning"],
  ["Technologies", "Design and Technologies", 10, "Evaluating and managing projects", "Evaluate the solution against agreed criteria and document improvements.", "design evaluation|product evaluation"],
  ["The Arts", "Dance", 7, "Making", "Explore choreography in dance.", "choreography|dance composition"],
  ["The Arts", "Dance", 7, "Making", "Practise performance in dance.", "dance performance|dance technique"],
  ["The Arts", "Dance", 7, "Responding", "Describe responding in dance.", "dance analysis|dance appreciation"],
  ["The Arts", "Drama", 7, "Making", "Explore devising and interpreting in drama.", "devising drama|dramatic elements"],
  ["The Arts", "Drama", 7, "Making", "Practise performance in drama.", "acting techniques|drama performance"],
  ["The Arts", "Drama", 7, "Responding", "Describe responding in drama.", "drama analysis|theatre review"],
  ["The Arts", "Media Arts", 7, "Making", "Explore representation and stories in media arts.", "media representation|storyboarding"],
  ["The Arts", "Media Arts", 7, "Making", "Practise production in media arts.", "media production|camera angles|editing"],
  ["The Arts", "Media Arts", 7, "Responding", "Describe responding in media arts.", "media analysis|media audiences"],
  ["The Arts", "Music", 7, "Making", "Explore creating and composing in music.", "music composition|songwriting"],
  ["The Arts", "Music", 7, "Making", "Practise performing in music.", "music performance|musical interpretation"],
  ["The Arts", "Music", 7, "Responding", "Describe responding in music.", "music analysis|aural skills"],
  ["The Arts", "Visual Arts", 7, "Making", "Explore artmaking in visual arts.", "artmaking|art techniques|visual diary"],
  ["The Arts", "Visual Arts", 7, "Making", "Practise presenting work in visual arts.", "art exhibition|visual arts portfolio"],
  ["The Arts", "Visual Arts", 7, "Responding", "Describe responding in visual arts.", "art analysis|visual analysis"],
  ["The Arts", "Dance", 8, "Making", "Develop choreography in dance.", "choreography|dance composition"],
  ["The Arts", "Dance", 8, "Making", "Refine performance in dance.", "dance performance|dance technique"],
  ["The Arts", "Dance", 8, "Responding", "Explain responding in dance.", "dance analysis|dance appreciation"],
  ["The Arts", "Drama", 8, "Making", "Develop devising and interpreting in drama.", "devising drama|dramatic elements"],
  ["The Arts", "Drama", 8, "Making", "Refine performance in drama.", "acting techniques|drama performance"],
  ["The Arts", "Drama", 8, "Responding", "Explain responding in drama.", "drama analysis|theatre review"],
  ["The Arts", "Media Arts", 8, "Making", "Develop representation and stories in media arts.", "media representation|storyboarding"],
  ["The Arts", "Media Arts", 8, "Making", "Refine production in media arts.", "media production|camera angles|editing"],
  ["The Arts", "Media Arts", 8, "Responding", "Explain responding in media arts.", "media analysis|media audiences"],
  ["The Arts", "Music", 8, "Making", "Develop creating and composing in music.", "music composition|songwriting"],
  ["The Arts", "Music", 8, "Making", "Refine performing in music.", "music performance|musical interpretation"],
  ["The Arts", "Music", 8, "Responding", "Explain responding in music.", "music analysis|aural skills"],
  ["The Arts", "Visual Arts", 8, "Making", "Develop artmaking in visual arts.", "artmaking|art techniques|visual diary"],
  ["The Arts", "Visual Arts", 8, "Making", "Refine presenting work in visual arts.", "art exhibition|visual arts portfolio"],
  ["The Arts", "Visual Arts", 8, "Responding", "Explain responding in visual arts.", "art analysis|visual analysis"],
  ["The Arts", "Dance", 9, "Making", "Experiment with choreography in dance.", "choreography|dance composition"],
  ["The Arts", "Dance", 9, "Making", "Adapt performance in dance.", "dance performance|dance technique"],
  ["The Arts", "Dance", 9, "Responding", "Analyse responding in dance.", "dance analysis|dance appreciation"],
  ["The Arts", "Drama", 9, "Making", "Experiment with devising and interpreting in drama.", "devising drama|dramatic elements"],
  ["The Arts", "Drama", 9, "Making", "Adapt performance in drama.", "acting techniques|drama performance"],
  ["The Arts", "Drama", 9, "Responding", "Analyse responding in drama.", "drama analysis|theatre review"],
  ["The Arts", "Media Arts", 9, "Making", "Experiment with representation and stories in media arts.", "media representation|storyboarding"],
  ["The Arts", "Media Arts", 9, "Making", "Adapt production in media arts.", "media production|camera angles|editing"],
  ["The Arts", "Media Arts", 9, "Responding", "Analyse responding in media arts.", "media analysis|media audiences"],
  ["The Arts", "Music", 9, "Making", "Experiment with creating and composing in music.", "music composition|songwriting"],
  ["The Arts", "Music", 9, "Making", "Adapt performing in music.", "music performance|musical interpretation"],
  ["The Arts", "Music", 9, "Responding", "Analyse responding in music.", "music analysis|aural skills"],
  ["The Arts", "Visual Arts", 9, "Making", "Experiment with artmaking in visual arts.", "artmaking|art techniques|visual diary"],
  ["The Arts", "Visual Arts", 9, "Making", "Adapt presenting work in visual arts.", "art exhibition|visual arts portfolio"],
  ["The Arts", "Visual Arts", 9, "Responding", "Analyse responding in visual arts.", "art analysis|visual analysis"],
  ["The Arts", "Dance", 10, "Making", "Plan and refine choreography in dance.", "choreography|dance composition"],
  ["The Arts", "Dance", 10, "Making", "Present and evaluate performance in dance.", "dance performance|dance technique"],
  ["The Arts", "Dance", 10, "Responding", "Compare and evaluate responding in dance.", "dance analysis|dance appreciation"],
  ["The Arts", "Drama", 10, "Making", "Plan and refine devising and interpreting in drama.", "devising drama|dramatic elements"],
  ["The Arts", "Drama", 10, "Making", "Present and evaluate performance in drama.", "acting techniques|drama performance"],
  ["The Arts", "Drama", 10, "Responding", "Compare and evaluate responding in drama.", "drama analysis|theatre review"],
  ["The Arts", "Media Arts", 10, "Making", "Plan and refine representation and stories in media arts.", "media representation|storyboarding"],
  ["The Arts", "Media Arts", 10, "Making", "Present and evaluate production in media arts.", "media production|camera angles|editing"],
  ["The Arts", "Media Arts", 10, "Responding", "Compare and evaluate responding in media arts.", "media analysis|media audiences"],
  ["The Arts", "Music", 10, "Making", "Plan and refine creating and composing in music.", "music composition|songwriting"],
  ["The Arts", "Music", 10, "Making", "Present and evaluate performing in music.", "music performance|musical interpretation"],
  ["The Arts", "Music", 10, "Responding", "Compare and evaluate responding in music.", "music analysis|aural skills"],
  ["The Arts", "Visual Arts", 10, "Making", "Plan and refine artmaking in visual arts.", "artmaking|art techniques|visual diary"],
  ["The Arts", "Visual Arts", 10, "Making", "Present and evaluate presenting work in visual arts.", "art exhibition|visual arts portfolio"],
  ["The Arts", "Visual Arts", 10, "Responding", "Compare and evaluate responding in visual arts.", "art analysis|visual analysis"],
  ["Languages", "Chinese", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Chinese", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Chinese", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "French", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "French", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "French", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "German", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "German", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "German", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Hindi", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Hindi", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Hindi", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Indonesian", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Indonesian", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Indonesian", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Italian", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Italian", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Italian", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Japanese", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Japanese", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Japanese", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Korean", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Korean", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Korean", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Punjabi", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Punjabi", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Punjabi", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Tamil", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Tamil", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Tamil", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 7, "Communicating · Interacting", "Exchange personal information and participate in familiar classroom interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 7, "Communicating · Texts", "Identify key information in short spoken or written texts.", "reading|listening|writing|comprehension"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 7, "Understanding", "Recognise language patterns and ways culture shapes communication.", "grammar|culture|language patterns"],
  ["Languages", "Chinese", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Chinese", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Chinese", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "French", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "French", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "French", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "German", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "German", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "German", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Hindi", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Hindi", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Hindi", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Indonesian", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Indonesian", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Indonesian", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Italian", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Italian", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Italian", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Japanese", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Japanese", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Japanese", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Korean", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Korean", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Korean", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Punjabi", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Punjabi", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Punjabi", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Tamil", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Tamil", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Tamil", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 8, "Communicating · Interacting", "Exchange ideas about familiar experiences and give simple reasons.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 8, "Communicating · Texts", "Interpret and create short texts for familiar purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 8, "Understanding", "Compare language patterns and cultural conventions.", "grammar|culture|language patterns"],
  ["Languages", "Chinese", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Chinese", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Chinese", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "French", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "French", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "French", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "German", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "German", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "German", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Hindi", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Hindi", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Hindi", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Indonesian", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Indonesian", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Indonesian", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Italian", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Italian", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Italian", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Japanese", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Japanese", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Japanese", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Korean", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Korean", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Korean", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Punjabi", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Punjabi", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Punjabi", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Tamil", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Tamil", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Tamil", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 9, "Communicating · Interacting", "Discuss experiences and viewpoints and negotiate meaning in interactions.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 9, "Communicating · Texts", "Interpret and create texts for different audiences.", "reading|listening|writing|comprehension"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 9, "Understanding", "Analyse how language choices vary across cultural settings.", "grammar|culture|language patterns"],
  ["Languages", "Chinese", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Chinese", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Chinese", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "French", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "French", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "French", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "German", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "German", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "German", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Hindi", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Hindi", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Hindi", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Indonesian", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Indonesian", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Indonesian", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Italian", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Italian", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Italian", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Japanese", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Japanese", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Japanese", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Korean", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Korean", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Korean", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Punjabi", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Punjabi", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Punjabi", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Tamil", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Tamil", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Tamil", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 10, "Communicating · Interacting", "Sustain interactions and justify viewpoints in familiar and less familiar situations.", "conversation|speaking|dialogue|interaction"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 10, "Communicating · Texts", "Interpret and create connected texts for different purposes.", "reading|listening|writing|comprehension"],
  ["Languages", "Western Australian Aboriginal Languages: Noongar", 10, "Understanding", "Reflect on language choices, identity and intercultural understanding.", "grammar|culture|language patterns"]
].map(([area, subject, year, strand, statement, terms]) => ({
  area, subject, year, group: subject, strand, statement, terms: new RegExp(terms, 'i')
}));

const computerSciencePoints = [
  ["ATAR", 1, "Programming", "Design algorithms and implement and test programs using appropriate control structures.", "algorithms?|python|program testing"],
  ["ATAR", 1, "Networking", "Explain network components, addressing and data transmission.", "network topology|IP address|data transmission"],
  ["ATAR", 2, "Databases", "Model related tables and use queries to retrieve and manipulate information.", "relational database|SQL|entity.relationship"],
  ["ATAR", 2, "Cybersecurity", "Explain common risks and compare defensive measures for data and systems.", "cybersecurity|access control|data security"],
  ["ATAR", 3, "Programming", "Develop and test modular programs that use suitable data structures and algorithms.", "modular programming|data structures?|python"],
  ["ATAR", 3, "Networking", "Explain network architecture, communications protocols and methods for protecting data in transit.", "network protocols?|routing|network security"],
  ["ATAR", 4, "Databases", "Design relational databases and use queries and validation to maintain and retrieve data.", "normali[sz]ation|SQL|relational database"],
  ["ATAR", 4, "Cybersecurity", "Evaluate information security risks and appropriate controls in organisational contexts.", "risk assessment|cybersecurity|security controls?"],
  ["General", 1, "Computer systems", "Describe how hardware and software support personal computing tasks.", "computer hardware|operating systems?|computer systems"],
  ["General", 1, "Personal productivity", "Choose, use and evaluate software for personal computing tasks.", "productivity software|personal computing"],
  ["General", 2, "Communications", "Describe communication systems and choose suitable ways to exchange information.", "communication systems?|digital communication"],
  ["General", 2, "Information systems", "Organise information and apply responsible handling and security practices.", "information systems?|data management|data security"],
  ["General", 3, "Spreadsheets", "Build and test spreadsheet solutions using formulas and appropriate presentation.", "spreadsheets?|spreadsheet formulas?"],
  ["General", 3, "Databases", "Design and test a database for a specified information need.", "database design|database queries"],
  ["General", 4, "Computer-based solutions", "Design, implement and evaluate a computer-based solution for a given purpose.", "systems development|solution design|computer.based solutions?"],
  ["General", 4, "Communications", "Apply appropriate communication technologies and evaluate how they meet user needs.", "communication technologies|computer networks?"]
].map(([pathway, unit, topic, statement, terms]) => ({
  area: 'Technologies', subject: 'Computer Science', pathway, year: unit < 3 ? 11 : 12,
  group: 'Computer Science ' + pathway, strand: 'Unit ' + unit + ' · ' + topic,
  statement, terms: new RegExp(terms, 'i')
}));

const seniorArtsPoints = [
  ["Dance", "ATAR", 1, "Popular dance", "Popular dance styles", "popular[\\s-]+dance[\\s-]+styles"],
  ["Dance", "ATAR", 1, "Popular dance", "Media and dance culture", "media|dance[\\s-]+culture"],
  ["Dance", "ATAR", 2, "Youth dance", "Original choreography", "original[\\s-]+choreography"],
  ["Dance", "ATAR", 2, "Youth dance", "Technical and expressive performance", "technical|expressive[\\s-]+performance"],
  ["Dance", "ATAR", 3, "Australian dance", "Australian dance traditions", "australian[\\s-]+dance[\\s-]+traditions"],
  ["Dance", "ATAR", 3, "Australian dance", "Contemporary Australian dance", "contemporary[\\s-]+australian[\\s-]+dance"],
  ["Dance", "ATAR", 4, "Innovation in dance", "Choreographic innovation", "choreographic[\\s-]+innovation"],
  ["Dance", "ATAR", 4, "Innovation in dance", "Creative processes of dance companies", "creative[\\s-]+processes[\\s-]+of[\\s-]+dance[\\s-]+companies"],
  ["Dance", "General", 1, "Components of dance", "Elements of dance", "elements[\\s-]+of[\\s-]+dance"],
  ["Dance", "General", 1, "Components of dance", "Movement sequences", "movement[\\s-]+sequences"],
  ["Dance", "General", 2, "Dance as entertainment", "Dance for audiences", "dance[\\s-]+for[\\s-]+audiences"],
  ["Dance", "General", 2, "Dance as entertainment", "Performance skills", "performance[\\s-]+skills"],
  ["Dance", "General", 3, "Popular culture", "Popular dance styles", "popular[\\s-]+dance[\\s-]+styles"],
  ["Dance", "General", 3, "Popular culture", "Choreography in popular culture", "choreography[\\s-]+in[\\s-]+popular[\\s-]+culture"],
  ["Dance", "General", 4, "Australian dance", "Australian dance contexts", "australian[\\s-]+dance[\\s-]+contexts"],
  ["Dance", "General", 4, "Australian dance", "Creating and performing Australian dance", "creating|performing[\\s-]+australian[\\s-]+dance"],
  ["Design", "ATAR", 1, "Representational design", "Sketching and prototyping", "sketching|prototyping"],
  ["Design", "ATAR", 1, "Representational design", "Design thinking", "design[\\s-]+thinking"],
  ["Design", "ATAR", 2, "User-centred design", "Double Diamond model", "double[\\s-]+diamond[\\s-]+model"],
  ["Design", "ATAR", 2, "User-centred design", "Prototype testing with users", "prototype[\\s-]+testing[\\s-]+with[\\s-]+users"],
  ["Design", "ATAR", 3, "Responsible design", "Ethical and sustainable design", "ethical|sustainable[\\s-]+design"],
  ["Design", "ATAR", 3, "Responsible design", "Designing for social benefit", "designing[\\s-]+for[\\s-]+social[\\s-]+benefit"],
  ["Design", "ATAR", 4, "Influential design", "Visual persuasion", "visual[\\s-]+persuasion"],
  ["Design", "ATAR", 4, "Influential design", "Audience and design impact", "audience|design[\\s-]+impact"],
  ["Design", "General", 1, "Design fundamentals", "Design process", "design[\\s-]+process"],
  ["Design", "General", 1, "Design fundamentals", "Visual communication", "visual[\\s-]+communication"],
  ["Design", "General", 2, "Personal design", "Visual identity", "visual[\\s-]+identity"],
  ["Design", "General", 2, "Personal design", "Personal values and design", "personal[\\s-]+values|design"],
  ["Design", "General", 3, "Product design", "Branding and target markets", "branding|target[\\s-]+markets"],
  ["Design", "General", 3, "Product design", "Intellectual property in design", "intellectual[\\s-]+property[\\s-]+in[\\s-]+design"],
  ["Design", "General", 4, "Cultural design", "Cultural values and visual communication", "cultural[\\s-]+values|visual[\\s-]+communication"],
  ["Design", "General", 4, "Cultural design", "Designing for diverse audiences", "designing[\\s-]+for[\\s-]+diverse[\\s-]+audiences"],
  ["Drama", "ATAR", 1, "Realism and representational drama", "Realist acting", "realist[\\s-]+acting"],
  ["Drama", "ATAR", 1, "Realism and representational drama", "Workshopping and performing realist text", "workshopping|performing[\\s-]+realist[\\s-]+text"],
  ["Drama", "ATAR", 2, "Non-realism and presentational drama", "Presentational performance", "presentational[\\s-]+performance"],
  ["Drama", "ATAR", 2, "Non-realism and presentational drama", "Non-realist interpretation", "non\\-realist[\\s-]+interpretation"],
  ["Drama", "ATAR", 3, "Realising drama", "Theatre practitioner approaches", "theatre[\\s-]+practitioner[\\s-]+approaches"],
  ["Drama", "ATAR", 3, "Realising drama", "Realising text in performance", "realising[\\s-]+text[\\s-]+in[\\s-]+performance"],
  ["Drama", "ATAR", 4, "Interpreting drama", "Contemporary performance approaches", "contemporary[\\s-]+performance[\\s-]+approaches"],
  ["Drama", "ATAR", 4, "Interpreting drama", "Text and context in production", "context[\\s-]+in[\\s-]+production"],
  ["Drama", "General", 1, "Realism", "Characterisation", "characterisation"],
  ["Drama", "General", 1, "Realism", "Collaborative performance of realist drama", "collaborative[\\s-]+performance[\\s-]+of[\\s-]+realist[\\s-]+drama"],
  ["Drama", "General", 2, "Non-realism", "Presentational techniques", "presentational[\\s-]+techniques"],
  ["Drama", "General", 2, "Non-realism", "Collaborative performance of non-realist drama", "collaborative[\\s-]+performance[\\s-]+of[\\s-]+non\\-realist[\\s-]+drama"],
  ["Drama", "General", 3, "Representational drama", "Stanislavski and characterisation", "stanislavski|characterisation"],
  ["Drama", "General", 3, "Representational drama", "Group text interpretation", "group[\\s-]+text[\\s-]+interpretation"],
  ["Drama", "General", 4, "Presentational drama", "Brecht and non-realism", "brecht|non\\-realism"],
  ["Drama", "General", 4, "Presentational drama", "Role and character in performance", "character[\\s-]+in[\\s-]+performance"],
  ["Media Production and Analysis", "ATAR", 1, "Popular culture", "Media codes and conventions", "media[\\s-]+codes|conventions"],
  ["Media Production and Analysis", "ATAR", 1, "Popular culture", "Audience interpretation", "audience[\\s-]+interpretation"],
  ["Media Production and Analysis", "ATAR", 2, "Influence", "Media techniques that shape audiences", "media[\\s-]+techniques[\\s-]+that[\\s-]+shape[\\s-]+audiences"],
  ["Media Production and Analysis", "ATAR", 2, "Influence", "Production for an intended audience", "production[\\s-]+for[\\s-]+an[\\s-]+intended[\\s-]+audience"],
  ["Media Production and Analysis", "ATAR", 3, "Media art", "Analysing media artworks", "analysing[\\s-]+media[\\s-]+artworks"],
  ["Media Production and Analysis", "ATAR", 3, "Media art", "Creative media production", "creative[\\s-]+media[\\s-]+production"],
  ["Media Production and Analysis", "ATAR", 4, "Power and persuasion", "Persuasion and representation", "persuasion|representation"],
  ["Media Production and Analysis", "ATAR", 4, "Power and persuasion", "Audience values and attitudes", "audience[\\s-]+values|attitudes"],
  ["Media Production and Analysis", "General", 1, "Popular media", "Media genres and narratives", "media[\\s-]+genres|narratives"],
  ["Media Production and Analysis", "General", 1, "Popular media", "Representations in popular media", "representations[\\s-]+in[\\s-]+popular[\\s-]+media"],
  ["Media Production and Analysis", "General", 2, "Media influence", "Point of view in media", "point[\\s-]+of[\\s-]+view[\\s-]+in[\\s-]+media"],
  ["Media Production and Analysis", "General", 2, "Media influence", "Constructing audience meaning", "constructing[\\s-]+audience[\\s-]+meaning"],
  ["Media Production and Analysis", "General", 3, "Creative media", "Media representations and values", "media[\\s-]+representations|values"],
  ["Media Production and Analysis", "General", 3, "Creative media", "Production and experimentation", "production|experimentation"],
  ["Media Production and Analysis", "General", 4, "Persuasive media", "Persuasive techniques", "persuasive[\\s-]+techniques"],
  ["Media Production and Analysis", "General", 4, "Persuasive media", "Audience response and media conventions", "audience[\\s-]+response|media[\\s-]+conventions"],
  ["Music", "ATAR", 1, "Music literacy and performance", "Musical elements", "musical[\\s-]+elements"],
  ["Music", "ATAR", 1, "Music literacy and performance", "Aural analysis", "aural[\\s-]+analysis"],
  ["Music", "ATAR", 2, "Developing music practice", "Performance and composition", "performance|composition"],
  ["Music", "ATAR", 2, "Developing music practice", "Music literacy in context", "music[\\s-]+literacy[\\s-]+in[\\s-]+context"],
  ["Music", "ATAR", 3, "Interpreting music", "Analysing musical works", "analysing[\\s-]+musical[\\s-]+works"],
  ["Music", "ATAR", 3, "Interpreting music", "Refining composition and performance", "refining[\\s-]+composition|performance"],
  ["Music", "ATAR", 4, "Evaluating music", "Comparing musical contexts", "comparing[\\s-]+musical[\\s-]+contexts"],
  ["Music", "ATAR", 4, "Evaluating music", "Sustained music performance or composition", "sustained[\\s-]+music[\\s-]+performance|composition"],
  ["Music", "General", 1, "Music foundations", "Aural skills and notation", "aural[\\s-]+skills|notation"],
  ["Music", "General", 1, "Music foundations", "Listening and performing", "listening|performing"],
  ["Music", "General", 2, "Developing music skills", "Musical elements and composition", "musical[\\s-]+elements|composition"],
  ["Music", "General", 2, "Developing music skills", "Performance techniques", "performance[\\s-]+techniques"],
  ["Music", "General", 3, "Music analysis and performance", "Listening and analysis", "listening|analysis"],
  ["Music", "General", 3, "Music analysis and performance", "Composing and performing", "composing|performing"],
  ["Music", "General", 4, "Applied music practice", "Interpreting music", "interpreting[\\s-]+music"],
  ["Music", "General", 4, "Applied music practice", "Music composition and performance", "music[\\s-]+composition|performance"],
  ["Visual Arts", "ATAR", 1, "Differences", "Art forms and media", "art[\\s-]+forms|media"],
  ["Visual Arts", "ATAR", 1, "Differences", "Representing difference in artworks", "representing[\\s-]+difference[\\s-]+in[\\s-]+artworks"],
  ["Visual Arts", "ATAR", 2, "Identities", "Identity in art", "identity[\\s-]+in[\\s-]+art"],
  ["Visual Arts", "ATAR", 2, "Identities", "Visual forms and personal expression", "visual[\\s-]+forms|personal[\\s-]+expression"],
  ["Visual Arts", "ATAR", 3, "Commentaries", "Visual commentary", "visual[\\s-]+commentary"],
  ["Visual Arts", "ATAR", 3, "Commentaries", "Art analysis and social context", "art[\\s-]+analysis|social[\\s-]+context"],
  ["Visual Arts", "ATAR", 4, "Points of view", "Visual perspectives", "visual[\\s-]+perspectives"],
  ["Visual Arts", "ATAR", 4, "Points of view", "Artmaking and interpretation", "artmaking|interpretation"],
  ["Visual Arts", "General", 1, "Experiences", "Sources of artistic ideas", "sources[\\s-]+of[\\s-]+artistic[\\s-]+ideas"],
  ["Visual Arts", "General", 1, "Experiences", "Representing personal experiences", "representing[\\s-]+personal[\\s-]+experiences"],
  ["Visual Arts", "General", 2, "Explorations", "Experimenting with media", "experimenting[\\s-]+with[\\s-]+media"],
  ["Visual Arts", "General", 2, "Explorations", "Observational and expressive drawing", "observational|expressive[\\s-]+drawing"],
  ["Visual Arts", "General", 3, "Inspirations", "Inspiration and visual research", "inspiration|visual[\\s-]+research"],
  ["Visual Arts", "General", 3, "Inspirations", "Artwork development", "artwork[\\s-]+development"],
  ["Visual Arts", "General", 4, "Investigations", "Investigating materials and techniques", "investigating[\\s-]+materials|techniques"],
  ["Visual Arts", "General", 4, "Investigations", "Presenting and evaluating artworks", "presenting|evaluating[\\s-]+artworks"],
  ["Visual Arts", "Preliminary", 1, "Discovery", "Exploring art materials", "exploring[\\s-]+art[\\s-]+materials"],
  ["Visual Arts", "Preliminary", 1, "Discovery", "Recognising visual elements", "recognising[\\s-]+visual[\\s-]+elements"],
  ["Visual Arts", "Preliminary", 2, "Expression", "Using art to express ideas", "using[\\s-]+art[\\s-]+to[\\s-]+express[\\s-]+ideas"],
  ["Visual Arts", "Preliminary", 2, "Expression", "Making and responding to artworks", "making|responding[\\s-]+to[\\s-]+artworks"],
  ["Visual Arts", "Preliminary", 3, "Observation", "Observational drawing", "observational[\\s-]+drawing"],
  ["Visual Arts", "Preliminary", 3, "Observation", "Recording and interpreting experiences", "recording|interpreting[\\s-]+experiences"],
  ["Visual Arts", "Preliminary", 4, "Manipulation", "Manipulating art media", "manipulating[\\s-]+art[\\s-]+media"],
  ["Visual Arts", "Preliminary", 4, "Manipulation", "Developing and presenting an artwork", "developing|presenting[\\s-]+an[\\s-]+artwork"]
].map(([subject, pathway, unit, title, statement, terms]) => ({
  area: 'The Arts', subject, pathway, year: unit < 3 ? 11 : 12,
  group: subject + ' ' + pathway, strand: 'Unit ' + unit + ' · ' + title,
  statement, terms: new RegExp(terms, 'i')
}));

const remainingTechnologyPoints = [
  ["Applied Information Technology", "ATAR", 1, "Digital media creation", "digital[\\s-]+media[\\s-]+creation"],
  ["Applied Information Technology", "ATAR", 1, "Visual and audio communication", "visual|audio[\\s-]+communication"],
  ["Applied Information Technology", "ATAR", 1, "Digital media transmission", "digital[\\s-]+media[\\s-]+transmission"],
  ["Applied Information Technology", "ATAR", 2, "Business documents and communications", "business[\\s-]+documents|communications"],
  ["Applied Information Technology", "ATAR", 2, "Network components", "network[\\s-]+components"],
  ["Applied Information Technology", "ATAR", 2, "Business information systems", "business[\\s-]+information[\\s-]+systems"],
  ["Applied Information Technology", "ATAR", 3, "Evolving digital technologies", "evolving[\\s-]+digital[\\s-]+technologies"],
  ["Applied Information Technology", "ATAR", 3, "Digital applications and workflows", "digital[\\s-]+applications|workflows"],
  ["Applied Information Technology", "ATAR", 3, "Impacts of technological change", "impacts[\\s-]+of[\\s-]+technological[\\s-]+change"],
  ["Applied Information Technology", "ATAR", 4, "Client digital solutions", "client[\\s-]+digital[\\s-]+solutions"],
  ["Applied Information Technology", "ATAR", 4, "Data management", "data[\\s-]+management"],
  ["Applied Information Technology", "ATAR", 4, "Social, ethical and legal implications", "social|ethical|legal[\\s-]+implications"],
  ["Applied Information Technology", "General", 1, "Personal communication technologies", "personal[\\s-]+communication[\\s-]+technologies"],
  ["Applied Information Technology", "General", 1, "Digital communication skills", "digital[\\s-]+communication[\\s-]+skills"],
  ["Applied Information Technology", "General", 1, "Personal information management", "personal[\\s-]+information[\\s-]+management"],
  ["Applied Information Technology", "General", 2, "Managing data", "managing[\\s-]+data"],
  ["Applied Information Technology", "General", 2, "Collaborative software", "collaborative[\\s-]+software"],
  ["Applied Information Technology", "General", 2, "Wireless network components", "wireless[\\s-]+network[\\s-]+components"],
  ["Applied Information Technology", "General", 3, "Digital media production", "digital[\\s-]+media[\\s-]+production"],
  ["Applied Information Technology", "General", 3, "Visual and audio communication", "visual|audio[\\s-]+communication"],
  ["Applied Information Technology", "General", 3, "Media transmission", "media[\\s-]+transmission"],
  ["Applied Information Technology", "General", 4, "Business documents", "business[\\s-]+documents"],
  ["Applied Information Technology", "General", 4, "Business networking", "business[\\s-]+networking"],
  ["Applied Information Technology", "General", 4, "Workplace digital communication", "workplace[\\s-]+digital[\\s-]+communication"],
  ["Applied Information Technology", "Foundation", 1, "Computer systems", "computer[\\s-]+systems"],
  ["Applied Information Technology", "Foundation", 1, "Word processing and data management", "word[\\s-]+processing|data[\\s-]+management"],
  ["Applied Information Technology", "Foundation", 1, "Presentation software and digital citizenship", "presentation[\\s-]+software|digital[\\s-]+citizenship"],
  ["Applied Information Technology", "Foundation", 2, "Spreadsheet skills", "spreadsheet[\\s-]+skills"],
  ["Applied Information Technology", "Foundation", 2, "Social collaboration", "social[\\s-]+collaboration"],
  ["Applied Information Technology", "Foundation", 2, "Project management", "project[\\s-]+management"],
  ["Applied Information Technology", "Foundation", 3, "Computer systems", "computer[\\s-]+systems"],
  ["Applied Information Technology", "Foundation", 3, "Word processing and data management", "word[\\s-]+processing|data[\\s-]+management"],
  ["Applied Information Technology", "Foundation", 3, "Presentation software and project management", "presentation[\\s-]+software|project[\\s-]+management"],
  ["Applied Information Technology", "Foundation", 4, "Online ethics", "online[\\s-]+ethics"],
  ["Applied Information Technology", "Foundation", 4, "Social collaboration", "social[\\s-]+collaboration"],
  ["Applied Information Technology", "Foundation", 4, "Spreadsheet skills", "spreadsheet[\\s-]+skills"],
  ["Automotive Engineering and Technology", "General", 1, "Vehicle systems", "vehicle[\\s-]+systems"],
  ["Automotive Engineering and Technology", "General", 1, "Automotive components", "automotive[\\s-]+components"],
  ["Automotive Engineering and Technology", "General", 1, "Workshop procedures", "workshop[\\s-]+procedures"],
  ["Automotive Engineering and Technology", "General", 2, "Vehicle servicing", "vehicle[\\s-]+servicing"],
  ["Automotive Engineering and Technology", "General", 2, "Maintenance and repair", "maintenance|repair"],
  ["Automotive Engineering and Technology", "General", 2, "Automotive engineering principles", "automotive[\\s-]+engineering[\\s-]+principles"],
  ["Automotive Engineering and Technology", "General", 3, "Vehicle design and society", "vehicle[\\s-]+design|society"],
  ["Automotive Engineering and Technology", "General", 3, "Automotive industry", "automotive[\\s-]+industry"],
  ["Automotive Engineering and Technology", "General", 3, "Vehicle systems and maintenance", "vehicle[\\s-]+systems|maintenance"],
  ["Automotive Engineering and Technology", "General", 4, "Internal combustion engines", "internal[\\s-]+combustion[\\s-]+engines"],
  ["Automotive Engineering and Technology", "General", 4, "Emerging engine technologies", "emerging[\\s-]+engine[\\s-]+technologies"],
  ["Automotive Engineering and Technology", "General", 4, "Science and mathematics of engine operation", "science|mathematics[\\s-]+of[\\s-]+engine[\\s-]+operation"],
  ["Building and Construction", "General", 1, "Building design", "building[\\s-]+design"],
  ["Building and Construction", "General", 1, "Construction materials", "construction[\\s-]+materials"],
  ["Building and Construction", "General", 1, "Material properties", "material[\\s-]+properties"],
  ["Building and Construction", "General", 2, "Material production", "material[\\s-]+production"],
  ["Building and Construction", "General", 2, "Tension and compression", "tension|compression"],
  ["Building and Construction", "General", 2, "Spatial measurement", "spatial[\\s-]+measurement"],
  ["Building and Construction", "General", 3, "Timber, metals and masonry", "timber|metals|masonry"],
  ["Building and Construction", "General", 3, "Flexural behaviour", "flexural[\\s-]+behaviour"],
  ["Building and Construction", "General", 3, "Material selection", "material[\\s-]+selection"],
  ["Building and Construction", "General", 4, "Structural components", "structural[\\s-]+components"],
  ["Building and Construction", "General", 4, "Combining construction materials", "combining[\\s-]+construction[\\s-]+materials"],
  ["Building and Construction", "General", 4, "Construction methods", "construction[\\s-]+methods"],
  ["Children, Family and the Community", "General", 1, "Family roles and relationships", "family[\\s-]+roles|relationships"],
  ["Children, Family and the Community", "General", 1, "Growth and development", "growth|development"],
  ["Children, Family and the Community", "General", 1, "Families and communities", "families|communities"],
  ["Children, Family and the Community", "General", 2, "Community relationships", "community[\\s-]+relationships"],
  ["Children, Family and the Community", "General", 2, "Biological and environmental influences", "biological|environmental[\\s-]+influences"],
  ["Children, Family and the Community", "General", 2, "Lifestyle and development", "lifestyle|development"],
  ["Children, Family and the Community", "General", 3, "Developmental domains and theories", "developmental[\\s-]+domains|theories"],
  ["Children, Family and the Community", "General", 3, "Products and services", "products|services"],
  ["Children, Family and the Community", "General", 3, "Systems that support development", "systems[\\s-]+that[\\s-]+support[\\s-]+development"],
  ["Children, Family and the Community", "General", 4, "Families and social change", "families|social[\\s-]+change"],
  ["Children, Family and the Community", "General", 4, "Community trends", "community[\\s-]+trends"],
  ["Children, Family and the Community", "General", 4, "Development and wellbeing", "development|wellbeing"],
  ["Food Science and Technology", "ATAR", 1, "Sensory properties of food", "sensory[\\s-]+properties[\\s-]+of[\\s-]+food"],
  ["Food Science and Technology", "ATAR", 1, "Functional properties of ingredients", "functional[\\s-]+properties[\\s-]+of[\\s-]+ingredients"],
  ["Food Science and Technology", "ATAR", 1, "Experimental food science", "experimental[\\s-]+food[\\s-]+science"],
  ["Food Science and Technology", "ATAR", 2, "Food spoilage and contamination", "food[\\s-]+spoilage|contamination"],
  ["Food Science and Technology", "ATAR", 2, "Food preservation and processing", "food[\\s-]+preservation|processing"],
  ["Food Science and Technology", "ATAR", 2, "Food regulation", "food[\\s-]+regulation"],
  ["Food Science and Technology", "ATAR", 3, "Food diversity", "food[\\s-]+diversity"],
  ["Food Science and Technology", "ATAR", 3, "Food equity", "food[\\s-]+equity"],
  ["Food Science and Technology", "ATAR", 3, "Consumption patterns", "consumption[\\s-]+patterns"],
  ["Food Science and Technology", "ATAR", 4, "Sustainable food systems", "sustainable[\\s-]+food[\\s-]+systems"],
  ["Food Science and Technology", "ATAR", 4, "Innovative food products", "innovative[\\s-]+food[\\s-]+products"],
  ["Food Science and Technology", "ATAR", 4, "Food technologies", "food[\\s-]+technologies"],
  ["Food Science and Technology", "General", 1, "Food sensory properties", "food[\\s-]+sensory[\\s-]+properties"],
  ["Food Science and Technology", "General", 1, "Balanced diets", "balanced[\\s-]+diets"],
  ["Food Science and Technology", "General", 1, "Functions of nutrients", "functions[\\s-]+of[\\s-]+nutrients"],
  ["Food Science and Technology", "General", 2, "Staple foods", "staple[\\s-]+foods"],
  ["Food Science and Technology", "General", 2, "Adolescent food choices", "adolescent[\\s-]+food[\\s-]+choices"],
  ["Food Science and Technology", "General", 2, "Ethical food decisions", "ethical[\\s-]+food[\\s-]+decisions"],
  ["Food Science and Technology", "General", 3, "Food choice influences", "food[\\s-]+choice[\\s-]+influences"],
  ["Food Science and Technology", "General", 3, "Underconsumption and overconsumption", "underconsumption|overconsumption"],
  ["Food Science and Technology", "General", 3, "Diet-related health", "diet\\-related[\\s-]+health"],
  ["Food Science and Technology", "General", 4, "Food spoilage and contamination", "food[\\s-]+spoilage|contamination"],
  ["Food Science and Technology", "General", 4, "Food processing", "food[\\s-]+processing"],
  ["Food Science and Technology", "General", 4, "Food preservation", "food[\\s-]+preservation"],
  ["Food Science and Technology", "Preliminary", 1, "Personal food choices", "personal[\\s-]+food[\\s-]+choices"],
  ["Food Science and Technology", "Preliminary", 1, "Food selection and storage", "food[\\s-]+selection|storage"],
  ["Food Science and Technology", "Preliminary", 1, "Safe food preparation", "safe[\\s-]+food[\\s-]+preparation"],
  ["Food Science and Technology", "Preliminary", 2, "Staple and convenience foods", "staple|convenience[\\s-]+foods"],
  ["Food Science and Technology", "Preliminary", 2, "Preparing quick meals", "preparing[\\s-]+quick[\\s-]+meals"],
  ["Food Science and Technology", "Preliminary", 2, "Healthy food choices", "healthy[\\s-]+food[\\s-]+choices"],
  ["Food Science and Technology", "Preliminary", 3, "Meals for a family", "meals[\\s-]+for[\\s-]+a[\\s-]+family"],
  ["Food Science and Technology", "Preliminary", 3, "Essential nutrients", "essential[\\s-]+nutrients"],
  ["Food Science and Technology", "Preliminary", 3, "Adapting meals for nutritional needs", "adapting[\\s-]+meals[\\s-]+for[\\s-]+nutritional[\\s-]+needs"],
  ["Food Science and Technology", "Preliminary", 4, "Planning simple menus", "planning[\\s-]+simple[\\s-]+menus"],
  ["Food Science and Technology", "Preliminary", 4, "Preparing and serving shared food", "preparing|serving[\\s-]+shared[\\s-]+food"],
  ["Food Science and Technology", "Preliminary", 4, "Kitchen teamwork", "kitchen[\\s-]+teamwork"],
  ["Materials Design and Technology", "ATAR", 1, "Design fundamentals", "design[\\s-]+fundamentals"],
  ["Materials Design and Technology", "ATAR", 1, "Human factors in design", "human[\\s-]+factors[\\s-]+in[\\s-]+design"],
  ["Materials Design and Technology", "ATAR", 1, "Design constraints", "design[\\s-]+constraints"],
  ["Materials Design and Technology", "ATAR", 2, "Designing for clients", "designing[\\s-]+for[\\s-]+clients"],
  ["Materials Design and Technology", "ATAR", 2, "Materials and production techniques", "materials|production[\\s-]+techniques"],
  ["Materials Design and Technology", "ATAR", 2, "Environmental impacts of materials", "environmental[\\s-]+impacts[\\s-]+of[\\s-]+materials"],
  ["Materials Design and Technology", "ATAR", 3, "Design aesthetics", "design[\\s-]+aesthetics"],
  ["Materials Design and Technology", "ATAR", 3, "Creative and critical design", "creative|critical[\\s-]+design"],
  ["Materials Design and Technology", "ATAR", 3, "Self-directed design briefs", "self\\-directed[\\s-]+design[\\s-]+briefs"],
  ["Materials Design and Technology", "ATAR", 4, "Design in cultural context", "design[\\s-]+in[\\s-]+cultural[\\s-]+context"],
  ["Materials Design and Technology", "ATAR", 4, "Social influences on design", "social[\\s-]+influences[\\s-]+on[\\s-]+design"],
  ["Materials Design and Technology", "ATAR", 4, "Historical and contemporary design", "historical|contemporary[\\s-]+design"],
  ["Materials Design and Technology", "General", 1, "Design fundamentals", "design[\\s-]+fundamentals"],
  ["Materials Design and Technology", "General", 1, "Communicating production processes", "communicating[\\s-]+production[\\s-]+processes"],
  ["Materials Design and Technology", "General", 1, "Products made for specific needs", "products[\\s-]+made[\\s-]+for[\\s-]+specific[\\s-]+needs"],
  ["Materials Design and Technology", "General", 2, "Target markets", "target[\\s-]+markets"],
  ["Materials Design and Technology", "General", 2, "Researching existing products", "researching[\\s-]+existing[\\s-]+products"],
  ["Materials Design and Technology", "General", 2, "Communicating design ideas", "communicating[\\s-]+design[\\s-]+ideas"],
  ["Materials Design and Technology", "General", 3, "Human factors", "human[\\s-]+factors"],
  ["Materials Design and Technology", "General", 3, "Creative design strategies", "creative[\\s-]+design[\\s-]+strategies"],
  ["Materials Design and Technology", "General", 3, "Design and production constraints", "design|production[\\s-]+constraints"],
  ["Materials Design and Technology", "General", 4, "Designing for the client", "designing[\\s-]+for[\\s-]+the[\\s-]+client"],
  ["Materials Design and Technology", "General", 4, "Material properties", "material[\\s-]+properties"],
  ["Materials Design and Technology", "General", 4, "Environmental impacts of production", "environmental[\\s-]+impacts[\\s-]+of[\\s-]+production"],
  ["Materials Design and Technology", "Preliminary", 1, "Introduction to design and production", "introduction[\\s-]+to[\\s-]+design|production"],
  ["Materials Design and Technology", "Preliminary", 1, "Prepared components", "prepared[\\s-]+components"],
  ["Materials Design and Technology", "Preliminary", 1, "Basic manufacturing skills", "basic[\\s-]+manufacturing[\\s-]+skills"],
  ["Materials Design and Technology", "Preliminary", 2, "Production planning", "production[\\s-]+planning"],
  ["Materials Design and Technology", "Preliminary", 2, "Following a production sequence", "following[\\s-]+a[\\s-]+production[\\s-]+sequence"],
  ["Materials Design and Technology", "Preliminary", 2, "Safe practical work", "safe[\\s-]+practical[\\s-]+work"],
  ["Materials Design and Technology", "Preliminary", 3, "Production experiences", "production[\\s-]+experiences"],
  ["Materials Design and Technology", "Preliminary", 3, "Design fundamentals", "design[\\s-]+fundamentals"],
  ["Materials Design and Technology", "Preliminary", 3, "Communicating the production process", "communicating[\\s-]+the[\\s-]+production[\\s-]+process"],
  ["Materials Design and Technology", "Preliminary", 4, "Designing for a purpose", "designing[\\s-]+for[\\s-]+a[\\s-]+purpose"],
  ["Materials Design and Technology", "Preliminary", 4, "Making a designed product", "making[\\s-]+a[\\s-]+designed[\\s-]+product"],
  ["Materials Design and Technology", "Preliminary", 4, "Evaluating the design process", "evaluating[\\s-]+the[\\s-]+design[\\s-]+process"]
].map(([subject, pathway, unit, statement, terms]) => ({
  area: 'Technologies', subject, pathway, year: unit < 3 ? 11 : 12,
  group: subject + ' ' + pathway, strand: 'Unit ' + unit, statement, terms: new RegExp(terms, 'i')
}));

const seniorLanguageCourses = [
  ["Aboriginal Languages of WA", "General", "Language in the local environment", "Past and present society", "People in the natural environment", "Language today"],
  ["Chinese: Second Language", "ATAR", "Teenagers", "Travel", "Here and now", "What next?"],
  ["Chinese: Second Language", "General", "Teenagers", "Things to do", "My world and your world", "Travel"],
  ["Chinese: Background Language", "ATAR"],
  ["Chinese: First Language", "ATAR", "Relationships and human interactions", "Communities in transition", "Adapting to different cultures", "Sustainability issues"],
  ["French: Second Language", "ATAR", "Everyday life", "Travel", "The media", "The world around us"],
  ["French: Second Language", "General", "The world of youth", "Travel", "Everyday life", "The francophone world"],
  ["French: Background Language", "ATAR"],
  ["German: Second Language", "ATAR", "Cultural interaction", "Finding a balance", "Here and now", "What next?"],
  ["German: Second Language", "General", "Personal identity and daily life", "Language in familiar settings", "Cultural interaction", "Finding a balance"],
  ["German: Background Language", "ATAR"],
  ["Hindi: Second Language", "ATAR", "Relationships", "Travel", "Exploring India", "New horizons"],
  ["Hindi: Background Language", "ATAR"],
  ["Indonesian: Second Language", "ATAR", "Our world", "Journeys", "Exploring texts", "Exploring issues"],
  ["Indonesian: Second Language", "General", "The world of youth", "Out and about in Indonesia", "Here and now", "Offering help"],
  ["Indonesian: Background Language", "ATAR"],
  ["Italian: Second Language", "ATAR", "Relationships", "Travel", "Italian contributions", "Yesterday, today and tomorrow"],
  ["Italian: Second Language", "General", "Here and now", "Things to do and places to go", "A healthy life", "Travel in Italy"],
  ["Italian: Background Language", "ATAR"],
  ["Japanese: Second Language", "ATAR", "Daily life", "Welcome to my country", "Young travellers", "Reflections and horizons"],
  ["Japanese: Second Language", "General", "Teenagers", "Neighbourhood", "Daily life", "Welcome to my country"],
  ["Japanese: Background Language", "ATAR"],
  ["Korean: Second Language", "ATAR", "Daily life", "Korean popular culture", "Travel", "Life after school"],
  ["Korean: Background Language", "ATAR"],
  ["Punjabi: Second Language", "ATAR", "Relationships", "Travel", "Culture and the arts", "Exploring opportunities"],
  ["Punjabi: Background Language", "ATAR"],
  ["Tamil: Second Language", "ATAR", "Relationships", "Travel", "Exploring Tamil culture", "Our world"],
  ["Tamil: Background Language", "ATAR"]
];

const seniorLanguageSkills = [
  ['Interaction', 'Exchange information and ideas in spoken or signed interactions.', 'conversation|speaking|oral interaction|dialogue|signing'],
  ['Interpreting texts', 'Interpret and respond to spoken, written or visual texts.', 'listening|reading comprehension|text analysis|interpreting texts'],
  ['Creating texts', 'Create texts adapted to purpose, context and audience.', 'writing|text creation|composition'],
  ['Language and culture', 'Apply language conventions and examine links between language and culture.', 'grammar|vocabulary|intercultural|language and culture']
];

const seniorLanguagePoints = seniorLanguageCourses.flatMap(([subject, pathway, ...themes]) =>
  [1, 2, 3, 4].flatMap(unit => seniorLanguageSkills.map(([skill, statement, terms]) => ({
    year: unit < 3 ? 11 : 12, area: 'Languages', subject, pathway, group: subject + ' ' + pathway,
    strand: 'Unit ' + unit + (themes[unit - 1] ? ' · ' + themes[unit - 1] : ''),
    statement: skill + ' · ' + statement, terms: new RegExp(terms, 'i')
  })))
);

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
  [7,"Understanding number","Use diagrams and numerical examples to explain how multiplication and division work with positive fractions.","fraction models?|fraction bars?|fraction.{0,25}(multiplication|division)|(multiply|divide).{0,20}fractions"],
  [7,"Understanding number","Use diagrams and numerical examples to explain multiplication and division with positive decimals.","decimal models?|decimal.{0,25}(multiplication|division)|(multiply|divide).{0,20}decimals"],
  [7,"Understanding number","Use place value to round decimals to a given number of decimal places.","round.{0,24}decimals?|decimal places|decimal rounding"],
  [7,"Understanding number","Explain why calculation methods work using number properties, partitioning, inverse operations and the order of operations.","order of operations|distributive law|commutative law|associative law|inverse operations|partitioning"],
  [7,"Understanding number","Compare quantities using ratios and fractions, and connect equivalent ratios with equivalent fractions.","equivalent ratios?|ratio and fractions?|ratio simplification"],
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
  [8,"Understanding number","Use proportional reasoning to find missing values in equivalent ratios and fractions.","proportional reasoning|equivalent ratios?|missing.{0,20}(ratio|fraction)"],
  [8,"Understanding number","Compare and use familiar rates, including rates shown on graphs of a changing quantity over time.","unit rates?|distance.time|speed.time|rates? and ratios?|rates? of change"],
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

// Mathematics Applications ATAR content descriptions, paraphrased from the SCSA syllabuses.
const applicationsPoints = [
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.1 · Convert salaries and hourly rates into pay and include overtime or other earnings.","hourly rate|overtime|salary"],
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.2 · Work out payments from government benefits or pension schedules.","government allowance|pension"],
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.3 · Create a personal budget that accounts for fixed and discretionary spending.","personal budget|budgeting"],
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.4 · Compare value for money by calculating unit prices.","unit cost|unit pric"],
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.5 · Apply percentage changes in practical pricing and financial situations.","percentage change|discount|markup|gst"],
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.6 · Use exchange rates to convert purchases into Australian dollars.","currency conversion|exchange rate"],
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.7 · Find share dividend payments from a rate or a dividend per share.","dividend"],
  [11,"Unit 1","1.1 · Consumer arithmetic","1.1.8 · Use spreadsheets to perform repeated consumer arithmetic calculations.","spreadsheet.{0,30}(budget|consumer|finance)"],
  [11,"Unit 1","1.2 · Algebra and matrices","1.2.1 · Evaluate an algebraic expression after substituting numbers.","substitut.{0,25}express|evaluat.{0,25}express"],
  [11,"Unit 1","1.2 · Algebra and matrices","1.2.2 · Evaluate the subject of a formula using known values for the other variables.","substitut.{0,25}formula|evaluat.{0,25}formula"],
  [11,"Unit 1","1.2 · Algebra and matrices","1.2.3 · Build and interpret a table of values from a formula using technology.","table of values|spreadsheet.{0,22}formula"],
  [11,"Unit 1","1.2 · Algebra and matrices","1.2.4 · Arrange information in a matrix and interpret rows and columns.","matrix representation|organis.{0,20}matri"],
  [11,"Unit 1","1.2 · Algebra and matrices","1.2.5 · Recognise common matrix types and give their dimensions.","identity matrix|zero matrix|matrix order|matrix dimensions"],
  [11,"Unit 1","1.2 · Algebra and matrices","1.2.6 · Add and subtract matrices, multiply by a scalar and find matrix products.","matrix operations|matrix multiplication|scalar multiplication"],
  [11,"Unit 1","1.2 · Algebra and matrices","1.2.7 · Use matrix operations, products or powers to solve a practical problem.","matrix powers|matrix model|matrix applications"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.1 · Apply Pythagoras in practical plane and simple solid geometry problems.","pythagor"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.2 · Find perimeters and areas in practical problems involving circles, sectors or composite shapes.","circle area|arc length|sector|composite area"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.3 · Calculate volumes of common solids and composites.","volume of|volume.{0,18}(sphere|prism|cone|cylinder)"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.4 · Calculate surface areas of common solids and composites.","surface area"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.5 · Recognise when plane figures, including triangles, are similar.","similar figures|similar triangles"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.6 · Use the scale factor to calculate corresponding lengths of similar figures.","linear scale|scale factor"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.7 · Read lengths from scale diagrams, maps and plans and apply them to practical problems.","scale drawing|scale plan|map scale"],
  [11,"Unit 1","1.3 · Shape and measurement","1.3.8 · Use scale factors to relate both areas and volumes of similar objects.","area scale|volume scale|similar solids"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.1 · Plan and carry out the stages of a statistical investigation.","statistical investigation"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.2 · Distinguish ordered categories from categories with no natural order.","ordinal|nominal"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.3 · Distinguish count data from continuous measurements.","discrete.{0,25}continuous|data types"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.4 · Select a suitable display and describe a distribution and its unusual values.","stem plot|dot plot|histogram|distribution shape"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.5 · Calculate and interpret mean and standard deviation using technology.","standard deviation"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.6 · Describe values by how many standard deviations they are from the mean.","standard scores?|z.scores?"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.7 · Find quantiles of a normal distribution using its mean and standard deviation.","normal quantile|inverse normal|normal percentile"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.8 · Apply the empirical rule to approximately normal data.","empirical rule|68.{0,12}95.{0,12}99"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.9 · Find probabilities for values from a specified normal distribution.","normal distribution|normal probability"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.10 · Build parallel box plots and identify potential outliers using IQR fences.","parallel box|box plots?|outlier fences?"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.11 · Compare numerical groups using appropriate location and spread measures and plots.","compar.{0,24}(distributions|box plots)|interquartile range"],
  [11,"Unit 2","2.1 · Univariate data analysis and statistical investigation","2.1.12 · Use the investigation process to draw evidence-based comparisons between groups.","statistical investigation|compar.{0,22}(groups|distributions)"],
  [11,"Unit 2","2.2 · Applications of trigonometry","2.2.1 · Find missing sides or angles in right triangles with trigonometric ratios.","right.triangle trigonometry|soh.?cah.?toa"],
  [11,"Unit 2","2.2 · Applications of trigonometry","2.2.2 · Find a triangle’s area from two sides and the angle between them.","area.{0,24}triangle.{0,18}(sine|trig)|trigonometric area"],
  [11,"Unit 2","2.2 · Applications of trigonometry","2.2.3 · Apply the sine rule for acute triangles and the cosine rule to non-right triangles.","sine rule|cosine rule"],
  [11,"Unit 2","2.2 · Applications of trigonometry","2.2.4 · Use trigonometry in practical problems including bearings.","bearings|elevation and depression|trigonometric applications"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.1 · Recognise and solve linear equations, using technology for complex cases.","linear equations"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.2 · Form, solve and interpret a linear equation from a practical situation.","linear.{0,20}word problems?|linear equation.{0,24}model"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.3 · Draw straight-line graphs manually or with technology.","straight.line graph|graphing linear"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.4 · Find a line’s gradient and intercepts from its equation or graph.","gradient.{0,26}intercept|slope.{0,26}intercept"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.5 · Use a straight-line graph to model and analyse a practical linear relationship.","linear modelling|linear model"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.6 · Explain what the gradient and intercepts of a linear model mean in context.","interpret.{0,25}(gradient|slope|intercept)"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.7 · Solve pairs of linear equations graphically or algebraically.","simultaneous equations|systems of linear"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.8 · Use the intersection of two lines to resolve a practical problem such as break-even.","break.even|intersection of two lines"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.9 · Sketch piecewise linear graphs and step graphs.","piecewise|step graphs?"],
  [11,"Unit 2","2.3 · Linear equations and their graphs","2.3.10 · Interpret the segments or steps of practical graphs.","piecewise|step graphs?"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.1 · Frame a statistical question and plan to investigate a relationship between two variables.","statistical investigation"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.2 · Construct a two-way frequency table and calculate marginal totals and percentages.","two.way tables?|marginal totals"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.3 · Choose row or column percentages to look for categorical association.","conditional proportions?|two.way tables?"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.4 · Describe a categorical association by comparing group percentages.","categorical association|two.way tables?"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.5 · Construct scatter plots to look for patterns between numerical variables.","scatter plots?"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.6 · Describe association by direction, form and strength.","scatter plots?|strength.{0,22}association"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.7 · Calculate and interpret Pearson’s correlation coefficient with technology.","correlation coefficient|pearson"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.8 · Identify which variable explains or predicts the response variable.","response variable|explanatory variable"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.9 · Use a scatter plot to decide what kind of relationship the data suggest.","scatter plots?"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.10 · Fit a least-squares line to model a linear relationship.","least.squares|linear regression"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.11 · Check whether a linear fit is suitable with a residual plot.","residual plots?"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.12 · Interpret the fitted slope and intercept in the original context.","regression.{0,25}(slope|intercept)|slope.{0,20}intercept"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.13 · Interpret the proportion of variation explained by a linear model.","coefficient of determination|r.squared"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.14 · Make predictions using the fitted equation.","regression predictions?|predict.{0,20}regression"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.15 · Distinguish predictions within the observed range from predictions beyond it.","interpolation|extrapolation"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.16 · Report the analysis and findings clearly and concisely.","bivariate analysis|statistical report"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.17 · Explain why an observed association alone cannot establish a causal relationship.","correlation.{0,20}causation|association.{0,20}causation"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.18 · Consider alternatives such as chance or a related third variable when discussing association.","confounding|lurking variables?|correlation.{0,20}causation"],
  [12,"Unit 3","3.1 · Bivariate data analysis","3.1.19 · Complete a statistical investigation into the relationship between variables.","bivariate investigation|statistical investigation"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.1 · Generate arithmetic terms from a recurrence rule.","arithmetic sequence|arithmetic recurrence"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.2 · Represent arithmetic sequences in tables and graphs and identify their linear behaviour.","arithmetic sequence|linear sequence"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.3 · Find a rule giving any term of an arithmetic sequence.","arithmetic sequence|arithmetic nth term"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.4 · Use arithmetic sequences to model linear growth or decay.","arithmetic growth|arithmetic sequence|linear growth"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.5 · Generate geometric terms using a recurrence rule.","geometric sequence|geometric recurrence"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.6 · Display geometric terms in tables and graphs and identify their behaviour.","geometric sequence|geometric growth"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.7 · Find a formula for any term of a geometric sequence.","geometric sequence|geometric nth term"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.8 · Apply geometric sequences to practical growth or decay models.","geometric sequence|exponential growth|exponential decay"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.9 · Generate and examine terms from a general first-order linear recurrence.","first.order recurrence|linear recurrence"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.10 · Investigate the long-term behaviour of a sequence defined by recurrence.","long.term behaviour|recurrence relation"],
  [12,"Unit 3","3.2 · Growth and decay in sequences","3.2.11 · Model and analyse practical situations using first-order recurrence relations.","recurrence model|recurrence relation"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.1 · Use graph terminology for vertices, edges, loops, degrees and connectedness.","graph theory|vertices.{0,20}edges"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.2 · Build a network model of a practical situation.","network model|network diagrams?"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.3 · Form adjacency matrices from graphs or digraphs and use them to analyse connections.","adjacency matri"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.4 · Identify planar graphs and their faces.","planar graphs?"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.5 · Solve planar-graph problems using Euler’s formula linking vertices, edges and faces.","euler.{0,15}formula|planar graphs?"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.6 · Distinguish walks, trails, paths and closed versions of these in networks.","walks.{0,25}trails|paths.{0,25}trails"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.7 · Find shortest paths in practical network problems.","shortest path|dijkstra"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.8 · Identify Eulerian and semi-Eulerian graphs and determine when trails exist.","eulerian|euler trails?"],
  [12,"Unit 3","3.3 · Graphs and networks","3.3.9 · Identify Hamiltonian and semi-Hamiltonian graphs and use vertex visits in practical route problems.","hamiltonian"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.1 · Plot observations in time order.","time series plots?|time series graphs?"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.2 · Describe long-term trends, seasonality and other features of time series plots.","time series trend|time series|seasonality"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.3 · Smooth time series data with moving averages, including spreadsheet methods.","moving average"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.4 · Calculate seasonal indices by the average percentage method.","seasonal indices|seasonal index"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.5 · Remove seasonal effects to analyse a time series.","deseasonalis|seasonal adjustment"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.6 · Fit a least-squares line to the long-term trend in time series data.","time series regression|least.squares"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.7 · Use a trend line to predict values and adjust the predictions for seasonality.","seasonal forecast|seasonal adjustment|time series forecast"],
  [12,"Unit 4","4.1 · Time series analysis","4.1.8 · Apply the statistical investigation process to a time series question.","time series investigation|time series analysis"],
  [12,"Unit 4","4.2 · Loans, investments and annuities","4.2.1 · Model compound-interest loans or investments using recurrence and investigate changed parameters.","compound interest|compound recurrence"],
  [12,"Unit 4","4.2 · Loans, investments and annuities","4.2.2 · Calculate and compare effective annual interest rates.","effective annual rate|effective interest"],
  [12,"Unit 4","4.2 · Loans, investments and annuities","4.2.3 · Use financial technology to solve compound-interest problems.","compound interest|financial calculator"],
  [12,"Unit 4","4.2 · Loans, investments and annuities","4.2.4 · Use recurrence to analyse reducing-balance loans.","reducing.balance|loan recurrence"],
  [12,"Unit 4","4.2 · Loans, investments and annuities","4.2.5 · Use financial technology to solve reducing-balance loan problems.","reducing.balance|loan amortisation"],
  [12,"Unit 4","4.2 · Loans, investments and annuities","4.2.6 · Model an annuity with recurrence and investigate how its terms affect the result.","annuit|annuity recurrence"],
  [12,"Unit 4","4.2 · Loans, investments and annuities","4.2.7 · Solve annuity problems using a financial calculator or software.","annuit|present value|future value"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.1 · Recognise practical situations that can be represented by trees or spanning trees.","spanning tree|network trees"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.2 · Find a minimum spanning tree in a connected weighted graph.","minimum spanning tree|prim.{0,10}algorithm|kruskal"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.3 · Use a spanning tree to find the least-cost way to connect locations.","minimal connector|minimum spanning tree"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.4 · Draw project networks showing activity durations and dependencies.","project network|precedence network"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.5 · Scan forward and backward to find earliest and latest activity start times.","earliest start|latest start|backward scan"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.6 · Find the critical path using earliest and latest start times.","critical path"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.7 · Determine the shortest possible project completion time from the critical path.","critical path|project completion"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.8 · Calculate available float for non-critical activities.","float time|slack time"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.9 · Solve small maximum-flow problems using cuts and network capacity.","maximum flow|minimum cut"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.10 · Use a bipartite graph, matrix or table to represent an allocation problem.","bipartite graph|assignment problem"],
  [12,"Unit 4","4.3 · Networks and decision mathematics","4.3.11 · Find an optimal allocation using inspection or an assignment algorithm.","hungarian algorithm|optimal assignment"]
].map(([year, group, strand, statement, terms]) => ({
  year, group, strand, statement, terms: new RegExp(terms, 'i'),
  area: 'Mathematics', subject: 'Mathematics Applications'
}));

// Mathematics Methods ATAR Year 11, SCSA syllabus for teaching from 2026.
const methodsYear11Points = [
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.1 · Recognise a combination as an unordered selection of distinct objects.","combinations"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.2 · Use combination notation and calculate the number of selections.","binomial coefficient|combinations|ncr"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.3 · Relate Pascal’s triangle to combination counts and binomial expansions.","pascal|binomial expansion"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.4 · Describe sample spaces and events using sets.","sample spaces?"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.5 · Use set notation for unions, intersections, complements and exclusive events.","set notation|union.{0,22}intersection|venn"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.6 · Represent practical events and relationships with sets and Venn diagrams.","venn diagrams?"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.7 · Interpret probability as a measure of likelihood.","probability scale|likelihood"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.8 · Recognise the bounds for probabilities and identify impossible and certain events.","impossible and certain|probability scale"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.9 · Use the addition rule and complement rule to calculate event probabilities.","addition rule|complement rule|probability.{0,20}union"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.10 · Estimate probabilities with observed relative frequencies.","relative frequenc|experimental probability"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.11 · Identify conditional events from their wording and explain their meaning.","conditional probability"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.12 · Use conditional notation and the product rule to find joint probabilities.","conditional probability|multiplication rule"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.13 · Determine what it means for one event to be independent of another.","independent events"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.14 · Apply the product rule for independent events and use it to test independence.","independent events|multiplication rule"],
  ["Mathematics Methods ATAR · Unit 1","1.1 · Counting and probability","1.1.15 · Use observed frequencies to estimate conditional probabilities and investigate independence.","conditional.{0,20}frequenc|two.way tables"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.1 · Identify a line’s intercepts and gradient from its equation or graph.","linear graph|gradient.{0,25}intercept"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.2 · Find equations of straight lines, including parallel and perpendicular lines.","equation of a line|parallel.{0,20}perpendicular"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.3 · Recognise practical situations in which two variables have a quadratic relationship.","quadratic model|quadratic relationship"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.4 · Identify the shapes and features of parent and transformed parabolas.","parabol|quadratic graph"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.5 · Solve quadratics using methods including completing the square and the quadratic formula.","completing the square|quadratic formula"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.6 · Find the equation of a quadratic from given features or points.","equation.{0,20}quadratic|equation.{0,20}parabola"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.7 · Use the discriminant and find a quadratic’s zeros and turning point.","discriminant|quadratic.{0,25}turning point"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.8 · Recognise the main features of a quadratic in general form.","quadratic graph|general form.{0,16}quadratic"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.9 · Explain and recognise inverse proportional relationships.","inverse proportion|inverse variation"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.10 · Identify and find equations of reciprocal graphs and their transformations.","reciprocal graph|rectangular hyperbola"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.11 · Describe the shape and end behaviour of positive-integer, reciprocal and square-root power graphs.","power functions?|square.root graph|reciprocal graph"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.12 · Identify polynomial coefficients and degree.","polynomial degree|degree of.{0,15}polynomial|polynomial coefficient"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.13 · Expand products to form quadratic or cubic polynomials.","expand.{0,22}(binomial|polynomial)|polynomial expansion"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.14 · Identify cubic graph features and determine equations in factored or transformed form.","cubic graph|cubic functions"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.15 · Factorise cubics when roots are known or can be read from a graph.","factor.{0,18}cubic|roots.{0,18}cubic"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.16 · Solve cubic equations when roots are readily available or by using technology.","solve.{0,18}cubic|cubic equations"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.17 · Identify a circle’s centre and radius and work between its graph and equation.","equation of a circle|circle equation"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.18 · Recognise the shape and axis of symmetry of the sideways parabola y² = x.","sideways parabola|horizontal parabola"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.19 · Explain a function as a rule assigning each input a single output.","definition of a function|function mapping"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.20 · Read and write function notation and find domain and range.","domain and range|function notation"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.21 · Interpret the graph of a function as input-output pairs.","function graph|graph of a function"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.22 · Sketch horizontal and vertical translations of a function graph.","graph translations|function translations|graph transformations"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.23 · Sketch horizontal and vertical dilations of a function graph.","graph dilations|function dilations|graph transformations"],
  ["Mathematics Methods ATAR · Unit 1","1.2 · Functions and graphs","1.2.24 · Distinguish functions from other relations with the vertical line test.","vertical line test|functions and relations"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.1 · Use sine, cosine and tangent as ratios of sides in right-angled triangles.","soh.?cah.?toa|right.triangle trigonometry"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.2 · Define sine, cosine and tangent with the unit circle in degrees and identify their periods.","unit circle|trigonometric periodicity"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.3 · Connect a line’s inclination to its gradient using tangent.","angle of inclination|gradient.{0,24}tangent"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.4 · Apply the sine rule, including the ambiguous case, the cosine rule and the trigonometric area formula.","sine rule|cosine rule|ambiguous case"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.5 · Define radian measure and convert between radians and degrees.","radian measure|degrees.{0,20}radians?"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.6 · Use radians to calculate arc lengths and areas of sectors or segments.","arc length|sector area|circular segments?"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.7 · Use the unit circle to define trigonometric functions and periods in radians.","unit circle|trigonometric periodicity"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.8 · Find exact trig values at multiples of π/6 and π/4.","exact trig|special angles|exact trigonometric"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.9 · Identify the graphs of sine, cosine and tangent over extended domains.","trigonometric graphs|sine graph|cosine graph|tangent graph"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.10 · Explain and sketch how a multiplier changes sine and cosine amplitudes.","amplitude|trigonometric transformations"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.11 · Explain and sketch how an input multiplier changes a trigonometric graph’s period.","period.{0,22}(sine|cosine|tangent)|trigonometric transformations"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.12 · Explain and sketch phase shifts in sine, cosine and tangent graphs.","phase shift|trigonometric transformations"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.13 · Relate sine and cosine graphs through quarter-period translations.","phase shift|sine.{0,18}cosine.{0,18}translation"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.14 · Prove and use angle addition and subtraction identities.","angle sum|angle difference|compound angle"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.15 · Model and solve problems involving periodic behaviour with trigonometric functions.","trigonometric model|periodic model|sinusoidal model"],
  ["Mathematics Methods ATAR · Unit 1","1.3 · Trigonometric functions","1.3.16 · Solve trigonometric equations algebraically in simple cases or with technology.","trigonometric equations"],
  ["Mathematics Methods ATAR · Unit 2","2.1 · Exponential functions","2.1.1 · Apply index laws including fractional and negative powers.","index laws|negative indices|fractional indices"],
  ["Mathematics Methods ATAR · Unit 2","2.1 · Exponential functions","2.1.2 · Translate between roots and fractional powers.","fractional indices|radicals"],
  ["Mathematics Methods ATAR · Unit 2","2.1 · Exponential functions","2.1.3 · Use scientific notation and significant figures.","scientific notation|significant figures"],
  ["Mathematics Methods ATAR · Unit 2","2.1 · Exponential functions","2.1.4 · Establish and apply the algebraic rules for exponential functions.","exponential properties|index laws"],
  ["Mathematics Methods ATAR · Unit 2","2.1 · Exponential functions","2.1.5 · Identify the shape, intercept and asymptote of exponential graphs.","exponential graphs?|exponential asymptote"],
  ["Mathematics Methods ATAR · Unit 2","2.1 · Exponential functions","2.1.6 · Select and apply an exponential model in a practical context.","exponential growth|exponential decay|exponential model"],
  ["Mathematics Methods ATAR · Unit 2","2.1 · Exponential functions","2.1.7 · Solve exponential equations by algebra where appropriate or using technology.","exponential equations"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.1 · Generate an arithmetic sequence from its recurrence and common difference.","arithmetic sequence|common difference"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.2 · Derive and use an explicit formula for a term of an arithmetic sequence.","arithmetic nth|arithmetic sequence"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.3 · Model discrete linear growth or decay with arithmetic sequences.","arithmetic sequence|linear growth"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.4 · Derive and use the finite arithmetic series sum.","arithmetic series|arithmetic sum"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.5 · Generate a geometric sequence recursively using its common ratio.","geometric sequence|common ratio"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.6 · Derive and use an explicit term formula for a geometric sequence.","geometric nth|geometric sequence"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.7 · Examine the limiting behaviour of terms in a geometric sequence.","geometric limit|limiting behaviour|convergence"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.8 · Derive and use the finite sum formula for a geometric series.","geometric series|geometric sum"],
  ["Mathematics Methods ATAR · Unit 2","2.2 · Arithmetic and geometric sequences and series","2.2.9 · Model practical growth or decay with geometric sequences.","geometric growth|geometric decay|geometric sequence"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.1 · Interpret a difference quotient as the gradient of a secant.","difference quotient|secant"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.2 · Use delta notation to represent increments in the variables.","delta notation|increments|change in x"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.3 · Express a ratio of increments with Leibniz notation.","leibniz|difference quotient"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.4 · Connect average change and secant gradient to different forms of the difference quotient.","average rate of change|secant"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.5 · Investigate what happens to a difference quotient when the interval approaches zero.","difference quotient|first principles"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.6 · Define the derivative at a point using the limit of a difference quotient.","first principles|definition of derivative"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.7 · Write derivatives in Leibniz and function notation.","leibniz|derivative notation"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.8 · Interpret a derivative as an instantaneous rate of change.","instantaneous rate of change"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.9 · Interpret a derivative as the gradient of a tangent.","tangent gradient|gradient of a tangent"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.10 · Estimate derivatives of simple powers numerically.","numerical differentiation|approximate.{0,20}derivative"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.11 · Investigate cases where the rate of change varies with the input.","variable rate of change|rate of change"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.12 · Derive and use the power rule for positive integer powers.","power rule|differentiat.{0,20}powers"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.13 · Recognise the derivative as a new function.","derivative function|gradient function"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.14 · Use linearity to differentiate sums and constant multiples.","linearity of differentiation|differentiat.{0,20}polynomial"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.15 · Differentiate polynomial functions.","differentiat.{0,20}polynomial|polynomial derivatives"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.16 · Calculate instantaneous rates of change from derivative values.","instantaneous rate of change"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.17 · Find the gradient and equation of a tangent line.","equation of a tangent|tangent equation"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.18 · Read velocity as tangent gradient on a position-time graph.","position.time|displacement.time"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.19 · Differentiate displacement with respect to time to obtain velocity.","displacement.{0,25}velocity|kinematics calculus"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.20 · Sketch simple polynomial curves using stationary points and local extrema.","stationary points|curve sketching|local extrema"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.21 · Use polynomial derivatives and endpoints to optimise on a bounded interval.","optimisation|optimization|maximum and minimum"],
  ["Mathematics Methods ATAR · Unit 2","2.3 · Introduction to differential calculus","2.3.22 · Find antiderivatives of polynomials.","antiderivative|indefinite integr|anti.derivative"]
].map(([group, strand, statement, terms]) => ({
  year: 11, group, strand, statement, terms: new RegExp(terms, 'i'),
  area: 'Mathematics', subject: 'Mathematics Methods'
}));

// Mathematics Methods ATAR Year 12, SCSA syllabus for teaching from 2027.
const methodsYear12Points = [
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.1 · Estimate the limiting difference quotient for an exponential function at zero.","difference quotient|exponential limit"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.2 · Identify e as the base for which that limit is one.","natural exponential|exponential limit"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.3 · Derive and apply the derivative of eˣ.","differentiat.{0,25}exponential|exponential derivatives"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.4 · Use natural exponential functions to model practical growth or decay.","exponential growth|exponential decay"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.5 · Derive the derivatives of sine and cosine in radians.","trigonometric derivatives|differentiat.{0,20}(sine|cosine|trigonometric)"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.6 · Solve practical problems with trigonometric functions and their derivatives.","trigonometric model|trigonometric derivatives"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.7 · Differentiate using the product and quotient rules.","product rule|quotient rule"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.8 · Identify composite functions and use the chain rule to differentiate them.","chain rule|composite function"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.9 · Combine differentiation rules for expressions involving powers, exponentials or trigonometric functions.","product rule|quotient rule|chain rule"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.10 · Approximate the change in output using the derivative and a small input increment.","increments formula|linear approximation|differentials"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.11 · Interpret the second derivative as the rate of change of the first derivative.","second derivative"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.12 · Obtain acceleration by differentiating position twice with respect to time.","acceleration.{0,25}derivative|kinematics calculus"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.13 · Relate concavity and inflection points to the second derivative.","concavity|inflection points?"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.14 · Use the second derivative test to classify local extrema.","second derivative test|classif.{0,20}stationary"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.15 · Sketch a function using derivatives to locate stationary and inflection points.","curve sketching|stationary points|inflection points?"],
  ["Mathematics Methods ATAR · Unit 3","3.1 · Further differentiation and applications","3.1.16 · Use first and second derivatives to solve optimisation problems.","optimisation|optimization"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.1 · Explain why antidifferentiation reverses differentiation.","antiderivative|anti.differentiat"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.2 · Use indefinite integral notation and include the constant of integration.","indefinite integr|constant of integration"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.3 · Integrate powers using the power rule where the exponent is not −1.","integration power rule|integrat.{0,25}powers|indefinite integr"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.4 · Derive and apply the integral of eˣ.","integrat.{0,25}exponential|exponential integrals?"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.5 · Integrate sine and cosine functions.","integrat.{0,24}(sine|cosine|trig)|trigonometric integrals?"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.6 · Use linearity to integrate sums and constant multiples.","linearity of integr|indefinite integr"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.7 · Integrate functions whose input is a linear expression in x.","reverse chain rule|linear substitution"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.8 · Recognise a family of curves that share a derivative and differ by a constant.","constant of integration|family of curves"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.9 · Find the original function from its derivative and an initial value.","initial condition|constant of integration"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.10 · Approximate area by adding areas of narrow rectangles.","riemann|rectangle approximation"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.11 · Define a definite integral as the limit of approximating sums.","riemann|definite integral"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.12 · Interpret a definite integral as area when the function is non-negative.","area under.{0,12}curve|definite integral"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.13 · Interpret a definite integral as signed area when values may be negative.","signed area|definite integral"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.14 · Apply linearity and additivity when combining definite integrals.","integral properties|linearity of integr|definite integral"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.15 · Investigate signed area accumulated up to a variable upper limit.","accumulation function|signed area function"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.16 · Use the fundamental theorem to differentiate an area accumulation function.","fundamental theorem|accumulation function"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.17 · Evaluate a definite integral by subtracting antiderivative values at the bounds.","fundamental theorem|definite integral"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.18 · Integrate a rate function to calculate total change.","integrat.{0,20}rate|total change|marginal rate"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.19 · Calculate the area under a curve.","area under.{0,12}curve"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.20 · Find the area enclosed between graphs of functions.","area between.{0,12}curves|area bounded"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.21 · Integrate velocity to obtain displacement in straight-line motion.","velocity.{0,24}displacement|displacement.{0,20}integr"],
  ["Mathematics Methods ATAR · Unit 3","3.2 · Integrals","3.2.22 · Find position from acceleration and the initial position and velocity.","kinematics calculus|acceleration.{0,24}integr"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.1 · Define a discrete random variable and represent its probability distribution.","discrete random|discrete probability"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.2 · Use relative frequencies to estimate event probabilities from data.","relative frequenc|empirical probability"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.3 · Use a discrete uniform distribution when outcomes are equally likely.","discrete uniform|uniform discrete"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.4 · Recognise examples of discrete distributions with unequal probabilities.","non.uniform discrete|discrete random"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.5 · Interpret expected value as the long-run average and calculate it.","expected value|expectation"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.6 · Calculate and interpret variance and standard deviation for discrete distributions.","variance|discrete random"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.7 · Describe how shifting or scaling a discrete variable affects its mean and standard deviation.","linear transformation.{0,24}(random|mean)|scal.{0,20}variance"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.8 · Use a discrete probability model to solve practical problems.","discrete random|discrete probability"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.9 · Represent a two-outcome situation with a Bernoulli variable.","bernoulli"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.10 · Identify conditions that suit a Bernoulli model.","bernoulli"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.11 · Determine the expected value and variance of a Bernoulli variable.","bernoulli.{0,24}(mean|variance)"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.12 · Apply Bernoulli distributions to practical problems.","bernoulli"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.13 · Explain how a binomial variable counts successes in repeated independent Bernoulli trials.","bernoulli trials|binomial distribution"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.14 · Identify situations that satisfy binomial assumptions.","binomial assumptions|binomial distribution"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.15 · Calculate binomial probabilities and determine their mean and variance.","binomial probability|binomial distribution"],
  ["Mathematics Methods ATAR · Unit 3","3.3 · Discrete random variables","3.3.16 · Solve practical problems using binomial distributions.","binomial distribution|binomial applications"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.1 · Write a logarithm as the exponent required to produce a number.","definition of logarithm|logarithmic form"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.2 · Apply the laws for logarithms of products, quotients and powers.","log laws|laws of logarithms"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.3 · Use the inverse relationship between exponentials and logarithms.","inverse exponential|exponential.{0,24}logarithm"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.4 · Read and use scales based on logarithms.","logarithmic scale|log scale"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.5 · Use logarithms to solve exponential equations.","exponential equations"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.6 · Identify the asymptote, intercept and shape of a logarithmic graph.","logarithmic graph|graph.{0,24}logarithm"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.7 · Solve simple logarithmic equations algebraically and graphically.","logarithmic equations|solve.{0,22}logarithm"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.8 · Choose and apply logarithmic models to practical situations.","logarithmic model|logarithmic scale"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.9 · Define the natural logarithm as logarithm to base e.","natural logarithm|natural log"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.10 · Use the inverse relationship between eˣ and ln x.","natural logarithm|inverse exponential"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.11 · Derive and apply the derivative of ln x.","differentiat.{0,22}logarithm|logarithmic derivative"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.12 · Derive and use the integral of the reciprocal function.","integrat.{0,22}reciprocal|logarithmic integral|integrat.{0,18}1/x"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.13 · Differentiate composite natural logarithmic expressions.","logarithmic derivative|logarithm.{0,22}chain rule"],
  ["Mathematics Methods ATAR · Unit 4","4.1 · The logarithmic function","4.1.14 · Use logarithmic derivatives in practical contexts.","logarithmic derivative|logarithmic model"],
  ["Mathematics Methods ATAR · Unit 4","4.2 · Continuous random variables and the normal distribution","4.2.1 · Estimate probabilities from relative frequencies and histograms.","relative frequenc|histogram"],
  ["Mathematics Methods ATAR · Unit 4","4.2 · Continuous random variables and the normal distribution","4.2.2 · Describe a continuous random variable through density and cumulative distribution functions.","probability density|cumulative distribution|continuous random"],
  ["Mathematics Methods ATAR · Unit 4","4.2 · Continuous random variables and the normal distribution","4.2.3 · Calculate and interpret mean, variance and standard deviation for a continuous variable.","continuous random|probability density|continuous variance"],
  ["Mathematics Methods ATAR · Unit 4","4.2 · Continuous random variables and the normal distribution","4.2.4 · Describe how scaling or shifting changes the mean and standard deviation.","linear transformation.{0,24}(random|mean)|scal.{0,20}variance"],
  ["Mathematics Methods ATAR · Unit 4","4.2 · Continuous random variables and the normal distribution","4.2.5 · Recognise practical data that can be modelled by a normal distribution.","normal distribution|normal model"],
  ["Mathematics Methods ATAR · Unit 4","4.2 · Continuous random variables and the normal distribution","4.2.6 · Identify the features of the normal density including symmetry and the roles of mean and spread.","normal distribution|normal density"],
  ["Mathematics Methods ATAR · Unit 4","4.2 · Continuous random variables and the normal distribution","4.2.7 · Calculate normal distribution probabilities and quantiles, using technology as appropriate.","normal probability|normal distribution|normal quantile"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.1 · Explain what makes a sample random.","random sampling|random sample"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.2 · Explain sources of sampling bias and how to reduce them.","sampling bias|random sampling"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.3 · Use simulations and graphs to examine variability between random samples.","sampling variability|sampling distribution"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.4 · Treat a sample proportion as a variable that changes from sample to sample.","sample proportion|sampling distribution"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.5 · Examine when the distribution of sample proportions is approximately normal.","sampling distribution|normal approximation"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.6 · Simulate sampling over different proportions and sample sizes to investigate variation.","sample proportion|sampling simulation"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.7 · Explain how an interval estimate can describe an unknown population parameter.","interval estimate|confidence interval"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.8 · Construct and interpret approximate confidence intervals for a population proportion.","confidence interval.{0,24}proportion|confidence interval|population proportion"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.9 · Calculate and interpret the approximate margin of error.","margin of error"],
  ["Mathematics Methods ATAR · Unit 4","4.3 · Interval estimates for proportions","4.3.10 · Simulate multiple confidence intervals to examine their variability and coverage.","confidence interval simulation|coverage probability|confidence interval"]
].map(([group, strand, statement, terms]) => ({
  year: 12, group, strand, statement, terms: new RegExp(terms, 'i'),
  area: 'Mathematics', subject: 'Mathematics Methods'
}));

// SCSA Specialist, Essential, Foundation and Preliminary content descriptions.
const remainingSeniorMaths = [
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.1 · Distinguish implications, converses, inverses, contrapositives, negations and equivalence.","contrapositive|implication","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.2 · Prove a statement by contradiction.","proof by contradiction","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.3 · Read and write symbolic implications and equivalences.","implication|logical equivalence","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.4 · Use universal and existential quantifiers.","quantifiers?|for all.{0,16}exists","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.5 · Use examples and counterexamples to test statements.","counterexamples?","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.6 · Prove and apply the right angle subtended by a diameter.","semicircle|circle theorem","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.7 · Relate the angle at the centre of a circle to an angle subtended by the same arc on its circumference.","angle at the centre|circle theorem","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.8 · Relate angles subtended by the same arc at the circumference.","same segment|same arc|circle theorem","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.9 · Use the supplementary opposite angles of cyclic quadrilaterals.","cyclic quadrilateral","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.10 · Connect equal chords to equal angles at the centre and prove the converse.","equal chords|circle theorem","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.11 · Apply the angle relationship between a tangent and the alternate segment.","alternate segment|tangent chord","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.12 · Solve intersecting chord problems using products of segment lengths.","intersecting chords|power of a point","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.13 · Relate the length of a tangent from an external point to the lengths along a secant.","tangent.secant|power of a point","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.14 · Construct suitable converses of circle results.","converse.{0,20}circle|circle theorem","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.1 · Geometry","1.1.15 · Use circle theorems to prove results and find missing lengths and angles.","circle theorem|circle geometry","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.1 · Solve permutation problems.","permutations?","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.2 · Apply the sum and product principles of counting.","counting principle|multiplication principle","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.3 · Use factorial and permutation notation.","factorial|permutation notation","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.4 · Count arrangements with restrictions or repeated objects.","restricted permutation|repeated objects|permutations?","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.5 · Count elements in unions of two or three sets.","inclusion.exclusion|union of sets","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.6 · Apply the pigeonhole principle to problems and proofs.","pigeon.?hole","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.7 · Solve unordered selection problems using combinations.","combinations","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.8 · Use combination notation and compute coefficients.","binomial coefficient|combinations","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.2 · Combinatorics","1.2.9 · Derive and apply identities from Pascal’s triangle.","pascal","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.1 · Recognise displacement and velocity as vector quantities.","vector quantities|displacement vector","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.2 · Represent vectors using direction and magnitude.","vector magnitude|magnitude and direction","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.3 · Scale vectors by multiplying by a scalar.","scalar multiple|scalar multiplication","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.4 · Use head-to-tail or parallelogram constructions to add or subtract vectors.","parallelogram rule|triangle rule|vector addition","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.5 · Write vectors as ordered pairs and columns.","column vector|ordered pairs","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.6 · Define axis unit vectors i and j.","unit vector","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.7 · Express plane vectors in component form.","component form|vector components","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.8 · Add and subtract plane vectors by components.","vector addition|vector subtraction","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.9 · Scale vector components by multiplying by a scalar.","scalar multiplication","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.10 · Define and apply the dot product.","dot product|scalar product","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.11 · Find dot products from components.","dot product|scalar product","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.12 · Determine whether vectors are parallel or perpendicular.","parallel vectors|perpendicular vectors|dot product","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.13 · Find projections of vectors.","projection of vectors|vector projection","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.14 · Apply vectors to problems involving forces, displacement or velocity.","resultant force|velocity vectors?|displacement vector","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.15 · Prove the relationship between perpendicular diagonals and the rhombus.","rhombus.{0,24}diagonal|vector proof","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.16 · Prove that joining successive side midpoints of a quadrilateral gives a parallelogram.","varignon|vector proof","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 1","1.3 · Vectors in the plane","1.3.17 · Prove the parallelogram identity for squared side and diagonal lengths.","parallelogram law|vector proof","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.1 · Find all solutions of transformed sine, cosine or tangent equations.","trigonometric equations","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.2 · Graph translated, stretched or reflected sine, cosine and tangent functions.","trigonometric transformations|trigonometric graphs","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.3 · Prove and use angle addition, subtraction and double-angle identities.","angle sum|double.angle|compound angle","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.4 · Define and graph reciprocal trigonometric functions and simple transformations.","secant|cosecant|cotangent","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.5 · Prove and apply trigonometric Pythagorean identities.","pythagorean identit","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.6 · Transform trigonometric products into sums or differences and justify the identities.","product.to.sum|sum.to.product","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.7 · Rewrite a sum of sine and cosine as a single phase-shifted function and use it to sketch graphs.","auxiliary angle|harmonic addition","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.8 · Prove and apply further trigonometric identities such as triple-angle results.","triple.angle|trigonometric identities","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.1 · Trigonometry","2.1.9 · Model periodic motion with trigonometric functions and interpret model parameters.","periodic model|sinusoidal model|simple harmonic","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.1 · Use matrix notation and interpret entries and dimensions.","matrix notation|matrix order","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.2 · Perform matrix arithmetic and use its properties.","matrix operations|matrix multiplication","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.3 · Find determinants and inverses of two-by-two matrices and use them to solve matrix equations.","matrix inverse|matrix determinant","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.4 · Write translations as column vectors.","translation vector|column vector","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.5 · Represent common linear transformations using matrices.","transformation matrices|linear transformations","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.6 · Apply linear transformations to points and shapes.","matrix transformation|linear transformations","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.7 · Compose linear transformations with matrix products.","composition of transformations|matrix products","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.8 · Find inverse transformations using matrix inverses.","inverse transformation|matrix inverse","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.9 · Relate determinants to the effects of a transformation on area and orientation.","determinant.{0,20}area|area scale factor","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.10 · Use matrix multiplication to establish geometric results.","matrix transformation|geometric proof","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.2 · Matrices","2.2.11 · Represent two-variable simultaneous equations as a matrix system and solve it.","matrix equations|simultaneous equations","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.1 · Prove elementary statements about numbers.","number proof|proofs?.{0,18}integers","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.2 · Convert between rational fractions and terminating or eventually recurring decimals.","recurring decimal|rational numbers","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.3 · Prove that selected numbers are irrational using contradiction.","irrationality|proof by contradiction","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.4 · Explain the base case and inductive step of an induction proof.","mathematical induction|inductive step","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.5 · Use induction to prove formulas for sums.","induction.{0,20}sum|mathematical induction","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.6 · Prove divisibility results by induction.","induction.{0,20}divisib|mathematical induction","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.7 · Define the imaginary unit from the equation x² = −1.","imaginary unit|imaginary numbers","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.8 · Express complex numbers in Cartesian form.","cartesian form|rectangular form","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.9 · Find and apply complex conjugates.","complex conjugate","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.10 · Add, subtract, multiply and divide complex numbers.","complex arithmetic|complex number operations","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.11 · Plot complex numbers from their real and imaginary parts.","argand|complex plane","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.12 · Interpret complex addition as vector addition.","complex addition|argand","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.13 · Relate conjugation to reflection in the complex plane.","complex conjugate|argand","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.14 · Describe how the discriminant determines the type of roots of a real quadratic.","discriminant","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.15 · Find conjugate complex solutions of real quadratics.","complex roots|conjugate roots","Mathematics Specialist","ATAR"],
  [11,"Mathematics Specialist ATAR · Unit 2","2.3 · Real and complex numbers","2.3.16 · Factor real quadratics over the complex numbers.","complex factors|complex roots","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.1 · Identify a complex number’s real and imaginary parts.","real and imaginary|complex numbers","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.2 · Use the Cartesian form of a complex number.","cartesian form|rectangular form","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.3 · Perform complex arithmetic in Cartesian form.","complex arithmetic|complex addition","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.4 · Find the modulus and argument of a nonzero complex number.","modulus and argument|argument of","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.5 · Convert between polar and Cartesian forms.","polar form|cartesian form","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.6 · Multiply, divide and raise complex numbers to powers in polar form.","polar form|complex powers","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.7 · Prove and apply de Moivre’s theorem.","de moivre","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.8 · Add complex numbers geometrically using vectors.","complex addition|argand","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.9 · Represent complex multiplication as a rotation and dilation.","complex transformation|rotation and dilation","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.10 · Describe loci in the complex plane using equations or inequalities.","complex loci|locus.{0,20}complex","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.11 · Find and represent the roots of unity.","roots of unity","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.12 · Find all nth roots of a complex number and interpret their positions.","complex nth roots|complex roots","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.13 · Prove and use the factor and remainder theorems for polynomials.","factor theorem|remainder theorem","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.14 · Use conjugate roots when a polynomial has real coefficients.","conjugate roots","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.1 · Complex numbers","3.1.15 · Solve polynomial equations with simple complex solutions.","polynomial equations|complex roots","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.1 · Determine the domain on which a composition is defined.","composition domain|composite functions","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.2 · Form the composition of two functions.","composite functions|function composition","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.3 · Use the one-to-one condition to test a function.","one.to.one|horizontal line test","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.4 · Find the inverse of a one-to-one function.","inverse functions?","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.5 · Reflect a function’s graph across y = x to graph its inverse.","inverse graph|reflection.{0,20}inverse","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.6 · Interpret and graph the absolute-value function.","absolute.value graph|modulus function","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.7 · Relate graphs involving absolute value or reciprocals to the original function.","graph transformations|reciprocal graph|modulus graph","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.2 · Functions and sketching graphs","3.2.8 · Sketch rational functions using their intercepts, shape and asymptotes.","rational functions?|rational graph","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.1 · Represent vectors in space using i, j and k and work with their components.","three.dimensional vectors|3d vectors","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.2 · Construct vector proofs in plane and solid geometry.","vector proof","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.3 · Plot points and use coordinates and distances in three dimensions.","three.dimensional coordinates|3d coordinates","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.4 · Use parameters to express and interpret vector equations of curves.","parametric curves|vector equations?","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.5 · Find vector equations of lines and segments from position information.","vector equation.{0,20}line|parametric line","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.6 · Compare particle paths and determine whether particles meet at the same time.","collision.{0,20}vectors|particle motion","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.7 · Use a cross product to find a plane’s normal vector.","cross product|normal vector","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.8 · Write vector and Cartesian equations of planes.","equation of a plane|cartesian plane equation","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.9 · Represent and solve systems of equations in several variables.","systems of linear equations|gaussian elimination","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.10 · Distinguish unique solutions, inconsistent systems and systems with infinitely many solutions.","linear system.{0,20}solutions|infinitely many solutions","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.11 · Represent a moving particle through a time-dependent position vector.","position vector|vector motion","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.12 · Eliminate a parameter to express a plane trajectory in Cartesian form.","eliminate.{0,20}parameter|cartesian trajectory","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.13 · Differentiate and integrate a vector-valued function of time.","vector calculus|vector function","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.14 · Find equations for straight-line motion under constant or changing acceleration.","variable acceleration|rectilinear motion","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 3","3.3 · Vectors in three dimensions","3.3.15 · Apply vector calculus to planar projectile or circular motion.","projectile motion|circular motion|vector calculus","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.1 · Integration and applications of integration","4.1.1 · Use trigonometric identities to rewrite and evaluate integrals.","trigonometric integr|trig integr","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.1 · Integration and applications of integration","4.1.2 · Integrate composite expressions by substitution.","integration by substitution|u.substitution","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.1 · Integration and applications of integration","4.1.3 · Derive and apply the natural-log antiderivative of 1/x.","logarithmic integral|integrat.{0,20}1/x|integrat.{0,20}reciprocal","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.1 · Integration and applications of integration","4.1.4 · Decompose a rational expression into partial fractions before integrating.","partial fractions","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.1 · Integration and applications of integration","4.1.5 · Find the area between curves by integrating with respect to either coordinate.","area between.{0,12}curves","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.1 · Integration and applications of integration","4.1.6 · Find volumes generated by rotating a region around either coordinate axis.","solids of revolution|volumes of revolution","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.1 · Integration and applications of integration","4.1.7 · Estimate integrals numerically using technology.","numerical integration|trapezoidal rule","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.2 · Rates of change and differential equations","4.2.1 · Find curve gradients using implicit differentiation.","implicit differentiation","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.2 · Rates of change and differential equations","4.2.2 · Use the chain rule to relate changing quantities.","related rates","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.2 · Rates of change and differential equations","4.2.3 · Apply a derivative to approximate a small increment.","increments formula|linear approximation","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.2 · Rates of change and differential equations","4.2.4 · Solve basic first-order differential equations by separating variables where suitable.","separable differential|separation of variables","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.2 · Rates of change and differential equations","4.2.5 · Construct and interpret slope fields of differential equations.","slope fields?|direction fields?","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.2 · Rates of change and differential equations","4.2.6 · Formulate differential equations, including logistic growth models.","logistic|differential equation model","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.2 · Rates of change and differential equations","4.2.7 · Solve straight-line motion problems with varying acceleration, including simple harmonic motion.","simple harmonic|variable acceleration","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.3 · Statistical inference","4.3.1 · Explain why a sample mean varies between random samples.","sample mean|sampling distribution","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.3 · Statistical inference","4.3.2 · Use simulations to investigate the sampling distribution of the mean at different sample sizes.","sampling simulation|sampling distribution","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.3 · Statistical inference","4.3.3 · Use simulated samples to explore how sample means behave as the sample size increases.","central limit theorem|sampling distribution","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.3 · Statistical inference","4.3.4 · Explain how a sample can give an interval estimate of a population parameter.","interval estimate|confidence interval","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.3 · Statistical inference","4.3.5 · Construct and interpret an approximate confidence interval for a population mean.","confidence interval.{0,22}mean|confidence interval","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.3 · Statistical inference","4.3.6 · Investigate confidence interval coverage through simulation.","confidence interval simulation|coverage probability","Mathematics Specialist","ATAR"],
  [12,"Mathematics Specialist ATAR · Unit 4","4.3 · Statistical inference","4.3.7 · Estimate population centre and spread from sample statistics to approximate intervals containing chosen proportions.","sample standard deviation|normal intervals|population mean","Mathematics Specialist","ATAR"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.1 · Estimate calculations from their leading digits.","leading digit|front.end estimation","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.2 · Check calculations for accuracy.","check.{0,18}calculations?|inverse operations","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.3 · Interpret the size of whole numbers, decimals and fractions.","place value|number magnitude","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.4 · Decide whether an arithmetic answer is reasonable in context.","reasonable answers?|estimation","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.5 · Round answers up or down to suit the required precision.","rounding|decimal places","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.6 · Choose and combine the four operations to carry out a calculation.","four operations|arithmetic operations","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.7 · Apply the order of operations.","order of operations|bodmas","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.8 · Convert among fractions, decimals and percentages.","fractions.{0,25}decimals.{0,25}percent","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.9 · Find fractions and decimals of quantities and round as needed.","fractions? of quantities|fractions? of amounts","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.10 · Use suitable approximation strategies.","approximation|estimation","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.11 · Use efficient mental or written calculation methods.","mental arithmetic|written strategies","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.12 · Use a calculator efficiently for multi-step calculations.","multi.step calculations?|calculator skills","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.13 · Find a percentage of an amount.","percent(age)? of (an? )?(amount|quantity)","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.14 · Express one quantity as a percentage of another.","as a percentage of","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.15 · Apply percentage increases and decreases, including discounts and mark-ups.","percentage change|discount|mark.up","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.16 · Recognise rates in practical contexts and identify their units.","rates? and ratios|unit rates?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.17 · Convert rate units to solve practical problems.","rate conversion|convert.{0,20}rates?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.1 · Basic calculations, percentages and rates","1.1.18 · Compare quantities using rates.","unit rates?|best buy","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.2 · Using formulas for practical purposes","1.2.1 · Identify formulas that relate quantities in practical situations.","practical formulas?|formula in context","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.2 · Using formulas for practical purposes","1.2.2 · Calculate an unknown by substituting known quantities into a supplied formula.","substitut.{0,20}formula|evaluat.{0,18}formula","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.1 · Select and convert metric length units.","length units?|metric length","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.2 · Estimate lengths.","estimat.{0,20}length","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.3 · Convert between metric and other length units in practical situations.","imperial units?|inches.{0,20}centimet","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.4 · Find the perimeter of familiar plane shapes.","perimeter","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.5 · Choose and convert metric area units.","area units?|square centimetres|hectares?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.6 · Estimate areas of different shapes.","estimat.{0,20}area","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.7 · Convert between metric and other area units.","area conversion|convert.{0,20}area units?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.8 · Find areas of rectangles, triangles and combinations of them.","composite area|area of (triangles?|rectangles?)","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.9 · Choose and convert metric mass units.","mass units?|kilograms?.{0,20}grams?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.10 · Estimate the mass of different objects.","estimat.{0,20}mass","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.11 · Choose and convert metric volume units.","volume units?|cubic units?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.12 · Link volume and capacity using equivalent metric units.","volume and capacity|cubic centimetres.{0,20}millilitres","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.13 · Estimate volumes and capacities.","estimat.{0,20}(volume|capacity)","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.14 · Calculate volumes and capacities of cubes and rectangular or triangular prisms.","volume.{0,20}prisms?|volume of cubes","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.15 · Measure electricity consumption in units such as kilowatt-hours.","kilowatt.hours?|electricity consumption","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.16 · Interpret food energy in kilojoules or calories.","food energy|nutrition labels?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.17 · Express energy used during physical activity.","energy expend|exercise calories","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.3 · Measurement","1.3.18 · Convert between energy units such as calories and kilojoules.","calories.{0,25}kilojoules|energy unit conversion","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.4 · Graphs","1.4.1 · Read practical graphs including line, step and conversion graphs.","conversion graphs?|step graphs?|line graphs?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.4 · Graphs","1.4.2 · Read and interpret a two-way table.","two.way tables?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.4 · Graphs","1.4.3 · Interpret and discuss graphs in media and factual texts.","media graphs?|misleading graphs?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.4 · Graphs","1.4.4 · Choose a graph appropriate for a dataset.","choose.{0,25}graphs?|data displays?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.4 · Graphs","1.4.5 · Use a spreadsheet to organise and graph data.","spreadsheet.{0,25}(graph|chart)","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 1","1.4 · Graphs","1.4.6 · Draw a line graph for data showing continuous change.","line graphs?|continuous change","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.1 · Identify categorical data.","categorical data","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.2 · Identify numerical data.","numerical data|quantitative data","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.3 · Display categories in tables and column graphs.","column graphs?|categorical data","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.4 · Show numerical data with frequency distributions, dot plots, stem plots or histograms.","frequency distributions?|dot plots?|stem.{0,8}leaf|histograms?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.5 · Identify outliers.","outliers?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.6 · Compare displays for suitability in practical contexts.","choose.{0,25}graphs?|data presentation","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.7 · Find the mean, median and mode.","mean.{0,22}median|central tendency","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.8 · Choose a useful measure of centre for a situation.","measures of cent|central tendency","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.9 · Explain how outliers affect the mean and median.","outliers?.{0,25}(mean|median)","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.10 · Calculate and interpret quartiles.","quartiles?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.11 · Describe data spread informally.","data spread|distribution shape","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.12 · Interpret range, IQR and standard deviation.","interquartile range|standard deviation","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.13 · Identify misleading uses of summary statistics in media examples.","misleading statistics|media statistics","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.14 · Compare datasets with back-to-back stem plots.","back.to.back.{0,16}stem","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.15 · Find a five-number summary.","five.number summary","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.16 · Construct and read box plots from a five-number summary.","box plots?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.1 · Representing and comparing data","2.1.17 · Compare histograms by symmetry, skew and other shape features.","histogram|skewness","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.2 · Percentages","2.2.1 · Calculate a percentage of a quantity.","percent(age)? of (an? )?(amount|quantity)","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.2 · Percentages","2.2.2 · Write one amount as a percentage of another.","as a percentage of","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.2 · Percentages","2.2.3 · Find the combined effect of successive percentage changes.","successive percentage|repeated percentage|percentage multiplier","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.2 · Percentages","2.2.4 · Calculate simple interest.","simple interest","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.1 · Recognise practical comparisons expressed as ratios.","ratios?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.2 · Represent simple ratios with diagrams or objects.","ratio diagrams?|ratio models?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.3 · Relate fractions and percentages to ratios.","ratio.{0,25}(fractions?|percent)","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.4 · Simplify a ratio.","simplif.{0,18}ratio|equivalent ratios","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.5 · Find the ratio between two quantities in context.","compare.{0,18}ratio|ratios?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.6 · Split a quantity in a given ratio.","sharing in a ratio|divid.{0,20}ratio","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.7 · Use ratios to express simple scales.","scale ratios?|scale drawings?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.8 · Recognise practical rates and their units.","unit rates?|rates? and ratios","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.9 · Convert between rate units.","rate conversion|convert.{0,20}rates?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.10 · Use rates and direct proportion to solve practical problems.","direct proportion|unit rates?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.11 · Compare alternatives using rates.","best buy|compare.{0,18}rates?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.3 · Rates and ratios","2.3.12 · Use a rate to calculate a cost.","cost per|unit cost|unit price","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.1 · Convert between time units and fractional, decimal or digital forms.","time conversion|decimal hours","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.2 · Read and write times in 12-hour and 24-hour formats.","24.hour|12.hour","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.3 · Find elapsed time and times before or after a given time.","elapsed time|time intervals?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.4 · Interpret public transport timetables.","timetables?|train schedules?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.5 · Use multiple timetables and technology to plan a time-efficient route.","journey planning|route planning","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.6 · Read practical timing information such as tide and sunrise charts.","tide charts?|sunrise charts?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.7 · Compare travel times for different transport modes.","travel time|transport comparison","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.8 · Use scales to find distances from maps, charts or plans.","map scale|scale drawings?","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.9 · Plan a route around practical and local constraints.","route planning|journey planning","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.10 · Select suitable units when describing motion in different activities.","speed units?|units of speed","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.11 · Calculate speed, distance or duration from the other two quantities.","speed.{0,18}distance.{0,18}time","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.12 · Estimate journey time or cost from map distances.","journey costs?|travel time|map scale","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.13 · Interpret a distance–time graph.","distance.time graph|travel graph","Mathematics Essential","General"],
  [11,"Mathematics Essential · Unit 2","2.4 · Time and motion","2.4.14 · Calculate and interpret average speed.","average speed","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.1 · Measurement","3.1.1 · Find perimeters of polygons, circles and composite shapes.","perimeter|circumference","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.1 · Measurement","3.1.2 · Calculate areas of parallelograms, trapeziums, circles and semicircles.","area.{0,24}(trapezi|parallelogram|circle)","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.1 · Measurement","3.1.3 · Find composite areas by splitting a figure into familiar shapes.","composite area|area of composite","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.1 · Measurement","3.1.4 · Calculate surface areas of familiar solids.","surface area","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.1 · Measurement","3.1.5 · Find the surface area of a composite object by adding exposed faces.","composite.{0,20}surface area|surface area.{0,20}composite","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.1 · Measurement","3.1.6 · Convert between equivalent units of volume and capacity.","volume and capacity|capacity conversion","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.1 · Measurement","3.1.7 · Find volumes and capacities of cylinders, pyramids and spheres.","volume.{0,22}(cylinders?|pyramids?|spheres?)","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.1 · Recognise properties of familiar plane figures and solids.","properties of shapes|geometric solids","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.2 · Interpret flat representations of three-dimensional objects.","views of solids|nets of solids|orthographic","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.3 · Use geometry terms to describe parts of shapes and solids.","geometry vocabulary|vertices.{0,20}edges","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.4 · Recognise symbols and abbreviations on scale drawings.","scale drawing symbols|plan symbols","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.5 · Calculate actual angles, perimeters and areas from scale drawings.","scale drawings?|area scale","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.6 · Estimate material quantities and costs using measurements from drawings.","materials estimate|cost.{0,22}scale","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.7 · Apply scale drawing conventions including ratio scales.","scale ratios?|scale drawing","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.8 · Draw scale plans manually and digitally.","draw.{0,20}scale|scale drawing","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.9 · Interpret plan and elevation views.","plan and elevation|elevation views?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.10 · Sketch elevation views of models.","elevation views?|orthographic drawing","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.11 · Interpret diagrams of solid objects.","three.dimensional diagrams?|3d diagrams?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.12 · Apply Pythagoras in practical two-dimensional views.","pythagor","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.13 · Use tangent to find a side or angle in a right triangle.","tangent ratio|right.angle.{0,16}trigonometry","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.14 · Interpret angles of elevation and depression.","angle.{0,16}(elevation|depression)","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.15 · Use sine or cosine to find a side or angle in a right triangle.","sine ratio|cosine ratio","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.2 · Scales, plans and models","3.2.16 · Solve practical problems in plane views with trigonometric ratios.","trigonometric applications|right.angle.{0,16}trigonometry","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.1 · Plot points on a Cartesian plane.","cartesian coordinates|plotting points","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.2 · Make tables of values for practical linear relationships.","table of values|linear relationships?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.3 · Graph practical linear functions by hand and digitally.","linear graphs?|graphing linear","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.4 · Interpret graphs used for travel, time series or other practical data.","travel graphs?|time series","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.5 · Draw appropriate graphs from practical data.","draw.{0,20}graphs?|graphing data","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.6 · Describe increasing or decreasing trends in time series.","time series trends?|time series","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.7 · Connect the rate of change to differences between successive table values.","rate of change|constant difference","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.8 · Interpret the vertical intercept in context.","vertical intercept|y.intercept","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.9 · Build a linear relationship from an initial value and rate.","linear model|slope.intercept","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.3 · Graphs in practical situations","3.3.10 · Interpret intersections of two linear graphs in context.","break.even|intersection of two lines","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.1 · Describe how to conduct a census.","census","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.2 · Compare the benefits and limitations of a census.","census.{0,25}sampling|census","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.3 · Explain why a sample can estimate features of a population.","population and sample|sampling","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.4 · Distinguish sampling methods including systematic and voluntary samples.","systematic sampl|voluntary response|sampling methods?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.5 · Evaluate strengths and weaknesses of sampling methods.","sampling methods?|sampling bias","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.6 · Identify the target population for a survey.","target population|survey population","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.7 · Design a questionnaire using clear, unambiguous language.","questionnaire design|survey questions?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.8 · Identify flaws in how data were collected.","data collection errors?|survey bias","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.9 · Describe sources of survey error.","sampling error|measurement error","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.10 · Explain how unreliable survey data can misrepresent results.","survey reliability|survey bias","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.11 · Identify misleading reporting of survey results, including in media.","misleading statistics|media surveys?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.12 · Describe features of bivariate data.","bivariate data|scatter plots?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.13 · Describe direction, form and strength of numerical association.","correlation|scatter plots?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.14 · Identify independent and dependent variables.","dependent variable|independent variable","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.15 · Fit a trend line by eye.","line of best fit|trend line","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.16 · Interpret trends in terms of the original variables.","scatter plots?|interpret.{0,20}trend","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.17 · Predict from a trend line within and beyond the observed values.","interpolation|extrapolation","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.18 · Explain why extrapolation can be unreliable.","extrapolation","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 3","3.4 · Data collection","3.4.19 · Distinguish association from causation.","correlation.{0,20}causation|association.{0,20}causation","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.1 · Interpret everyday language about chance.","probability language|chance words","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.2 · Express probabilities as fractions, decimals, ratios and percentages.","express.{0,20}probabilit|probability scale","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.3 · Simulate a chance experiment using technology.","probability simulation|chance simulation","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.4 · Explain why repeated chance trials may give different results.","chance variation|experimental probability","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.5 · Use the law of large numbers to explain relative-frequency estimates.","law of large numbers|relative frequenc","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.6 · Identify when a simulation does not adequately represent a situation.","simulation assumptions|probability simulation","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.7 · List possible outcomes for a practical experiment.","sample spaces?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.8 · Find outcome probabilities from a sample space.","sample spaces?|theoretical probability","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.9 · Use arrays and tree diagrams to calculate probabilities in experiments.","probability trees?|tree diagrams?|probability arrays?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.10 · Recognise practical decisions that rely on probability.","probability decisions?|risk and probability","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.1 · Probability and relative frequencies","4.1.11 · Use observed relative frequencies to predict proportions.","relative frequenc|expected frequenc","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.1 · Locate places on Earth using latitude and longitude.","latitude and longitude","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.2 · Find distance along a common meridian using arc length.","meridian|great circle|arc length","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.3 · Use technology to find the distance between places on Earth.","great circle|earth distances?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.4 · Explain how longitude relates to local time.","longitude.{0,20}time|time zones?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.5 · Solve time-zone problems in Australia and neighbouring countries.","australian time zones?|time zones?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.6 · Use Greenwich Mean Time and the International Date Line in calculations.","date line|greenwich mean time|gmt","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.7 · Calculate time differences between locations.","time differences?|time zones?","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.8 · Apply time zones to practical scheduling and communication.","time zone.{0,20}(schedule|problems?)","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.2 · Earth geometry and time zones","4.2.9 · Use local time changes to solve eastward and westward travel problems.","time zones?|date line","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.1 · Apply the principles of simple interest.","simple interest","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.2 · Represent compound interest as a recurrence.","compound interest|finance recurrence","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.3 · Apply compounding to other situations such as population growth.","population growth|compound growth","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.4 · Use technology to calculate future values of compound-interest loans and investments.","future value|compound interest","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.5 · Compare simple and compound interest with numerical and graphical representations.","simple.{0,20}compound interest","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.6 · Investigate how interest rates and compounding periods affect balances.","compounding periods?|compound interest","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.7 · Model a reducing-balance loan with recurrence and technology.","reducing.balance|loan amortisation","Mathematics Essential","General"],
  [12,"Mathematics Essential · Unit 4","4.3 · Loans and compound interest","4.3.8 · Investigate how repayment amounts and interest rates change the payoff time.","repayment|loan amortisation","Mathematics Essential","General"],
  [11,"Mathematics Foundation · Unit 1","1.1 · Whole numbers and money","1.1.1 · Explain what whole numbers represent in everyday texts.","whole number","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.1 · Whole numbers and money","1.1.2 · Interpret place value in whole numbers into the millions.","place value|whole number","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.1 · Whole numbers and money","1.1.3 · Read, write, say and compare whole numbers into the millions.","whole number","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.1 · Whole numbers and money","1.1.4 · Read and compare money amounts, recognising dollars and cents.","money","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.1 · Whole numbers and money","1.1.5 · Recognise recurring place-value patterns in the number system.","place-value|number system","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.1 · Whole numbers and money","1.1.6 · Use simple negative values on a number line in practical contexts.","negative values|number line","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.1 · Whole numbers and money","1.1.7 · Judge whether the size of a number makes sense in context.","whole numbers|money","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.1 · Decide when a problem calls for an estimate or an exact result.","estimat","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.2 · Choose addition or subtraction for a practical problem.","addition|subtraction","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.3 · Use the inverse relationship between addition and subtraction.","addition|subtraction","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.4 · Recall and extend basic addition and subtraction facts.","addition|subtraction","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.5 · Use place value and partitioning to add or subtract mentally.","place value|partitioning","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.6 · Calculate accurately and efficiently with a calculator or spreadsheet.","rate|calculator|spreadsheet","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.7 · Use rounding and other estimation strategies before calculating.","rounding|estimat|rate","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.8 · Check that the result makes sense in the original situation.","addition|subtraction|money","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.2 · Adding and subtracting whole numbers and money","1.2.9 · Explain an addition or subtraction solution orally or in writing.","addition|subtraction","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.1 · Identify situations involving length, mass or capacity.","length|mass|capacity","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.2 · Decide whether to estimate or measure a quantity accurately.","estimat|rate","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.3 · Select a measuring instrument suited to an everyday problem.","length|mass|capacity","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.4 · Measure length, mass or capacity with informal units.","length|mass|capacity","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.5 · Connect familiar objects to the sizes of common standard units.","length|mass|capacity","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.6 · Recognise common relationships between metric units and subunits.","metric","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.7 · Select appropriate standard units for a measurement.","measurement","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.8 · Read simple calibrated scales to measure length, mass or capacity.","calibrated scale|length|mass|capacity","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.9 · Add and subtract whole-number measurements to solve practical problems.","whole-number|measurement","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.10 · Check that a measurement answer is reasonable.","measurement|reasonab","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.3 · Length, mass and capacity","1.3.11 · Communicate measurement results with suitable units.","measurement","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.1 · Identify the tools and units used to measure time.","time|clock|calendar","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.2 · Distinguish situations requiring an estimate from those requiring an exact time.","estimat","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.3 · Choose an appropriate tool or time unit for a task.","time unit","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.4 · Develop benchmarks for the durations of familiar activities.","duration","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.5 · Read analogue and digital clocks and watches.","analogue|digital clocks","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.6 · Use different calendars to find and record information.","calendars","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.7 · Compare durations using appropriate units.","duration","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.8 · Use common relationships between units of time.","time|clock|calendar","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.9 · Read, write and interpret common ways of recording time.","time|clock|calendar","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.10 · Add or subtract time to solve a familiar duration problem.","duration","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.11 · Check elapsed-time answers in context.","elapsed-time","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.4 · Time","1.4.12 · Communicate times and durations in an appropriate format.","duration","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.5 · Data, graphs and tables","1.5.1 · Explain why simple tables, charts or graphs are used.","charts|graphs","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.5 · Data, graphs and tables","1.5.2 · Explain how labels, headings and scales help readers interpret data displays.","scales|data displays","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.5 · Data, graphs and tables","1.5.3 · Interpret information in common tables and graphs.","graphs","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.5 · Data, graphs and tables","1.5.4 · Collect data and record it in one-way or two-way tables.","two-way tables","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.5 · Data, graphs and tables","1.5.5 · Draw horizontal or vertical bar graphs from data.","bar graphs","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.5 · Data, graphs and tables","1.5.6 · Check whether an interpretation is consistent with the displayed data.","data|graph|table","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 1","1.5 · Data, graphs and tables","1.5.7 · Communicate conclusions drawn from a data display.","data display","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.1 · Explain where fractions are used in daily life.","fractions","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.2 · Explain where decimals are used in daily life.","decimals","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.3 · Read, write and count using familiar fractions.","fractions","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.4 · Represent the size of a fraction in relation to the whole.","fraction","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.5 · Relate unit fractions to equal shares and division.","unit fractions|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.6 · Use familiar equivalent fractions to compare or describe amounts.","equivalent fractions","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.7 · Extend the place-value system to positions after the decimal point.","place-value|decimal","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.8 · Interpret the value and magnitude of decimals using place value.","decimals|place value","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.9 · Read, write, compare and order decimals using place-value patterns.","decimals|place-value","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.10 · Recognise that decimals and fractions can represent the same quantity.","decimals|fractions","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.11 · Connect familiar fractions to equivalent decimals.","fractions|decimals","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.1 · Understanding fractions and decimals","2.1.12 · Judge whether a fractional or decimal amount is reasonable.","fraction|decimal|reasonab","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.1 · Decide whether multiplication or division requires an estimate or an exact result.","multiplication|division|estimat","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.2 · Choose multiplication or division to solve an everyday calculation.","multiplication|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.3 · Use the inverse relationship between multiplication and division.","multiplication|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.4 · Recall, use and extend basic multiplication and division facts.","multiplication|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.5 · Use mental strategies and written notes for multiplication or division.","rate|multiplication|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.6 · Use calculators and spreadsheets for multiplication and division.","calculator|spreadsheet|multiplication|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.7 · Estimate products or quotients using rounding or compatible numbers.","estimat|rounding","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.8 · Interpret a remainder in the context of a division problem.","remainder|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.9 · Check whether a multiplication or division answer is reasonable.","multiplication|division|reasonab","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.2 · Multiplying and dividing whole numbers and money","2.2.10 · Explain multiplication or division solutions orally or in writing.","multiplication|division","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.3 · Relationships between metric units","2.3.1 · Identify the purpose of common metric measurements.","metric|measurement","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.3 · Relationships between metric units","2.3.2 · Use the prefixes of metric units to recognise their relative sizes.","metric","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.3 · Relationships between metric units","2.3.3 · Connect metric prefixes to decimal place value.","metric|decimal|place value","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.3 · Relationships between metric units","2.3.4 · Convert metric measurements using place-value relationships.","metric|measurement|place-value","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.3 · Relationships between metric units","2.3.5 · Use decimal and fraction relationships to express metric quantities.","decimal|fraction|metric","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.3 · Relationships between metric units","2.3.6 · Communicate measurements using appropriate metric units.","measurement|metric","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.1 · Explain the practical meanings of perimeter, area and volume.","mean|perimeter|area|volume","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.2 · Decide when an estimated or precise measurement is needed.","estimat|measurement","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.3 · Find perimeter by adding lengths around a boundary.","perimeter|length","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.4 · Find area by counting squares, including for irregular figures.","area","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.5 · Connect counting squares to multiplication when finding area.","multiplication|area","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.6 · Connect counting cubes to multiplication when finding volume.","multiplication|volume","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.7 · Apply perimeter and area formulas to familiar shapes.","perimeter|area","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.8 · Develop benchmarks for common perimeter, area and volume units.","perimeter|area|volume","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.9 · Estimate perimeter, area and volume in practical settings.","estimat|perimeter|area|volume","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.10 · Choose an appropriate standard unit for perimeter, area or volume.","perimeter|area|volume","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.11 · Check whether a perimeter, area or volume calculation is reasonable.","perimeter|area|volume|reasonab","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.4 · Perimeter, area and volume","2.4.12 · Explain measurement calculations and label the units.","measurement","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.5 · Probability of everyday events","2.5.1 · Identify everyday situations involving chance.","chance","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.5 · Probability of everyday events","2.5.2 · Use everyday language to describe the likelihood of events.","likelihood","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.5 · Probability of everyday events","2.5.3 · Order events from least likely to most likely.","probability|chance","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.5 · Probability of everyday events","2.5.4 · Consider chance when making everyday predictions or choices.","chance","Mathematics Foundation","Foundation"],
  [11,"Mathematics Foundation · Unit 2","2.5 · Probability of everyday events","2.5.5 · Explain decisions that are based on likelihood.","likelihood","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.1 · Plan a practical whole-number or money problem by choosing information, methods, operations and precision.","plan|whole-number|money|ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.2 · Use relationships between the four operations when solving problems.","ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.3 · Select and apply an operation suitable for a practical whole-number calculation.","ratio|whole-number","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.4 · Select and apply an operation suitable for an everyday money calculation.","ratio|money","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.5 · Choose a sequence of operations for a multi-step calculation.","ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.6 · Predict how operations will affect the size of a calculation result.","ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.7 · Use rounding and estimation to support whole-number and money calculations.","rounding|estimat|whole-number|money","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.8 · Check whether a calculation is reasonable in context.","reasonab","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.1 · Calculating with whole numbers and money","3.1.9 · Explain the process and result of an everyday calculation.","whole numbers|money","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.1 · Identify everyday uses of percentages.","percentages","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.2 · Recognise percentages as fractions out of one hundred.","percentages|fractions","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.3 · Read, write and interpret commonly used percentages.","percentages","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.4 · Connect common percentages with equivalent fractions and decimals.","percentages|equivalent fractions|decimals","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.5 · Use links among fractions, decimals and percentages to solve practical problems.","fractions|decimals|percentages","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.6 · Use a calculator’s percentage function when appropriate.","calculator|percentage","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.7 · Use spreadsheets for common percentage calculations.","spreadsheet|percentage","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.8 · Check that a percentage answer is reasonable in context.","percentage|reasonab","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.2 · Connecting percentages, fractions and decimals","3.2.9 · Explain the method and result of a percentage problem.","percentage","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.1 · Decide whether a fraction or decimal problem requires an exact result or an estimate.","fraction|decimal|estimat","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.2 · Choose an operation for an everyday problem involving fractions or decimals.","ratio|fractions|decimals","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.3 · Choose between a simple fraction and a decimal representation.","fraction|decimal","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.4 · Choose mental or digital methods for fractional or decimal calculations.","fraction|decimal","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.5 · Solve familiar fraction and decimal problems mentally.","fraction|decimal","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.6 · Use familiar decimal and fraction equivalents to make calculations easier.","decimal|fraction","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.7 · Use spreadsheets for practical fraction or decimal problems.","spreadsheet|fraction|decimal","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.8 · Predict changes in magnitude using properties of operations.","ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.9 · Use rounding and estimation for fraction and decimal calculations.","rounding|estimat|fraction|decimal","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.10 · Interpret decimal remainders in practical division problems.","decimal|remainders|division","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.11 · Check whether a fraction or decimal answer is reasonable.","fraction|decimal|reasonab","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.3 · Calculating with fractions and decimals","3.3.12 · Communicate solutions for fraction or decimal problems.","fraction|decimal","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.1 · Identify maps and plans and explain what they are used for.","maps|plans","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.2 · Interpret keys, symbols and information in familiar maps and plans.","maps|plans","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.3 · Add relevant landmarks or features to a map or plan.","landmarks|map|plan","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.4 · Identify north, east, south and west on simple maps.","maps","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.5 · Use a simple map to locate people or features.","map","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.6 · Use map information to work out distances and routes.","map","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.7 · Communicate directions and location information clearly.","directions","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.8 · Explain why interpreting and recording time accurately matters.","rate","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.9 · Read digital and analogue clocks in practical contexts.","analogue","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.10 · Convert between analogue and digital representations of time.","analogue","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.11 · Read and use detailed calendars, schedules or timetables.","calendars|timetables","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.12 · Record time using suitable written formats.","location|time|temperature","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.13 · Compare and order events by time.","location|time|temperature","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.14 · Use relationships between time units to carry out conversions.","time units","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.15 · Solve practical elapsed-time problems.","elapsed-time","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.16 · Communicate time information clearly.","location|time|temperature","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.17 · Identify tools and units for measuring temperature.","temperature","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.18 · Use familiar temperature benchmarks to judge how hot or cold something is.","temperature","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.19 · Measure temperature using analogue or digital instruments.","temperature|analogue","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.20 · Read, record and interpret temperatures including negative values.","temperature|negative values","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.21 · Calculate changes in temperature.","temperature","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.4 · Location, time and temperature","3.4.22 · Communicate temperatures and temperature changes using suitable units.","temperature","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.1 · Identify and name familiar shapes and solids from their features.","solids","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.2 · Classify and describe two- and three-dimensional shapes.","three-dimensional","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.3 · Draw familiar two-dimensional figures by hand or with software.","shape|design|scale|spatial","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.4 · Draw representations of three-dimensional objects by hand or with software.","three-dimensional","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.5 · Match or build simple solids from two-dimensional representations.","solids","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.6 · Interpret plans, diagrams and simple drawings.","plans","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.7 · Identify and estimate common angle sizes.","estimat|angle","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 3","3.5 · Space and design","3.5.8 · Communicate spatial information using appropriate terminology.","spatial","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.1 · Identify practical rates and the units they compare.","rates","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.2 · Identify practical situations where ratios are used.","ratios","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.3 · Decide whether an exact value or estimate is needed in a ratio or rate problem.","estimat|ratio|rate","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.4 · Explain a rate as a relationship between quantities with different units.","rate","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.5 · Scale a rate using repeated addition, multiplication or division.","scale|rate|addition|multiplication|division","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.6 · Compare options using equivalent rates such as cost per kilogram.","rates","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.7 · Interpret a simple ratio as a proportional relationship.","ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.8 · Read, write and use ratios in different forms.","ratios","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.9 · Use ratios to interpret simple scales on maps or plans.","ratios|scales|maps|plans","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.10 · Use ratios to make mixtures to given specifications.","ratios|mixtures","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.11 · Use arithmetic to scale a ratio or determine missing quantities.","arithmetic|scale|ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.12 · Check that a rate or ratio calculation is reasonable.","rate|ratio|reasonab","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.1 · Rates and ratios","4.1.13 · Communicate findings from a practical rate or ratio problem.","rate|ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.1 · Identify everyday situations in which predictions can be made.","statistics|probability|data","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.2 · Explain everyday uses of statistics and probability.","statistics|probability","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.3 · Represent likelihood on a probability scale.","likelihood|probability|scale","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.4 · Place familiar chance terms on a continuum from impossible to certain.","chance","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.5 · Order possible outcomes by likelihood.","likelihood","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.6 · Compare and interpret likelihoods in practical contexts.","likelihood","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.7 · Predict the likelihood of familiar events.","likelihood","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.8 · Collect familiar data and organise it with an appropriate representation.","statistics|probability|data","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.9 · Construct graphs or charts from simple data.","graphs|charts","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.10 · Read and interpret simple tables and graphs.","graphs","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.11 · Evaluate graphs for potentially misleading features.","graphs","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.12 · Calculate and use mean, median and mode.","mean|median|mode","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.13 · Check whether a prediction or inference is reasonable.","reasonab","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.2 · Statistics and probability","4.2.14 · Communicate statistical or probability findings clearly.","statistic|probability","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.1 · Use a mathematical thinking process to solve integrated everyday numeracy problems.","rate|numeracy","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.2 · Read, write and compare whole numbers, fractions, decimals and percentages.","whole number|fractions|decimals|percentages","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.3 · Apply relationships between numerical forms.","problem solving|mathematical model","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.4 · Choose and carry out appropriate arithmetic operations efficiently.","arithmetic|ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.5 · Read clocks and calculate elapsed time.","elapsed time","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.6 · Work out departure or preparation times to arrive on schedule.","ratio","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.7 · Read and use different types of timetables.","timetables","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.8 · Estimate, measure and calculate practical quantities.","estimat","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.9 · Convert and compare metric units using their relationships.","metric","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.10 · Interpret everyday tables, charts and graphs.","charts|graphs","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.11 · Interpret and draw familiar maps and plans.","maps|plans","Mathematics Foundation","Foundation"],
  [12,"Mathematics Foundation · Unit 4","4.3 · Applying mathematical thinking","4.3.12 · Build simple three-dimensional objects from plans.","three-dimensional|plans","Mathematics Foundation","Foundation"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.1 · Compare small collections with everyday quantity words.","compar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.2 · Recognise quantities up to six without counting.","counting","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.3 · Say number sequences forwards and backwards to ten.","number sequence","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.4 · Count small collections by matching one number word to each object.","count","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.5 · Read and write numerals up to ten.","numerals","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.6 · Match a numeral to a collection containing that many objects.","numeral","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.7 · Use spoken and written numbers to compare the sizes of two sets.","compar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.8 · Use numbers as labels and use ordinal words to describe order.","ordinal","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.1 · Whole-number recognition and counting","1.1.9 · Share a small group fairly by distributing one item at a time.","time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.2 · Adding and subtracting whole numbers","1.2.1 · Recognise how combining or separating groups changes their size.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.2 · Adding and subtracting whole numbers","1.2.2 · Use everyday terms for adding and taking away.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.2 · Adding and subtracting whole numbers","1.2.3 · Solve practical addition and subtraction problems within ten by counting or recognising small groups.","addition|subtraction|counting","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.2 · Adding and subtracting whole numbers","1.2.4 · Connect the plus sign to joining groups.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.2 · Adding and subtracting whole numbers","1.2.5 · Connect the minus sign to taking items away.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.2 · Adding and subtracting whole numbers","1.2.6 · Read or write a number sentence for a familiar addition or subtraction situation with support.","number sentence|addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.3 · Recognising and using money","1.3.1 · Recognise familiar Australian dollar coins and notes.","dollar|coins","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.3 · Recognising and using money","1.3.2 · Distinguish the value of dollars from cents.","dollars","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.3 · Recognising and using money","1.3.3 · Use everyday words associated with money and purchases.","money|purchases","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.3 · Recognising and using money","1.3.4 · Read and write simple whole-dollar amounts.","dollar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.3 · Recognising and using money","1.3.5 · Count one-dollar coins to totals up to ten dollars.","count|dollar|coins|dollars","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.4 · Adding and subtracting money amounts","1.4.1 · Recognise that joining money amounts increases the total and removing money decreases it.","money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.4 · Adding and subtracting money amounts","1.4.2 · Use language for adding and subtracting money.","money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.4 · Adding and subtracting money amounts","1.4.3 · Use counting or recognition of small sets to solve everyday money problems.","counting|money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.4 · Adding and subtracting money amounts","1.4.4 · Link the plus sign to combining amounts of money with support.","money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.4 · Adding and subtracting money amounts","1.4.5 · Link the minus sign to taking away an amount of money with support.","money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.4 · Adding and subtracting money amounts","1.4.6 · Read or write a number sentence for a simple money problem with support.","number sentence|money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.1 · Use everyday words to talk about time and sequence.","time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.2 · Put familiar routine events in order.","time|clock|calendar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.3 · Follow a sequence of events shown in pictures.","time|clock|calendar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.4 · Recognise that clocks show the time of day.","clock|time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.5 · Notice time passing and relate duration to everyday activities.","time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.6 · Identify morning, afternoon and other parts of the day.","time|clock|calendar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.7 · Name and sequence the days of the week.","days of the week","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.5 · Reading and using time","1.5.8 · Name the seasons and connect them to familiar conditions.","seasons","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.6 · Measuring objects and quantities","1.6.1 · Use comparative words when describing measurements.","compar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.6 · Measuring objects and quantities","1.6.2 · Use words that distinguish length, mass and capacity.","length|mass|capacity","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.6 · Measuring objects and quantities","1.6.3 · Compare two objects directly by length, mass or capacity.","compar|length|mass|capacity","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.7 · Describing position and location","1.7.1 · Use position words to describe where people or things are.","position","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.7 · Describing position and location","1.7.2 · Use words for familiar directions and movement.","directions","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.7 · Describing position and location","1.7.3 · Give or follow simple spoken directions.","directions","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.7 · Describing position and location","1.7.4 · Draw a sketch map of a familiar place.","map","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.7 · Describing position and location","1.7.5 · Use a picture or simple map to locate an object or place.","map","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.1 · Use everyday spatial words to describe objects and positions.","spatial|position","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.2 · Recognise and name familiar flat and solid shapes.","solid|shapes","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.3 · Describe familiar shapes and objects using spatial language.","shapes|spatial","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.4 · Group objects by visible shape features.","shape","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.5 · Copy a picture made from familiar flat shapes.","shapes","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.6 · Match flat shapes and solids to pictures or diagrams.","shapes|solids","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.7 · Recognise a solid from a flat drawing.","solid","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.8 · Build solid or skeletal models by copying an example.","solid","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 1","1.8 · Recognising and transforming shapes","1.8.9 · Turn or reorient a flat shape or solid to fit a specified position.","shape|solid|position","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.1 · Recite numbers forwards and backwards.","whole number|counting|place value|subitis","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.2 · Recognise recurring patterns in the counting sequence.","counting","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.3 · Count items by matching each one to one number word.","whole number|counting|place value|subitis","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.4 · Read and write numerals to 20.","numerals","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.5 · Match numerals to groups of objects.","numerals","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.6 · Compare collections using spoken or written numbers.","whole number|counting|place value|subitis","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.7 · Use numbers for labels and ordinal positions.","ordinal","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.1 · Whole-number recognition and counting","2.1.8 · Share up to 20 or more items by distributing them one at a time.","time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.2 · Adding and subtracting whole numbers","2.2.1 · Count to solve everyday addition and subtraction problems.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.2 · Adding and subtracting whole numbers","2.2.2 · Model and visualise basic addition and subtraction facts.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.2 · Adding and subtracting whole numbers","2.2.3 · Use facts for zero, one and two and split numbers to simplify calculations.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.2 · Adding and subtracting whole numbers","2.2.4 · Use the plus sign to represent joining sets.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.2 · Adding and subtracting whole numbers","2.2.5 · Use the minus sign to represent removing items.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.2 · Adding and subtracting whole numbers","2.2.6 · Read and write practical addition and subtraction number sentences with support.","addition|subtraction|number sentences","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.3 · Recognising and using money","2.3.1 · Use patterns to count whole-dollar amounts.","whole-dollar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.3 · Recognising and using money","2.3.2 · Count one-dollar coins one at a time.","dollar|coins|time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.3 · Recognising and using money","2.3.3 · Group one-dollar coins and count by twos, fives or tens to 20 dollars.","dollar|coins|dollars","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.3 · Recognising and using money","2.3.4 · Count collections of two-dollar coins or five- and ten-dollar notes.","dollar|coins","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.3 · Recognising and using money","2.3.5 · Read, write and make whole-dollar amounts.","whole-dollar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.3 · Recognising and using money","2.3.6 · Compare and order whole-dollar amounts.","whole-dollar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.3 · Recognising and using money","2.3.7 · Explain how a bank can help someone save money.","money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.4 · Adding and subtracting money amounts","2.4.1 · Count to solve everyday shopping addition and subtraction problems.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.4 · Adding and subtracting money amounts","2.4.2 · Use basic facts and partitioning to work with whole-dollar amounts.","whole-dollar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.4 · Adding and subtracting money amounts","2.4.3 · Write number sentences for adding or subtracting money.","number sentences|money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.4 · Adding and subtracting money amounts","2.4.4 · Enter plus, minus and equals in order on a calculator.","calculator","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.4 · Adding and subtracting money amounts","2.4.5 · Decide whether to add or subtract in a shopping problem.","money|change|total cost","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.4 · Adding and subtracting money amounts","2.4.6 · Check whether a money answer is reasonable.","money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.5 · Multiplying and dividing whole numbers","2.5.1 · Count to solve everyday problems involving equal groups.","equal groups","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.5 · Multiplying and dividing whole numbers","2.5.2 · Write addition or subtraction sentences for equal-group situations.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.5 · Multiplying and dividing whole numbers","2.5.3 · Relate multiplication to repeated addition and division to equal sharing.","multiplication|addition|division","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.6 · Multiplying and dividing money amounts","2.6.1 · Count to solve equal-group problems with whole-dollar amounts up to 20 dollars.","whole-dollar|dollars","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.6 · Multiplying and dividing money amounts","2.6.2 · Use addition or subtraction sentences to represent equal groups of money.","addition|subtraction|equal groups|money","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.6 · Multiplying and dividing money amounts","2.6.3 · Represent repeated addition and equal sharing of money with multiplication and division signs.","addition|money|multiplication|division","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.1 · Use familiar words for time and duration.","time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.2 · Sequence activities in a usual day.","time|clock|calendar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.3 · Estimate how long a familiar activity takes.","time|clock|calendar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.4 · Read analogue clocks to the hour and half hour.","clocks","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.5 · Relate minutes, hours and days using common time conversions.","time","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.6 · Name the days and months in order.","time|clock|calendar","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.7 · Read a date on calendars and in common formats.","calendars","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.7 · Reading and using time","2.7.8 · Connect passing seasons with the annual cycle.","seasons","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.8 · Measuring objects and quantities","2.8.1 · Use comparative words for measurements.","measurement|length|capacity|mass","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.8 · Measuring objects and quantities","2.8.2 · Compare and order three or more items by direct measurement comparison.","measurement|length|capacity|mass","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.8 · Measuring objects and quantities","2.8.3 · Measure with repeated equal units.","measurement|length|capacity|mass","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.8 · Measuring objects and quantities","2.8.4 · Use the same unit size to compare measurements fairly.","measurement|length|capacity|mass","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.8 · Measuring objects and quantities","2.8.5 · Develop benchmarks for common measurement units.","measurement|length|capacity|mass","Mathematics Preliminary","Preliminary"],
  [11,"Mathematics Preliminary · Unit 2","2.8 · Measuring objects and quantities","2.8.6 · Read and use kitchen cup and spoon measures.","measurement|length|capacity|mass","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.1 · Whole-number recognition and counting","3.1.1 · Count objects by ones, twos, fives and tens.","whole number|counting|place value|subitis","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.1 · Whole-number recognition and counting","3.1.2 · Use patterns in the number sequence.","whole number|counting|place value|subitis","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.1 · Whole-number recognition and counting","3.1.3 · Use place-value patterns to read and write numerals.","numerals","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.1 · Whole-number recognition and counting","3.1.4 · Match written numerals to collection sizes.","numerals","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.1 · Whole-number recognition and counting","3.1.5 · Use place value to compare the magnitude of numbers.","place value","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.2 · Adding and subtracting whole numbers","3.2.1 · Count by ones, twos, fives or tens to solve addition and subtraction problems.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.2 · Adding and subtracting whole numbers","3.2.2 · Use objects and visualisation to develop calculation facts.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.2 · Adding and subtracting whole numbers","3.2.3 · Use basic facts and partition by place value to calculate.","place value","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.2 · Adding and subtracting whole numbers","3.2.4 · Read or write practical addition and subtraction sentences.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.2 · Adding and subtracting whole numbers","3.2.5 · Enter an addition or subtraction calculation on a calculator in order.","addition|subtraction|calculator","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.2 · Adding and subtracting whole numbers","3.2.6 · Select addition or subtraction to solve an everyday problem.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.2 · Adding and subtracting whole numbers","3.2.7 · Use number magnitude to check the result.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.1 · Apply counting patterns to whole-dollar amounts.","counting|whole-dollar","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.2 · Count money using one-to-one matching.","money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.3 · Count groups of coins using skip counting.","coins|skip count","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.4 · Count repeated denominations of dollar coins or notes.","dollar|coins","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.5 · Read, record and make whole-dollar amounts.","whole-dollar","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.6 · Use place value to compare and order amounts of money.","place value|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.7 · Practise making small bank deposits and withdrawals.","coins?|banknotes?|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.8 · Explain how saving can help meet a future purchase goal.","coins?|banknotes?|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.3 · Recognising and using money","3.3.9 · Practise an EFTPOS purchase.","eftpos","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.4 · Adding and subtracting money amounts","3.4.1 · Use skip counting to add or subtract whole-dollar amounts.","skip count|whole-dollar","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.4 · Adding and subtracting money amounts","3.4.2 · Use basic facts and place value to calculate money totals and differences.","place value|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.4 · Adding and subtracting money amounts","3.4.3 · Make a purchase and work out the change expected.","money|change|total cost","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.4 · Adding and subtracting money amounts","3.4.4 · Represent a shopping calculation with a number sentence.","number sentence","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.4 · Adding and subtracting money amounts","3.4.5 · Use a calculator to add and subtract whole-dollar amounts.","calculator|whole-dollar","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.4 · Adding and subtracting money amounts","3.4.6 · Choose addition or subtraction for a shopping problem.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.4 · Adding and subtracting money amounts","3.4.7 · Check whether a shopping calculation is reasonable.","money|change|total cost","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.5 · Multiplying and dividing whole numbers","3.5.1 · Solve equal-group problems by skip counting.","skip count","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.5 · Multiplying and dividing whole numbers","3.5.2 · Write repeated addition or subtraction with plus and minus signs.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.5 · Multiplying and dividing whole numbers","3.5.3 · Link multiplication to repeated addition and division to equal sharing.","multiplication|addition|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.5 · Multiplying and dividing whole numbers","3.5.4 · Read and write multiplication or division number sentences.","multiplication|division|number sentences","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.5 · Multiplying and dividing whole numbers","3.5.5 · Enter a multiplication or division problem correctly on a calculator.","multiplication|division|calculator","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.5 · Multiplying and dividing whole numbers","3.5.6 · Choose multiplication or division in context.","multiplication|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.5 · Multiplying and dividing whole numbers","3.5.7 · Check whether the size of an answer is reasonable.","multiplication|division|equal groups","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.1 · Skip count to solve equal-group problems involving money.","skip count|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.2 · Work out the total and change when buying several items.","money|unit price|sharing costs","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.3 · Use repeated addition or subtraction sentences to represent money groups.","addition|subtraction|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.4 · Connect multiplication and division signs with equal groups of money.","multiplication|division|equal groups|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.5 · Read and write multiplication or division sentences for purchases and sharing.","multiplication|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.6 · Enter practical money multiplication or division on a calculator.","money|multiplication|division|calculator","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.7 · Choose multiplication or division to solve an everyday money problem.","multiplication|division|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.6 · Multiplying and dividing money amounts","3.6.8 · Check whether the money result is reasonable.","money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.7 · Reading and using time","3.7.1 · Read a clock to the quarter hour or nearest five minutes.","clock","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.7 · Reading and using time","3.7.2 · Add and subtract simple time measurements.","time","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.7 · Reading and using time","3.7.3 · Use straightforward schedules or timetables.","time","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.7 · Reading and using time","3.7.4 · Estimate durations of familiar events.","time|clock|calendar","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.8 · Measuring objects and quantities","3.8.1 · Use common measurement words and abbreviations.","measurement|length|capacity|mass","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.8 · Measuring objects and quantities","3.8.2 · Read instruments marked with whole-number scales.","whole-number","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.8 · Measuring objects and quantities","3.8.3 · Estimate lengths, masses or capacities of familiar objects.","length|mass|capacit","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.9 · Working with chance and data","3.9.1 · Use everyday language to talk about chance.","chance","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.9 · Working with chance and data","3.9.2 · Recognise that some events are uncertain.","chance|probability|data","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.9 · Working with chance and data","3.9.3 · Distinguish predictable routine events from events with uncertain outcomes.","chance|probability|data","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.9 · Working with chance and data","3.9.4 · Identify things that can or cannot happen in familiar contexts.","chance|probability|data","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.9 · Working with chance and data","3.9.5 · List the possible outcomes of a familiar event or chance activity.","chance","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 3","3.9 · Working with chance and data","3.9.6 · Recognise that repeated trials can produce different outcomes.","chance|probability|data","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.1 · Whole-number recognition and counting","4.1.1 · Count objects by ones, twos, fives and tens.","whole number|counting|place value|subitis","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.1 · Whole-number recognition and counting","4.1.2 · Apply patterns in the number system.","whole number|counting|place value|subitis","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.1 · Whole-number recognition and counting","4.1.3 · Use number patterns and place value to read and write numerals.","place value|numerals","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.1 · Whole-number recognition and counting","4.1.4 · Match written numerals to corresponding quantities.","numerals","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.1 · Whole-number recognition and counting","4.1.5 · Use place value to compare the size of numbers.","place value","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.2 · Adding and subtracting whole numbers","4.2.1 · Add and subtract efficiently using counting, basic facts and place value.","counting|place value","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.2 · Adding and subtracting whole numbers","4.2.2 · Represent an everyday addition or subtraction problem with a number sentence.","addition|subtraction|number sentence","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.2 · Adding and subtracting whole numbers","4.2.3 · Use the calculator keys for addition and subtraction in the correct order.","calculator|addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.2 · Adding and subtracting whole numbers","4.2.4 · Choose addition or subtraction for practical situations.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.2 · Adding and subtracting whole numbers","4.2.5 · Use number magnitude to check an answer.","addition|subtraction","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.1 · Interpret the decimal point in money amounts as the separator of dollars and cents.","money|dollars|cents","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.2 · Relate one hundred cents to one dollar.","cents|dollar","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.3 · Count groups of cent coins to make a requested amount.","coins","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.4 · Count mixed collections of dollar and cent coins.","dollar|coins","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.5 · Read, write and make everyday money amounts.","money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.6 · Compare and order money amounts by place value.","money|place value","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.7 · Practise depositing and withdrawing money from an account.","money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.8 · Distinguish debit and credit cards.","coins?|banknotes?|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.3 · Recognising and using money","4.3.9 · Read transaction details in an itemised bank statement.","bank statement","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.4 · Adding and subtracting money amounts","4.4.1 · Use efficient counting and basic facts to add and subtract money.","counting|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.4 · Adding and subtracting money amounts","4.4.2 · Work out the change expected from everyday purchases.","money|change|total cost","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.4 · Adding and subtracting money amounts","4.4.3 · Read and write number sentences for shopping totals and differences.","number sentences","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.4 · Adding and subtracting money amounts","4.4.4 · Use a calculator to add and subtract money.","calculator|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.4 · Adding and subtracting money amounts","4.4.5 · Choose which operation a practical money problem needs.","money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.4 · Adding and subtracting money amounts","4.4.6 · Check the size of a money answer against the situation.","money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.4 · Adding and subtracting money amounts","4.4.7 · Make and follow a simple everyday budget.","budget","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.1 · Use skip counting to solve familiar equal-group problems.","skip count","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.2 · Connect multiplication to repeated addition and division to equal sharing.","multiplication|addition|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.3 · Represent practical tasks with multiplication or division number sentences.","multiplication|division|number sentences","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.4 · Use materials and visualisation to develop multiplication and division facts.","multiplication|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.5 · Apply familiar facts and extend them to related calculations.","multiplication|division|equal groups","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.6 · Use the times, divide and equals keys in order on a calculator.","time|calculator","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.7 · Recognise the effect of multiplication on the size of a whole-number result.","multiplication|whole-number","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.8 · Recognise the effect of whole-number division on the size of a result.","whole-number|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.9 · Choose between multiplication and division in practical contexts.","multiplication|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.5 · Multiplying and dividing whole numbers","4.5.10 · Check whether a product or quotient is reasonable.","multiplication|division|equal groups","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.6 · Multiplying and dividing money amounts","4.6.1 · Solve equal-group money problems by skip counting.","money|skip count","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.6 · Multiplying and dividing money amounts","4.6.2 · Use basic facts and related facts to solve money problems.","money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.6 · Multiplying and dividing money amounts","4.6.3 · Calculate totals when buying several items and check the change.","money|unit price|sharing costs","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.6 · Multiplying and dividing money amounts","4.6.4 · Read or write multiplication and division sentences for money situations.","multiplication|division|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.6 · Multiplying and dividing money amounts","4.6.4 · Use a calculator for money multiplication or division.","calculator|money|multiplication|division","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.6 · Multiplying and dividing money amounts","4.6.5 · Choose multiplication or division when solving a money problem.","multiplication|division|money","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.6 · Multiplying and dividing money amounts","4.6.6 · Check whether the amount calculated is reasonable.","money|unit price|sharing costs","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.1 · Collect simple information in familiar everyday situations.","chance|probability|data","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.2 · Sort and label data by suitable categories.","data","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.4 · Read tallies, lists and tables about familiar situations.","tallies","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.5 · Draw labelled block graphs or pictographs using a suitable symbol key.","block graphs|pictographs","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.6 · Read block graphs and pictographs to compare categories.","block graphs|pictographs","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.8 · Draw labelled column graphs with supplied axes.","column graphs","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.9 · Read and interpret a simple column graph.","column graph","Mathematics Preliminary","Preliminary"],
  [12,"Mathematics Preliminary · Unit 4","4.7 · Working with chance and data","4.7.10 · Order and compare column heights and calculate differences between categories.","chance|probability|data","Mathematics Preliminary","Preliminary"]
].map(([year, group, strand, statement, terms, subject, pathway]) => ({
  year, group, strand, statement, terms: new RegExp(terms, 'i'), area: 'Mathematics', subject, pathway
}));

const additionalMathsSources = [
  [
    "Mathematics Specialist",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0004/1230673/Mathematics-Specialist-ATAR-Year-11-Syllabus-for-teaching-from-2026.PDF",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0005/1262129/Mathematics-Specialist-ATAR-Year-12-Syllabus-for-teaching-from-2027.PDF"
  ],
  [
    "Mathematics Essential",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0007/1264471/Mathematics-Essential-General-Year-11-Syllabus-for-teaching-from-2027.PDF",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0020/1262135/Mathematics-Essential-General-Year-12-Syllabus-for-teaching-from-2027.PDF"
  ],
  [
    "Mathematics Foundation",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0004/1088950/Mathematics-Foundation-Year-11-Syllabus-for-teaching-from-January-2024_pdf.PDF",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0006/1088952/Mathematics-Foundation-Year-12-Syllabus-for-teaching-from-January-2024_pdf.PDF"
  ],
  [
    "Mathematics Preliminary",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0007/1088998/Mathematics-Preliminary-Year-11-and-Year-12-Syllabus-for-teaching-from-January-2024_pdf.PDF",
    "https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0007/1088998/Mathematics-Preliminary-Year-11-and-Year-12-Syllabus-for-teaching-from-January-2024_pdf.PDF"
  ]
];

function matchesSelectedPoint(row, point) {
  if (point.area === 'English' || ['Technologies', 'The Arts', 'Languages'].includes(point.area) || point.area === 'Health and Physical Education' || point.area === 'Humanities and Social Sciences' || (point.area === 'Science' && point.year >= 11)) {
    const sharedSeniorGeography = point.subject === 'Geography' && point.year >= 11 &&
      row.subject === 'Geography' && !row.pathway;
    const crossListedTechnology = point.area === 'Technologies' &&
      ((row.area === 'Science' && ['Aviation', 'Engineering Studies'].includes(point.subject)) ||
        (row.area === 'The Arts' && point.subject === 'Design'));
    if ((row.area !== point.area && !crossListedTechnology) || !row.years?.includes(String(point.year)) || !row.file ||
        (row.collection === 'extra' && !sharedSeniorGeography) || (row.resourceTypes?.length && row.resourceTypes.every(type => /^answer[ -]?key$/i.test(type)))) return false;
    const subject = row.subject === 'English as an Additional Language or Dialect' || row.subject === 'EALD' ? 'EAL/D' : row.subject;
    if (point.subject && subject !== point.subject) return false;
    if (point.pathway && row.pathway !== point.pathway) {
      // Senior Geography resources without a pathway tag can support either course.
      return sharedSeniorGeography && point.terms.test(row.title || '');
    }
    const metadata = [row.title, row.topic, row.curriculumTopic, ...(row.keywords || []), row.searchText];
    return metadata.some(value => (point.code && String(value || '').toUpperCase().includes(point.code)) || point.terms.test(value || ''));
  }
  if (point.area !== 'Mathematics') return matchesCurriculumPoint(row, point);
  return Boolean(curriculumKey(row)) && row.subject === (point.subject || 'Mathematics') &&
    (!point.subject || !row.pathway || row.pathway === (point.pathway || 'ATAR')) &&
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
  const applications = curriculumYear >= 11 && curriculumArea === 'Mathematics';
  const hass = curriculumArea === 'Humanities and Social Sciences';
  const seniorHass = hass && curriculumYear >= 11;
  const english = curriculumArea === 'English';
  const seniorEnglish = english && curriculumYear >= 11;
  const seniorScience = curriculumArea === 'Science' && curriculumYear >= 11;
  const healthAndPhysicalEducation = curriculumArea === 'Health and Physical Education';
  const seniorHealth = healthAndPhysicalEducation && curriculumYear >= 11;
  const additionalLearningArea = curriculumYear <= 10 && ['Technologies', 'The Arts', 'Languages'].includes(curriculumArea);
  const seniorLanguages = curriculumYear >= 11 && curriculumArea === 'Languages';
  const seniorArts = curriculumYear >= 11 && curriculumArea === 'The Arts';
  const seniorTechnologies = curriculumYear >= 11 && curriculumArea === 'Technologies';
  const officialPoints = applications || maths || english || hass || seniorScience || healthAndPhysicalEducation || additionalLearningArea || seniorTechnologies || seniorArts || seniorLanguages || (curriculumYear <= 10 && curriculumArea === 'Science');
  const guide = $('curriculumGuide');
  guide.textContent = applications ? 'Browse senior Maths by course and unit. All six senior Maths courses show numbered SCSA content descriptions. ' : maths ? 'Select a mapped SCSA dot point by strand and sub-strand. Other topics are available in the catalogue below the strand. ' : seniorEnglish ? 'Browse senior English by course and unit. Foundation, Preliminary, Literature and EAL/D include grouped syllabus content. ' : seniorHass ? 'Browse mapped senior HASS courses and units. Some entries group related syllabus content. ' : hass ? 'Browse SCSA knowledge and skills by sub-strand. Select an entry to see matching worksheets. ' : seniorScience ? 'Browse mapped senior Science courses by unit, or open the Science catalogue topics below. ' : seniorLanguages ? 'Browse senior Languages by course and unit. Entries group communication and language skills. ' : seniorArts ? 'Browse senior Arts topics by course and unit. ' : seniorTechnologies ? 'Browse mapped senior Technologies topics by course and unit. ' : additionalLearningArea ? 'Browse grouped WA curriculum topics by subject, or open the worksheet catalogue topics below. ' : officialPoints
    ? 'Choose a SCSA syllabus dot point to see matching worksheets. '
    : 'Browse worksheet catalogue topics. Individual SCSA dot points are available for Years 7–10 Science, Mathematics and Years 7–10 English. ';
  const source = element('a', 'Official SCSA curriculum');
  source.href = applications ? (curriculumYear === 11
    ? 'https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0007/1232188/Mathematics-Applications-ATAR-Year-11-Syllabus-for-teaching-from-2026.PDF'
    : 'https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0018/1262133/Mathematics-Applications-ATAR-Year-12-Syllabus-for-teaching-from-2027.PDF')
    : seniorEnglish ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/english/english2'
    : seniorHass ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/humanities-and-social-sciences'
    : seniorHealth ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/health-and-physical-education'
    : healthAndPhysicalEducation ? 'https://k10outline.scsa.wa.edu.au/home/wa-curriculum/learning-areas/health-and-physical-education'
    : seniorLanguages ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/languages'
    : seniorArts ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/arts'
    : seniorTechnologies ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/technologies'
    : seniorScience ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials/science'
    : curriculumYear >= 11 ? 'https://senior-secondary.scsa.wa.edu.au/syllabus-and-support-materials'
    : hass ? 'https://k10outline.scsa.wa.edu.au/home/wa-curriculum/learning-areas/humanities-and-social-sciences/p-10-hass-curriculum'
    : english ? 'https://k10outline.scsa.wa.edu.au/home/wa-curriculum/learning-areas/english/p-10-english-curriculum'
    : maths ? 'https://k10outline.scsa.wa.edu.au/home/wa-curriculum/learning-areas/mathematics/p-10-mat-curriculum'
    : 'https://k10outline.scsa.wa.edu.au/home/wa-curriculum/learning-areas';
  guide.append(source);

  if (applications) {
    source.textContent = 'SCSA Mathematics Applications syllabus';
    const methodsSource = element('a', 'SCSA Mathematics Methods syllabus');
    methodsSource.href = curriculumYear === 11
      ? 'https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0006/1232178/Mathematics-Methods-ATAR-Year-11-Syllabus-for-teaching-from-2026.PDF'
      : 'https://senior-secondary.scsa.wa.edu.au/__data/assets/pdf_file/0016/1262131/Mathematics-Methods-ATAR-Year-12-Syllabus-for-teaching-from-2027.PDF';
    guide.append(' · ', methodsSource);
    for (const [course, year11, year12] of additionalMathsSources) {
      const syllabus = element('a', 'SCSA ' + course + ' syllabus');
      syllabus.href = curriculumYear === 11 ? year11 : year12;
      guide.append(' · ', syllabus);
    }
  }
  if (!officialPoints) {
    showCurriculumTopics($('curriculumStrands'));
    return;
  }

  const strands = new Map();
  for (const point of (applications ? [...applicationsPoints, ...methodsYear11Points, ...methodsYear12Points, ...remainingSeniorMaths] : maths ? mathematicsPoints : english ? (seniorEnglish ? [...seniorEnglishPoints, ...generalEnglishPoints, ...additionalEnglishPoints] : englishPoints) : hass ? (seniorHass ? seniorHassPoints : hassPoints) : healthAndPhysicalEducation ? (seniorHealth ? seniorHealthAndPhysicalEducationPoints : healthAndPhysicalEducationPoints) : seniorLanguages ? seniorLanguagePoints : seniorArts ? seniorArtsPoints : seniorTechnologies ? [...computerSciencePoints, ...remainingTechnologyPoints, ...seniorArtsPoints.filter(point => point.subject === 'Design').map(point => ({ ...point, area: 'Technologies' })), ...additionalSeniorSciencePoints.filter(point => ['Aviation', 'Engineering Studies'].includes(point.subject)).map(point => ({ ...point, area: 'Technologies' }))] : additionalLearningArea ? additionalLearningAreaPoints.filter(point => point.area === curriculumArea) : seniorScience ? [...physicsPoints, ...chemistryPoints, ...biologyPoints, ...additionalSeniorSciencePoints] : curriculumPoints).filter(point => point.year === curriculumYear)) {
    if (!strands.has(point.group)) strands.set(point.group, new Map());
    const subStrands = strands.get(point.group);
    if (!subStrands.has(point.strand)) subStrands.set(point.strand, []);
    subStrands.get(point.strand).push(point);
  }
  const holder = $('curriculumStrands');
  const candidates = catalogueAvailable ? rows : [];
  const countLabel = (label, count) => label + ' (' + (pending ? 'loading…' :
    catalogueAvailable ? number.format(count) : 'unavailable') + ')';
  holder.replaceChildren(...Array.from(strands, ([strand, subStrands]) => {
    const matches = new Map();
    const strandRows = new Set();
    for (const points of subStrands.values()) {
      for (const point of points) {
        const pointRows = candidates.filter(row => matchesSelectedPoint(row, point));
        matches.set(point, pointRows);
        for (const row of pointRows) strandRows.add(row);
      }
    }
    const section = element('details', '', 'curriculum-strand');
    section.open = maths || (healthAndPhysicalEducation && !seniorHealth) || (seniorHealth && strand === seniorHealthAndPhysicalEducationPoints[0].group) || (seniorScience && strand.endsWith(curriculumYear === 11 ? "Unit 1" : "Unit 3")) || (hass && !seniorHass) || (seniorHass && strand === seniorHassPoints[0].group) || (english && strand === 'Language') || (seniorEnglish && strand === 'English ATAR · Unit ' + (curriculumYear === 11 ? 1 : 3)) || (applications && strand === (curriculumYear === 11 ? 'Unit 1' : 'Unit 3')) || strand === 'Science understanding' || strand === curriculumPoint?.group;
    section.append(element('summary', countLabel(strand, strandRows.size)));
    for (const [subStrand, points] of subStrands) {
      const subStrandRows = new Set(points.flatMap(point => matches.get(point)));
      section.append(element('h4', countLabel(subStrand, subStrandRows.size)));
      for (const point of points) {
        const button = element('button', countLabel(point.statement, matches.get(point).length), 'curriculum-dot');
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
  if (maths || applications || english || hass || seniorScience || healthAndPhysicalEducation || additionalLearningArea || seniorTechnologies || seniorArts || seniorLanguages) {
    const more = element('details', '', 'curriculum-strand');
    const topics = element('div');
    more.open = Boolean(curriculumTopic);
    more.append(element('summary', curriculumArea + ' catalogue topics'), topics);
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
$('detail').addEventListener('close', () => {
  worksheetPreview?.abort();
  $('preview').replaceChildren();
});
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
