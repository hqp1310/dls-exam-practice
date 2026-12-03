// Chuẩn bị dữ liệu nguồn cho việc sinh ~1500 câu hỏi "sát đề" Dược lý 2
// Xuất: scripts/duocly2_data/sat_de/src/chNN_textbook.txt, chNN_cheatsheet.txt, chNN_existing.txt
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'duocly2_data', 'sat_de');
const SRC = path.join(OUT, 'src');
fs.mkdirSync(SRC, { recursive: true });
fs.mkdirSync(path.join(OUT, 'out'), { recursive: true });

const pages = require('./duocly2_pages.json');
const { DUOCLY2_EXAM_BANK } = require(path.join(ROOT, 'questions_duocly2.js'));
const cheatsheet = fs.readFileSync(path.join(ROOT, 'cheatsheet_duocly2.js'), 'utf8');

// PDF page ranges (index trong duocly2_pages.json) cho từng bài
const CHAPTERS = [
  { n: 1, chapter: 'Thuốc trợ tim', title: 'Thuốc điều trị suy tim (trợ tim)', pages: [[7, 20]], count: 90 },
  { n: 2, chapter: 'Thuốc điều trị THA', title: 'Thuốc điều trị tăng huyết áp', pages: [[52, 76]], count: 100 },
  { n: 3, chapter: 'Thuốc chữa CĐTN', title: 'Thuốc chống cơn đau thắt ngực', pages: [[39, 51]], count: 65 },
  { n: 4, chapter: 'Thuốc chống loạn nhịp', title: 'Thuốc điều trị rối loạn nhịp tim', pages: [[21, 38]], count: 70 },
  { n: 5, chapter: 'Thuốc lợi niệu', title: 'Thuốc lợi tiểu (lợi niệu)', pages: [[77, 88]], count: 85 },
  { n: 6, chapter: 'Thuốc điều trị DDTT', title: 'Thuốc điều trị viêm, loét dạ dày - tá tràng', pages: [[100, 110]], count: 80 },
  { n: 7, chapter: 'Thuốc chống giun sán, amibe', title: 'Thuốc diệt amip, Trichomonas và thuốc điều trị giun sán', pages: [[205, 217]], count: 85 },
  { n: 8, chapter: 'Thuốc ĐC RLHH', title: 'Thuốc điều chỉnh rối loạn hô hấp (hen, ho, long đờm)', pages: [], count: 65 },
  { n: 9, chapter: 'Thuốc kháng H1', title: 'Histamin và thuốc kháng histamin H1', pages: [[338, 349]], count: 60 },
  { n: 10, chapter: 'Thuốc hạ lipid máu', title: 'Thuốc hạ lipid máu', pages: [[89, 99]], count: 75 },
  { n: 11, chapter: 'Thuốc chống sốt rét', title: 'Thuốc điều trị sốt rét', pages: [[191, 204]], count: 85 },
  { n: 12, chapter: 'KTGHP', title: 'Bài 12 (KTGHP): Đại cương kháng sinh – nguyên tắc phối hợp kháng sinh, hiệp đồng/đối kháng, hiệu chỉnh liều & giám sát nồng độ, tương tác thuốc (theo phạm vi cheatsheet + câu hỏi hiện có)', pages: [[128, 141]], count: 60 },
  { n: 13, chapter: 'Hormon', title: 'Hormon và thuốc điều chỉnh rối loạn nội tiết (trừ thuốc hạ glucose máu)', pages: [[279, 292], [302, 317]], count: 110 },
  { n: 14, chapter: 'Thuốc hạ glucose máu', title: 'Insulin và thuốc hạ glucose máu đường uống', pages: [[293, 301]], count: 80 },
  { n: 15, chapter: 'Thuốc/QT đông cầm máu', title: 'Thuốc tác dụng trên quá trình đông máu, cầm máu và tiêu fibrin', pages: [[111, 124]], count: 85 },
  { n: 16, chapter: 'Vitamin', title: 'Vitamin', pages: [[318, 337]], count: 70 },
  { n: 17, chapter: 'Thuốc chữa thiếu máu', title: 'Thuốc điều trị thiếu máu (sắt, acid folic, vitamin B12, erythropoietin)', pages: [[124, 127], [331, 335]], count: 55 },
  { n: 18, chapter: 'Thuốc kháng virus', title: 'Thuốc kháng virus', pages: [[227, 238]], count: 80 },
  { n: 19, chapter: 'Thuốc chống ung thư', title: 'Thuốc điều trị ung thư', pages: [[239, 260]], count: 70 },
  { n: 20, chapter: 'Thuốc/trong điều trị ngộ độc', title: 'Ngộ độc cấp và thuốc dùng trong điều trị ngộ độc', pages: [[350, 362]], count: 70 },
];

