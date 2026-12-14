import {
  AMT,
  DEDUCTIONS,
  DISCREPANCIES,
  DIVIDEND,
  ESTATE_115,
  ESTATE_116,
  ETF_LINES,
  ETF_META,
  GAPS,
  GIFT_115,
  GIFT_116,
  GIFT_EXTRAS,
  INCOME_BRACKETS,
  LAYOUT_NOTE_P8,
  NHI,
  READING_NOTES,
  buildParameterTable,
} from "./params.js";
import {
  calcEstate,
  calcEtf,
  calcHousehold,
  calcNhi,
  compareGiftPlans,
  estimateNetIncome,
  formatTwd,
  includableInsurance,
  rulesFromAmounts,
} from "./calc.js";

const rules = rulesFromAmounts({
  brackets: INCOME_BRACKETS,
  bracketSource: INCOME_BRACKETS.source,
  amtDeduction: AMT.deduction.value,
  amtRateBps: AMT.rateBps.value,
  overseasThreshold: AMT.overseasThreshold.value,
  dividendCreditBps: DIVIDEND.creditBps.value,
  dividendCreditCap: DIVIDEND.creditCap.value,
  dividendSeparateBps: DIVIDEND.separateBps.value,
});

const $ = (id) => document.getElementById(id);

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function readRaw(id) {
  return $(id).value.trim().replace(/[,，\s]/g, "");
}

function readMoney(id) {
  const raw = readRaw(id);
  if (raw === "") return { empty: true, value: 0 };
  if (!/^\d+(\.\d+)?$/.test(raw)) return { invalid: true, value: NaN };
  return { value: Math.round(Number(raw)) };
}

function readInt(id, fallback = 0) {
  const raw = readRaw(id);
  if (raw === "") return { empty: true, value: fallback };
  if (!/^\d+$/.test(raw)) return { invalid: true, value: NaN };
  return { value: Number(raw) };
}

function moneyOrNull(id) {
  const got = readMoney(id);
  if (got.invalid) return NaN;
  if (got.empty) return null;
  return got.value;
}

function anyFilled(ids) {
  return ids.some((id) => readRaw(id) !== "");
}

function rateRows(prefix) {
  const rows = [];
  for (let i = 1; i <= 3; i += 1) {
    const upRaw = readRaw(`${prefix}-up-${i}`);
    const rateRaw = readRaw(`${prefix}-rate-${i}`);
    const quick = moneyOrNull(`${prefix}-quick-${i}`);
    if (rateRaw === "" || quick == null) return null;
    const rate = Number(rateRaw);
    if (!Number.isFinite(rate) || Number.isNaN(quick)) return null;
    let upTo = null;
    if (!(i === 3 && upRaw === "")) {
      if (!/^\d+$/.test(upRaw)) return null;
      upTo = Number(upRaw);
    }
    rows.push({
      upTo,
      rateBps: Math.round(rate * 100),
      quick,
      label: `手動第 ${i} 級`,
    });
  }
  return { rows, source: "使用者手動輸入（指南未提供此年度）" };
}

function bracketFields(targetId, prefix) {
  const host = $(targetId);
  host.innerHTML = [1, 2, 3]
    .map(
      (i) => `<div class="grid two">
        <label class="field">第 ${i} 級上限（元）${i === 3 ? "，留白表示以上" : ""}
          <input id="${prefix}-up-${i}" inputmode="numeric" autocomplete="off" placeholder="指南未提供，請手動輸入">
        </label>
        <label class="field">第 ${i} 級稅率（%）
          <input id="${prefix}-rate-${i}" inputmode="decimal" autocomplete="off" placeholder="例如 10">
        </label>
        <label class="field">第 ${i} 級累進差額（元）
          <input id="${prefix}-quick-${i}" inputmode="numeric" autocomplete="off" placeholder="沒有就填 0">
        </label>
      </div>`,
    )
    .join("");
}

function initStatic() {
  $("deduction-layout").textContent = LAYOUT_NOTE_P8;
  document.querySelectorAll("[data-fill]").forEach((node) => {
    const key = node.dataset.fill;
    if (key === "ex-general") node.textContent = formatTwd(DEDUCTIONS.generalExemption.value);
    if (key === "ex-higher") node.textContent = formatTwd(DEDUCTIONS.higherExemption.value);
  });

  const plainName = {
    div54c: "國內股票的股利或盈餘",
    int5a: "國內銀行等金融業的利息",
    int5b: "國內其他利息",
    prop76w: "國內買賣的價差收益",
    stabilizer: "收益平準金",
    capital: "資本公積",
    cn71: "大陸地區的營利所得",
    cn73: "大陸地區的利息",
    cn76: "大陸地區的買賣價差",
    os71: "海外的股利／營利所得",
    os73: "海外的利息",
    os76: "海外的買賣價差",
  };
  $("etf-fields").innerHTML = ETF_LINES.map((line) => {
    const per = line.nhi === "yes"
      ? `<label class="field">單次給付
          <input id="etf-${line.id}-per" inputmode="numeric" autocomplete="off" placeholder="留白＝整筆一次">
        </label>`
      : "";
    return `<div>
      <label class="field">${esc(plainName[line.id] || line.name)}
        <small class="term">${esc(line.name)}（${esc(line.code)}）</small>
        <input id="etf-${line.id}" inputmode="numeric" autocomplete="off" placeholder="0">
      </label>
      ${per}
      <cite class="src">${esc(ETF_META.source)}・${esc(taxPhrase(line))}</cite>
    </div>`;
  }).join("");

  const flag = (id, label, amount, source) =>
    `<label class="check"><input type="checkbox" id="${id}"> ${esc(label)} ${formatTwd(amount)}</label><cite class="src">${esc(source)}</cite>`;
  $("es-flags").innerHTML = [
    flag("es-appliances", "有日常生活用品（家具、家電等，可不計入）", ESTATE_116.exclusions.appliances.value, ESTATE_116.exclusions.appliances.source),
    flag("es-tools", "有工作用的工具（可不計入）", ESTATE_116.exclusions.tools.value, ESTATE_116.exclusions.tools.source),
    flag("es-spouse", "配偶還在（配偶扣除額）", ESTATE_116.deductions.spouse.value, ESTATE_116.deductions.spouse.source),
    flag("es-funeral", "扣除喪葬費（喪葬費扣除額）", ESTATE_116.deductions.funeral.value, ESTATE_116.deductions.funeral.source),
  ].join("");

  bracketFields("gf-m-brackets", "gf-m");
  bracketFields("es-m-brackets", "es-m");
  const manualAmounts = [
    ["es-m-appliances", "器具及用具"],
    ["es-m-tools", "職業工具"],
    ["es-m-spouse", "配偶扣除額（一人）"],
    ["es-m-lineal", "直系血親卑親屬（每人）"],
    ["es-m-parent", "父母扣除額（每人）"],
    ["es-m-dis", "身心障礙扣除額（每人）"],
    ["es-m-sib", "兄弟姊妹、祖父母（每人）"],
    ["es-m-funeral", "喪葬費"],
    ["es-m-minor", "未成年每年加扣"],
  ];
  $("es-m-amounts").innerHTML = manualAmounts
    .map(
      ([id, label]) => `<label class="field">${esc(label)}
        <input id="${id}" inputmode="numeric" autocomplete="off" placeholder="指南未提供，待確認">
      </label>`,
    )
    .join("");

  $("param-table").innerHTML = buildParameterTable()
    .map(
      (row) => `<article class="param">
        <h3>${esc(row.item)}</h3>
        <p class="value">${esc(row.value)}</p>
        <cite class="src">${esc(row.source)}</cite>
        ${row.note ? `<p class="note">${esc(row.note)}</p>` : ""}
      </article>`,
    )
    .join("");
  $("diff-list").innerHTML = DISCREPANCIES.map((item) => {
    const tone = item.match ? "ok" : "missing";
    return `<div class="callout ${tone}"><strong>${esc(item.topic)}</strong><p>${esc(item.requester)}</p><p>${esc(item.guide)}</p></div>`;
  }).join("");
  $("gap-list").innerHTML = GAPS.map(
    (gap) => `<article class="param"><h3>${esc(gap.item)}</h3><p>${esc(gap.detail)}</p><cite class="src">${esc(gap.source)}</cite></article>`,
  ).join("");
  $("note-list").innerHTML = `<ul class="steps">${READING_NOTES.map((note) => `<li>${esc(note)}</li>`).join("")}</ul>`;
}

