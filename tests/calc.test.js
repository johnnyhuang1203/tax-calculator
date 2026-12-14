import test from "node:test";
import assert from "node:assert/strict";
import {
  AMT,
  DEDUCTIONS,
  DIVIDEND,
  ESTATE_115,
  ESTATE_116,
  ETF_LINES,
  GIFT_115,
  GIFT_116,
  INCOME_BRACKETS,
  NHI,
  buildParameterTable,
} from "../js/params.js";
import {
  applyRate,
  basicLivingDifference,
  bracketTax,
  calcEstate,
  calcEtf,
  calcGiftSeries,
  calcHousehold,
  calcNhi,
  calcProgressive,
  compareGiftPlans,
  includableInsurance,
  includableOverseas,
  rulesFromAmounts,
} from "../js/calc.js";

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

const blankHousehold = {
  netExDividend: 0,
  dividend: 0,
  overseas: 0,
  insurance: 0,
  unlisted: 0,
  noncashDonation: 0,
  investmentCredit: 0,
  foreignTaxCredit: 0,
  rules,
};

test("綜所稅級距在交界兩邊公式相同（手算，驗證 p.7 累進差額）", () => {
  const checks = [
    [610_000, 30_500],
    [1_380_000, 122_900],
    [2_770_000, 400_900],
    [5_190_000, 1_126_900],
  ];
  for (const [amount, expected] of checks) {
    const tax = calcProgressive(amount, INCOME_BRACKETS);
    assert.equal(tax.ok, true);
    assert.equal(tax.tax, expected);
  }
  const rows = INCOME_BRACKETS.rows;
  for (let i = 0; i < rows.length - 1; i += 1) {
    const at = rows[i].upTo;
    const lower = bracketTax(at, rows[i].rateBps, rows[i].quick);
    const upper = bracketTax(at, rows[i + 1].rateBps, rows[i + 1].quick);
    assert.equal(lower, upper);
  }
});

test("指南 p.20：股利 1,000 萬分開計稅 28% = 280 萬", () => {
  const pack = calcHousehold({ ...blankHousehold, dividend: 10_000_000 });
  assert.equal(pack.ok, true);
  assert.equal(pack.separate.separateTax, 2_800_000);
  assert.equal(pack.separate.generalTax, 2_800_000);
  assert.equal(pack.credit.raw, 850_000);
  assert.equal(pack.credit.credit, 80_000);
  assert.equal(pack.merge.generalTax, 2_970_900);
  assert.equal(pack.choice, "separate");
  assert.equal(pack.difference, 170_900);
  assert.equal(pack.basicSame, true);
});

test("股利 50 萬、無其他所得：合併計稅可抵減後一般稅額為 0（手算）", () => {
  const pack = calcHousehold({ ...blankHousehold, dividend: 500_000 });
  assert.equal(pack.merge.progressive.tax, 25_000);
  assert.equal(pack.credit.credit, 42_500);
  assert.equal(pack.merge.generalTax, 0);
  assert.equal(pack.separate.generalTax, 140_000);
  assert.equal(pack.choice, "merge");
});

test("海外所得未達 100 萬不計入、達到則全數計入（指南 p.18 註 1；門檻案例為手算）", () => {
  assert.equal(includableOverseas(999_999, AMT.overseasThreshold.value).included, 0);
  assert.equal(includableOverseas(1_000_000, AMT.overseasThreshold.value).included, 1_000_000);
  const below = calcHousehold({ ...blankHousehold, overseas: 999_999 });
  assert.equal(below.overseas.included, 0);
  assert.equal(below.basicDetail.basicTax, 0);
  const above = calcHousehold({ ...blankHousehold, netExDividend: 0, overseas: 20_000_000 });
  assert.equal(above.basicDetail.base, 12_500_000);
  assert.equal(above.basicDetail.basicTax, 2_500_000);
  assert.equal(above.merge.generalTax, 0);
  assert.equal(above.merge.payable, 2_500_000);
  assert.equal(above.merge.surcharge, 2_500_000);
});

