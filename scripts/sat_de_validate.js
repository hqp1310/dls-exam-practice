// Kiểm tra file câu hỏi "sát đề" Dược lý 2.
// Dùng: node scripts/sat_de_validate.js <file.json> [file2.json ...]
//       node scripts/sat_de_validate.js --all        (kiểm tra toàn bộ out/*.json)
// Thoát mã 1 nếu có LỖI (ERROR). CẢNH BÁO (WARN) nên sửa nhưng không chặn.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(__dirname, 'duocly2_data', 'sat_de', 'out');
const { DUOCLY2_EXAM_BANK } = require(path.join(ROOT, 'questions_duocly2.js'));

const VALID_CHAPTERS = new Set(DUOCLY2_EXAM_BANK.map(q => q.chapter));
const LEVELS = ['Nhận biết', 'Thông hiểu', 'Vận dụng', 'Vận dụng cao'];

const FORBIDDEN_OPTION = [
  /^\s*(cả\s+)?[ABCD]\s*(,|và|\+|&)\s*[ABCD]\b/i,
  /\bcả\s+(a|b|c|d|2|3|4|hai|ba|bốn)\b/i,
  /tất cả (đều|các (ý|đáp án|câu|phương án)|đúng|sai)/i,
  /(không có|không) (đáp án|phương án|câu) nào/i,
  /^\s*(các|những) (ý|câu|phương án) trên/i,
  /\bđáp án\s+[ABCD]\b/i,
];