function taxPhrase(line) {
  const map = {
    dividend: "申報：二擇一",
    savings: "申報：儲蓄投資特別扣除額 27 萬",
    unspecified: "申報欄只有勾選，課稅方式指南未寫",
    none: "申報：否",
    regular: "一般所得稅額",
    overseas: "所得基本稅額",
  };
  const nhi = { yes: "補充保費：是", no: "補充保費：否", blank: "補充保費欄空白" };
  return `${map[line.tax]}；${nhi[line.nhi]}`;
}

function stepsHtml(items) {
  return `<ol class="steps">${items
    .map(
      (item) => `<li><span>${esc(item.label)}</span><code>${esc(item.formula)}</code>${
        item.source ? `<cite class="src">${esc(item.source)}</cite>` : ""
      }</li>`,
    )
    .join("")}</ol>`;
}

function moneyBad(ids) {
  return ids.some((id) => readMoney(id).invalid);
}

/* ---------- v2 白話呈現（只改顯示，不改計算） ---------- */

let currentTool = "home";

/** 約略的萬元說法；不是整數萬時加「約」。精確金額仍另外顯示。 */
function wanText(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  if (Math.abs(n) < 10_000) return formatTwd(n);
  const w = n / 10_000;
  if (Number.isInteger(w)) return `${w.toLocaleString("en-US")} 萬元`;
  const r = Math.round(w * 10) / 10;
  return `約 ${r.toLocaleString("en-US", { maximumFractionDigits: 1 })} 萬元`;
}

function savePhrase(n) {
  const w = wanText(n);
  return w.startsWith("約") ? w.replace("約 ", "大約少繳 ") : `可少繳 ${w}`;
}

function bothMoney(n) {
  const w = wanText(n);
  const exact = formatTwd(n);
  return w === exact ? exact : `${w}（${exact}）`;
}

function cmpBox(label, value, opts = {}) {
  return `<div class="cmp${opts.pick ? " pick" : ""}">
    <p class="lbl">${esc(label)}</p>
    <p class="val">${esc(formatTwd(value))}</p>
    ${wanText(value) !== formatTwd(value) ? `<p class="small-line">${esc(wanText(value))}</p>` : ""}
    ${opts.pick ? `<span class="tag">${esc(opts.tag || "比較省")}</span>` : ""}
    ${opts.note ? `<p class="small-line">${esc(opts.note)}</p>` : ""}
  </div>`;
}

function resultShell({ sentence, sub = "", tone = "", compare = "", process = "", notes = [] }) {
  return `<div class="result">
    <div class="conclusion${tone ? ` ${tone}` : ""}">
      <p class="big">${esc(sentence)}</p>
      ${sub ? `<p class="sub">${sub}</p>` : ""}
    </div>
    ${compare}
    ${process ? `<details class="process"><summary>看計算過程與指南頁碼</summary>${process}</details>` : ""}
    ${notes.length ? `<div class="footnotes">${notes.map((n) => `<p>${esc(n)}</p>`).join("")}</div>` : ""}
  </div>`;
}

function setOut(host, html) {
  const wasOpen = host.querySelector("details.process")?.open ?? false;
  host.innerHTML = html;
  const d = host.querySelector("details.process");
  if (d && wasOpen) d.open = true;
}

function renderTax() {
  const ids = ["hh-net", "hh-div", "hh-os", "hh-ins", "hh-unlisted", "hh-noncash", "hh-credit", "hh-foreign"];
  const host = $("tax-out");
  if (!anyFilled(ids)) {
    host.innerHTML = `<p class="hint">填好金額後，這裡會先用一句話告訴您結果。也可以按「載入指南範例」看看。</p>`;
    return;
  }
  if (moneyBad(ids)) {
    host.innerHTML = `<div class="callout missing">金額請填 0 以上的數字。</div>`;
    return;
  }
  const pack = calcHousehold({
    netExDividend: readMoney("hh-net").value,
    dividend: readMoney("hh-div").value,
    overseas: readMoney("hh-os").value,
    insurance: readMoney("hh-ins").value,
    unlisted: readMoney("hh-unlisted").value,
    noncashDonation: readMoney("hh-noncash").value,
    investmentCredit: readMoney("hh-credit").value,
    foreignTaxCredit: readMoney("hh-foreign").value,
    rules,
  });
  setOut(host, currentTool === "basic" ? renderBasicPlain(pack) : renderHousehold(pack));
}

function householdProcess(pack) {
  return `<div class="methods">
      ${methodCard("合併計稅", pack.merge, pack)}
      ${methodCard("分開計稅 28%", pack.separate, pack)}
    </div>
    <h3>基本所得額（兩種股利算法合計相同：${pack.basicSame ? "是" : "否"}）</h3>
    ${stepsHtml(basicSteps(pack))}`;
}

