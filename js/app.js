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

  $("etf-fields").innerHTML = ETF_LINES.map((line) => {
    const per = line.nhi === "yes"
      ? `<label class="field">單次給付
          <input id="etf-${line.id}-per" inputmode="numeric" autocomplete="off" placeholder="留白＝整筆一次">
        </label>`
      : "";
    return `<div>
      <label class="field">${esc(line.name)}（${esc(line.code)}）
        <input id="etf-${line.id}" inputmode="numeric" autocomplete="off" placeholder="0">
      </label>
      ${per}
      <cite class="src">${esc(ETF_META.source)}・${esc(taxPhrase(line))}</cite>
    </div>`;
  }).join("");

  const flag = (id, label, amount, source) =>
    `<label class="check"><input type="checkbox" id="${id}"> ${esc(label)} ${formatTwd(amount)}</label><cite class="src">${esc(source)}</cite>`;
  $("es-flags").innerHTML = [
    flag("es-appliances", "不計入・器具及用具", ESTATE_116.exclusions.appliances.value, ESTATE_116.exclusions.appliances.source),
    flag("es-tools", "不計入・職業工具", ESTATE_116.exclusions.tools.value, ESTATE_116.exclusions.tools.source),
    flag("es-spouse", "配偶扣除額", ESTATE_116.deductions.spouse.value, ESTATE_116.deductions.spouse.source),
    flag("es-funeral", "喪葬費扣除額", ESTATE_116.deductions.funeral.value, ESTATE_116.deductions.funeral.source),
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

function renderTax() {
  const ids = ["hh-net", "hh-div", "hh-os", "hh-ins", "hh-unlisted", "hh-noncash", "hh-credit", "hh-foreign"];
  const host = $("tax-out");
  if (!anyFilled(ids)) {
    host.innerHTML = `<p class="hint">輸入金額，或按「載入虛構示範」。</p>`;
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
  host.innerHTML = renderHousehold(pack);
}

function renderHousehold(pack) {
  if (!pack.ok) return `<div class="callout missing">${esc(pack.message)}</div>`;
  const name = { merge: "合併計稅", separate: "分開計稅", same: "兩者應納稅額相同" };
  const cheaper = pack.choice === "same" ? "兩者相同" : name[pack.choice];
  const save = pack.choice === "same" ? "" : `，少 ${formatTwd(pack.difference)}`;
  const bothBasic = pack.merge.binding === "basic" && pack.separate.binding === "basic";
  const basicNote = bothBasic ? "兩邊都是基本稅額較高。股利放進淨額或分開計，基本所得額合計一樣。" : "";
  return `<div class="callout ok"><strong>建議：${esc(cheaper)}${esc(save)}</strong><p>${esc(basicNote)} 指南 p.19 的「未達 94 萬／40% 級距」只是提醒，這裡以算出的稅額為準。</p></div>
    <div class="methods">
      ${methodCard("合併計稅", pack.merge, pack)}
      ${methodCard("分開計稅 28%", pack.separate, pack)}
    </div>
    <h3>基本所得額（兩種股利算法合計相同：${pack.basicSame ? "是" : "否"}）</h3>
    ${stepsHtml(basicSteps(pack))}`;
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
  host.innerHTML = `<p class="money">${formatTwd(result.premium)}</p>${stepsHtml([
    { label: "計算", formula: result.formula, source: "指南 p.18 註 2、p.25 註" },
    { label: "上限", formula: result.capNote || "不適用", source: "指南未提供單次上限" },
  ])}`;
}

function renderEtf() {
  const host = $("etf-out");
  const ids = ETF_LINES.flatMap((line) => [`etf-${line.id}`, `etf-${line.id}-per`]).filter((id) => $(id));
  ids.push("etf-other-net", "etf-other-os", "etf-savings-used");
  if (!anyFilled(ids)) {
    host.innerHTML = `<p class="hint">依收益分配通知書把各類金額填上。</p>`;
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
  const rows = pack.parts
    .map((part) => `<tr>
      <td>${esc(part.name)}<br><cite class="src">${esc(part.code)}・${esc(ETF_META.source)}</cite></td>
      <td>${formatTwd(part.amount)}</td>
      <td>${esc(taxPhrase(part))}</td>
      <td>${formatTwd(part.nhiResult.premium)}<br><span class="note">${esc(part.nhiResult.formula)}</span></td>
    </tr>`)
    .join("");
  const choice = pack.withEtf.choice === "separate" ? "分開計稅" : pack.withEtf.choice === "merge" ? "合併計稅" : "兩者相同";
  host.innerHTML = `<div class="scroll"><table>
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
        formula: `建議${choice}。放入這些 ETF 組成後，建議方案應納 ${formatTwd(pack.withEtf.choice === "separate" ? pack.withEtf.separate.payable : pack.withEtf.merge.payable)}；不含這些組成則為 ${formatTwd(pack.withoutEtf.choice === "separate" ? pack.withoutEtf.separate.payable : pack.withoutEtf.merge.payable)}。差額 ${formatTwd(pack.incremental)}。`,
        source: "指南 p.6、p.18、p.25",
      },
      {
        label: "補充保費合計",
        formula: formatTwd(pack.nhiTotal) + "。這筆不在所得稅裡。收益平準金、資本公積因欄位空白而沒有計入。",
        source: "指南 p.25",
      },
    ])}
    <p class="note">${esc(ETF_META.dividendNote)}</p>`;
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
    host.innerHTML = `<p class="hint">輸入贈與總額後，會比較分年與一次。</p>`;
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
    host.innerHTML = `<div class="callout ok"><strong>贈與稅 0</strong><p>${esc(GIFT_EXTRAS.spouse.text)}</p><cite class="src">${esc(GIFT_EXTRAS.spouse.source)}</cite></div>`;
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
  host.innerHTML = `<div class="callout ok"><strong>建議：${choice}${save}</strong>
    <p>分年合計 ${formatTwd(pack.annual.totalTax)}，尚未用到的免稅額 ${formatTwd(pack.annual.unused)}。一次贈與 ${formatTwd(pack.lump.totalTax)}。受贈 ${readInt("gf-donees", 1).value} 人沒有拿來倍增免稅額。</p>
    <cite class="src">指南 p.12、p.50</cite></div>
    <h3>分年</h3>
    <div class="scroll"><table class="stack"><thead><tr><th>對象</th><th>贈與</th><th>免稅額</th><th>淨額</th><th>稅額</th><th>剩餘免稅額</th></tr></thead><tbody>${annualRows}</tbody></table></div>
    <h3>一次</h3>
    <div class="scroll"><table class="stack"><thead><tr><th>對象</th><th>贈與</th><th>免稅額</th><th>淨額</th><th>稅額</th><th>公式</th></tr></thead><tbody>${lumpRows}</tbody></table></div>
    <p class="note">總額若無法整除，餘數放在最後一位贈與人、最後一年。指南 p.50 的「--」在這裡改以 0 元顯示。</p>`;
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
    host.innerHTML = `<p class="hint">輸入遺產總額後即時試算。116 年可直接用頁面上的扣除額。</p>`;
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
  host.innerHTML = estateHtml(pack, picked.table.source);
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
  return `<p class="hint">遺產稅</p><p class="money">${formatTwd(pack.tax)}</p>
    ${stepsHtml([
      { label: "遺產總額", formula: formatTwd(pack.gross), source: "含擬制遺產" },
      { label: "減項", formula: lines.join("；") || "沒有勾選扣除或排除項目", source },
      {
        label: "遺產淨額",
        formula: `${formatTwd(pack.gross)} − ${formatTwd(pack.exclusionSum)} − ${formatTwd(pack.exemption)} − ${formatTwd(pack.deductionSum)} = ${formatTwd(pack.netRaw)}；課稅淨額 ${formatTwd(pack.net)}`,
        source: "指南 p.12",
      },
      { label: "稅額", formula: pack.formula, source: "指南 p.12" },
    ])}
    ${alloc}`;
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
$("load-demo").addEventListener("click", loadDemo);
$("load-guide").addEventListener("click", loadGuide);
$("clear-all").addEventListener("click", clearAll);
$("ins-fill").addEventListener("click", fillInsurance);
$("nh-run").addEventListener("click", renderHelper);
$("nh-apply").addEventListener("click", () => {
  const net = $("nh-out").dataset.net;
  if (!net) return;
  setVal("hh-net", net);
  recalc();
});

initStatic();
recalc();