function norm(s) {
  return (s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function tokens(s) { return new Set(norm(s).split(' ').filter(w => w.length > 1)); }
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  a.forEach(x => { if (b.has(x)) inter++; });
  return inter / (a.size + b.size - inter);
}
function sig(q) { return tokens(q.question + ' ' + (q.options && q.options[q.correct] || '')); }

function loadJson(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

function validateFile(file, globalPool) {
  const errors = [];
  const warns = [];
  let arr;
  try {
    arr = loadJson(file);
  } catch (e) {
    return { file, errors: [`JSON không hợp lệ: ${e.message}`], warns, count: 0 };
  }
  if (!Array.isArray(arr)) return { file, errors: ['File phải là một mảng JSON các câu hỏi'], warns, count: 0 };

  const levelCount = {};
  const posCount = [0, 0, 0, 0];
  const localSigs = [];

  arr.forEach((q, i) => {
    const tag = `#${i + 1}`;
    const E = m => errors.push(`${tag}: ${m}`);
    const W = m => warns.push(`${tag}: ${m}`);

    if (!q || typeof q !== 'object') return E('không phải object');
    if (!VALID_CHAPTERS.has(q.chapter)) E(`chapter "${q.chapter}" không khớp tên chương hợp lệ`);
    if (!LEVELS.includes(q.level)) E(`level "${q.level}" không hợp lệ (${LEVELS.join(' | ')})`);
    else levelCount[q.level] = (levelCount[q.level] || 0) + 1;

    if (typeof q.question !== 'string' || q.question.trim().length < 12) E('question quá ngắn/thiếu');
    else {
      const len = q.question.trim().length;
      if (len > 320) E(`question quá dài (${len} ký tự > 320)`);
      else if (len > 220) W(`question dài (${len} ký tự) – đề trường thường ngắn gọn`);
      if (/\(\s*(đúng|sai|đáp án)/i.test(q.question)) E('question chứa gợi ý đáp án trong ngoặc');
    }

    if (!Array.isArray(q.options) || q.options.length !== 4) {
      E('options phải có đúng 4 phương án');
    } else {
      const opts = q.options.map(o => (typeof o === 'string' ? o.trim() : ''));
      if (opts.some(o => !o)) E('có phương án rỗng');
      const uniq = new Set(opts.map(norm));
      if (uniq.size !== 4) E('có phương án trùng nhau');
      opts.forEach((o, k) => {
        if (o.length > 110) E(`phương án ${'ABCD'[k]} quá dài (${o.length} > 110 ký tự)`);
        FORBIDDEN_OPTION.forEach(re => { if (re.test(o)) E(`phương án ${'ABCD'[k]} dùng mẫu cấm ("${o}") – vị trí đáp án bị xáo trộn nên không được tham chiếu A/B/C/D hay "tất cả"`); });
        if (/^[ABCD][\.\)]\s/.test(o)) E(`phương án ${'ABCD'[k]} không được bắt đầu bằng nhãn "A." / "B)"`);
      });
      if (Number.isInteger(q.correct) && q.correct >= 0 && q.correct <= 3) {
        posCount[q.correct]++;
        const lens = opts.map(o => o.length);
        const c = lens[q.correct];
        const others = lens.filter((_, k) => k !== q.correct);
        const maxOther = Math.max(...others);
        const minAll = Math.min(...lens);
        const maxAll = Math.max(...lens);
        if (c > maxOther * 1.35 && c - maxOther > 8) E(`đáp án đúng dài nổi bật (${c} vs ${maxOther} ký tự) – cân bằng độ dài`);
        else if (c > maxOther * 1.15 && c - maxOther > 6) W(`đáp án đúng là phương án dài nhất (${c} vs ${maxOther})`);
        if (minAll >= 10 && maxAll / minAll > 2.4) W(`độ dài phương án chênh lệch lớn (${minAll}–${maxAll})`);
        // word echo: correct option shares a distinctive token (>= 5 chars) with the stem that no distractor shares
        const ECHO_IGNORE = new Set(['thuoc', 'duong', 'chung', 'nhieu', 'nhanh', 'chinh', 'trong', 'ngoai', 'khong', 'khuan', 'trung', 'huyet', 'trieu', 'luong', 'tranh', 'nguoi', 'trang', 'giong', 'nhung']);
        const stemT = tokens(q.question);
        const corrT = [...tokens(opts[q.correct])].filter(t => t.length >= 5 && !ECHO_IGNORE.has(t) && stemT.has(t));
        const echo = corrT.filter(t => !opts.some((o, k) => k !== q.correct && tokens(o).has(t)));
        if (echo.length >= 1) W(`đáp án đúng lặp từ khóa của câu hỏi (${echo.join(', ')}) – dễ đoán (cân nhắc bỏ khỏi đáp án đúng hoặc gài vào nhiễu)`);
      }
    }

    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) E('correct phải là số nguyên 0..3');

    if (typeof q.explanation !== 'string' || q.explanation.trim().length < 80) E('explanation thiếu hoặc quá ngắn (< 80 ký tự) – cần giải thích bản chất');

    if (!Array.isArray(q.distractorExplanations) || q.distractorExplanations.length !== 4) {
      E('distractorExplanations phải là mảng 4 phần tử, cùng thứ tự với options');
    } else {
      q.distractorExplanations.forEach((d, k) => {
        if (typeof d !== 'string' || d.trim().length < 30) E(`distractorExplanations[${k}] thiếu/quá ngắn (< 30 ký tự)`);
        else if (/không phù hợp với cơ chế tác dụng, chỉ định hoặc tiêu chuẩn lâm sàng/i.test(d)) E(`distractorExplanations[${k}] là câu giải thích chung chung – phải nêu lý do cụ thể`);
      });
    }

    if (typeof q.reference !== 'string' || !q.reference.trim()) W('thiếu reference');

    // duplicates
    const s = sig(q);
    localSigs.forEach((o, j) => {
      if (jaccard(s, o) > 0.75) E(`trùng/gần trùng với câu #${j + 1} trong cùng file`);
    });
    localSigs.push(s);
    for (const g of globalPool) {
      if (g.file === file) continue;
      if (jaccard(s, g.sig) > 0.75) { E(`trùng/gần trùng với ${g.label}: "${g.text.slice(0, 90)}"`); break; }
    }
  });

  return { file, errors, warns, count: arr.length, levelCount, posCount };
}

function buildGlobalPool() {
  const pool = DUOCLY2_EXAM_BANK.filter(q => q.id <= 507).map(q => ({ file: null, label: `câu gốc #${q.id}`, text: q.question, sig: sig(q) }));
  if (fs.existsSync(OUT_DIR)) {
    fs.readdirSync(OUT_DIR).filter(f => f.endsWith('.json')).forEach(f => {
      const full = path.join(OUT_DIR, f);
      try {
        loadJson(full).forEach((q, i) => {
          if (q && q.question) pool.push({ file: full, label: `${f} #${i + 1}`, text: q.question, sig: sig(q) });
        });
      } catch (e) { /* ignore broken */ }
    });
  }
  return pool;
}

if (require.main === module) {
  let files = process.argv.slice(2);
  if (files.includes('--all')) {
    files = fs.readdirSync(OUT_DIR).filter(f => f.endsWith('.json')).map(f => path.join(OUT_DIR, f));
  }
  files = files.map(f => path.resolve(f));
  if (!files.length) { console.log('Dùng: node scripts/sat_de_validate.js <file.json> | --all'); process.exit(2); }
  const pool = buildGlobalPool();
  let totalErr = 0, totalQ = 0;
  files.forEach(f => {
    const r = validateFile(f, pool);
    totalErr += r.errors.length; totalQ += r.count;
    console.log(`\n=== ${path.basename(f)}: ${r.count} câu | ${r.errors.length} lỗi | ${r.warns.length} cảnh báo`);
    if (r.levelCount) console.log('  Cấp độ:', JSON.stringify(r.levelCount), '| Vị trí đáp án đúng A/B/C/D:', r.posCount.join('/'));
    r.errors.forEach(e => console.log('  ERROR', e));
    r.warns.forEach(w => console.log('  WARN ', w));
  });
  console.log(`\nTỔNG: ${totalQ} câu, ${totalErr} lỗi.`);
  process.exit(totalErr ? 1 : 0);
}

module.exports = { validateFile, buildGlobalPool, loadJson, norm, tokens, jaccard, sig };
