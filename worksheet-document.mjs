const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const STYLE = new URL('./builder-worksheet-print.css?v=layout-2', import.meta.url).href;
const FONTS = new URL('./builder-fonts.css', import.meta.url).href;
const PRINT = new URL('./builder-print.js?v=images-1', import.meta.url).href;
const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';

export function rulesForMarks(marks) {
  const count = Math.max(1, Math.ceil(Number(marks) || 1));
  return [3, 5, 6, 8, 10, 12][count - 1] ?? 13;
}

function restorePisaStimulus(node) {
  const intro = node.firstElementChild;
  const urlFragment = intro?.nextElementSibling;
  if (!intro || !urlFragment?.matches('figure') ||
      !intro.textContent.startsWith('From https://www.telegraph.co.uk/news/worldnews/1555945/')) return;
  const title = document.createElement('h4');
  title.textContent = 'Leaning Tower of Pisa is saved from collapse';
  intro.replaceWith(title);
  urlFragment.remove();

  const attribution = document.createElement('p');
  attribution.textContent = 'Source — The Telegraph';
  title.after(attribution);
  title.className = 'stimulus-title';
  attribution.className = 'stimulus-meta';
  for (const p of node.querySelectorAll(':scope > p')) {
    for (const br of p.querySelectorAll('br')) {
      const before = br.previousSibling;
      const after = br.nextSibling;
      if (before?.nodeType !== 3 || after?.nodeType !== 3) continue;
      const left = before.textContent.trimEnd();
      const right = after.textContent.trimStart();
      if (!left || !right || /^(?:[a-z]\)|\([ivx]+\))$/i.test(left.trimStart()) ||
          /^(?:•|\([ivx]+\))/i.test(right)) continue;
      before.textContent = left;
      after.textContent = right;
      br.replaceWith(document.createTextNode(left.endsWith('-') ? '' : ' '));
    }
  }
  const firstPrompt = [...node.children].find(element => /^a\)/.test(element.textContent.trim()));
  if (!firstPrompt) return;
  const stimulus = document.createElement('div');
  stimulus.className = 'reading-stimulus';
  title.before(stimulus);
  while (stimulus.nextElementSibling !== firstPrompt) {
    stimulus.append(stimulus.nextElementSibling);
  }
  for (const meta of [...stimulus.querySelectorAll('p')].slice(1, 3)) {
    meta.classList.add('stimulus-meta');
  }
  const heading = document.createElement('h4');
  heading.className = 'stimulus-title';
  heading.textContent = 'Questions';
  firstPrompt.before(heading);
}

function formatSubquestions(node) {
  for (const marks of node.querySelectorAll('p')) {
    if (marks.closest('table, figure, li, blockquote') ||
        !/^\(\d+\s+marks?\)$/i.test(marks.textContent.trim()) ||
        marks.querySelector('img, math')) continue;
    marks.classList.add('subquestion-marks');
    const prompt = marks.previousElementSibling;
    if (!prompt?.matches('p') || !prompt.textContent.trim()) continue;

    // Imported papers often put the part label on its own line.
    const lead = prompt.firstChild;
    if (lead?.nodeType === 3 && /^\s*\(?[a-z]\)\s*$/i.test(lead.textContent) &&
        lead.nextSibling?.nodeName === 'BR') lead.nextSibling.replaceWith(' ');
    prompt.normalize();
    const text = prompt.firstChild;
    const label = text?.nodeType === 3 && text.textContent.match(/^\s*(\(?[a-z]\)(?:\s+\([ivx]+\))?|\([ivx]+\))\s*/i);
    if (label) {
      const bold = document.createElement('strong');
      bold.textContent = label[1];
      text.textContent = ' ' + text.textContent.slice(label[0].length);
      text.before(bold);
    }
    const row = document.createElement('div');
    row.className = 'subquestion';
    prompt.before(row);
    row.append(prompt, marks);
  }
}