function stripHtml(s) {
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(br|\/p|\/li|\/tr|\/h\d|\/div)[^>]*>/gi, '\n')
    .replace(/<td[^>]*>/gi, ' | ')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

const bodyPos = [];
for (let i = 1; i <= 20; i++) {
  bodyPos.push(cheatsheet.indexOf(`id="dl2-body-dl2_ch${i}"`));
}
const endMarker = cheatsheet.indexOf('PHẦN 2: BẢNG TRA CỨU HOẠT CHẤT');

const manifest = [];
CHAPTERS.forEach((ch, idx) => {
  const nn = String(ch.n).padStart(2, '0');

  // Textbook text
  let tb = '';
  ch.pages.forEach(([a, b]) => {
    for (let p = a; p <= b; p++) {
      const pg = pages.find(x => x.page === p);
      if (!pg) continue;
      const text = pg.text.replace(/This is trial version\s*/gi, '').replace(/www\.adultpdf\.com/gi, '');
      tb += `\n===== [PDF trang ${p} ≈ sách trang ${p + 2}] =====\n${text}\n`;
    }
  });
  if (!tb) tb = '(Giáo trình Dược lý 2 bản OCR không có chương riêng cho bài này. Dựa vào phần cheatsheet + kiến thức dược lý chuẩn giáo trình Bộ Y tế.)';
  fs.writeFileSync(path.join(SRC, `ch${nn}_textbook.txt`), tb, 'utf8');

  // Cheatsheet section
  const start = bodyPos[ch.n - 1];
  let end = ch.n < 20 ? bodyPos[ch.n] : endMarker;
  if (end === -1 && start !== -1) {
    const bottom = cheatsheet.indexOf('BOTTOM ACTIONS', start);
    end = bottom !== -1 ? bottom : start + 20000;
  }
  let cs = '';
  if (start !== -1 && end !== -1 && end > start) {
    cs = stripHtml(cheatsheet.slice(start, end));
  }
  fs.writeFileSync(path.join(SRC, `ch${nn}_cheatsheet.txt`), cs, 'utf8');

  // Existing questions in this chapter (to avoid duplicates)
  const existing = DUOCLY2_EXAM_BANK.filter(q => q.chapter === ch.chapter)
    .map(q => `- ${q.question} => ${q.options[q.correct]}`).join('\n');
  fs.writeFileSync(path.join(SRC, `ch${nn}_existing.txt`), existing, 'utf8');

  manifest.push({
    n: ch.n, nn, chapter: ch.chapter, title: ch.title, count: ch.count,
    textbookChars: tb.length, cheatsheetChars: cs.length,
    existing: DUOCLY2_EXAM_BANK.filter(q => q.chapter === ch.chapter).length,
  });
});

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.table(manifest.map(m => ({ n: m.n, chapter: m.chapter, count: m.count, tb: m.textbookChars, cs: m.cheatsheetChars, ex: m.existing })));
console.log('TOTAL target:', manifest.reduce((s, m) => s + m.count, 0));