function renderHousehold(pack) {
  if (!pack.ok) return `<div class="callout missing">${esc(pack.message)}</div>`;
  let sentence;
  if (pack.choice === "same") {
    sentence = `兩種報法要繳的稅一樣，都是 ${bothMoney(pack.merge.payable)}。`;
  } else if (pack.choice === "separate") {
    sentence = `分開計稅比較省，${savePhrase(pack.difference)}。`;
  } else {
    sentence = `合併計稅比較省，${savePhrase(pack.difference)}。`;
  }
  const sub = pack.choice === "same"
    ? ""
    : `差額 ${formatTwd(pack.difference)}。合併計稅要繳 ${formatTwd(pack.merge.payable)}；分開計稅要繳 ${formatTwd(pack.separate.payable)}。`;
  const bothBasic = pack.merge.binding === "basic" && pack.separate.binding === "basic";
  return resultShell({
    sentence,
    sub,
    tone: pack.choice === "same" ? "neutral" : "",
    compare: `<div class="compare">
      ${cmpBox("合併計稅要繳", pack.merge.payable, { pick: pack.choice === "merge", note: "股利和其他所得合在一起算，可抵減一部分稅" })}
      ${cmpBox("分開計稅要繳", pack.separate.payable, { pick: pack.choice === "separate", note: "股利另外用 28% 計算" })}
    </div>`,
    process: householdProcess(pack),
    notes: [
      bothBasic ? "兩種報法都是「最低稅負（基本稅額）」比較高，最後都按最低稅負繳。" : "",
      "指南 p.19 的「未達 94 萬／40% 級距」只是提醒，這裡以算出的稅額為準。",
      "試算結果僅供參考，不構成稅務建議。",
    ].filter(Boolean),
  });
}

function renderBasicPlain(pack) {
  if (!pack.ok) return `<div class="callout missing">${esc(pack.message)}</div>`;
  const method = pack.choice === "separate" ? pack.separate : pack.merge;
  const way = pack.choice === "separate" ? "（股利採分開計稅時）" : pack.choice === "merge" ? "（股利採合併計稅時）" : "";
  let sentence;
  if (method.surcharge > 0) {
    sentence = `會。最低稅負比一般所得稅高，要多繳 ${wanText(method.surcharge)}。`;
  } else {
    sentence = "不會另外多繳。一般所得稅已經比最低稅負高或一樣。";
  }
  return resultShell({
    sentence,
    sub: `最後要繳 ${formatTwd(method.payable)}${way}。一般所得稅 ${formatTwd(method.generalTax)}，最低稅負（基本稅額）${formatTwd(method.basicTax)}。`,
    tone: method.surcharge > 0 ? "" : "neutral",
    compare: `<div class="compare">
      ${cmpBox("一般所得稅", method.generalTax, { pick: method.binding !== "basic", tag: "比較高" })}
      ${cmpBox("最低稅負（基本稅額）", method.basicTax, { pick: method.binding === "basic", tag: "比較高" })}
    </div>
    <div class="compare one">${cmpBox("最後要繳（取比較高的）", method.payable)}</div>`,
    process: householdProcess(pack),
    notes: [
      "最後應繳的稅，是一般所得稅和最低稅負兩者中比較高的那一個。",
      "試算結果僅供參考，不構成稅務建議。",
    ],
  });
}

function methodCard(title, method, pack) {
  const picked = pack.choice === method.id || pack.choice === "same";
  const creditText = method.id === "merge" ? pack.credit.formula : "分開計稅不用 8.5% 抵減，可抵減 0";
  const sepText = method.id === "separate"
    ? `${formatTwd(method.separateTax)} = 股利 × 28%`
    : "合併計稅，分開計稅稅額 0";
  const floor = method.generalRaw < 0 ? "減項大於稅額，一般所得稅額以 0 計。指南沒有寫超過的部分可否退稅。" : "";
  return `<article class="method${picked ? " pick" : ""}">
    <h3>${esc(title)}</h3>
    <p class="hint">應納稅額（取高者）</p>
    <p class="money">${formatTwd(method.payable)}</p>
    <p>應補繳差額 ${formatTwd(method.surcharge)}（基本稅額高於一般稅額的部分）</p>
    ${stepsHtml([
      { label: "綜合所得淨額", formula: `${formatTwd(method.net)}`, source: "指南 p.6、p.7" },
      { label: "速算稅額", formula: method.progressive.formula, source: method.progressive.source || "指南 p.7" },
      { label: "股利可抵減", formula: creditText, source: "指南 p.18" },
      { label: "分開計稅稅額", formula: sepText, source: "指南 p.6、p.18" },
      {
        label: "一般所得稅額",
        formula: `max(0, ${formatTwd(method.progressive.tax)} − ${formatTwd(method.credit)} + ${formatTwd(method.separateTax)} − ${formatTwd(method.investment)}) = ${formatTwd(method.generalTax)}`,
        source: "指南 p.6",
      },
      { label: "與基本稅額取高者", formula: `max(${formatTwd(method.generalTax)}, ${formatTwd(method.basicTax)}) = ${formatTwd(method.payable)}`, source: "指南 p.6" },
      ...(floor ? [{ label: "一般稅額沒有退稅", formula: floor, source: "指南 p.6 未說明超額抵減" }] : []),
    ])}
  </article>`;
}

function basicSteps(pack) {
  const d = pack.basicDetail;
  return [
    { label: "海外所得是否計入", formula: pack.overseas.formula, source: "指南 p.18 註 1" },
    {
      label: "基本所得額",
      formula: `淨額與加項合計 ${formatTwd(d.merged.basicIncome)}。扣除額 ${formatTwd(d.deduction)} 後的課稅基礎 ${formatTwd(d.base)}`,
      source: "指南 p.6",
    },
    {
      label: "所得基本稅額",
      formula: `${formatTwd(d.base)} × 20% = ${formatTwd(d.beforeCredit)}；減海外已繳稅 ${formatTwd(d.foreign)} 後 ${formatTwd(d.basicTax)}`,
      source: "指南 p.6、p.9",
    },
  ];
}

function renderNhi() {
  const host = $("nhi-out");
  if (!anyFilled(["nhi-base", "nhi-per", "nhi-cap"])) {
    setOut(host, '<p class="hint">填好金額後，這裡會先用一句話告訴您結果。</p>');
    return;
  }
  if (false) {
    host.innerHTML = `<p class="hint">輸入給付金額後即時試算。</p>`;
    return;
  }
  const base = readMoney("nhi-base");
  const per = readMoney("nhi-per");
  const cap = readMoney("nhi-cap");
  if (base.invalid || per.invalid || cap.invalid) {
    host.innerHTML = `<div class="callout missing">金額請填 0 以上的數字。</div>`;
    return;
  }
  const result = calcNhi({
    base: base.value,
    perPayment: per.empty ? null : per.value,
    applicable: $("nhi-kind").value === "yes",
    rateBps: NHI.rateBps.value,
    threshold: NHI.threshold.value,
    manualCap: cap.empty ? null : cap.value,
  });
  if (!result.ok) {
    host.innerHTML = `<div class="callout missing">${esc(result.message)}</div>`;
    return;
  }
  const domestic = $("nhi-kind").value === "yes";
  const payment = per.empty ? base.value : per.value;
  let sentence;
  if (!domestic || result.premium === 0) sentence = "這筆不用扣二代健保補充保費。";
  else if (wanText(result.premium).startsWith("約")) sentence = `這筆${wanText(result.premium).replace("約 ", "大約要扣 ")}的二代健保補充保費。`;
  else sentence = `這筆要扣 ${wanText(result.premium)}的二代健保補充保費。`;
  let sub;
  if (!domestic) sub = `補充保費 ${formatTwd(0)}。海外及大陸地區的所得，指南寫不扣補充保費。`;
  else if (result.premium === 0 && payment < NHI.threshold.value) sub = `補充保費 ${formatTwd(0)}。單次給付 ${formatTwd(payment)} 未達 ${formatTwd(NHI.threshold.value)}，所以不扣。`;
  else sub = `補充保費 ${formatTwd(result.premium)}。單次給付達 ${formatTwd(NHI.threshold.value)} 就以全額乘 2.11%。`;
  setOut(host, resultShell({
    sentence,
    sub,
    tone: result.premium === 0 ? "neutral" : "",
    compare: `<div class="compare">
      ${cmpBox("這次領到的金額", base.value)}
      ${cmpBox("要扣的補充保費", result.premium)}
    </div>`,
    process: stepsHtml([
    { label: "計算", formula: result.formula, source: "指南 p.18 註 2、p.25 註" },
    { label: "上限", formula: result.capNote || "不適用", source: "指南未提供單次上限" },
  ]),
    notes: [
      "指南沒有寫補充保費的單次或全年上限。",
      "試算結果僅供參考，不構成稅務建議。",
    ],
  }));
}