function pairEquationFigures(node) {
  for (const container of node.querySelectorAll('div')) {
    const children = [...container.children];
    const first = children.findIndex(item => item.matches('figure') && item.querySelector('img'));
    if (first < 1 || !/following nuclear\s+equations[.:]/i.test(children[first - 1].textContent)) continue;
    const tail = children.slice(first);
    const count = tail.findIndex(item => !item.matches('figure') || !item.querySelector('img'));
    if (count < 2 || tail.length !== count * 2) continue;
    const labels = tail.slice(count);
    if (!labels.every((label, index) => label.matches('p') &&
      label.textContent.trim() === '(' + String.fromCharCode(97 + index) + ')')) continue;
    labels.forEach((label, index) => {
      label.append(' ', ...tail[index].childNodes);
      tail[index].remove();
    });
  }
}

function cleanHTML(value, safeHTML, questionId, alignMarks = false) {
  const node = document.createElement('div');
  safeHTML(node, value);
  if (questionId === 'physics-2020-u3-q17') restorePisaStimulus(node);
  pairEquationFigures(node);
  // Reflow PDF-extracted prose without flattening structured question content.
  for (const p of node.querySelectorAll('p')) {
    if (p.closest('table, pre, ol, ul, figure, blockquote') ||
        p.querySelector('img, svg, math, .katex, sub, sup') ||
        p.textContent.length < 100) continue;
    const breaks = [...p.querySelectorAll('br')];
    for (const br of breaks) {
      const before = br.previousSibling;
      const after = br.nextSibling;
      if (before?.nodeType !== 3 || after?.nodeType !== 3) continue;
      const left = before.textContent.trimEnd();
      const right = after.textContent.trimStart();
      // Preserve blank lines, question labels, equations and explicit list markers.
      if (!left || !right || /[.!?:;=]$/.test(left) ||
          /^(?:\(?[a-z0-9ivx]+[.)]|[•–—-]|[A-D]\s*[:.])/i.test(right) ||
          /[=\\^_]/.test(left + right)) continue;
      if (/[\p{L},]$/u.test(left) && /^\p{Ll}/u.test(right)) {
        br.replaceWith(document.createTextNode(' '));
      }
    }
  }
  if (alignMarks) formatSubquestions(node);
  for (const img of node.querySelectorAll('img')) img.loading = 'eager';
  return node.innerHTML;
}

function rules(marks) {
  return '<div class="answer ruled">' + '<span class="rule"></span>'.repeat(rulesForMarks(marks)) + '</div>';
}

function firstText(paragraph) {
  return document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT).nextNode();
}

function formatReferences(body, pick, shared) {
  const root = body.children.length === 1 && body.firstElementChild.matches('div')
    ? body.firstElementChild : body;
  const intro = root.firstElementChild;
  const lead = intro?.matches('p') ? intro.textContent.trim().replace(/\s+/g, ' ') : '';
  const single = lead.match(/^Question (\d+) refers to (.+)$/i);
  if (single && Number(single[1]) === Number(pick.row.number)) {
    intro.textContent = 'Refer to ' + single[2];
  }

  const multiple = lead.match(/^Questions ((?:\d+[,–—-]?\s*|and\s+)+) refer to (.+ below)\.$/i);
  if (multiple) {
    const material = [];
    let next = intro.nextElementSibling;
    while (next?.matches('p, figure, table') && material.length < 6) {
      material.push(next);
      if (next.matches('figure, table') || next.querySelector('img')) break;
      next = next.nextElementSibling;
    }
    const last = material.at(-1);
    if (last?.matches('figure, table') || last?.querySelector('img')) {
      const signature = material.map(element => {
        const clone = element.cloneNode(true);
        for (const image of clone.querySelectorAll('img')) image.removeAttribute('alt');
        return clone.outerHTML;
      }).join('');
      // Source references and the exact stimulus must both match before removing anything.
      const key = lead + signature;
      const previous = shared.get(key);
      if (previous) {
        intro.textContent = 'Use the same material as Question ' + previous + '.';
        material.forEach(element => element.remove());
      } else {
        intro.textContent = 'Refer to ' + multiple[2] + '.';
        shared.set(key, pick.number);
      }
    }
  }

  const original = Number(pick.row.number);
  if (!Number.isInteger(original) || original < 1) return;
  const prefix = new RegExp('^\\s*' + original + '\\.[ \\t]+');
  const prompt = [...root.children].filter(element => element.matches('p')).map(firstText)
    .find(text => text && prefix.test(text.textContent));
  if (prompt) prompt.textContent = prompt.textContent.replace(prefix, '');
}