test("基本稅額低於一般稅額時應補繳為 0（手算）", () => {
  const pack = calcHousehold({ ...blankHousehold, netExDividend: 2_000_000, overseas: 1_500_000 });
  assert.equal(pack.merge.progressive.tax, 246_900);
  assert.equal(pack.basicIncome, 3_500_000);
  assert.equal(pack.basicDetail.basicTax, 0);
  assert.equal(pack.merge.payable, 246_900);
  assert.equal(pack.merge.surcharge, 0);
});

test("海外已繳稅扣抵基本稅額，餘額不低於 0（p.9 只說可扣抵，限額公式指南未列）", () => {
  const pack = calcHousehold({
    ...blankHousehold,
    overseas: 20_000_000,
    foreignTaxCredit: 100_000,
  });
  assert.equal(pack.basicDetail.beforeCredit, 2_500_000);
  assert.equal(pack.basicDetail.basicTax, 2_400_000);
  const wiped = calcHousehold({
    ...blankHousehold,
    overseas: 20_000_000,
    foreignTaxCredit: 9_000_000,
  });
  assert.equal(wiped.basicDetail.basicTax, 0);
});

test("保險死亡給付扣除 3,740 萬；已課遺贈稅不再計入（指南 p.28）", () => {
  const exclusion = AMT.insuranceExclusion.value;
  assert.equal(exclusion, 37_400_000);
  assert.equal(includableInsurance(40_000_000, exclusion, false).included, 2_600_000);
  assert.equal(includableInsurance(10_000_000, exclusion, false).included, 0);
  assert.equal(includableInsurance(100_000_000, exclusion, true).included, 0);
});

test("指南 p.50 分年贈與：每年 600 萬、5 年，總稅 163.5 萬、可用免稅額 0", () => {
  const series = calcGiftSeries({
    yearlyAmounts: [6_000_000, 6_000_000, 6_000_000, 6_000_000, 6_000_000],
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
  });
  assert.equal(series.totalTax, 1_635_000);
  assert.equal(series.unused, 0);
  assert.equal(series.rows[0].tax, 327_000);
});

test("指南 p.50 信託孳息：第 1 年 820 萬、其後 4 年無贈與，稅 54.7 萬、可用免稅額 1,092 萬", () => {
  const series = calcGiftSeries({
    yearlyAmounts: [8_200_000, 0, 0, 0, 0],
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
  });
  assert.equal(series.totalTax, 547_000);
  assert.equal(series.unused, 10_920_000);
  assert.equal(series.rows[0].net, 5_470_000);
});

test("分年贈與與一次贈與比較，以及兩位贈與人各自有免稅額（延伸手算）", () => {
  const compared = compareGiftPlans({
    total: 30_000_000,
    years: 5,
    donors: 1,
    donees: 3,
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
  });
  assert.equal(compared.annual.totalTax, 1_635_000);
  assert.equal(compared.lump.totalTax, 2_727_000);
  assert.equal(compared.choice, "annual");
  const two = compareGiftPlans({
    total: 12_000_000,
    years: 1,
    donors: 2,
    donees: 5,
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
  });
  assert.equal(two.lump.totalTax, 654_000);
  const wedding = compareGiftPlans({
    total: 6_000_000,
    years: 1,
    donors: 1,
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
    extraPerDonor: 1_000_000,
  });
  assert.equal(wedding.lump.totalTax, 227_000);
});

test("贈與稅較高級距公式（手算，指南無此金額算例）", () => {
  const mid = calcGiftSeries({
    yearlyAmounts: [40_000_000],
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
  });
  assert.equal(mid.rows[0].net, 37_270_000);
  assert.equal(mid.totalTax, 4_185_000);
  const top = calcGiftSeries({
    yearlyAmounts: [62_730_000],
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
  });
  assert.equal(top.rows[0].net, 60_000_000);
  assert.equal(top.totalTax, 7_784_000);
});

test("115 年度贈與稅參數缺失時停用", () => {
  const stopped = compareGiftPlans({
    total: 1_000_000,
    years: 1,
    donors: 1,
    brackets: GIFT_115,
    annualExemption: GIFT_115.exemption.value,
  });
  assert.equal(stopped.ok, false);
  assert.equal(stopped.status, "missing");
});