function renderEtf() {
  const host = $("etf-out");
  const ids = ETF_LINES.flatMap((line) => [`etf-${line.id}`, `etf-${line.id}-per`]).filter((id) => $(id));
  ids.push("etf-other-net", "etf-other-os", "etf-savings-used");
  if (!anyFilled(ids)) {
    setOut(host, '<p class="hint">依收益分配通知書把各類金額填上，這裡會整理每一類怎麼課稅。</p>');
    return;
  }
  if (ids.some((id) => readMoney(id).invalid)) {
    host.innerHTML = `<div class="callout missing">金額請填 0 以上的數字。</div>`;
    return;
  }
  const lines = ETF_LINES.map((line) => {
    const perEl = $(`etf-${line.id}-per`);
    const per = perEl ? readMoney(perEl.id) : { empty: true, value: 0 };
    return {
      id: line.id,
      amount: readMoney(`etf-${line.id}`).value,
      perPayment: per.empty ? null : per.value,
    };
  });
  const pack = calcEtf({
    lines,
    definitions: ETF_LINES,
    savingsCap: DEDUCTIONS.savingsCap.value,
    savingsAlreadyUsed: readMoney("etf-savings-used").value,
    nhiRateBps: NHI.rateBps.value,
    nhiThreshold: NHI.threshold.value,
    nhiManualCap: null,
    rules,
    context: {
      otherNetIncome: readMoney("etf-other-net").value,
      otherOverseas: readMoney("etf-other-os").value,
    },
  });
  if (!pack.ok) {
    host.innerHTML = `<div class="callout missing">${esc(pack.message)}</div>`;
    return;
  }
  const plainTax = {
    dividend: "股利：可選合併或分開報",
    savings: "利息：可先扣存款利息免稅額度",
    unspecified: "指南沒寫怎麼課稅",
    none: "不用繳所得稅",
    regular: "併入一般所得稅",
    overseas: "算進最低稅負",
  };
  const plainNhi = { yes: "要看二代健保", no: "不扣二代健保", blank: "二代健保欄空白" };
  const shown = pack.parts.filter((part) => part.amount > 0);
  const total = shown.reduce((sum, part) => sum + part.amount, 0);
  const items = shown.map((part) => `<div class="etf-item">
      <div class="row1"><span>${esc(part.name)}</span><span>${formatTwd(part.amount)}</span></div>
      <div class="row2">${esc(plainTax[part.tax] || "")}；${esc(plainNhi[part.nhi] || "")}${part.nhiResult.premium > 0 ? `，二代健保 ${formatTwd(part.nhiResult.premium)}` : ""}</div>
    </div>`).join("");
  const rows = pack.parts
    .map((part) => `<tr>
      <td>${esc(part.name)}<br><cite class="src">${esc(part.code)}・${esc(ETF_META.source)}</cite></td>
      <td>${formatTwd(part.amount)}</td>
      <td>${esc(taxPhrase(part))}</td>
      <td>${formatTwd(part.nhiResult.premium)}<br><span class="note">${esc(part.nhiResult.formula)}</span></td>
    </tr>`)
    .join("");
  const choice = pack.withEtf.choice === "separate" ? "分開計稅" : pack.withEtf.choice === "merge" ? "合併計稅" : "兩者相同";
  const payableWith = pack.withEtf.choice === "separate" ? pack.withEtf.separate.payable : pack.withEtf.merge.payable;
  const payableWithout = pack.withoutEtf.choice === "separate" ? pack.withoutEtf.separate.payable : pack.withoutEtf.merge.payable;
  setOut(host, resultShell({
    sentence: `這筆配息共${bothMoney(total).replace("約 ", "約")}，分成 ${shown.length} 類；二代健保合計 ${formatTwd(pack.nhiTotal)}。`,
    sub: `把這些配息放進整戶一起算，所得稅大約會多 ${formatTwd(pack.incremental)}（放入後 ${formatTwd(payableWith)}，不含這些配息 ${formatTwd(payableWithout)}）。`,
    compare: `<div class="etf-list">${items}</div>
    <div class="compare">
      ${cmpBox("配息合計", total)}
      ${cmpBox("二代健保合計", pack.nhiTotal)}
    </div>`,
    process: `<div class="scroll"><table>
    <thead><tr><th>類別</th><th>金額</th><th>指南怎麼課</th><th>補充保費</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    ${stepsHtml([
      {
        label: "5A 儲蓄投資特別扣除",
        formula: `可再扣 ${formatTwd(pack.savingsRemainingBefore)}，本筆扣除 ${formatTwd(pack.savingsDeduction)}，併入綜合所得 ${formatTwd(pack.taxable5a)}`,
        source: "指南 p.8、p.25",
      },
      {
        label: "5B",
        formula: `${formatTwd(pack.interest5b)} 不自動計入所得稅。指南 p.25 只標示要申報，沒有寫課稅方式。`,
        source: "指南 p.25",
      },
      {
        label: "大陸與 5A 應稅利息",
        formula: `併入一般所得的金額 ${formatTwd(pack.regularAdd)}`,
        source: "指南 p.25",
      },
      {
        label: "海外組成",
        formula: `計入海外所得 ${formatTwd(pack.overseasAdd)}。${pack.withEtf.overseas.formula}`,
        source: "指南 p.25、p.18",
      },
      {
        label: "54C 與整戶稅額",
        formula: `建議${choice}。放入這些 ETF 組成後，建議方案應納 ${formatTwd(payableWith)}；不含這些組成則為 ${formatTwd(payableWithout)}。差額 ${formatTwd(pack.incremental)}。`,
        source: "指南 p.6、p.18、p.25",
      },
      {
        label: "補充保費合計",
        formula: formatTwd(pack.nhiTotal) + "。這筆不在所得稅裡。收益平準金、資本公積因欄位空白而沒有計入。",
        source: "指南 p.25",
      },
    ])}`,
    notes: [
      ETF_META.dividendNote,
      "收益平準金、資本公積的補充保費欄在指南是空白，沒有自動計入。單次給付留白時，把該列金額當成一次給付。",
      "試算結果僅供參考，不構成稅務建議。",
    ],
  }));
}

