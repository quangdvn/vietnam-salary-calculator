const test = require("node:test");
const assert = require("node:assert/strict");
const calc = require("./calculator.js");
const rules = require("./rules.js");

const scenario = (overrides = {}) => ({ year: 2027, month: 1, region: 1, gross: 25000000, ...overrides });
const codes = (result) => result.notes.map((note) => note.code);

test("salary at the regional minimum wage pays no PIT and keeps exact insurance amounts", () => {
  const r = calc.compute(scenario({ gross: 5700000 }));
  assert.equal(r.params.minimumWage, 5700000);
  assert.deepEqual([r.employeeInsurance.social, r.employeeInsurance.health, r.employeeInsurance.unemployment], [456000, 85500, 57000]);
  assert.equal(r.pit, 0);
  assert.equal(r.net, 5101500);
  assert.equal(r.employerInsurance.total, 1225500);
  assert.equal(r.unionFund, 114000);
  assert.equal(r.employerCost, 7039500);
  assert.ok(!codes(r).includes("belowMinimumWage"));
});

test("pay below the regional minimum wage raises a warning", () => {
  const r = calc.compute(scenario({ gross: 5000000, insuranceBase: 4500000 }));
  assert.ok(codes(r).includes("belowMinimumWage"));
  assert.ok(codes(r).includes("insuranceBelowMinimumWage"));
});

test("average salary with one dependant is taxed in the first bracket only", () => {
  const r = calc.compute(scenario({ gross: 30000000, dependents: 1 }));
  assert.equal(r.employeeInsurance.total, 3150000);
  assert.equal(r.deductions.total, 15500000 + 6200000 + 3150000);
  assert.equal(r.taxableBase, 5150000);
  assert.equal(r.pit, 257500);
  assert.equal(r.net, 26592500);
  assert.equal(r.taxBreakdown[0].taxable, 5150000);
});

test("a high salary spans several tax brackets with the social insurance ceiling applied", () => {
  const r = calc.compute(scenario({ gross: 80000000 }));
  assert.equal(r.insuranceBase.si, 50600000);
  assert.equal(r.employeeInsurance.social, 4048000);
  assert.equal(r.employeeInsurance.health, 759000);
  assert.equal(r.employeeInsurance.unemployment, 800000);
  assert.equal(r.taxableBase, 58893000);
  assert.equal(r.pit, 500000 + 2000000 + 5778600);
  assert.equal(r.net, 66114400);
});

test("salary above the insurance ceilings is capped per year", () => {
  const y2027 = calc.compute(scenario({ gross: 150000000 }));
  assert.deepEqual([y2027.insuranceBase.si, y2027.insuranceBase.ui], [50600000, 114000000]);
  assert.deepEqual([y2027.employeeInsurance.social, y2027.employeeInsurance.health, y2027.employeeInsurance.unemployment], [4048000, 759000, 1140000]);
  assert.deepEqual([y2027.employerInsurance.social, y2027.employerInsurance.health, y2027.employerInsurance.unemployment, y2027.employerInsurance.accident], [8602000, 1518000, 1140000, 253000]);
  assert.ok(codes(y2027).includes("siCeilingApplied") && codes(y2027).includes("uiCeilingApplied"));
  const y2026 = calc.compute(scenario({ year: 2026, gross: 150000000 }));
  assert.deepEqual([y2026.insuranceBase.si, y2026.insuranceBase.ui], [46800000, 106200000]);
  assert.equal(y2026.employeeInsurance.social, 3744000);
  assert.equal(y2026.employeeInsurance.unemployment, 1062000);
});

test("a non-resident pays a flat 20% without deductions", () => {
  const vietnamese = calc.compute(scenario({ gross: 30000000, residency: "nonresident" }));
  assert.equal(vietnamese.taxMethod, "nonresident");
  assert.equal(vietnamese.deductions.total, 0);
  assert.equal(vietnamese.pit, 6000000);
  assert.equal(vietnamese.net, 20850000);
  const foreign = calc.compute(scenario({ gross: 30000000, residency: "nonresident", nationality: "foreign" }));
  assert.deepEqual([foreign.employeeInsurance.social, foreign.employeeInsurance.health, foreign.employeeInsurance.unemployment], [2400000, 450000, 0]);
  assert.equal(foreign.components.foreignTopUp, 300000);
  assert.equal(foreign.pit, 6060000);
  assert.equal(foreign.net, 21390000);
  assert.equal(foreign.employerInsurance.total, 5100000 + 900000 + 150000);
  assert.equal(foreign.employerCost, 37050000);
  assert.ok(codes(foreign).includes("foreignInsurance"));
});

