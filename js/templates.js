/**
 * Question template definitions and 45-question Milliy Sertifikat Mock blueprint.
 */
const QUESTION_TYPES = [
  { key: "single", label: "Oddiy test (A/B/C/D)", defaultPoints: 1.3 },
  { key: "chronology", label: "Xronologik ketma-ketlik", defaultPoints: 3.2 },
  { key: "multi_select", label: "Ko'p tanlovli (bandlar)", defaultPoints: 2.2 },
  { key: "matching", label: "Moslashtirish (I–IV ↔ a–f)", defaultPoints: 3.2 },
  { key: "map_image", label: "Xarita / Rasm asosidagi test", defaultPoints: 2.2 },
  { key: "table_match", label: "Jadval (Voqea — Natija)", defaultPoints: 2.2 },
  { key: "matrix_fill", label: "Katakli jadval to'ldirish", defaultPoints: 3.2 },
  { key: "venn", label: "Eyler-Venn diagrammasi", defaultPoints: 3.2 },
  { key: "triple_match", label: "Uch tomonlama muvofiqlik", defaultPoints: 2.2 },
  { key: "bank_group", label: "Umumiy variantlar banki (A–F)", defaultPoints: 2.2 },
  { key: "open_ab", label: "Yozma ochiq savol (a va b)", defaultPoints: 2.2 }
];

const QUESTION_TYPE_MAP = Object.fromEntries(QUESTION_TYPES.map(t => [t.key, t]));

const MOCK_BLUEPRINT = [
  { order_num: 1, q_type: "single", points: 1.3, hint: "Oddiy nazariy savol" },
  { order_num: 2, q_type: "single", points: 2.2, hint: "Tahliliy oddiy savol" },
  { order_num: 3, q_type: "single", points: 1.3, hint: "Oddiy faktologik savol" },
  { order_num: 4, q_type: "chronology", points: 3.2, hint: "6 ta voqea xronologiyasi" },
  { order_num: 5, q_type: "matching", points: 3.2, hint: "Atama va izohlar (I–IV ↔ a–f)" },
  { order_num: 6, q_type: "matching", points: 3.2, hint: "Atama va izohlar (I–IV ↔ a–f)" },
  { order_num: 7, q_type: "single", points: 2.2, hint: "Matn asosida shaxsni aniqlash" },
  { order_num: 8, q_type: "single", points: 2.2, hint: "Matn asosida shaxsni aniqlash" },
  { order_num: 9, q_type: "single", points: 2.2, hint: "Matn asosida davlatni aniqlash" },
  { order_num: 10, q_type: "single", points: 2.2, hint: "Matn asosida davlatni aniqlash" },
  { order_num: 11, q_type: "multi_select", points: 3.2, hint: "Ko'p bandli tanlov (1–10)" },
  { order_num: 12, q_type: "single", points: 1.3, hint: "Davr xususiyati" },
  { order_num: 13, q_type: "multi_select", points: 3.2, hint: "Ko'p bandli tanlov (1–8)" },
  { order_num: 14, q_type: "single", points: 1.3, hint: "Hujjat/voqea" },
  { order_num: 15, q_type: "multi_select", points: 2.2, hint: "To'g'ri ma'lumotlarni tanlash" },
  { order_num: 16, q_type: "chronology", points: 2.2, hint: "6 ta voqea xronologiyasi" },
  { order_num: 17, q_type: "map_image", points: 2.2, hint: "Xarita/rasm + 1–6 ma'lumotlar" },
  { order_num: 18, q_type: "table_match", points: 2.2, hint: "Jadval: Voqea — Natija" },
  { order_num: 19, q_type: "matrix_fill", points: 3.2, hint: "Katakli jadval to'ldirish (a–l)" },
  { order_num: 20, q_type: "venn", points: 3.2, hint: "Eyler-Venn diagrammasi" },
  { order_num: 21, q_type: "single", points: 1.3, hint: "Hujjat/hukmdor davri" },
  { order_num: 22, q_type: "multi_select", points: 2.2, hint: "Inkor bandlar tanlovi" },
  { order_num: 23, q_type: "multi_select", points: 2.2, hint: "Davlatlar/tushunchalar" },
  { order_num: 24, q_type: "single", points: 1.3, hint: "Atama/soliq" },
  { order_num: 25, q_type: "single", points: 1.3, hint: "Atama izohi" },
  { order_num: 26, q_type: "multi_select", points: 2.2, hint: "Shaharlar/bandlar tanlovi" },
  { order_num: 27, q_type: "triple_match", points: 2.2, hint: "Uch tomonlama muvofiqlik" },
  { order_num: 28, q_type: "single", points: 1.3, hint: "Shaxsni aniqlash" },
  { order_num: 29, q_type: "single", points: 1.3, hint: "Asar va muallif" },
  { order_num: 30, q_type: "matching", points: 2.2, hint: "Muallif va asarlar (1–3 ↔ a–f)" },
  { order_num: 31, q_type: "matching", points: 2.2, hint: "Shaxs va kashfiyot (1–3 ↔ a–f)" },
  { order_num: 32, q_type: "single", points: 1.3, hint: "Faktologik savol" },
  { order_num: 33, q_type: "bank_group", points: 2.2, hint: "Umumiy A–F bank (33-savol)" },
  { order_num: 34, q_type: "bank_group", points: 2.2, hint: "Umumiy A–F bank (34-savol)" },
  { order_num: 35, q_type: "bank_group", points: 2.2, hint: "Umumiy A–F bank (35-savol)" },
  { order_num: 36, q_type: "open_ab", points: 2.2, points_a: 1.1, points_b: 1.1, hint: "Yozma savol a) va b)" },
  { order_num: 37, q_type: "open_ab", points: 3.2, points_a: 1.5, points_b: 1.7, hint: "Yozma savol a) va b)" },
  { order_num: 38, q_type: "open_ab", points: 3.2, points_a: 1.5, points_b: 1.7, hint: "Yozma savol a) va b)" },
  { order_num: 39, q_type: "open_ab", points: 3.2, points_a: 1.5, points_b: 1.7, hint: "Yozma savol a) va b)" },
  { order_num: 40, q_type: "open_ab", points: 2.2, points_a: 1.1, points_b: 1.1, hint: "Yozma savol a) va b)" },
  { order_num: 41, q_type: "open_ab", points: 2.2, points_a: 1.1, points_b: 1.1, hint: "Matn bo'shliqlari ...(a) va ...(b)" },
  { order_num: 42, q_type: "open_ab", points: 2.2, points_a: 1.1, points_b: 1.1, hint: "Yozma savol a) va b)" },
  { order_num: 43, q_type: "open_ab", points: 2.2, points_a: 1.1, points_b: 1.1, hint: "Yozma savol a) va b)" },
  { order_num: 44, q_type: "open_ab", points: 2.2, points_a: 1.1, points_b: 1.1, hint: "Yozma savol a) va b)" },
  { order_num: 45, q_type: "open_ab", points: 2.2, points_a: 1.1, points_b: 1.1, hint: "Yozma savol a) va b)" }
];