function giftSchedule() {
  if ($("gf-year").value === "116") {
    return { brackets: GIFT_116, exemption: GIFT_116.exemption.value, missing: false };
  }
  const brackets = rateRows("gf-m");
  const exemption = moneyOrNull("gf-m-ex");
  if (!brackets || exemption == null || Number.isNaN(exemption)) {
    return { missing: true };
  }
  return { brackets, exemption, missing: false };
}

function renderGift() {
  const host = $("gift-out");
  $("gf-manual").classList.toggle("hidden", $("gf-year").value !== "115");
  if (!anyFilled(["gf-total", "gf-extra", "gf-ded-year", "gf-ded-lump"]) && !$("gf-spouse").checked) {
    setOut(host, '<p class="hint">填好要送出的總金額後，這裡會比較分年送和一次送。</p>');
    return;
  }
  if (moneyBad(["gf-total", "gf-extra", "gf-ded-year", "gf-ded-lump"]) || ["gf-years", "gf-donors", "gf-donees"].some((id) => readInt(id).invalid)) {
    host.innerHTML = `<div class="callout missing">請填 0 以上的整數。</div>`;
    return;
  }
  const schedule = giftSchedule();
  if (schedule.missing) {
    host.innerHTML = `<div class="callout missing">${esc(GIFT_115.text)}。免稅額與三個級距都填了才會計算。</div>`;
    return;
  }
  const pack = compareGiftPlans({
    total: readMoney("gf-total").value,
    years: readInt("gf-years", 1).value,
    donors: readInt("gf-donors", 1).value,
    donees: readInt("gf-donees", 1).value,
    brackets: schedule.brackets,
    annualExemption: schedule.exemption,
    extraPerDonor: readMoney("gf-extra").value,
    deductionPerDonorYear: readMoney("gf-ded-year").value,
    deductionLumpPerDonor: readMoney("gf-ded-lump").value,
    spouseGift: $("gf-spouse").checked,
  });
  if (!pack.ok) {
    host.innerHTML = `<div class="callout missing">${esc(pack.message)}</div>`;
    return;
  }
  if (pack.spouseGift) {
    setOut(host, resultShell({
      sentence: "送給配偶不用繳贈與稅。",
      sub: "贈與稅 0 元。",
      tone: "neutral",
      notes: [GIFT_EXTRAS.spouse.text + "（" + GIFT_EXTRAS.spouse.source + "）", "試算結果僅供參考，不構成稅務建議。"],
    }));
    return;
  }
  const choice = pack.choice === "annual" ? "分年贈與" : pack.choice === "lump" ? "一次贈與" : "兩者相同";
  const save = pack.choice === "same" ? "" : `，少 ${formatTwd(pack.difference)}`;
  const cell = (label, value) => `<td data-label="${esc(label)}">${value}</td>`;
  const annualRows = pack.annual.rows
    .map(
      (row) => `<tr>${cell("對象", `贈與人 ${row.donor}・第 ${row.year} 年`)}${cell("贈與", formatTwd(row.amount))}${cell("免稅額", formatTwd(row.exemption))}${cell("淨額", formatTwd(row.net))}${cell("稅額", formatTwd(row.tax))}${cell("剩餘免稅額", formatTwd(row.unused))}</tr>`,
    )
    .join("");
  const lumpRows = pack.lump.rows
    .map(
      (row) => `<tr>${cell("對象", `贈與人 ${row.donor}`)}${cell("贈與", formatTwd(row.amount))}${cell("免稅額", formatTwd(row.exemption))}${cell("淨額", formatTwd(row.net))}${cell("稅額", formatTwd(row.tax))}${cell("公式", esc(row.formula))}</tr>`,
    )
    .join("");
  const years = readInt("gf-years", 1).value;
  let sentence;
  if (pack.annual.totalTax === 0 && pack.lump.totalTax === 0) {
    sentence = "這個金額不用繳贈與稅。";
  } else if (pack.choice === "same") {
    sentence = `分年送和一次送要繳的贈與稅一樣，都是 ${bothMoney(pack.annual.totalTax)}。`;
  } else if (pack.choice === "annual") {
    sentence = `分 ${years} 年送比較省，${savePhrase(pack.difference)}。`;
  } else {
    sentence = `一次送比較省，${savePhrase(pack.difference)}。`;
  }
  setOut(host, resultShell({
    sentence,
    sub: `分 ${years} 年送，贈與稅合計 ${formatTwd(pack.annual.totalTax)}；一次送 ${formatTwd(pack.lump.totalTax)}。`,
    tone: pack.choice === "same" ? "neutral" : "",
    compare: `<div class="compare">
      ${cmpBox(`分 ${years} 年送，合計要繳`, pack.annual.totalTax, { pick: pack.choice === "annual" })}
      ${cmpBox("一次送要繳", pack.lump.totalTax, { pick: pack.choice === "lump" })}
    </div>`,
    process: `<p>分年合計 ${formatTwd(pack.annual.totalTax)}，尚未用到的免稅額 ${formatTwd(pack.annual.unused)}。一次贈與 ${formatTwd(pack.lump.totalTax)}。受贈 ${readInt("gf-donees", 1).value} 人沒有拿來倍增免稅額。</p>
    <cite class="src">指南 p.12、p.50</cite>
    <h3>分年</h3>
    <div class="scroll"><table class="stack"><thead><tr><th>對象</th><th>贈與</th><th>免稅額</th><th>淨額</th><th>稅額</th><th>剩餘免稅額</th></tr></thead><tbody>${annualRows}</tbody></table></div>
    <h3>一次</h3>
    <div class="scroll"><table class="stack"><thead><tr><th>對象</th><th>贈與</th><th>免稅額</th><th>淨額</th><th>稅額</th><th>公式</th></tr></thead><tbody>${lumpRows}</tbody></table></div>`,
    notes: [
      "「每人」依算例當成每位贈與人每年一個免稅額，受贈人數不會把免稅額乘上去（指南 p.12、p.50）。",
      "總額若無法整除，餘數放在最後一位贈與人、最後一年。指南 p.50 的「--」在這裡改以 0 元顯示。",
      "試算結果僅供參考，不構成稅務建議。",
    ],
  }));
}