test("insured foreign employees receive the employer's 1% UI share in cash, which is taxable", () => {
  const r = calc.compute(scenario({ gross: 50000000, nationality: "foreign" }));
  assert.equal(r.components.foreignTopUp, 500000);
  assert.equal(r.cashEarnings, 50500000);
  assert.equal(r.taxableBase, 50500000 - 15500000 - 4750000);
  assert.equal(r.pit, 2550000);
  assert.equal(r.net, 43200000);
  assert.equal(r.employerCost, 61750000);
  assert.equal(calc.compute(scenario({ gross: 150000000, nationality: "foreign" })).components.foreignTopUp, 1140000);
  assert.equal(calc.compute(scenario({ gross: 50000000 })).components.foreignTopUp, 0);
  const uninsured = calc.compute(scenario({ gross: 50000000, nationality: "foreign", insured: false }));
  assert.equal(uninsured.components.foreignTopUp, 0);
  assert.ok(codes(uninsured).includes("uninsuredTopUp"));
});

test("a contract under 3 months uses 10% withholding, the threshold, and the commitment form", () => {
  const short = scenario({ gross: 15000000, contract: "under3", insured: false });
  const r = calc.compute(short);
  assert.equal(r.taxMethod, "withholding");
  assert.equal(r.pit, 1500000);
  assert.equal(r.net, 13500000);
  assert.equal(calc.compute({ ...short, gross: 4000000 }).taxMethod, "belowThreshold");
  const committed = calc.compute({ ...short, taxCommitment: true });
  assert.equal(committed.taxMethod, "commitment");
  assert.equal(committed.pit, 0);
  const rejected = calc.compute({ ...short, gross: 20000000, taxCommitment: true });
  assert.equal(rejected.pit, 2000000);
  assert.ok(codes(rejected).includes("commitmentRejected"));
  assert.equal(calc.compute({ ...short, year: 2026, month: 3, gross: 3000000 }).pit, 300000);
  assert.equal(calc.compute({ ...short, year: 2026, month: 7, gross: 3000000 }).pit, 0);
});

test("with no insurance every employer amount stays finite", () => {
  const r = calc.compute(scenario({ gross: 15000000, contract: "under3", insured: false }));
  assert.equal(r.employerInsurance.total, 0);
  assert.equal(r.unionFund, 0);
  assert.equal(r.employerCost, 15000000);
  assert.ok(Object.values(r.employerInsurance).every(Number.isFinite));
});

test("overtime and night work: whole statutory pay is exempt and the rest follows the brackets", () => {
  const r = calc.compute(scenario({
    gross: 20000000, hourlyRate: 100000, otWeekday: 10, otRest: 4, otWeekdayNight: 2, nightHours: 8
  }));
  assert.equal(r.components.overtimePay, 2720000);
  assert.equal(r.components.overtimeHours, 16);
  assert.equal(r.components.nightWorkPremium, 240000);
  assert.equal(r.cashEarnings, 22960000);
  assert.equal(r.exempt.overtime, 2720000 + 1040000);
  assert.equal(r.taxableIncome, 22960000);
  assert.equal(r.taxableAfterExempt, 19200000);
  assert.equal(r.taxableBase, 1600000);
  assert.equal(r.pit, 80000);
  assert.equal(r.net, 20780000);
  assert.ok(!codes(r).includes("overtimeHoursHigh"));
  assert.ok(codes(calc.compute(scenario({ hourlyRate: 100000, otWeekday: 41 }))).includes("overtimeHoursHigh"));
});

test("night and holiday overtime use the statutory 210%, 270%, and 390% rates", () => {
  const rates = { weekdayNight: 2.1, restNight: 2.7, holidayNight: 3.9, holiday: 3 };
  const r = calc.compute(scenario({ gross: 10000000, hourlyRate: 100000, otWeekdayNight: 1, otRestNight: 1, otHolidayNight: 1, otHoliday: 1 }));
  assert.equal(Math.round(r.components.overtimePay), Math.round(100000 * (rates.weekdayNight + rates.restNight + rates.holidayNight + rates.holiday)));
});