function printableQuestion(pick, safeHTML, shared) {
  const { question, row } = pick;
  const content = document.createElement('div');
  content.innerHTML = question.html ? cleanHTML(question.html, safeHTML, question.id, true) : escape(question.text);
  formatReferences(content, pick, shared);
  if (!question.options?.length) {
    const parts = [...content.querySelectorAll('.subquestion')];
    const allocations = parts.map(part => Number(part.querySelector('.subquestion-marks').textContent.match(/\d+/)[0]));
    const canDistribute = parts.length > 1 && allocations.every(Boolean) &&
      allocations.reduce((sum, value) => sum + value, 0) === Number(row.marks);
    if (canDistribute) {
      parts.forEach((part, index) => part.insertAdjacentHTML('beforeend', rules(allocations[index])));
    } else {
      content.insertAdjacentHTML('beforeend', rules(row.marks));
    }
  }
  const body = content.innerHTML;
  const options = Array.isArray(question.options) ? question.options : [];
  if (!options.length) return body;
  return body + '<ol type="A">' + options.map((option, index) =>
    '<li>' + (question.optionsHtml?.[index] ? cleanHTML(question.optionsHtml[index], safeHTML) : escape(option)) + '</li>'
  ).join('') + '</ol>';
}

function printableAnswer(question, safeHTML) {
  const option = Number.isInteger(question.correctAnswer) && Array.isArray(question.options) &&
    question.correctAnswer >= 0 && question.correctAnswer < question.options.length
    ? '<p><strong>Correct option ' + String.fromCharCode(65 + question.correctAnswer) + '</strong></p>' : '';
  const working = question.answerHtml ? cleanHTML(question.answerHtml, safeHTML, question.id) : escape(question.answerText);
  return option + working || '<p>Answer guidance is unavailable for this question.</p>';
}

function courseLabel(picks, scopes) {
  const subjects = [...new Set(picks.map(({ row }) => row.subject))].join(' / ');
  const years = [...new Set(picks.map(({ row }) => row.year))].sort((a, b) => a - b).join(', ');
  const units = [...new Set(picks.flatMap(({ row }) => scopes(row)))];
  return [subjects, years && 'Year ' + years, units.length === 1 && units[0]].filter(Boolean).join(' · ');
}