function estateTable() {
  if ($("es-year").value === "116") return { table: ESTATE_116, missing: false };
  if (!$("es-m-ack").checked) return { missing: true, reason: "115 年度扣除額若要空白當 0，請先勾選確認。免稅額與級距仍須填寫。" };
  const brackets = rateRows("es-m");
  const exemption = moneyOrNull("es-m-ex");
  if (!brackets || exemption == null || Number.isNaN(exemption)) {
    return { missing: true, reason: ESTATE_115.text + "。免稅額與三個級距都要填。" };
  }
  const amt = (id) => readMoney(id).value;
  return {
    missing: false,
    table: {
      rows: brackets.rows,
      source: "使用者手動輸入（指南未提供 115 年度）",
      exemption,
      exclusions: {
        appliances: { value: amt("es-m-appliances"), label: "器具及用具（手動）" },
        tools: { value: amt("es-m-tools"), label: "職業工具（手動）" },
      },
      deductions: {
        spouse: { value: amt("es-m-spouse"), label: "配偶扣除額（手動）" },
        lineal: { value: amt("es-m-lineal"), label: "直系血親卑親屬（手動）" },
        parent: { value: amt("es-m-parent"), label: "父母扣除額（手動）" },
        disability: { value: amt("es-m-dis"), label: "身心障礙扣除額（手動）" },
        sibling: { value: amt("es-m-sib"), label: "兄弟姊妹、祖父母（手動）" },
        funeral: { value: amt("es-m-funeral"), label: "喪葬費（手動）" },
        minorPerYear: { value: amt("es-m-minor"), label: "未成年每年加扣（手動）" },
      },
    },
  };
}

function renderEstate() {
  const host = $("estate-out");
  const manual = $("es-year").value === "115";
  $("es-manual").classList.toggle("hidden", !manual);
  $("es-flags").classList.toggle("hidden", manual);
  if (!anyFilled(["es-owned", "es-fictional", "es-residual", "es-other"])) {
    setOut(host, '<p class="hint">填好財產金額後，這裡會先用一句話告訴您結果。</p>');
    return;
  }
  const moneyIds = ["es-owned", "es-fictional", "es-residual", "es-other"];
  const countIds = ["es-lineal", "es-lineal-y", "es-parents", "es-dis", "es-sib", "es-sib-y"];
  if (moneyIds.some((id) => readMoney(id).invalid) || countIds.some((id) => readInt(id).invalid)) {
    host.innerHTML = `<div class="callout missing">請填 0 以上的整數。</div>`;
    return;
  }
  const picked = estateTable();
  if (picked.missing) {
    host.innerHTML = `<div class="callout missing">${esc(picked.reason || ESTATE_115.text)}</div>`;
    return;
  }
  const manualIds = ["es-m-ex", "es-m-appliances", "es-m-tools", "es-m-spouse", "es-m-lineal", "es-m-parent", "es-m-dis", "es-m-sib", "es-m-funeral", "es-m-minor"];
  if (manual && moneyBad(manualIds)) {
    host.innerHTML = `<div class="callout missing">手動金額請填數字。</div>`;
    return;
  }
  const flags = manual
    ? {
        appliances: readMoney("es-m-appliances").value > 0,
        tools: readMoney("es-m-tools").value > 0,
        spouse: readMoney("es-m-spouse").value > 0,
        funeral: readMoney("es-m-funeral").value > 0,
      }
    : {
        appliances: $("es-appliances").checked,
        tools: $("es-tools").checked,
        spouse: $("es-spouse").checked,
        funeral: $("es-funeral").checked,
      };
  const pack = calcEstate({
    table: picked.table,
    owned: readMoney("es-owned").value,
    fictional: readMoney("es-fictional").value,
    residualClaim: readMoney("es-residual").value,
    otherDeduction: readMoney("es-other").value,
    flags,
    counts: {
      lineal: readInt("es-lineal").value,
      linealMinorYears: readInt("es-lineal-y").value,
      parents: readInt("es-parents").value,
      disability: readInt("es-dis").value,
      siblings: readInt("es-sib").value,
      siblingMinorYears: readInt("es-sib-y").value,
    },
  });
  if (!pack.ok) {
    host.innerHTML = `<div class="callout missing">${esc(pack.message)}</div>`;
    return;
  }
  setOut(host, estateHtml(pack, picked.table.source));
}

function estateHtml(pack, source) {
  const lines = [
    ...pack.exclusions.map((item) => `不計入 ${item.label} ${formatTwd(item.amount)}`),
    `免稅額 ${formatTwd(pack.exemption)}`,
    ...pack.deductions.map((item) => `${item.label} ${formatTwd(item.amount)}`),
  ];
  const alloc = pack.allocation
    ? `<p>擬制遺產分單 ${formatTwd(pack.allocation.fictionalTax)}，其餘 ${formatTwd(pack.allocation.otherTax)}。</p><code>${esc(pack.allocation.formula)}</code><cite class="src">比例取自指南 p.15 案例</cite>`
    : "";
  const sentence = pack.tax === 0
    ? "以目前填的資料，不用繳遺產稅。"
    : `遺產稅大約是 ${wanText(pack.tax)}。`.replace("大約是 約 ", "大約是 ");
  const fixed = pack.tax > 0 && !wanText(pack.tax).startsWith("約") ? `遺產稅是 ${wanText(pack.tax)}。` : sentence;
  return resultShell({
    sentence: fixed,
    sub: `遺產稅 ${formatTwd(pack.tax)}。遺產總額 ${formatTwd(pack.gross)}，扣掉免稅額與扣除額後，要課稅的部分是 ${formatTwd(pack.net)}。`,
    tone: pack.tax === 0 ? "neutral" : "",
    compare: `<div class="compare">
      ${cmpBox("遺產總額", pack.gross)}
      ${cmpBox("要課稅的部分（遺產淨額）", pack.net)}
    </div>
    <div class="compare one">${cmpBox("遺產稅", pack.tax)}</div>`,
    process: `${stepsHtml([
      { label: "遺產總額", formula: formatTwd(pack.gross), source: "含擬制遺產" },
      { label: "減項", formula: lines.join("；") || "沒有勾選扣除或排除項目", source },
      {
        label: "遺產淨額",
        formula: `${formatTwd(pack.gross)} − ${formatTwd(pack.exclusionSum)} − ${formatTwd(pack.exemption)} − ${formatTwd(pack.deductionSum)} = ${formatTwd(pack.netRaw)}；課稅淨額 ${formatTwd(pack.net)}`,
        source: "指南 p.12",
      },
      { label: "稅額", formula: pack.formula, source: "指南 p.12" },
    ])}
    ${alloc}`,
    notes: [
      "沒有勾選的家庭狀況不會扣除。116 年的免稅額、不計入項目與扣除額來自指南 p.12、p.13。",
      "試算結果僅供參考，不構成稅務建議。",
    ],
  });
}