test("non-residents were exempt only on the premium before 1 July 2026", () => {
  const input = scenario({ year: 2026, month: 3, gross: 20000000, residency: "nonresident", hourlyRate: 100000, otWeekday: 10, otRest: 4, otWeekdayNight: 2, nightHours: 8 });
  assert.equal(calc.compute(input).exempt.overtime, 1120000 + 240000);
  assert.ok(codes(calc.compute(input)).includes("nonResidentOvertimeOldRule"));
  assert.equal(calc.compute({ ...input, month: 7 }).exempt.overtime, 2720000 + 1040000);
});

test("allowances are classified as taxable or exempt", () => {
  const r = calc.compute(scenario({
    gross: 40000000, meal: 1500000, clothing: 600000, phone: 500000, phoneExempt: 300000,
    transport: 3000000, transportExempt: 2000000, housing: 10000000, mealProvided: 1200000, clothingProvided: 800000
  }));
  assert.equal(r.components.mealTaxable, 300000);
  assert.ok(Math.abs(r.components.clothingTaxable - (600000 - 5000000 / 12)) < 1e-6);
  assert.equal(r.components.phoneTaxable, 200000);
  assert.equal(r.components.transportTaxable, 1000000);
  const exHousing = 40000000 + 300000 + (600000 - 5000000 / 12) + 200000 + 1000000;
  assert.ok(Math.abs(r.components.housingTaxable - 0.15 * exHousing) < 1e-6);
  assert.equal(r.cashEarnings, 40000000 + 1500000 + 600000 + 500000 + 3000000);
  const baseline = calc.compute(scenario({ gross: 40000000, meal: 1500000, clothing: 600000, phone: 500000, phoneExempt: 300000, transport: 3000000, transportExempt: 2000000, housing: 10000000 }));
  assert.equal(r.employerCost - baseline.employerCost, 2000000);
  assert.equal(r.net, baseline.net);
});

test("effective dates select the rule set for each month", () => {
  const june = calc.compute(scenario({ year: 2026, month: 6, gross: 30000000, meal: 1500000 }));
  const july = calc.compute(scenario({ year: 2026, month: 7, gross: 30000000, meal: 1500000 }));
  assert.equal(june.params.referenceSalary, 2340000);
  assert.equal(june.components.mealTaxable, 0);
  assert.equal(july.params.referenceSalary, 2530000);
  assert.equal(july.components.mealTaxable, 300000);
  assert.equal(calc.compute(scenario({ month: 1, gross: 30000000 })).employerInsurance.accident, 150000);
  assert.equal(calc.compute(scenario({ month: 2, gross: 30000000 })).employerInsurance.accident, 90000);
  assert.equal(calc.compute(scenario({ year: 2026, month: 12, gross: 30000000 })).employerInsurance.accident, 150000);
});

test("union dues are 0.5% of the insurance salary, capped at 10% of the base salary", () => {
  assert.equal(calc.compute(scenario({ gross: 20000000, unionMember: true })).unionFee, 100000);
  const capped = calc.compute(scenario({ gross: 60000000, unionMember: true }));
  assert.equal(capped.unionFee, 253000);
  assert.equal(capped.unionFund, 1012000);
  assert.equal(calc.compute(scenario({ gross: 20000000 })).unionFee, 0);
});

test("medical and education costs only change the annual finalisation estimate, within combined caps", () => {
  const base = scenario({ gross: 30000000 });
  const r = calc.compute({ ...base, medicalAnnual: 30000000, educationAnnual: 10000000 });
  assert.equal(r.net, calc.compute(base).net);
  assert.equal(r.pit, 635000);
  assert.deepEqual(r.finalisation, { medical: 23000000, education: 10000000, annualTax: 7620000, refund: 2460000 });
  assert.ok(codes(r).includes("medicalEducationCapped"));
  const nonResident = calc.compute({ ...base, residency: "nonresident", medicalAnnual: 5000000 });
  assert.equal(nonResident.finalisation, null);
  assert.ok(codes(nonResident).includes("finalisationNonResident"));
  assert.ok(codes(calc.compute({ ...base, contract: "under3", insured: false, educationAnnual: 5000000 })).includes("finalisationShortContract"));
  assert.equal(calc.compute(base).finalisation, null);
});

