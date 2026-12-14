/**
 * 稅務參數。每一個數字都對得到《2027 財富傳承稅務指南》印出的頁碼。
 * 指南沒有寫的項目，value 維持 null，不另補。
 * 頁碼是 PDF 頁面上印的頁碼（與檔案頁序一致）。
 */

export const GUIDE = "《2027 財富傳承稅務指南》";

/** 民國 115 = 西元 2026，民國 116 = 西元 2027。指南正文用年度，不寫西元。 */
export const YEAR_LABEL = {
  115: "115 年度（西元 2026）",
  116: "116 年度（西元 2027）",
};

export const INCOME_BRACKETS = {
  source: "指南 p.7",
  label: "115 年度及 116 年度綜合所得稅速算公式",
  appliesTo: [115, 116],
  rows: [
    { upTo: 610_000, rateBps: 500, quick: 0, label: "0～610,000" },
    { upTo: 1_380_000, rateBps: 1200, quick: 42_700, label: "610,001～1,380,000" },
    { upTo: 2_770_000, rateBps: 2000, quick: 153_100, label: "1,380,001～2,770,000" },
    { upTo: 5_190_000, rateBps: 3000, quick: 430_100, label: "2,770,001～5,190,000" },
    { upTo: null, rateBps: 4000, quick: 949_100, label: "5,190,001 以上" },
  ],
};

/**
 * p.8 的免稅額、標準扣除額、特別扣除額，數字印在 115／116 兩欄正中間，
 * 沒有各印一組不同的數。基本生活費是例外：116 欄寫「金額待 116 年底公告」。
 */
export const LAYOUT_NOTE_P8 =
  "指南 p.8 免稅額、標準扣除額與特別扣除額的數字跨在 115／116 兩欄交界置中，並未分欄各列不同金額。本試算兩年度沿用同一組數字。基本生活費每人金額在 116 欄另註「金額待 116 年底公告」，116 年度不套用 220,000。";

export const DEDUCTIONS = {
  source: "指南 p.8",
  layoutNote: LAYOUT_NOTE_P8,
  generalExemption: { value: 101_000, label: "免稅額・一般" },
  higherExemption: { value: 151_500, label: "免稅額・70 歲以上、未成年子女" },
  standardSingle: { value: 136_000, label: "標準扣除額・單身" },
  standardMarried: { value: 272_000, label: "標準扣除額・有配偶者" },
  salaryCap: { value: 227_000, label: "薪資所得特別扣除額每人最高" },
  savingsCap: { value: 270_000, label: "儲蓄投資特別扣除額每一申報戶最高" },
  educationCap: { value: 25_000, label: "教育學費特別扣除額每人最高" },
  preschoolFirst: { value: 150_000, label: "幼兒學前・第 1 名子女" },
  preschoolNext: { value: 225_000, label: "幼兒學前・第 2 名及以上（6 歲以下）" },
  longTermCare: { value: 180_000, label: "長期照顧特別扣除額每人", note: "有排富條款；門檻金額指南未列" },
  disability: { value: 227_000, label: "身心障礙特別扣除額每人" },
  rentCap: { value: 180_000, label: "房屋租金支出每一申報戶最高", note: "有排富條款；門檻金額指南未列" },
  basicLiving115: { value: 220_000, label: "基本生活費每人（公式所列）", source: "指南 p.8", appliesTo: [115] },
  basicLiving116: {
    value: null,
    label: "基本生活費每人",
    source: "指南 p.8",
    appliesTo: [116],
    status: "missing",
    text: "金額待 116 年底公告",
  },
};

export const AMT = {
  deduction: { value: 7_500_000, label: "基本所得額扣除額", source: "指南 p.6" },
  rateBps: { value: 2000, label: "所得基本稅額稅率 20%", source: "指南 p.6" },
  overseasThreshold: {
    value: 1_000_000,
    label: "海外所得計入門檻（達此數全數計入，未達全數不計入）",
    source: "指南 p.11、p.18 註 1",
  },
  insuranceExclusion: {
    value: 37_400_000,
    label: "人壽／年金死亡給付計入基本所得額前、每戶每年扣除額",
    source: "指南 p.28、p.31",
    note: "指南寫自 113 年起為 3,740 萬，未再區分 115 與 116",
  },
};

