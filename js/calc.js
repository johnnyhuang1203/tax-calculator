/**
 * 純計算。稅率與級距由呼叫端傳入（來自 params.js），這裡不寫死指南沒有的數字。
 * 金額以元為整數。稅率用 basis points：2.11% = 211，20% = 2000。
 */

export function formatTwd(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toLocaleString("en-US")} 元`;
}

export function roundDiv(numerator, denominator) {
  const neg = numerator < 0;
  const abs = Math.abs(numerator);
  const q = Math.floor(abs / denominator);
  const r = abs % denominator;
  const rounded = r === 0 ? q : r * 2 >= denominator ? q + 1 : q;
  return neg ? -rounded : rounded;
}

export function applyRate(amount, bps) {
  return roundDiv(amount * bps, 10_000);
}

export function bracketTax(amount, rateBps, quick) {
  return roundDiv(amount * rateBps - quick * 10_000, 10_000);
}

function badAmount(amount, name) {
  if (typeof amount !== "number" || !Number.isFinite(amount) || !Number.isInteger(amount) || amount < 0) {
    return { ok: false, message: `${name}需為不小於 0 的整數元` };
  }
  return null;
}

export function calcProgressive(amount, brackets, source = "") {
  const err = badAmount(amount, "課稅金額");
  if (err) return err;
  if (!brackets?.rows?.length) {
    return { ok: false, status: "missing", message: "指南未提供，待確認" };
  }
  if (amount === 0) {
    return {
      ok: true,
      tax: 0,
      rateBps: 0,
      quick: 0,
      label: "0",
      formula: "課稅金額 0，稅額 0",
      source,
    };
  }
  const row = brackets.rows.find((item) => item.upTo == null || amount <= item.upTo);
  if (!row) return { ok: false, message: "級距無法涵蓋此金額" };
  const tax = bracketTax(amount, row.rateBps, row.quick);
  const rateLabel = (row.rateBps / 100).toString().replace(/\.0$/, "");
  return {
    ok: true,
    tax,
    rateBps: row.rateBps,
    quick: row.quick,
    label: row.label,
    formula: `${formatTwd(amount)} × ${rateLabel}% − ${formatTwd(row.quick)} = ${formatTwd(tax)}`,
    source,
  };
}

/** 達門檻則全數計入；未達則全數不計入。 */
export function includableOverseas(amount, threshold) {
  const err = badAmount(amount, "海外所得");
  if (err) return err;
  if (threshold == null) return { ok: false, status: "missing", message: "指南未提供，待確認" };
  if (amount >= threshold) {
    return {
      ok: true,
      included: amount,
      formula: `${formatTwd(amount)} ≥ ${formatTwd(threshold)}，全數計入基本所得額`,
    };
  }
  return {
    ok: true,
    included: 0,
    formula: `${formatTwd(amount)} 未達 ${formatTwd(threshold)}，全數不計入基本所得額`,
  };
}

/** 死亡給付扣除指南所列每戶金額後的餘額。已課遺產稅或贈與稅則不再計入。 */
export function includableInsurance(gross, exclusion, alreadyTaxed) {
  const err = badAmount(gross, "保險給付");
  if (err) return err;
  if (alreadyTaxed) {
    return { ok: true, included: 0, formula: "已課遺產稅或贈與稅，不再計入基本所得額（指南 p.28、p.31）" };
  }
  if (exclusion == null) return { ok: false, status: "missing", message: "指南未提供，待確認" };
  const included = Math.max(0, gross - exclusion);
  return {
    ok: true,
    included,
    formula: `max(0, ${formatTwd(gross)} − ${formatTwd(exclusion)}) = ${formatTwd(included)}`,
  };
}

export function dividendCreditAmount(dividend, creditBps, cap) {
  const raw = applyRate(dividend, creditBps);
  const credit = Math.min(raw, cap);
  return {
    raw,
    credit,
    capped: raw > cap,
    formula: cappedFormula(dividend, creditBps, raw, cap, credit),
  };
}

function cappedFormula(dividend, creditBps, raw, cap, credit) {
  const rate = (creditBps / 100).toString();
  const base = `${formatTwd(dividend)} × ${rate}% = ${formatTwd(raw)}`;
  if (raw > cap) return `${base}，每戶上限 ${formatTwd(cap)}，可抵減 ${formatTwd(credit)}`;
  return `${base}，未超過每戶上限 ${formatTwd(cap)}，可抵減 ${formatTwd(credit)}`;
}

function buildBasic({ netIncluded, addons, separateDividend, deduction }) {
  const basicIncome = netIncluded + addons + separateDividend;
  const after = basicIncome - deduction;
  const base = Math.max(0, after);
  return { basicIncome, after, base };
}

/**
 * 一般所得稅額與所得基本稅額，並比較股利合併／分開。
 * netExDividend 不含這筆要比較的股利。合併時股利進入綜合所得淨額；
 * 分開時股利以 28% 另計，並加進基本所得額。兩種做法的基本所得額合計相同。
 */
export function calcHousehold(input) {
  const names = [
    ["netExDividend", "綜合所得淨額"],
    ["dividend", "股利或盈餘"],
    ["overseas", "海外所得"],
    ["insurance", "特定保險給付"],
    ["unlisted", "未上市櫃等交易所得"],
    ["noncashDonation", "非現金捐贈"],
    ["investmentCredit", "投資抵減稅額"],
    ["foreignTaxCredit", "海外已繳稅可扣抵額"],
  ];
  for (const [key, label] of names) {
    const err = badAmount(input[key] ?? 0, label);
    if (err) return err;
  }
  const rules = input.rules;
  if (!rules?.brackets?.rows || rules.amtDeduction == null || rules.amtRateBps == null) {
    return { ok: false, status: "missing", message: "指南未提供，待確認" };
  }

  const netExDividend = input.netExDividend ?? 0;
  const dividend = input.dividend ?? 0;
  const overseas = includableOverseas(input.overseas ?? 0, rules.overseasThreshold);
  if (!overseas.ok) return overseas;

  const addons =
    (input.insurance ?? 0) +
    (input.unlisted ?? 0) +
    overseas.included +
    (input.noncashDonation ?? 0);

  const mergedNet = netExDividend + dividend;
  const basicMerged = buildBasic({
    netIncluded: mergedNet,
    addons,
    separateDividend: 0,
    deduction: rules.amtDeduction,
  });
  const basicSeparate = buildBasic({
    netIncluded: netExDividend,
    addons,
    separateDividend: dividend,
    deduction: rules.amtDeduction,
  });

  const basicTaxBeforeCredit = applyRate(basicMerged.base, rules.amtRateBps);
  const foreign = input.foreignTaxCredit ?? 0;
  const basicTax = Math.max(0, basicTaxBeforeCredit - foreign);
  const credit = dividendCreditAmount(dividend, rules.dividendCreditBps, rules.dividendCreditCap);
  const separateTax = applyRate(dividend, rules.dividendSeparateBps);
  const investment = input.investmentCredit ?? 0;

  const merge = finishMethod({
    id: "merge",
    net: mergedNet,
    credit: credit.credit,
    separateTax: 0,
    basicTax,
    investment,
    brackets: rules.brackets,
    source: rules.bracketSource,
  });
  const separate = finishMethod({
    id: "separate",
    net: netExDividend,
    credit: 0,
    separateTax,
    basicTax,
    investment,
    brackets: rules.brackets,
    source: rules.bracketSource,
  });
  if (!merge.ok) return merge;
  if (!separate.ok) return separate;

  let choice = "same";
  if (merge.payable < separate.payable) choice = "merge";
  else if (separate.payable < merge.payable) choice = "separate";

  const basicSame = basicMerged.basicIncome === basicSeparate.basicIncome;

  return {
    ok: true,
    overseas,
    addons,
    basicIncome: basicMerged.basicIncome,
    basicSame,
    basicDetail: {
      merged: basicMerged,
      separate: basicSeparate,
      deduction: rules.amtDeduction,
      base: basicMerged.base,
      rateBps: rules.amtRateBps,
      beforeCredit: basicTaxBeforeCredit,
      foreign,
      basicTax,
    },
    credit,
    separateTax,
    merge,
    separate,
    choice,
    difference: Math.abs(merge.payable - separate.payable),
  };
}

function finishMethod({ id, net, credit, separateTax, basicTax, investment, brackets, source }) {
  const prog = calcProgressive(net, brackets, source);
  if (!prog.ok) return prog;
  const generalRaw = prog.tax - credit + separateTax - investment;
  const generalTax = Math.max(0, generalRaw);
  const payable = Math.max(generalTax, basicTax);
  const surcharge = Math.max(0, basicTax - generalTax);
  return {
    ok: true,
    id,
    net,
    progressive: prog,
    credit,
    separateTax,
    investment,
    generalRaw,
    generalTax,
    basicTax,
    payable,
    surcharge,
    binding: basicTax > generalTax ? "basic" : "general",
  };
}

export function calcNhi({ base, perPayment, applicable, rateBps, threshold, manualCap }) {
  const err = badAmount(base, "給付金額");
  if (err) return err;
  if (!applicable) {
    return { ok: true, premium: 0, formula: "這類給付指南未列為應扣補充保費，金額 0" };
  }
  if (rateBps == null || threshold == null) {
    return { ok: false, status: "missing", message: "指南未提供，待確認" };
  }
  const payment = perPayment == null ? base : perPayment;
  const payErr = badAmount(payment, "單次給付");
  if (payErr) return payErr;
  if (payment < threshold) {
    return {
      ok: true,
      premium: 0,
      formula: `單次給付 ${formatTwd(payment)} 未達 ${formatTwd(threshold)}，補充保費 0`,
      capNote: null,
    };
  }
  let premium = applyRate(base, rateBps);
  const rate = (rateBps / 100).toFixed(2);
  let formula = `${formatTwd(base)} × ${rate}% = ${formatTwd(premium)}`;
  let capNote = "指南未提供單次或全年上限，此處未設上限";
  if (manualCap != null) {
    const capErr = badAmount(manualCap, "手動上限");
    if (capErr) return capErr;
    const before = premium;
    premium = Math.min(premium, manualCap);
    formula = `${formula}；手動上限 ${formatTwd(manualCap)}（不是指南數字），取較低者 ${formatTwd(premium)}（原計算 ${formatTwd(before)}）`;
    capNote = "已套用手動上限";
  }
  return { ok: true, premium, formula, capNote };
}

export function calcEtf(input) {
  const lines = input.lines ?? [];
  const defs = input.definitions ?? [];
  const byId = Object.fromEntries(lines.map((line) => [line.id, line]));
  const amountOf = (id) => {
    const raw = byId[id]?.amount ?? 0;
    const err = badAmount(raw, id);
    return err ? err : raw;
  };

  const parts = [];
  let nhiTotal = 0;
  for (const def of defs) {
    const amount = amountOf(def.id);
    if (amount && typeof amount === "object") return amount;
    const per = byId[def.id]?.perPayment;
    let nhi;
    if (def.nhi === "yes") {
      nhi = calcNhi({
        base: amount,
        perPayment: per == null || per === "" ? amount : per,
        applicable: true,
        rateBps: input.nhiRateBps,
        threshold: input.nhiThreshold,
        manualCap: input.nhiManualCap ?? null,
      });
    } else if (def.nhi === "no") {
      nhi = { ok: true, premium: 0, formula: "指南標示不扣補充保費" };
    } else {
      nhi = { ok: true, premium: 0, formula: "指南此欄空白，不自動計入補充保費", unspecified: true };
    }
    if (!nhi.ok) return nhi;
    nhiTotal += nhi.premium;
    parts.push({ ...def, amount, nhiResult: nhi });
  }

  const savingsCap = input.savingsCap;
  if (savingsCap == null) return { ok: false, status: "missing", message: "指南未提供，待確認" };
  const used = input.savingsAlreadyUsed ?? 0;
  const usedErr = badAmount(used, "已使用儲蓄扣除額");
  if (usedErr) return usedErr;
  const remaining = Math.max(0, savingsCap - used);
  const interest5a = parts.find((p) => p.id === "int5a")?.amount ?? 0;
  const savingsDeduction = Math.min(interest5a, remaining);
  const taxable5a = interest5a - savingsDeduction;

  const sumTax = (tax) => parts.filter((p) => p.tax === tax).reduce((s, p) => s + p.amount, 0);
  const regularAdd = taxable5a + sumTax("regular");
  const overseasAdd = sumTax("overseas");
  const dividend = parts.find((p) => p.id === "div54c")?.amount ?? 0;
  const interest5b = parts.find((p) => p.id === "int5b")?.amount ?? 0;

  const ctx = input.context ?? {};
  const baseInput = {
    insurance: ctx.insurance ?? 0,
    unlisted: ctx.unlisted ?? 0,
    noncashDonation: ctx.noncashDonation ?? 0,
    investmentCredit: ctx.investmentCredit ?? 0,
    foreignTaxCredit: ctx.foreignTaxCredit ?? 0,
    rules: input.rules,
  };
  const withEtf = calcHousehold({
    ...baseInput,
    netExDividend: (ctx.otherNetIncome ?? 0) + regularAdd,
    dividend,
    overseas: (ctx.otherOverseas ?? 0) + overseasAdd,
  });
  if (!withEtf.ok) return withEtf;
  const withoutEtf = calcHousehold({
    ...baseInput,
    netExDividend: ctx.otherNetIncome ?? 0,
    dividend: 0,
    overseas: ctx.otherOverseas ?? 0,
  });
  if (!withoutEtf.ok) return withoutEtf;

  const chosen = (pack) => (pack.choice === "separate" ? pack.separate : pack.merge);
  const incremental = chosen(withEtf).payable - chosen(withoutEtf).payable;

  return {
    ok: true,
    parts,
    nhiTotal,
    savingsDeduction,
    savingsRemainingBefore: remaining,
    taxable5a,
    regularAdd,
    overseasAdd,
    dividend,
    interest5b,
    withEtf,
    withoutEtf,
    incremental,
  };
}

export function calcGiftOnNet(net, brackets) {
  if (net <= 0) {
    return { ok: true, tax: 0, net, formula: `贈與淨額 ${formatTwd(net)}，未達課稅，稅額 0` };
  }
  return calcProgressive(net, brackets, brackets?.source ?? "");
}

/**
 * 單一贈與人、各年金額自定。
 * 免稅額每年一份；extraFirstYear 只加在第 1 年。
 */
export function calcGiftSeries({ yearlyAmounts, brackets, annualExemption, extraFirstYear = 0, deductionEachYear = 0 }) {
  if (!brackets?.rows || annualExemption == null) {
    return { ok: false, status: "missing", message: "指南未提供，待確認" };
  }
  const extraErr = badAmount(extraFirstYear, "額外免稅額");
  if (extraErr) return extraErr;
  const dedErr = badAmount(deductionEachYear, "扣除額");
  if (dedErr) return dedErr;
  const rows = [];
  let totalTax = 0;
  let unused = 0;
  for (let index = 0; index < yearlyAmounts.length; index += 1) {
    const amount = yearlyAmounts[index];
    const err = badAmount(amount, "贈與金額");
    if (err) return err;
    const exemption = annualExemption + (index === 0 ? extraFirstYear : 0);
    const net = amount - exemption - deductionEachYear;
    const taxed = calcGiftOnNet(net, brackets);
    if (!taxed.ok) return taxed;
    const left = Math.max(0, exemption - amount);
    unused += left;
    totalTax += taxed.tax;
    rows.push({
      year: index + 1,
      amount,
      exemption,
      deduction: deductionEachYear,
      net,
      tax: taxed.tax,
      unused: left,
      formula: taxed.formula,
      rateBps: taxed.rateBps ?? 0,
      label: taxed.label ?? "",
    });
  }
  return { ok: true, rows, totalTax, unused };
}

export function compareGiftPlans(input) {
  if (input.spouseGift) {
    return {
      ok: true,
      spouseGift: true,
      choice: "same",
      difference: 0,
      annual: { totalTax: 0, unused: 0, rows: [] },
      lump: { totalTax: 0, tax: 0 },
      note: "配偶互贈免稅",
    };
  }
  if (!input.brackets?.rows || input.annualExemption == null) {
    return { ok: false, status: "missing", message: "指南未提供，待確認" };
  }
  const totalErr = badAmount(input.total, "贈與總額");
  if (totalErr) return totalErr;
  const years = input.years;
  const donors = input.donors;
  if (!Number.isInteger(years) || years < 1 || years > 30) {
    return { ok: false, message: "年數需為 1 到 30 的整數" };
  }
  if (!Number.isInteger(donors) || donors < 1 || donors > 20) {
    return { ok: false, message: "贈與人數需為 1 到 20 的整數" };
  }

  const donorShares = splitAmount(input.total, donors);
  const annualRows = [];
  let annualTax = 0;
  let annualUnused = 0;
  for (let donor = 0; donor < donors; donor += 1) {
    const yearly = splitAmount(donorShares[donor], years);
    const series = calcGiftSeries({
      yearlyAmounts: yearly,
      brackets: input.brackets,
      annualExemption: input.annualExemption,
      extraFirstYear: input.extraPerDonor ?? 0,
      deductionEachYear: input.deductionPerDonorYear ?? 0,
    });
    if (!series.ok) return series;
    annualTax += series.totalTax;
    annualUnused += series.unused;
    series.rows.forEach((row) => annualRows.push({ donor: donor + 1, ...row }));
  }

  let lumpTax = 0;
  const lumpRows = [];
  for (let donor = 0; donor < donors; donor += 1) {
    const amount = donorShares[donor];
    const exemption = input.annualExemption + (input.extraPerDonor ?? 0);
    const deduction = input.deductionLumpPerDonor ?? 0;
    const net = amount - exemption - deduction;
    const taxed = calcGiftOnNet(net, input.brackets);
    if (!taxed.ok) return taxed;
    lumpTax += taxed.tax;
    lumpRows.push({
      donor: donor + 1,
      amount,
      exemption,
      deduction,
      net,
      tax: taxed.tax,
      formula: taxed.formula,
      label: taxed.label,
    });
  }

  let choice = "same";
  if (annualTax < lumpTax) choice = "annual";
  else if (lumpTax < annualTax) choice = "lump";

  return {
    ok: true,
    spouseGift: false,
    donorShares,
    doneesIgnored: input.donees ?? 0,
    annual: { totalTax: annualTax, unused: annualUnused, rows: annualRows },
    lump: { totalTax: lumpTax, rows: lumpRows },
    choice,
    difference: Math.abs(annualTax - lumpTax),
  };
}

function splitAmount(total, parts) {
  const base = Math.floor(total / parts);
  const rem = total - base * parts;
  const shares = Array(parts).fill(base);
  shares[parts - 1] += rem;
  return shares;
}

export function calcEstate(input) {
  const table = input.table;
  const exemption = typeof table?.exemption === "number" ? table.exemption : table?.exemption?.value;
  if (!table?.rows || exemption == null) {
    return { ok: false, status: "missing", message: "指南未提供，待確認" };
  }
  const grossErr = badAmount(input.owned ?? 0, "遺產");
  if (grossErr) return grossErr;
  const fictErr = badAmount(input.fictional ?? 0, "擬制遺產");
  if (fictErr) return fictErr;

  const flags = input.flags ?? {};
  const counts = input.counts ?? {};
  const exclusions = [];
  if (flags.appliances) exclusions.push({ label: table.exclusions.appliances.label, amount: table.exclusions.appliances.value });
  if (flags.tools) exclusions.push({ label: table.exclusions.tools.label, amount: table.exclusions.tools.value });

  const deductions = [];
  const addCount = (count, each, label, minorYears = 0, minorEach = 0) => {
    const n = count ?? 0;
    const y = minorYears ?? 0;
    if (!Number.isInteger(n) || n < 0 || !Number.isInteger(y) || y < 0) {
      return { ok: false, message: `${label}的人數或年數不正確` };
    }
    if (n > 0) deductions.push({ label: `${label} × ${n}`, amount: each * n });
    if (y > 0) deductions.push({ label: `${label}之未成年加扣 × ${y} 年`, amount: minorEach * y });
    return null;
  };

  if (flags.spouse) deductions.push({ label: table.deductions.spouse.label, amount: table.deductions.spouse.value });
  const linealErr = addCount(
    counts.lineal,
    table.deductions.lineal.value,
    "直系血親卑親屬",
    counts.linealMinorYears,
    table.deductions.minorPerYear.value,
  );
  if (linealErr) return linealErr;
  const parentErr = addCount(counts.parents, table.deductions.parent.value, "父母");
  if (parentErr) return parentErr;
  const disErr = addCount(counts.disability, table.deductions.disability.value, "重度以上身心障礙");
  if (disErr) return disErr;
  const sibErr = addCount(
    counts.siblings,
    table.deductions.sibling.value,
    "兄弟姊妹、祖父母",
    counts.siblingMinorYears,
    table.deductions.minorPerYear.value,
  );
  if (sibErr) return sibErr;
  if (flags.funeral) deductions.push({ label: table.deductions.funeral.label, amount: table.deductions.funeral.value });

  const residual = input.residualClaim ?? 0;
  const other = input.otherDeduction ?? 0;
  const resErr = badAmount(residual, "剩餘財產差額分配請求權");
  if (resErr) return resErr;
  const otherErr = badAmount(other, "其他扣除額");
  if (otherErr) return otherErr;
  if (residual > 0) deductions.push({ label: "剩餘財產差額分配請求權（手動）", amount: residual });
  if (other > 0) deductions.push({ label: "其他扣除額（手動）", amount: other });

  const exclusionSum = exclusions.reduce((s, item) => s + item.amount, 0);
  const deductionSum = deductions.reduce((s, item) => s + item.amount, 0);
  const gross = (input.owned ?? 0) + (input.fictional ?? 0);
  const netRaw = gross - exclusionSum - exemption - deductionSum;
  const net = Math.max(0, netRaw);
  const taxed = calcProgressive(net, table, table.source);
  if (!taxed.ok) return taxed;

  let allocation = null;
  if ((input.fictional ?? 0) > 0 && gross > 0 && taxed.tax > 0) {
    const fictionalTax = roundDiv(taxed.tax * input.fictional, gross);
    allocation = {
      fictionalTax,
      otherTax: taxed.tax - fictionalTax,
      formula: `${formatTwd(taxed.tax)} × ${formatTwd(input.fictional)} ÷ ${formatTwd(gross)} = ${formatTwd(fictionalTax)}`,
    };
  }

  return {
    ok: true,
    gross,
    exclusions,
    exclusionSum,
    deductions,
    deductionSum,
    exemption,
    netRaw,
    net,
    tax: taxed.tax,
    formula: taxed.formula,
    label: taxed.label,
    rateBps: taxed.rateBps,
    quick: taxed.quick,
    allocation,
  };
}

/** 基本生活費差額。perCapita 為 null 時停用。 */
export function basicLivingDifference({ people, perCapita, exemption, generalDeduction, specialExcludingSalaryAndLoss }) {
  if (!Number.isInteger(people) || people < 0) return { ok: false, message: "人數不正確" };
  for (const [value, name] of [
    [exemption, "免稅額"],
    [generalDeduction, "一般扣除額"],
    [specialExcludingSalaryAndLoss, "特別扣除額"],
  ]) {
    const err = badAmount(value, name);
    if (err) return err;
  }
  if (perCapita == null) {
    return { ok: false, status: "missing", message: "指南未提供，待確認" };
  }
  const err = badAmount(perCapita, "基本生活費每人金額");
  if (err) return err;
  const total = perCapita * people;
  const compared = exemption + generalDeduction + specialExcludingSalaryAndLoss;
  const raw = total - compared;
  const difference = Math.max(0, raw);
  return {
    ok: true,
    total,
    compared,
    raw,
    difference,
    formula: `max(0, ${formatTwd(perCapita)} × ${people} − ${formatTwd(compared)}) = ${formatTwd(difference)}`,
  };
}

export function estimateNetIncome(input) {
  const grossErr = badAmount(input.gross, "綜合所得總額");
  if (grossErr) return grossErr;
  const a = input.amounts;
  const exemption =
    input.generalPeople * a.generalExemption + input.higherPeople * a.higherExemption;
  let general = 0;
  if (input.standardMode === "single") general = a.standardSingle;
  else if (input.standardMode === "married") general = a.standardMarried;
  else if (input.standardMode === "itemized") {
    const err = badAmount(input.itemized ?? 0, "列舉扣除額");
    if (err) return err;
    general = input.itemized ?? 0;
  } else if (input.standardMode === "none") general = 0;
  else return { ok: false, message: "請選擇一般扣除額" };

  const salary = input.salaryOverride != null ? input.salaryOverride : input.salaryPeople * a.salaryCap;
  const salaryErr = badAmount(salary, "薪資扣除");
  if (salaryErr) return salaryErr;

  const propertyIncome = input.propertyIncome ?? 0;
  const propertyLoss = input.propertyLoss ?? 0;
  const piErr = badAmount(propertyIncome, "財產交易所得");
  if (piErr) return piErr;
  const plErr = badAmount(propertyLoss, "財產交易損失");
  if (plErr) return plErr;
  const propertyDeduct = Math.min(propertyLoss, propertyIncome);

  const savingsInterest = input.savingsInterest ?? 0;
  const siErr = badAmount(savingsInterest, "儲蓄利息");
  if (siErr) return siErr;
  const savings = Math.min(savingsInterest, a.savingsCap);

  const tuition = (input.tuitionPeople ?? 0) * a.educationCap;
  const first = Math.min(input.preschoolFirst ?? 0, 1);
  const next = input.preschoolNext ?? 0;
  const preschool = first * a.preschoolFirst + next * a.preschoolNext;
  const ltc = input.applyLtc ? (input.ltcPeople ?? 0) * a.longTermCare : 0;
  const disability = (input.disabilityPeople ?? 0) * a.disability;
  let rent = 0;
  if (input.applyRent) {
    const rentErr = badAmount(input.rent ?? 0, "房屋租金");
    if (rentErr) return rentErr;
    rent = Math.min(input.rent ?? 0, a.rentCap);
  }

  const specialAll = salary + propertyDeduct + savings + tuition + preschool + ltc + disability + rent;
  const specialForLiving = savings + tuition + preschool + ltc + disability + rent;

  const living = basicLivingDifference({
    people: input.livingPeople ?? 0,
    perCapita: input.perCapita,
    exemption,
    generalDeduction: general,
    specialExcludingSalaryAndLoss: specialForLiving,
  });

  const subtotal = exemption + general + specialAll;
  if (!living.ok) {
    return {
      ok: false,
      status: living.status ?? "error",
      message: living.message,
      partialNetWithoutLiving: Math.max(0, input.gross - subtotal),
      exemption,
      general,
      specialAll,
      propertyDeduct,
      savings,
    };
  }

  const net = Math.max(0, input.gross - subtotal - living.difference);
  return {
    ok: true,
    net,
    exemption,
    general,
    salary,
    propertyDeduct,
    savings,
    tuition,
    preschool,
    ltc,
    disability,
    rent,
    specialAll,
    specialForLiving,
    living,
  };
}

/** 供介面與測試共用的所得稅規則包。缺值保持 null。 */
export function rulesFromAmounts(amounts) {
  return {
    brackets: amounts.brackets,
    bracketSource: amounts.bracketSource,
    amtDeduction: amounts.amtDeduction,
    amtRateBps: amounts.amtRateBps,
    overseasThreshold: amounts.overseasThreshold,
    dividendCreditBps: amounts.dividendCreditBps,
    dividendCreditCap: amounts.dividendCreditCap,
    dividendSeparateBps: amounts.dividendSeparateBps,
  };
}