test("net to gross finds the smallest gross on either side of the 10% withholding threshold", () => {
  const short = scenario({ gross: 0, contract: "under3", insured: false });
  assert.equal(calc.grossFromNet(4990000, short), 4990000);
  assert.equal(calc.grossFromNet(5000000, short), 5555556);
  assert.equal(calc.compute({ ...short, gross: 5555556 }).net, 5000000);
  assert.equal(calc.compute({ ...short, gross: 5555555 }).net, 4999999);
  assert.equal(calc.grossFromNet(15400000, { ...short, taxCommitment: true }), 15400000);
});

test("net to gross to net returns the same take-home pay", () => {
  const inputs = [
    scenario({ gross: 0, dependents: 1 }),
    scenario({ gross: 0, dependents: 2, meal: 1500000, hourlyRate: 100000, otWeekday: 12, nightHours: 16, unionMember: true }),
    scenario({ gross: 0, residency: "nonresident" }),
    scenario({ gross: 0, year: 2026, month: 3, nationality: "foreign" }),
    scenario({ gross: 0, bonus: 5000000, insuranceBase: 12000000 })
  ];
  for (const input of inputs) {
    for (const gross of [9000000, 32000000, 75000000, 210000000]) {
      const initial = calc.compute({ ...input, gross });
      const solved = calc.grossFromNet(initial.net, input);
      const again = calc.compute({ ...input, gross: solved });
      assert.equal(again.net, initial.net);
      assert.ok(solved <= gross && gross - solved <= 3);
    }
  }
});

test("net to gross reports unreachable and invalid targets", () => {
  assert.throws(() => calc.grossFromNet(-1, scenario()), (error) => error instanceof calc.ValidationError && error.errors[0].field === "netTarget");
  assert.equal(calc.grossFromNet(0, scenario()), 0);
});

test("2026 and 2027 comparisons use each year's own figures", () => {
  const [a, b] = calc.compareYears(scenario({ gross: 150000000 }));
  assert.deepEqual([a.year, b.year], [2026, 2027]);
  assert.deepEqual([a.params.minimumWage, b.params.minimumWage], [5310000, 5700000]);
  assert.deepEqual([a.params.referenceSalary, b.params.referenceSalary], [2340000, 2530000]);
  assert.deepEqual([a.params.siCeiling, b.params.siCeiling], [46800000, 50600000]);
  assert.deepEqual([a.params.uiCeiling, b.params.uiCeiling], [106200000, 114000000]);
  assert.deepEqual([a.employeeInsurance.social, b.employeeInsurance.social], [3744000, 4048000]);
  assert.deepEqual([a.employeeInsurance.unemployment, b.employeeInsurance.unemployment], [1062000, 1140000]);
  const [c, d] = calc.compareYears(scenario({ month: 3, gross: 30000000 }));
  assert.deepEqual([c.employerInsurance.accident, d.employerInsurance.accident], [150000, 90000]);
  assert.equal(b.net - a.net, -285350);
});

test("invalid input is rejected with field-level codes", () => {
  const codesFor = (overrides) => calc.validate({ ...calc.DEFAULT_INPUT, ...overrides }).map((e) => `${e.field}:${e.code}`);
  assert.deepEqual(codesFor({ gross: -1 }), ["gross:negative"]);
  assert.deepEqual(codesFor({ dependents: 1.5 }), ["dependents:integer"]);
  assert.deepEqual(codesFor({ phone: 100, phoneExempt: 200 }), ["phoneExempt:exceeds"]);
  assert.deepEqual(codesFor({ transport: 100, transportExempt: 200 }), ["transportExempt:exceeds"]);
  assert.deepEqual(codesFor({ year: 2028 }), ["year:unsupported"]);
  assert.deepEqual(codesFor({ month: 13 }), ["month:range"]);
  assert.deepEqual(codesFor({ region: 5 }), ["region:range"]);
  assert.deepEqual(codesFor({ residency: "alien" }), ["residency:invalid"]);
  assert.deepEqual(codesFor({ otWeekday: 800 }), ["otWeekday:max"]);
  assert.deepEqual(codesFor({ gross: "abc" }), ["gross:notNumber"]);
  assert.throws(() => calc.compute(scenario({ gross: -5 })), calc.ValidationError);
});