export const DIVIDEND = {
  creditBps: { value: 850, label: "合併計稅可抵減稅額比率 8.5%", source: "指南 p.18" },
  creditCap: { value: 80_000, label: "可抵減稅額每一申報戶上限", source: "指南 p.18" },
  separateBps: { value: 2800, label: "分開計稅稅率 28%", source: "指南 p.6、p.18" },
  hint: {
    text: "股利所得未達 94 萬，且以合併計稅，才用得到可抵減稅額；級距 40% 時較適合分開計稅 28%。",
    source: "指南 p.19",
    usedInCalc: false,
  },
};

export const NHI = {
  rateBps: { value: 211, label: "二代健保補充保費費率 2.11%", source: "指南 p.18 註 2、p.25 註" },
  threshold: { value: 20_000, label: "單次給付達此金額才扣補充保費", source: "指南 p.18 註 2、p.25 註" },
  perPaymentCap: {
    value: null,
    label: "單次給付上限",
    source: "指南 p.18、p.25",
    status: "missing",
    text: "指南未提供，待確認",
  },
  overseasExemptNote: "海外及大陸地區基金配息不扣二代健保補充保費",
  overseasExemptSource: "指南 p.25 註",
};

export const GIFT_116 = {
  year: 116,
  source: "指南 p.12",
  exemption: { value: 2_730_000, label: "每年每人贈與稅免稅額", source: "指南 p.12" },
  rows: [
    { upTo: 28_110_000, rateBps: 1000, quick: 0, label: "≤ 2,811 萬" },
    { upTo: 56_210_000, rateBps: 1500, quick: 1_405_500, label: "2,811 萬～5,621 萬" },
    { upTo: null, rateBps: 2000, quick: 4_216_000, label: "> 5,621 萬" },
  ],
  adjustmentNote: "課稅級距金額及免稅額，每遇消費者物價指數較上次調整之指數上漲達 10% 以上時，按上漲程度調整。",
  adjustmentSource: "指南 p.12 註",
};

export const GIFT_115 = {
  year: 115,
  source: "指南 p.12",
  status: "missing",
  text: "指南未提供 115 年度贈與稅免稅額與級距，待確認",
  exemption: { value: null },
  rows: null,
};

export const ESTATE_116 = {
  year: 116,
  source: "指南 p.12、p.13",
  exemption: { value: 14_920_000, label: "遺產稅免稅額", source: "指南 p.12、p.13" },
  rows: [
    { upTo: 56_210_000, rateBps: 1000, quick: 0, label: "≤ 5,621 萬" },
    { upTo: 112_420_000, rateBps: 1500, quick: 2_810_500, label: "5,621 萬～1 億 1,242 萬" },
    { upTo: null, rateBps: 2000, quick: 8_431_500, label: "> 1 億 1,242 萬" },
  ],
  exclusions: {
    appliances: { value: 1_000_000, label: "日常生活必需之器具及用具（不計入遺產總額）", source: "指南 p.13" },
    tools: { value: 560_000, label: "職業上之工具（不計入遺產總額）", source: "指南 p.13" },
  },
  deductions: {
    spouse: { value: 5_530_000, label: "配偶扣除額", source: "指南 p.13" },
    lineal: { value: 560_000, label: "直系血親卑親屬扣除額（每人）", source: "指南 p.13" },
    parent: { value: 1_380_000, label: "父母扣除額（每人）", source: "指南 p.13" },
    disability: { value: 6_930_000, label: "重度以上身心障礙特別扣除額（每人）", source: "指南 p.13" },
    sibling: { value: 560_000, label: "受扶養兄弟姊妹、祖父母扣除額（每人）", source: "指南 p.13" },
    funeral: { value: 1_380_000, label: "喪葬費扣除額", source: "指南 p.13" },
    minorPerYear: {
      value: 560_000,
      label: "未成年者距屆滿成年每年加扣",
      source: "指南 p.13 註",
    },
  },
  examples: {
    source: "指南 p.13",
    single: 16_300_000,
    dink: 21_830_000,
    family4: 22_950_000,
  },
};

export const ESTATE_115 = {
  year: 115,
  source: "指南 p.12、p.13",
  status: "missing",
  text: "指南未提供 115 年度遺產稅免稅額、扣除額與級距，待確認",
  exemption: { value: null },
  rows: null,
};