test("配偶互贈免稅（指南 p.16）", () => {
  const pack = compareGiftPlans({
    total: 50_000_000,
    years: 1,
    donors: 1,
    brackets: GIFT_116,
    annualExemption: GIFT_116.exemption.value,
    spouseGift: true,
  });
  assert.equal(pack.annual.totalTax, 0);
  assert.equal(pack.lump.totalTax, 0);
});

test("指南 p.13：單身 1,630 萬、頂客 2,183 萬、一家四口 2,295 萬才開始有淨額", () => {
  const base = { table: ESTATE_116, fictional: 0, residualClaim: 0, otherDeduction: 0, counts: {} };
  const single = calcEstate({ ...base, owned: 16_300_000, flags: { funeral: true } });
  assert.equal(single.net, 0);
  assert.equal(single.tax, 0);
  const dink = calcEstate({ ...base, owned: 21_830_000, flags: { funeral: true, spouse: true } });
  assert.equal(dink.net, 0);
  const family = calcEstate({
    ...base,
    owned: 22_950_000,
    flags: { funeral: true, spouse: true },
    counts: { lineal: 2, linealMinorYears: 0 },
  });
  assert.equal(family.net, 0);
  assert.equal(ESTATE_116.examples.single, 16_300_000);
  assert.equal(ESTATE_116.examples.dink, 21_830_000);
  assert.equal(ESTATE_116.examples.family4, 22_950_000);
});

test("指南 p.14 修法前案例：遺產淨額 1,955 萬、稅額 195.5 萬", () => {
  const pack = calcEstate({
    table: ESTATE_116,
    owned: 40_000_000,
    fictional: 10_000_000,
    flags: { funeral: true, spouse: true },
    counts: { lineal: 2, linealMinorYears: 0 },
    residualClaim: 7_500_000,
    otherDeduction: 0,
  });
  assert.equal(pack.net, 19_550_000);
  assert.equal(pack.tax, 1_955_000);
  assert.equal(pack.exemption + pack.deductionSum, 14_920_000 + 15_530_000);
});

test("指南 p.15 修法後案例：稅額 145.5 萬，擬制遺產分單 29.1 萬", () => {
  const pack = calcEstate({
    table: ESTATE_116,
    owned: 40_000_000,
    fictional: 10_000_000,
    flags: { funeral: true, spouse: true },
    counts: { lineal: 2 },
    residualClaim: 12_500_000,
    otherDeduction: 0,
  });
  assert.equal(pack.net, 14_550_000);
  assert.equal(pack.tax, 1_455_000);
  assert.equal(pack.allocation.fictionalTax, 291_000);
  assert.equal(pack.allocation.otherTax, 1_164_000);
});

test("遺產稅較高級距（手算）", () => {
  const mid = calcProgressive(80_000_000, ESTATE_116);
  assert.equal(mid.tax, 9_189_500);
  const top = calcProgressive(120_000_000, ESTATE_116);
  assert.equal(top.tax, 15_568_500);
});

test("115 年度遺產稅參數缺失時停用", () => {
  const stopped = calcEstate({
    table: ESTATE_115,
    owned: 10_000_000,
    fictional: 0,
    flags: {},
    counts: {},
  });
  assert.equal(stopped.ok, false);
  assert.equal(stopped.status, "missing");
});