test("probation contracts carry the 85% pay reminder", () => {
  assert.ok(codes(calc.compute(scenario({ contract: "probation", insured: false, gross: 10000000 }))).includes("probationShare"));
});

test("rules: effective-dated periods resolve at their boundaries", () => {
  assert.equal(rules.forPeriod(2026, 1).referenceSalary, 2340000);
  assert.equal(rules.forPeriod(2026, 6).referenceSalary, 2340000);
  assert.equal(rules.forPeriod(2026, 7).referenceSalary, 2530000);
  assert.equal(rules.forPeriod(2026, 7).mealExemption, 1200000);
  assert.equal(rules.forPeriod(2026, 12).minimumWage[1], 5310000);
  assert.equal(rules.forPeriod(2027, 1).minimumWage[4], 4040000);
  assert.equal(rules.forPeriod(2027, 1).accidentRate, 0.005);
  assert.equal(rules.forPeriod(2027, 2).accidentRate, 0.003);
  assert.equal(rules.forPeriod(2027, 12).periodId, "2027-02");
  assert.throws(() => rules.forPeriod(2025, 12), RangeError);
  assert.throws(() => rules.forPeriod(2027, 13), RangeError);
});

test("rules: every figure names an instrument, an effective date, two sources, and a reason when flagged", () => {
  const ids = new Set();
  for (const year of [2026, 2027]) {
    for (const month of [1, 7, 12]) {
      const rows = rules.figures(year, month);
      assert.ok(rows.length >= 20);
      for (const row of rows) {
        const text = (value) => (typeof value === "string" ? value : `${value.vi}${value.en}`);
        assert.ok(text(row.basis).length > 5 && text(row.effective).length > 3, row.id);
        [row.basis, row.effective].forEach((field) => { if (typeof field === "object") assert.ok(field.vi && field.en, `${row.id} needs both languages`); });
        assert.ok(row.links.length >= 2, `${row.id} needs two sources`);
        row.links.forEach(([, url]) => assert.doesNotThrow(() => new URL(url)));
        assert.ok(row.value.vi && row.value.en && row.label.vi && row.label.en, row.id);
        assert.ok(row.status === "ok" || (row.reason && row.reason.vi && row.reason.en), `${row.id} is flagged without a reason`);
        ids.add(row.id);
      }
    }
  }
  assert.ok(ids.has("minimumWage") && ids.has("overtimeExemption") && ids.has("accidentFund"));
});

test("rules: 2027 carry-forward figures are flagged and the official 2027 instruments are not", () => {
  const status = (year, month) => Object.fromEntries(rules.figures(year, month).map((row) => [row.id, row.status]));
  assert.equal(status(2027, 1).minimumWage, "ok");
  assert.equal(status(2027, 2).accidentFund, "ok");
  assert.equal(status(2027, 1).referenceSalary, "review");
  assert.equal(status(2027, 1).familyDeduction, "review");
  assert.equal(status(2026, 7).referenceSalary, "ok");
  assert.ok(rules.figures(2027, 3).some((row) => row.id === "holidays"));
  assert.ok(!rules.figures(2026, 3).some((row) => row.id === "holidays"));
});

test("rules: documents list the instrument for the selected year", () => {
  const name = (doc) => (typeof doc.title === "string" ? doc.title : doc.title.vi);
  const titles2026 = rules.documents(2026, 5).map(name).join("|");
  const titles2027 = rules.documents(2027, 5).map(name).join("|");
  assert.match(titles2026, /293\/2025\/NĐ-CP/);
  assert.doesNotMatch(titles2026, /399\/2026\/NĐ-CP/);
  assert.match(titles2027, /399\/2026\/NĐ-CP/);
  assert.match(titles2027, /424\/2026\/NĐ-CP/);
  assert.match(titles2027, /109\/2025\/QH15/);
  assert.match(titles2027, /253\/2026\/NĐ-CP/);
});