export const GIFT_EXTRAS = {
  spouse: { text: "配偶互贈的財產免稅，但可能有其他稅負（如贈與房屋須繳契稅）", source: "指南 p.16" },
  marriage: { value: 1_000_000, label: "子女結婚登記前後 6 個月，父母各有額外贈與免稅額", source: "指南 p.16" },
};

export const ETF_LINES = [
  { id: "div54c", name: "股利或盈餘所得", code: "54C", tax: "dividend", nhi: "yes", queried: "yes" },
  { id: "int5a", name: "境內金融業利息所得", code: "5A", tax: "savings", nhi: "yes", queried: "yes" },
  { id: "int5b", name: "境內其他利息所得", code: "5B", tax: "unspecified", nhi: "yes", queried: "yes" },
  { id: "prop76w", name: "國內財產交易所得", code: "76W", tax: "none", nhi: "no", queried: "no" },
  { id: "stabilizer", name: "收益平準金", code: "—", tax: "none", nhi: "blank", queried: "no" },
  { id: "capital", name: "資本公積", code: "—", tax: "none", nhi: "blank", queried: "no" },
  { id: "cn71", name: "大陸地區營利所得", code: "71", tax: "regular", nhi: "no", queried: "self" },
  { id: "cn73", name: "大陸地區利息所得", code: "73", tax: "regular", nhi: "no", queried: "self" },
  { id: "cn76", name: "大陸地區財產交易所得", code: "76", tax: "regular", nhi: "no", queried: "self" },
  { id: "os71", name: "海外股利所得／營利所得", code: "71", tax: "overseas", nhi: "no", queried: "self" },
  { id: "os73", name: "海外利息所得", code: "73", tax: "overseas", nhi: "no", queried: "self" },
  { id: "os76", name: "海外財產交易所得", code: "76", tax: "overseas", nhi: "no", queried: "self" },
];

export const ETF_META = {
  source: "指南 p.25",
  savingsNote: "5A 適用儲蓄投資特別扣除額 27 萬（與 p.8 每一申報戶最高 270,000 相同）",
  groupRegular: "大陸地區三項併入一般所得稅額",
  groupOverseas: "海外三項計入所得基本稅額",
  dividendNote:
    "p.25 將 54C 標為二擇一。8.5% 抵減與 28% 分開計稅的算式，p.18 是就股利所得記載；盈餘是否完全相同，指南未另行列式，本試算比照同一組二擇一。",
};

export const GAPS = [
  {
    id: "basic-living-116",
    item: "116 年度基本生活費每人金額",
    detail: "p.8 在 116 欄寫「金額待 116 年底公告」。公式中的 220,000 只用於 115 年度輔助試算，不套用到 116。",
    source: "指南 p.8",
  },
  {
    id: "gift-115",
    item: "115 年度贈與稅免稅額與級距",
    detail: "免稅額只標「每年每人 273 萬（116 年）」。級距表沒有另一組 115 年數字。115 年試算停用，除非手動輸入。",
    source: "指南 p.12",
  },
  {
    id: "estate-115",
    item: "115 年度遺產稅免稅額、扣除額與級距",
    detail: "免稅額只標「1,492 萬（116 年）」。p.13 扣除額與 p.13 的單身／頂客／一家四口設例都用這組 1,492 萬，沒有 115 年另一組。",
    source: "指南 p.12、p.13",
  },
  {
    id: "nhi-cap",
    item: "二代健保補充保費單次或全年上限",
    detail: "指南只寫費率 2.11%，以及單次給付達 2 萬以上要扣。沒有上限金額。程式不自訂上限；若要設上限，須自行填入。",
    source: "指南 p.18 註 2、p.25 註",
  },
  {
    id: "etf-5b",
    item: "ETF 境內其他利息所得（5B）的課稅方式",
    detail: "p.25 該列「申報繳稅」只有勾選，沒有寫合併、分離或扣除額。5A 才寫儲蓄投資特別扣除額。5B 不自動算入所得稅，只依勾選計算補充保費。",
    source: "指南 p.25",
  },
  {
    id: "etf-nhi-blank",
    item: "收益平準金、資本公積的補充保費",
    detail: "這兩列的二代健保欄是空白，沒有勾，也沒有叉。不自動計入補充保費。",
    source: "指南 p.25",
  },
  {
    id: "itemized-caps",
    item: "列舉扣除額各項上限",
    detail: "p.8 只寫「上限依規定辦理」，並註明社會保險費及健保費無上限。沒有捐贈、保險費、醫藥、利息等金額上限。列舉金額改由手動輸入。",
    source: "指南 p.8",
  },
  {
    id: "exclusion-thresholds",
    item: "長期照顧、房屋租金的排富門檻",
    detail: "p.8 只註「有排富條款」，沒有所得額或稅額標準。程式不代為判斷是否排富。",
    source: "指南 p.8",
  },
  {
    id: "foreign-credit-limit",
    item: "海外已繳所得稅扣抵基本稅額的限額公式",
    detail: "p.9 只寫可以扣抵，沒有限額算式。扣抵額由使用者自行填入，並以基本稅額為上限、餘額歸零，不另推限額。",
    source: "指南 p.9",
  },
  {
    id: "gift-per-donee",
    item: "贈與稅免稅額是否按受贈人人數倍增",
    detail: "指南寫「每年每人 273 萬」。p.50 算例是單一贈與人。沒有寫每位受贈人各有一個免稅額。本試算把「每人」當成每位贈與人每年一個免稅額，受贈人數不乘上去。",
    source: "指南 p.12、p.50",
  },
];