function renderHelper() {
  const host = $("nh-out");
  if (!anyFilled(["nh-gross"])) {
    host.innerHTML = "";
    return;
  }
  const perCapita = $("nh-year").value === "115"
    ? DEDUCTIONS.basicLiving115.value
    : moneyOrNull("nh-living");
  const salaryRaw = readRaw("nh-salary");
  const result = estimateNetIncome({
    gross: readMoney("nh-gross").value,
    generalPeople: readInt("nh-general").value,
    higherPeople: readInt("nh-higher").value,
    standardMode: $("nh-mode").value,
    itemized: readMoney("nh-itemized").value,
    salaryPeople: readInt("nh-salary-n").value,
    salaryOverride: salaryRaw === "" ? null : readMoney("nh-salary").value,
    propertyIncome: readMoney("nh-pi").value,
    propertyLoss: readMoney("nh-pl").value,
    savingsInterest: readMoney("nh-savings").value,
    tuitionPeople: readInt("nh-tuition").value,
    preschoolFirst: readInt("nh-pre1").value,
    preschoolNext: readInt("nh-pre2").value,
    applyLtc: $("nh-ltc-on").checked,
    ltcPeople: readInt("nh-ltc").value,
    disabilityPeople: readInt("nh-dis").value,
    applyRent: $("nh-rent-on").checked,
    rent: readMoney("nh-rent").value,
    livingPeople: readInt("nh-people").value,
    perCapita,
    amounts: {
      generalExemption: DEDUCTIONS.generalExemption.value,
      higherExemption: DEDUCTIONS.higherExemption.value,
      standardSingle: DEDUCTIONS.standardSingle.value,
      standardMarried: DEDUCTIONS.standardMarried.value,
      salaryCap: DEDUCTIONS.salaryCap.value,
      savingsCap: DEDUCTIONS.savingsCap.value,
      educationCap: DEDUCTIONS.educationCap.value,
      preschoolFirst: DEDUCTIONS.preschoolFirst.value,
      preschoolNext: DEDUCTIONS.preschoolNext.value,
      longTermCare: DEDUCTIONS.longTermCare.value,
      disability: DEDUCTIONS.disability.value,
      rentCap: DEDUCTIONS.rentCap.value,
    },
  });
  if (!result.ok) {
    const partial = result.partialNetWithoutLiving != null
      ? `<p>尚未扣基本生活費差額前的淨額 ${formatTwd(result.partialNetWithoutLiving)}。116 年度每人金額${esc(DEDUCTIONS.basicLiving116.text)}，請手動填入後才能帶入。</p>`
      : "";
    host.innerHTML = `<div class="callout missing">${esc(result.message)}</div>${partial}`;
    $("nh-apply").disabled = true;
    host.dataset.net = "";
    return;
  }
  $("nh-apply").disabled = false;
  host.dataset.net = String(result.net);
  host.innerHTML = `<div class="callout ok"><strong>綜合所得淨額 ${formatTwd(result.net)}</strong></div>${stepsHtml([
    { label: "免稅額", formula: formatTwd(result.exemption), source: "指南 p.8" },
    { label: "一般扣除額", formula: formatTwd(result.general), source: "指南 p.8" },
    { label: "特別扣除額合計", formula: formatTwd(result.specialAll), source: "指南 p.8" },
    { label: "其中財產交易損失可扣", formula: formatTwd(result.propertyDeduct), source: "指南 p.8" },
    { label: "基本生活費差額", formula: result.living.formula, source: "指南 p.8" },
  ])}`;
}

function recalc() {
  renderTax();
  renderNhi();
  renderEtf();
  renderGift();
  renderEstate();
}

function setVal(id, value) {
  const el = $(id);
  if (el) el.value = value === 0 || value ? String(value) : "";
}

function clearAll() {
  document.querySelectorAll("input").forEach((input) => {
    if (input.type === "checkbox") input.checked = false;
    else if (!["gf-years", "gf-donors", "gf-donees"].includes(input.id)) input.value = "";
  });
  setVal("gf-years", 1);
  setVal("gf-donors", 1);
  setVal("gf-donees", 1);
  $("gf-year").value = "116";
  $("es-year").value = "116";
  $("nh-year").value = "115";
  $("nhi-kind").value = "yes";
  $("nh-mode").value = "single";
  $("nh-out").innerHTML = "";
  $("ins-preview").textContent = "";
  recalc();
}

function loadDemo() {
  clearAll();
  setVal("hh-net", 1_800_000);
  setVal("hh-div", 600_000);
  setVal("hh-os", 1_200_000);
  setVal("hh-unlisted", 500_000);
  setVal("hh-foreign", 50_000);
  setVal("ins-gross", 40_000_000);
  setVal("nhi-base", 80_000);
  setVal("etf-div54c", 54_000);
  setVal("etf-int5a", 30_000);
  setVal("etf-int5b", 8_000);
  setVal("etf-prop76w", 12_000);
  setVal("etf-stabilizer", 5_000);
  setVal("etf-capital", 2_000);
  setVal("etf-os73", 40_000);
  setVal("etf-other-net", 1_800_000);
  setVal("gf-total", 20_000_000);
  setVal("gf-years", 4);
  setVal("gf-donors", 2);
  setVal("gf-donees", 2);
  setVal("es-owned", 80_000_000);
  $("es-spouse").checked = true;
  $("es-funeral").checked = true;
  setVal("es-lineal", 2);
  recalc();
}

function loadGuide() {
  clearAll();
  setVal("hh-div", 10_000_000);
  setVal("gf-total", 30_000_000);
  setVal("gf-years", 5);
  setVal("gf-donors", 1);
  setVal("gf-donees", 1);
  setVal("es-owned", 40_000_000);
  setVal("es-fictional", 10_000_000);
  setVal("es-residual", 7_500_000);
  $("es-spouse").checked = true;
  $("es-funeral").checked = true;
  setVal("es-lineal", 2);
  setVal("nhi-base", 20_000);
  recalc();
}

function fillInsurance() {
  const gross = readMoney("ins-gross");
  if (gross.invalid || gross.empty) {
    $("ins-preview").textContent = "請先填死亡給付總額。";
    return;
  }
  const result = includableInsurance(gross.value, AMT.insuranceExclusion.value, $("ins-taxed").checked);
  if (!result.ok) {
    $("ins-preview").textContent = result.message;
    return;
  }
  setVal("hh-ins", result.included);
  $("ins-preview").textContent = result.formula;
  recalc();
}

document.body.addEventListener("input", (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) recalc();
});
document.body.addEventListener("change", (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) recalc();
});
$("ins-fill").addEventListener("click", fillInsurance);
$("nh-run").addEventListener("click", renderHelper);
$("nh-apply").addEventListener("click", () => {
  const net = $("nh-out").dataset.net;
  if (!net) return;
  setVal("hh-net", net);
  recalc();
});

/* ---------- v2 導覽、範例、清除 ---------- */