function createEmptyQuestion(orderNum, qType = "single", points = null, extra = {}) {
  const typeMeta = QUESTION_TYPE_MAP[qType] || QUESTION_TYPES[0];
  const pts = points !== null ? points : typeMeta.defaultPoints;

  if (qType === "open_ab") {
    const ptsA = extra.points_a || 1.1;
    const ptsB = extra.points_b || 1.1;
    return {
      order_num: orderNum,
      q_type: "open_ab",
      points: Number((ptsA + ptsB).toFixed(2)),
      payload: {
        prompt: "",
        sub_a: { prompt: "a) ", points: ptsA },
        sub_b: { prompt: "b) ", points: ptsB }
      },
      answer: { accepted_a: [], accepted_b: [], explanation: "" }
    };
  }

  const basePayload = {
    prompt: "",
    options: qType === "bank_group"
      ? { A: "", B: "", C: "", D: "", E: "", F: "" }
      : { A: "", B: "", C: "", D: "" }
  };

  if (qType === "chronology" || qType === "multi_select" || qType === "map_image") {
    basePayload.items = ["1) ", "2) ", "3) ", "4) "];
  }
  if (qType === "map_image") {
    basePayload.image_url = "";
  }
  if (qType === "matching") {
    basePayload.left_items = [
      { key: "I", text: "" },
      { key: "II", text: "" },
      { key: "III", text: "" },
      { key: "IV", text: "" }
    ];
    basePayload.right_items = [
      { key: "a", text: "" },
      { key: "b", text: "" },
      { key: "c", text: "" },
      { key: "d", text: "" },
      { key: "e", text: "" },
      { key: "f", text: "" }
    ];
  }
  if (qType === "table_match") {
    basePayload.headers = ["№", "Voqea", "Natija"];
    basePayload.rows = [
      ["1", "", ""],
      ["2", "", ""],
      ["3", "", ""],
      ["4", "", ""]
    ];
  }
  if (qType === "matrix_fill") {
    basePayload.headers = ["Asr", "O'zbekiston tarixi", "Jahon tarixi"];
    basePayload.rows = [
      ["a", "", "b"],
      ["c", "d", ""],
      ["XV asr", "e", "f"]
    ];
    basePayload.clues = ["1) ", "2) ", "3) ", "4) ", "5) ", "6) "];
  }
  if (qType === "venn") {
    basePayload.left_label = "I guruh";
    basePayload.right_label = "II guruh";
    basePayload.items = [
      { key: "a", text: "" },
      { key: "b", text: "" },
      { key: "c", text: "" },
      { key: "d", text: "" }
    ];
  }
  if (qType === "triple_match") {
    basePayload.group1 = ["I. ", "II. ", "III. ", "IV. "];
    basePayload.group2 = ["a) ", "b) ", "c) ", "d) "];
    basePayload.group3 = ["1) ", "2) ", "3) ", "4) "];
  }

  return {
    order_num: orderNum,
    q_type: qType,
    points: pts,
    payload: basePayload,
    answer: { correct: "A", explanation: "" }
  };
}