export const DISCREPANCIES = [
  {
    topic: "基本所得額扣除額 750 萬、稅率 20%",
    requester: "需求描述：扣除額 750 萬、稅率 20%",
    guide: "與指南 p.6 相同。",
    match: true,
  },
  {
    topic: "股利合併抵減與分開計稅",
    requester: "需求描述：8.5% 可抵減、每戶上限 8 萬、分開計稅 28%",
    guide: "與指南 p.18 相同。p.6 註明分開計稅是股利選擇 28% 者。",
    match: true,
  },
  {
    topic: "二代健保費率與門檻",
    requester: "需求描述：費率 2.11%、單次給付門檻 2 萬",
    guide: "與指南 p.18 註 2、p.25 註相同。",
    match: true,
  },
  {
    topic: "二代健保單次上限",
    requester: "需求描述提到單次上限，並說依指南",
    guide: "指南沒有單次上限或全年上限。試算不套用任何記憶中的上限。",
    match: false,
  },
  {
    topic: "2026 與 2027 兩組遺贈稅參數",
    requester: "需求描述要求 2026 年與 2027 年兩組免稅額、扣除額、級距",
    guide: "指南的贈與免稅額、遺產免稅額都只標 116 年。級距與 p.13 扣除額沒有 115 年另一組。115 年（西元 2026）試算停用，除非手動輸入。",
    match: false,
  },
];

export const READING_NOTES = [
  LAYOUT_NOTE_P8,
  "海外所得要達 100 萬才全數計入基本所得額；未達則全數不計入。這條在 p.11、p.18，需求描述沒有寫，但基本稅額不能不算它。",
  "p.7：同一申報戶海外所得及損失限當年度互抵，且只能同類別互抵。請先自行互抵，再把淨額填進來。",
  "p.19 的「未達 94 萬／40% 級距」是提醒，不是試算公式。建議方案以算出的應納稅額比較為準。",
  "結婚額外免稅額 100 萬（p.16）只加在第 1 年或一次贈與，不加到往後每一年。指南寫的是登記前後 6 個月，沒有寫每年都可以再扣。",
  ETF_META.dividendNote,
];

export function rateText(bps) {
  const n = bps / 100;
  return Number.isInteger(n) ? `${n}%` : `${n.toFixed(2)}%`;
}

export function moneyText(value) {
  if (value == null) return "指南未提供，待確認";
  return `${value.toLocaleString("en-US")} 元`;
}