export function worksheetDocument(picks, options, { safeHTML, sourceTitle, sectionName, grouped, scopes }) {
  const course = courseLabel(picks, scopes);
  const papers = grouped(picks.map(pick => ({ ...pick })), pick => sourceTitle(pick.row));
  const numbered = [...papers.values()].flatMap(items =>
    [...grouped(items, pick => sectionName(pick.row)).values()].flat());
  numbered.forEach((pick, index) => { pick.number = index + 1; });
  const total = picks.reduce((sum, { row }) => sum + (Number(row.marks) || 0), 0);
  const questions = [...papers].map(([source, items]) => {
    const sections = grouped(items, pick => sectionName(pick.row));
    return '<section class="lesson"><div class="lesson-head"><span class="lesson-kicker">Practice Studio</span>' +
      '<h2 class="lesson-name">' + escape(source) + '</h2></div>' +
      [...sections].map(([name, entries]) => {
        const shared = new Map();
        return '<div class="qgroup"><h3 class="qgroup-head"><span class="qg-name">' +
        escape(name) + '</span></h3>' + entries.map(pick => {
          const { row, number } = pick;
          const marks = Number(row.marks) || 0;
          return '<div class="q' + (marks >= 6 ? ' q-long' : '') + '"><div class="q-num">' + number + '</div>' +
            '<div class="q-body">' + printableQuestion(pick, safeHTML, shared) + '</div>' +
            '<div class="q-marks">' + (marks ? '<span class="m">' + marks + '</span><span class="m-label">' +
              (marks === 1 ? 'mark' : 'marks') + '</span>' : '') + '</div></div>';
        }).join('') + '</div>';
      }).join('') + '</section>';
  }).join('');
  const key = options.key ? '<section class="answer-key"><div class="key-head"><p class="ws-course">' +
    escape(course) + '</p><h2 class="key-title">Answer Key &amp; Marking Guidelines</h2></div>' +
    numbered.map(({ row, question, number }) => '<div class="key-entry"><span class="key-ref">' + number +
      '</span><p class="key-lesson">' + escape(sourceTitle(row)) + ' · ' + escape(sectionName(row)) +
      '</p><div class="key-q">' + printableAnswer(question, safeHTML) + '</div></div>').join('') + '</section>' : '';

  return `<!doctype html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Custom Worksheet · Science Vault</title>
<link rel="stylesheet" href="${FONTS}"><link rel="stylesheet" href="${KATEX}katex.min.css" crossorigin="anonymous">
<link rel="stylesheet" href="${STYLE}"></head><body>
<div class="toolbar">
  <div class="tb-brand">Science Vault<small>Custom worksheet</small></div>
  <div class="tb-group"><span class="tb-label">Direction</span><div class="seg" id="dirSeg">
    <button type="button" data-theme="theme-a" class="active">Classic</button>
    <button type="button" data-theme="theme-b">Structured</button>
    <button type="button" data-theme="theme-c">Editorial</button>
  </div></div>
  <div class="tb-group">
    <label class="tgl"><input type="checkbox" id="tglSpace"${options.space ? ' checked' : ''}><span class="track"></span>Answer space</label>
    <label class="tgl"><input type="checkbox" id="tglKey"${options.key ? ' checked' : ' disabled'}><span class="track"></span>Answer key</label>
    ${options.key ? '' : '<small>To include an answer key, return to the builder and select it before generating.</small>'}
  </div>
  <div class="tb-spacer"></div><button type="button" class="tb-print" id="printWorksheet" disabled>Print / Save PDF</button>
</div>
<div class="sheet-wrap"><article class="worksheet theme-a${options.space ? ' show-space' : ''}${options.key ? ' show-key' : ''}" id="ws">
<div id="flow">
<header class="ws-head">
  <p class="ws-course">${escape(course)}</p>
  <h1 class="ws-title">Custom Worksheet</h1>
  <p class="ws-sub">${escape(papers.size === 1 ? papers.keys().next().value : 'Practice Studio question selection')}</p>
  <div class="ws-meta"><div class="ws-meta-row">
    <span><b>${picks.length}</b> question${picks.length === 1 ? '' : 's'}</span><span class="sep">/</span>
    <span><b>${papers.size}</b> source${papers.size === 1 ? '' : 's'}</span><span class="sep">/</span>
    <span><b>${total}</b> mark${total === 1 ? '' : 's'} total</span>
  </div></div>
</header>${questions}${key}</div><div id="pages"></div>
</article></div>
<script defer src="${KATEX}katex.min.js" crossorigin="anonymous"></script>
<script defer src="${KATEX}contrib/auto-render.min.js" crossorigin="anonymous"></script>
<script defer src="${PRINT}"></script></body></html>`;
}
