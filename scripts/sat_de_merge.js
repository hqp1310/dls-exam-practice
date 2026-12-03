// Gộp ngân hàng gốc 507 câu + toàn bộ các lô câu hỏi mới trong scripts/duocly2_data/sat_de/out/*.json
// An toàn & idempotent: luôn giữ nguyên ID 1..507 của bộ gốc, câu mới đánh ID từ 508 trở đi.
// Cân bằng vị trí đáp án đúng A/B/C/D (~25% mỗi vị trí) và giữ nguyên đồng bộ distractorExplanations.
const fs = require('fs');
const path = require('path');
const { loadJson, norm, tokens, jaccard, sig } = require('./sat_de_validate.js');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'duocly2_data', 'sat_de');
const OUT_DIR = path.join(DATA_DIR, 'out');
const BASE_SNAPSHOT = path.join(DATA_DIR, 'base_507.json');
const BANK_FILE = path.join(ROOT, 'questions_duocly2.js');

const { DUOCLY2_EXAM_BANK, DUOCLY2_MATRIX_32H } = require(BANK_FILE);

// 1. Lấy chính xác 507 câu gốc
let baseQuestions;
if (fs.existsSync(BASE_SNAPSHOT)) {
  baseQuestions = loadJson(BASE_SNAPSHOT);
} else {
  baseQuestions = DUOCLY2_EXAM_BANK.filter(q => q.id <= 507);
  fs.writeFileSync(BASE_SNAPSHOT, JSON.stringify(baseQuestions, null, 2), 'utf8');
}

// 2. Đọc tất cả file lô hợp lệ trong out/
const files = fs.readdirSync(OUT_DIR)
  .filter(f => /^ch\d+_b\d+\.json$/i.test(f))
  .sort();

const seenSigs = baseQuestions.map(q => sig(q));
const rawNew = [];
let skippedDup = 0;
let skippedInvalid = 0;

for (const file of files) {
  const full = path.join(OUT_DIR, file);
  let arr;
  try {
    arr = loadJson(full);
  } catch (e) {
    console.warn(`Bỏ qua file lỗi JSON: ${file}`);
    continue;
  }
  if (!Array.isArray(arr)) continue;

  for (const q of arr) {
    if (!q || !q.question || !Array.isArray(q.options) || q.options.length !== 4 ||
        !Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3 ||
        !q.explanation || !Array.isArray(q.distractorExplanations) || q.distractorExplanations.length !== 4) {
      skippedInvalid++;
      continue;
    }
    const s = sig(q);
    if (seenSigs.some(prev => jaccard(s, prev) > 0.78)) {
      skippedDup++;
      continue;
    }
    seenSigs.push(s);
    rawNew.push(q);
  }
}

// 3. Cân bằng vị trí đáp án đúng A/B/C/D cho câu mới (hoán vị cùng distractorExplanations)
const posCount = [0, 0, 0, 0];
let nextId = Math.max(...baseQuestions.map(q => q.id)) + 1;

const formattedNew = rawNew.map((q, idx) => {
  const targetPos = idx % 4;
  const opts = q.options.map(o => o.trim());
  const dists = q.distractorExplanations.map((d, k) => (k === q.correct ? q.explanation.trim() : d.trim()));

  if (q.correct !== targetPos) {
    [opts[q.correct], opts[targetPos]] = [opts[targetPos], opts[q.correct]];
    [dists[q.correct], dists[targetPos]] = [dists[targetPos], dists[q.correct]];
  }
  posCount[targetPos]++;

  return {
    id: nextId++,
    subject: 'duocly2',
    chapter: q.chapter,
    level: q.level || 'Vận dụng',
    source: 'BYT',
    sourceName: 'Giáo trình Dược lý 2 Bộ Y tế – Sát đề',
    question: q.question.trim(),
    options: opts,
    correct: targetPos,
    explanation: q.explanation.trim(),
    reference: (q.reference && q.reference.trim()) || 'Giáo trình Dược lý 2 Bộ Y tế (PGS.TS. Mai Tất Tố)',
    distractorExplanations: dists,
  };
});

const finalBank = [...baseQuestions, ...formattedNew];

const header = `// NGÂN HÀNG CÂU HỎI TRẮC NGHIỆM DƯỢC LÝ 2 CHUẨN BỘ Y TẾ (${finalBank.length} CÂU: 507 CÂU GỐC + ${formattedNew.length} CÂU SÁT ĐỀ)
// Đào tạo Dược sĩ Đại học - Bác sĩ Đa khoa (Bộ Y tế - PGS.TS. Mai Tất Tố, TS. Vũ Thị Trâm)
// Chuẩn khung 20 bài (32 tiết) - 100% không mở ngoặc đơn lộ đáp án - Đáp án xáo trộn đều A/B/C/D
// Tích hợp giải thích chi tiết toàn bộ các phương án Đúng & Sai (Distractor Explanations)
const DUOCLY2_EXAM_BANK = ${JSON.stringify(finalBank, null, 2)};

const DUOCLY2_MATRIX_32H = ${JSON.stringify(DUOCLY2_MATRIX_32H, null, 2)};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DUOCLY2_EXAM_BANK, DUOCLY2_MATRIX_32H };
}
`;

fs.writeFileSync(BANK_FILE, header, 'utf8');

const byChap = {};
finalBank.forEach(q => { byChap[q.chapter] = (byChap[q.chapter] || 0) + 1; });
console.log(`Merged: ${baseQuestions.length} gốc + ${formattedNew.length} câu sát đề mới = ${finalBank.length} câu.`);
console.log(`Skipped invalid: ${skippedInvalid}, skipped duplicate: ${skippedDup}`);
console.log(`Vị trí đáp án đúng câu mới A/B/C/D: ${posCount.join('/')}`);
console.table(byChap);