const TOOL_INPUTS = {
  hh: ["hh-net", "hh-div", "hh-os", "hh-ins", "hh-unlisted", "hh-noncash", "hh-credit", "hh-foreign", "ins-gross",
    "nh-gross", "nh-general", "nh-higher", "nh-itemized", "nh-salary-n", "nh-salary", "nh-savings", "nh-pi", "nh-pl",
    "nh-tuition", "nh-pre1", "nh-pre2", "nh-dis", "nh-people", "nh-living", "nh-ltc", "nh-rent"],
  nhi: ["nhi-base", "nhi-per", "nhi-cap"],
  etf: [],
  gift: ["gf-total", "gf-extra", "gf-ded-year", "gf-ded-lump", "gf-m-ex"],
  estate: ["es-owned", "es-fictional", "es-residual", "es-other", "es-lineal", "es-lineal-y", "es-parents", "es-dis", "es-sib", "es-sib-y", "es-m-ex"],
};

function etfIds() {
  return ETF_LINES.flatMap((line) => [` etf-${line.id} `.trim(), ` etf-${line.id}-per `.trim()]).filter((id) => $(id))
    .concat(["etf-other-net", "etf-other-os", "etf-savings-used"]);
}

function clearTool(tool) {
  const ids = tool === "etf" ? etfIds() : TOOL_INPUTS[tool] || [];
  ids.forEach((id) => { if ($(id)) $(id).value = ""; });
  if (tool === "hh") {
    ["ins-taxed", "nh-ltc-on", "nh-rent-on"].forEach((id) => { $(id).checked = false; });
    $("nh-out").innerHTML = "";
    $("ins-preview").textContent = "";
    $("hh-example-note").textContent = "";
  }
  if (tool === "gift") {
    $("gf-spouse").checked = false;
    setVal("gf-years", 1);
    setVal("gf-donors", 1);
    setVal("gf-donees", 1);
    $("gf-year").value = "116";
    $("gift-example-note").textContent = "";
  }
  if (tool === "estate") {
    ["es-appliances", "es-tools", "es-spouse", "es-funeral", "es-m-ack"].forEach((id) => { if ($(id)) $(id).checked = false; });
    $("es-year").value = "116";
    $("estate-example-note").textContent = "";
  }
  if (tool === "nhi") {
    $("nhi-kind").value = "yes";
    $("nhi-example-note").textContent = "";
  }
  if (tool === "etf") $("etf-example-note").textContent = "";
  recalc();
}

function loadExample(tool) {
  clearTool(tool);
  if (tool === "hh") {
    // 指南 p.20：假設國內上市櫃股票分配股利 1,000 萬
    setVal("hh-div", 10_000_000);
    $("hh-example-note").textContent = "指南 p.20 範例：股利 1,000 萬，其他所得 0。";
  } else if (tool === "nhi") {
    // 指南 p.25 註：給付達 2 萬以上要扣取補充保費
    setVal("nhi-base", NHI.threshold.value);
    $("nhi-example-note").textContent = `指南 p.25 註：單次給付達 ${formatTwd(NHI.threshold.value)}以上要扣，這裡用剛好 ${formatTwd(NHI.threshold.value)}示範。`;
  } else if (tool === "etf") {
    setVal("etf-div54c", 54_000);
    setVal("etf-int5a", 30_000);
    setVal("etf-int5b", 8_000);
    setVal("etf-prop76w", 12_000);
    setVal("etf-stabilizer", 5_000);
    setVal("etf-capital", 2_000);
    setVal("etf-os73", 40_000);
    setVal("etf-other-net", 1_800_000);
    $("etf-example-note").textContent = "指南 p.25 只有分類表、沒有金額範例；這裡是虛構的示範數字。";
  } else if (tool === "gift") {
    // 指南 p.50：分年贈與每年 600 萬、5 年
    setVal("gf-total", 30_000_000);
    setVal("gf-years", 5);
    setVal("gf-donors", 1);
    setVal("gf-donees", 1);
    $("gift-example-note").textContent = "指南 p.50 範例：每年 600 萬、共 5 年（總額 3,000 萬）。";
  } else if (tool === "estate") {
    // 指南 p.14：財產 4,000 萬、擬制遺產 1,000 萬、剩餘財產差額 750 萬、配偶、2 名子女、喪葬費
    setVal("es-owned", 40_000_000);
    setVal("es-fictional", 10_000_000);
    setVal("es-residual", 7_500_000);
    $("es-spouse").checked = true;
    $("es-funeral").checked = true;
    setVal("es-lineal", 2);
    $("estate-example-note").textContent = "指南 p.14 範例：財產 4,000 萬、生前贈與併回 1,000 萬、配偶財產差額 750 萬、配偶與 2 名子女。";
  }
  recalc();
}

const HASH_ALIAS = {
  "sec-tax": "dividend",
  "sec-nhi": "nhi",
  "sec-etf": "etf",
  "sec-gift": "gift",
  "sec-estate": "estate",
  "sec-params": "params",
};

function route() {
  let raw = decodeURIComponent(location.hash.replace(/^#/, "")) || "home";
  raw = HASH_ALIAS[raw] || raw;
  const known = ["home", "dividend", "basic", "nhi", "etf", "gift", "estate", "params"];
  const view = known.includes(raw) ? raw : "home";
  const before = currentTool;
  currentTool = view;
  document.querySelectorAll("[data-view]").forEach((el) => {
    const views = el.dataset.view.split(/\s+/);
    const show = views.includes(view) || (view === "estate" && views.includes("gift"));
    el.hidden = !show;
  });
  $("topbar").hidden = view === "home";
  document.querySelectorAll("[data-tool]").forEach((el) => {
    el.hidden = el.dataset.tool !== view;
  });
  if (view === "basic") {
    document.querySelectorAll('details[data-open-on="basic"]').forEach((d) => { d.open = true; });
  }
  const estate = view === "estate";
  if (view === "gift" || estate) {
    $("sec-estate").hidden = !estate;
    $("sec-gift").hidden = estate;
    document.querySelectorAll(".subtab").forEach((btn) => {
      const on = (btn.dataset.sub === "estate") === estate;
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
  }
  if (before !== view) renderTax();
  window.scrollTo(0, 0);
}

function updateWanHints() {
  document.querySelectorAll("[data-wan-for]").forEach((node) => {
    const got = readMoney(node.dataset.wanFor);
    if (got.empty || got.invalid || got.value < 10_000) {
      node.textContent = "";
      return;
    }
    const w = got.value / 10_000;
    node.textContent = ` ＝ ${w.toLocaleString("en-US", { maximumFractionDigits: 4 })} 萬元`;
  });
}

document.querySelectorAll(".load-example").forEach((btn) => {
  btn.addEventListener("click", () => loadExample(btn.dataset.example));
});
document.querySelectorAll(".clear-tool").forEach((btn) => {
  btn.addEventListener("click", () => clearTool(btn.dataset.clear));
});
document.querySelectorAll(".subtab").forEach((btn) => {
  btn.addEventListener("click", () => {
    location.hash = btn.dataset.sub === "estate" ? "#estate" : "#gift";
  });
});
document.body.addEventListener("input", updateWanHints);
window.addEventListener("hashchange", () => {
  route();
  updateWanHints();
});

initStatic();
recalc();
route();
updateWanHints();