/** 介面參數表。由上面的常數組出來，避免另一份手抄數字。 */
export function buildParameterTable() {
  const rows = [];
  const push = (item, value, source, note = "") => {
    rows.push({ item, value, source, note });
  };

  for (const row of INCOME_BRACKETS.rows) {
    push(
      `綜所稅 ${row.label}`,
      `稅率 ${rateText(row.rateBps)}，累進差額 ${row.quick.toLocaleString("en-US")}`,
      INCOME_BRACKETS.source,
      "115 與 116 年度同一公式",
    );
  }

  for (const key of [
    "generalExemption",
    "higherExemption",
    "standardSingle",
    "standardMarried",
    "salaryCap",
    "savingsCap",
    "educationCap",
    "preschoolFirst",
    "preschoolNext",
    "longTermCare",
    "disability",
    "rentCap",
  ]) {
    const item = DEDUCTIONS[key];
    push(item.label, moneyText(item.value), DEDUCTIONS.source, item.note || "數字跨 115／116 欄置中");
  }
  push(DEDUCTIONS.basicLiving115.label, moneyText(DEDUCTIONS.basicLiving115.value), "指南 p.8", "用於 115 年度輔助試算");
  push(
    `${DEDUCTIONS.basicLiving116.label}（116 年度）`,
    DEDUCTIONS.basicLiving116.text,
    "指南 p.8",
    "不自動帶入",
  );

  push(AMT.deduction.label, moneyText(AMT.deduction.value), AMT.deduction.source, "");
  push(AMT.rateBps.label, rateText(AMT.rateBps.value), AMT.rateBps.source, "");
  push(AMT.overseasThreshold.label, moneyText(AMT.overseasThreshold.value), AMT.overseasThreshold.source, "未達不計入；達到則全數計入");
  push(AMT.insuranceExclusion.label, moneyText(AMT.insuranceExclusion.value), AMT.insuranceExclusion.source, AMT.insuranceExclusion.note);

  push(DIVIDEND.creditBps.label, rateText(DIVIDEND.creditBps.value), DIVIDEND.creditBps.source, "");
  push(DIVIDEND.creditCap.label, moneyText(DIVIDEND.creditCap.value), DIVIDEND.creditCap.source, "");
  push(DIVIDEND.separateBps.label, rateText(DIVIDEND.separateBps.value), DIVIDEND.separateBps.source, "");
  push("股利課稅提醒（不代入公式）", DIVIDEND.hint.text, DIVIDEND.hint.source, "只顯示，不參與計算");

  push(NHI.rateBps.label, rateText(NHI.rateBps.value), NHI.rateBps.source, "");
  push(NHI.threshold.label, moneyText(NHI.threshold.value), NHI.threshold.source, "未達則這筆不扣");
  push(NHI.perPaymentCap.label, NHI.perPaymentCap.text, NHI.perPaymentCap.source, "可手動填上限；空白表示不設上限");

  for (const row of GIFT_116.rows) {
    push(
      `贈與稅級距 ${row.label}（116 年）`,
      `稅率 ${rateText(row.rateBps)}，累進差額 ${row.quick.toLocaleString("en-US")}`,
      GIFT_116.source,
      "",
    );
  }
  push(GIFT_116.exemption.label, moneyText(GIFT_116.exemption.value), GIFT_116.exemption.source, "只標 116 年");
  push("115 年度贈與稅參數", GIFT_115.text, GIFT_115.source, "試算停用，除非手動輸入");
  push(GIFT_EXTRAS.marriage.label, moneyText(GIFT_EXTRAS.marriage.value), GIFT_EXTRAS.marriage.source, "只加在第 1 年或一次贈與");

  for (const row of ESTATE_116.rows) {
    push(
      `遺產稅級距 ${row.label}（116 年）`,
      `稅率 ${rateText(row.rateBps)}，累進差額 ${row.quick.toLocaleString("en-US")}`,
      "指南 p.12",
      "",
    );
  }
  push(ESTATE_116.exemption.label, moneyText(ESTATE_116.exemption.value), ESTATE_116.exemption.source, "只標 116 年");
  for (const item of [...Object.values(ESTATE_116.exclusions), ...Object.values(ESTATE_116.deductions)]) {
    push(item.label, moneyText(item.value), item.source, "與 116 年免稅額同一節，未另列 115 年");
  }
  push("115 年度遺產稅參數", ESTATE_115.text, ESTATE_115.source, "試算停用，除非手動輸入");

  push("ETF 各類所得如何申報", "見試算頁對照，不另造稅率", ETF_META.source, ETF_META.savingsNote);

  return rows;
}