test("補充保費：未達 2 萬為 0，達到則全額乘 2.11%，指南無上限（手算）", () => {
  const below = calcNhi({
    base: 19_999,
    perPayment: 19_999,
    applicable: true,
    rateBps: NHI.rateBps.value,
    threshold: NHI.threshold.value,
  });
  assert.equal(below.premium, 0);
  const edge = calcNhi({
    base: 20_000,
    perPayment: 20_000,
    applicable: true,
    rateBps: NHI.rateBps.value,
    threshold: NHI.threshold.value,
  });
  assert.equal(edge.premium, 422);
  const typical = calcNhi({
    base: 100_000,
    applicable: true,
    rateBps: NHI.rateBps.value,
    threshold: NHI.threshold.value,
  });
  assert.equal(typical.premium, 2_110);
  const large = calcNhi({
    base: 10_000_000,
    applicable: true,
    rateBps: NHI.rateBps.value,
    threshold: NHI.threshold.value,
  });
  assert.equal(large.premium, 211_000);
  assert.match(large.capNote, /未設上限/);
  const capped = calcNhi({
    base: 100_000,
    applicable: true,
    rateBps: NHI.rateBps.value,
    threshold: NHI.threshold.value,
    manualCap: 1_000,
  });
  assert.equal(capped.premium, 1_000);
  const overseas = calcNhi({
    base: 500_000,
    applicable: false,
    rateBps: NHI.rateBps.value,
    threshold: NHI.threshold.value,
  });
  assert.equal(overseas.premium, 0);
});

test("ETF：5A 先扣儲蓄扣除額、5B 不自動課稅、平準金不課補充保費、海外計入基本稅額", () => {
  const lines = ETF_LINES.map((def) => ({ id: def.id, amount: 0 }));
  const set = (id, amount) => {
    lines.find((line) => line.id === id).amount = amount;
  };
  set("int5a", 300_000);
  set("int5b", 80_000);
  set("stabilizer", 50_000);
  set("os73", 10_000_000);
  const pack = calcEtf({
    lines,
    definitions: ETF_LINES,
    savingsCap: DEDUCTIONS.savingsCap.value,
    savingsAlreadyUsed: 0,
    nhiRateBps: NHI.rateBps.value,
    nhiThreshold: NHI.threshold.value,
    rules,
    context: { otherNetIncome: 0, otherOverseas: 0 },
  });
  assert.equal(pack.ok, true);
  assert.equal(pack.savingsDeduction, 270_000);
  assert.equal(pack.taxable5a, 30_000);
  assert.equal(pack.interest5b, 80_000);
  assert.equal(pack.regularAdd, 30_000);
  const stabilizer = pack.parts.find((part) => part.id === "stabilizer");
  assert.equal(stabilizer.nhiResult.premium, 0);
  assert.equal(stabilizer.nhiResult.unspecified, true);
  const interest = pack.parts.find((part) => part.id === "int5a");
  assert.equal(interest.nhiResult.premium, applyRate(300_000, 211));
  const otherInterest = pack.parts.find((part) => part.id === "int5b");
  assert.equal(otherInterest.nhiResult.premium, applyRate(80_000, 211));
  // 海外 1,000 萬全數計入，另加 5A 扣完後的 3 萬：基本所得 1,003 萬，減 750 萬後 × 20% = 506,000。
  assert.equal(pack.withEtf.basicDetail.base, 2_530_000);
  assert.equal(pack.withEtf.basicDetail.basicTax, 506_000);
  assert.equal(pack.incremental, 506_000);
});

test("116 年度基本生活費缺參數時差額停用；115 年度可算（p.8）", () => {
  const missing = basicLivingDifference({
    people: 2,
    perCapita: DEDUCTIONS.basicLiving116.value,
    exemption: 202_000,
    generalDeduction: 272_000,
    specialExcludingSalaryAndLoss: 0,
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, "missing");
  const living = basicLivingDifference({
    people: 4,
    perCapita: DEDUCTIONS.basicLiving115.value,
    exemption: 404_000,
    generalDeduction: 272_000,
    specialExcludingSalaryAndLoss: 0,
  });
  assert.equal(living.ok, true);
  assert.equal(living.total, 880_000);
  assert.equal(living.difference, 204_000);
});

test("參數表保留缺漏，不把空白填成數字", () => {
  assert.equal(NHI.perPaymentCap.value, null);
  assert.equal(DEDUCTIONS.basicLiving116.value, null);
  assert.equal(GIFT_115.exemption.value, null);
  assert.equal(ESTATE_115.exemption.value, null);
  const table = buildParameterTable();
  assert.ok(table.some((row) => row.item.includes("單次給付上限") && row.value.includes("待確認")));
  assert.ok(table.some((row) => row.value.includes("7,500,000")));
  assert.equal(DIVIDEND.hint.usedInCalc, false);
});
