const labels = {
  assessments: 'Assessment',
  exams: 'Exam',
  textbooks: 'Textbook',
  powerpoints: 'Presentation',
  videos: 'Video',
  worksheets: 'Worksheet',
};
const extension = /\.(?:pdf|epub|docx?|pptx?|ppsx?|xls[xm]?|csv|txt|png|webp|jpe?g|od[tp]|rtf|zip|mp[34]|wav|webm|mov|notebook)$/i;
const generic = /^(?:[a-f\d]{8,}|\d+|untitled|document|scan|file|worksheet|presentation|slide deck|powerpoint|video|exam|assessment|textbook)(?:[ -]+\d+)?$/i;

function clean(value) {
  return String(value || '')
    .replace(extension, '')
    .replace(/^(?:\[(?:generated|draft)\]|\((?:generated|draft)\))\s*/i, '')
    .replace(/^97[89]\d{10}[_ -]+/, '')
    .replace(/[ _]+/g, ' ')
    .replace(/(?<=[a-z])(?=[A-Z][a-z])/g, ' ')
    .replace(/\b(?:yr|year)\s*(1[012]|[1-9])\b/gi, 'Year $1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resourceTitle(row, kind) {
  const title = clean(row.title || row.name);
  if (title && !generic.test(title)) return title[0].toUpperCase() + title.slice(1);

  const topic = clean(row.topic || row.curriculumTopic || row.supportingTopic);
  const subject = clean(row.subject);
  const context = topic && !generic.test(topic) ? topic :
    subject && !/^(?:other|general|uncategorised|unknown)$/i.test(subject) ? subject : '';
  const label = labels[kind] || 'Resource';
  const suffix = title && !new RegExp('^' + label + '$', 'i').test(title) ? title : '';
  return [context, label, suffix].filter(Boolean).join(' · ');
}
