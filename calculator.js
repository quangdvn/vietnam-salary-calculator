(function (root, factory) {
  const rules = typeof module === "object" && module.exports ? require("./rules.js") : root.PayrollRules;
  const api = factory(rules);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PayrollCalculator = api;
})(typeof globalThis === "object" ? globalThis : this, function (rules) {
  "use strict";

  const DEFAULT_INPUT = Object.freeze({
    year: 2027, month: 1, region: 1,
    gross: 0, insuranceBase: 0, bonus: 0,
    nationality: "vietnamese", residency: "resident", contract: "standard",
    insured: true, unionMember: false, taxCommitment: false,
    dependents: 0, otherDeduction: 0, medicalAnnual: 0, educationAnnual: 0,
    meal: 0, mealProvided: 0, phone: 0, phoneExempt: 0,
    clothing: 0, clothingProvided: 0, transport: 0, transportExempt: 0, housing: 0,
    hourlyRate: 0, nightHours: 0,
    otWeekday: 0, otWeekdayNight: 0, otRest: 0, otRestNight: 0, otHoliday: 0, otHolidayNight: 0
  });

  const MONEY_MAX = 1e11;
  const HOURS_MAX = 744;
  const NUMBER_LIMITS = {};
  ["gross", "insuranceBase", "bonus", "otherDeduction", "medicalAnnual", "educationAnnual", "meal", "mealProvided", "phone", "phoneExempt",
    "clothing", "clothingProvided", "transport", "transportExempt", "housing"].forEach((f) => { NUMBER_LIMITS[f] = { max: MONEY_MAX }; });
  NUMBER_LIMITS.hourlyRate = { max: 1e8 };
  NUMBER_LIMITS.dependents = { max: 30, integer: true };
  ["nightHours", "otWeekday", "otWeekdayNight", "otRest", "otRestNight", "otHoliday", "otHolidayNight"]
    .forEach((f) => { NUMBER_LIMITS[f] = { max: HOURS_MAX }; });

  const ENUMS = {
    nationality: ["vietnamese", "foreign"],
    residency: ["resident", "nonresident"],
    contract: ["standard", "probation", "under3"]
  };

  class ValidationError extends RangeError {
    constructor(errors) {
      super(errors.map((e) => `${e.field}: ${e.code}`).join("; "));
      this.name = "ValidationError";
      this.errors = errors;
    }
  }

  const num = (value) => (value === undefined || value === null || value === "" ? 0 : Number(value));
  const round = (value) => Math.round(value);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const sum = (list) => list.reduce((total, value) => total + value, 0);

  function validate(input) {
    const errors = [];
    for (const [field, limit] of Object.entries(NUMBER_LIMITS)) {
      const value = num(input[field]);
      if (!Number.isFinite(value)) errors.push({ field, code: "notNumber" });
      else if (value < 0) errors.push({ field, code: "negative" });
      else if (limit.integer && !Number.isInteger(value)) errors.push({ field, code: "integer" });
      else if (value > limit.max) errors.push({ field, code: "max", params: { max: limit.max } });
    }
    if (!rules.supportedYears.includes(Number(input.year))) errors.push({ field: "year", code: "unsupported" });
    const month = Number(input.month);
    if (!Number.isInteger(month) || month < 1 || month > 12) errors.push({ field: "month", code: "range", params: { min: 1, max: 12 } });
    if (![1, 2, 3, 4].includes(Number(input.region))) errors.push({ field: "region", code: "range", params: { min: 1, max: 4 } });
    for (const [field, allowed] of Object.entries(ENUMS)) {
      if (!allowed.includes(input[field])) errors.push({ field, code: "invalid" });
    }
    if (num(input.phoneExempt) > num(input.phone)) errors.push({ field: "phoneExempt", code: "exceeds", params: { other: "phone" } });
    if (num(input.transportExempt) > num(input.transport)) errors.push({ field: "transportExempt", code: "exceeds", params: { other: "transport" } });
    return errors;
  }

  function coerce(input) {
    const out = { ...input };
    for (const field of Object.keys(NUMBER_LIMITS)) out[field] = num(input[field]);
    for (const field of ["year", "month", "region"]) out[field] = Number(input[field]);
    for (const field of ["insured", "unionMember", "taxCommitment"]) out[field] = Boolean(input[field]);
    return out;
  }

  function progressiveTax(taxable, brackets) {
    let remaining = Math.max(0, taxable);
    let lower = 0;
    let tax = 0;
    const breakdown = [];
    for (const bracket of brackets) {
      const slice = Math.max(0, Math.min(remaining, bracket.limit - lower));
      const amount = slice * bracket.rate;
      breakdown.push({ lower, upper: bracket.limit, taxable: slice, rate: bracket.rate, tax: amount });
      tax += amount;
      remaining -= slice;
      lower = bracket.limit;
      if (remaining <= 0) break;
    }
    return { tax, breakdown };
  }

  // Statutory pay for overtime and night work (Labour Code 2019 Art. 98; Decree 145/2020 Arts. 55-56).
  function overtimePay(i, rule) {
    const ot = rule.overtime;
    const rate = i.hourlyRate;
    const dayHours = [[i.otWeekday, ot.weekday], [i.otRest, ot.rest], [i.otHoliday, ot.holiday]];
    const nightHours = [[i.otWeekdayNight, ot.weekday], [i.otRestNight, ot.rest], [i.otHolidayNight, ot.holiday]];
    const hours = sum(dayHours.map(([h]) => h)) + sum(nightHours.map(([h]) => h));
    const pay = rate * (sum(dayHours.map(([h, m]) => h * m))
      + sum(nightHours.map(([h, m]) => h * (m + ot.nightPremium + ot.nightOvertimeExtra * m))));
    return {
      hours,
      pay,
      premium: pay - rate * hours,
      nightWorkPremium: rate * i.nightHours * ot.nightPremium,
      nightWorkPay: rate * i.nightHours * (1 + ot.nightPremium)
    };
  }

  function compute(rawInput) {
    const input = { ...DEFAULT_INPUT, ...rawInput };
    const errors = validate(input);
    if (errors.length) throw new ValidationError(errors);
    const i = coerce(input);
    const rule = rules.forPeriod(i.year, i.month);
    const resident = i.residency === "resident";
    const foreign = i.nationality === "foreign";
    const standard = i.contract === "standard";
    const notes = [];

    const minimumWage = rule.minimumWage[i.region];
    const floor = rule.insuranceFloorBasis === "minimumWage" ? minimumWage : rule.referenceSalary;
    const siCeiling = rule.ceilingMultiple * rule.referenceSalary;
    const uiCeiling = rule.ceilingMultiple * minimumWage;
    const baseInput = i.insuranceBase > 0 ? i.insuranceBase : i.gross;
    const siBase = baseInput > 0 ? clamp(baseInput, floor, siCeiling) : 0;
    const uiBase = baseInput > 0 ? clamp(baseInput, floor, uiCeiling) : 0;
    const insured = i.insured && siBase > 0;
    // Labour Code 2019 Art. 168(3): insured foreign employees are outside UI, so the employer pays its UI share to them in cash.
    const foreignTopUp = foreign && insured && rule.foreignUnemploymentTopUp ? round(uiBase * rule.employerRates.unemployment) : 0;

    const mealExempt = Math.min(i.meal, rule.mealExemption);
    const clothingExempt = Math.min(i.clothing, rule.clothingExemptionAnnual / 12);
    const ot = overtimePay(i, rule);
    const exemptMode = rule.overtimeExemption[resident ? "resident" : "nonResident"];
    const exemptOvertime = exemptMode === "full" ? ot.pay + ot.nightWorkPay : ot.premium + ot.nightWorkPremium;

    const taxableBeforeHousing = i.gross + i.bonus + foreignTopUp + (i.meal - mealExempt) + (i.phone - i.phoneExempt)
      + (i.clothing - clothingExempt) + (i.transport - i.transportExempt) + ot.pay + ot.nightWorkPremium;
    const housingTaxable = Math.min(i.housing, rule.housingCapRate * Math.max(0, taxableBeforeHousing - exemptOvertime));
    const taxableIncome = taxableBeforeHousing + housingTaxable;
    const taxableAfterExempt = Math.max(0, taxableIncome - exemptOvertime);
    const cashEarnings = i.gross + i.bonus + foreignTopUp + i.meal + i.phone + i.clothing + i.transport + ot.pay + ot.nightWorkPremium;
    const inKind = i.housing + i.mealProvided + i.clothingProvided;

    const employeeRates = foreign ? rule.foreignEmployeeRates : rule.employeeRates;
    const employerRates = foreign ? rule.foreignEmployerRates : rule.employerRates;
    const accidentRate = foreign && !rule.foreignAccident ? 0 : rule.accidentRate;
    const employeeInsurance = { social: 0, health: 0, unemployment: 0, total: 0 };
    const employerInsurance = { social: 0, health: 0, unemployment: 0, accident: 0, total: 0 };
    if (insured) {
      employeeInsurance.social = round(siBase * employeeRates.social);
      employeeInsurance.health = round(siBase * employeeRates.health);
      employeeInsurance.unemployment = round(uiBase * employeeRates.unemployment);
      employerInsurance.social = round(siBase * employerRates.social);
      employerInsurance.health = round(siBase * employerRates.health);
      employerInsurance.unemployment = round(uiBase * employerRates.unemployment);
      employerInsurance.accident = round(siBase * accidentRate);
    }
    employeeInsurance.total = employeeInsurance.social + employeeInsurance.health + employeeInsurance.unemployment;
    employerInsurance.total = employerInsurance.social + employerInsurance.health + employerInsurance.unemployment + employerInsurance.accident;

    const applyDeductions = resident && standard;
    const deductions = {
      personal: applyDeductions ? rule.personalDeduction : 0,
      dependents: applyDeductions ? i.dependents * rule.dependentDeduction : 0,
      insurance: applyDeductions ? employeeInsurance.total : 0,
      other: applyDeductions ? i.otherDeduction : 0
    };
    deductions.total = deductions.personal + deductions.dependents + deductions.insurance + deductions.other;

    let pit = 0;
    let taxMethod;
    let taxBreakdown = [];
    if (!resident) {
      taxMethod = "nonresident";
      pit = taxableAfterExempt * rule.nonResidentRate;
    } else if (standard) {
      taxMethod = "progressive";
      const result = progressiveTax(Math.max(0, taxableAfterExempt - deductions.total), rule.taxBrackets);
      pit = result.tax;
      taxBreakdown = result.breakdown;
    } else {
      const estimatedBase = taxableAfterExempt - rule.personalDeduction - i.dependents * rule.dependentDeduction
        - employeeInsurance.total - i.otherDeduction;
      if (i.taxCommitment && estimatedBase <= 0) {
        taxMethod = "commitment";
        notes.push({ code: "commitmentApplied" });
      } else if (taxableAfterExempt >= rule.withholdingThreshold) {
        taxMethod = "withholding";
        pit = taxableAfterExempt * rule.withholdingRate;
        if (i.taxCommitment) notes.push({ code: "commitmentRejected" });
      } else {
        taxMethod = "belowThreshold";
        notes.push({ code: "withholdingBelowThreshold", params: { threshold: rule.withholdingThreshold } });
      }
    }
    pit = round(pit);
    const taxableBase = applyDeductions ? Math.max(0, taxableAfterExempt - deductions.total) : taxableAfterExempt;

    // Medical and education costs are deducted only at the employee's own annual finalisation, never in monthly withholding.
    const medicalClaim = Math.min(i.medicalAnnual, rule.medicalDeductionAnnualCap);
    const educationClaim = Math.min(i.educationAnnual, rule.educationDeductionAnnualCap);
    let finalisation = null;
    if (medicalClaim + educationClaim > 0) {
      if (applyDeductions) {
        const annualBrackets = rule.taxBrackets.map((bracket) => ({ limit: bracket.limit * 12, rate: bracket.rate }));
        const annualBase = 12 * taxableBase;
        const annualTax = progressiveTax(annualBase, annualBrackets).tax;
        const reducedTax = progressiveTax(Math.max(0, annualBase - medicalClaim - educationClaim), annualBrackets).tax;
        finalisation = { medical: medicalClaim, education: educationClaim, annualTax: round(annualTax), refund: round(annualTax - reducedTax) };
      } else notes.push({ code: resident ? "finalisationShortContract" : "finalisationNonResident" });
      if (i.medicalAnnual > rule.medicalDeductionAnnualCap || i.educationAnnual > rule.educationDeductionAnnualCap) {
        notes.push({ code: "medicalEducationCapped", params: { medical: rule.medicalDeductionAnnualCap, education: rule.educationDeductionAnnualCap } });
      }
    }

    const unionFee = i.unionMember && siBase > 0
      ? round(Math.min(siBase * rule.unionEmployeeRate, rule.referenceSalary * rule.unionEmployeeCapRate)) : 0;
    const unionFund = insured ? round(siBase * rule.unionEmployerRate) : 0;

    const net = cashEarnings - employeeInsurance.total - pit - unionFee;
    const employerCost = cashEarnings + inKind + employerInsurance.total + unionFund;

    if (i.gross > 0 && i.gross < minimumWage && standard) notes.push({ code: "belowMinimumWage", params: { minimum: minimumWage } });
    if (insured && standard && i.insuranceBase > 0 && i.insuranceBase < minimumWage) notes.push({ code: "insuranceBelowMinimumWage", params: { minimum: minimumWage } });
    if (insured && baseInput < floor) notes.push({ code: "floorApplied", params: { floor } });
    if (insured && baseInput > siCeiling) notes.push({ code: "siCeilingApplied", params: { ceiling: siCeiling } });
    if (insured && !foreign && baseInput > uiCeiling) notes.push({ code: "uiCeilingApplied", params: { ceiling: uiCeiling } });
    if (foreign && insured) notes.push({ code: "foreignInsurance" });
    if (!i.insured && baseInput > 0 && i.contract !== "probation" && (foreign || standard)) notes.push({ code: "uninsuredTopUp", params: { foreign } });
    if (i.contract === "probation") notes.push({ code: "probationShare", params: { share: rule.probationMinShare } });
    if (ot.hours > rule.overtime.monthlyHourLimit) notes.push({ code: "overtimeHoursHigh", params: { limit: rule.overtime.monthlyHourLimit } });
    if (!resident && exemptMode === "premium" && (ot.hours > 0 || i.nightHours > 0)) notes.push({ code: "nonResidentOvertimeOldRule" });

    return {
      year: i.year, month: i.month, periodId: rule.periodId,
      gross: i.gross, net, cashEarnings, inKind,
      taxableIncome, taxableAfterExempt, taxableBase,
      exempt: {
        overtime: exemptOvertime, meal: mealExempt, clothing: clothingExempt,
        phone: i.phoneExempt, transport: i.transportExempt, housing: i.housing - housingTaxable
      },
      components: {
        bonus: i.bonus, foreignTopUp, mealTaxable: i.meal - mealExempt, clothingTaxable: i.clothing - clothingExempt,
        phoneTaxable: i.phone - i.phoneExempt, transportTaxable: i.transport - i.transportExempt, housingTaxable,
        overtimePay: ot.pay, overtimeHours: ot.hours, nightWorkPremium: ot.nightWorkPremium, nightWorkPay: ot.nightWorkPay
      },
      deductions, pit, taxMethod, taxBreakdown, finalisation,
      employeeInsurance, employerInsurance, unionFee, unionFund, employerCost,
      insuranceBase: { input: baseInput, si: siBase, ui: uiBase },
      params: {
        minimumWage, referenceSalary: rule.referenceSalary, insuranceFloor: floor, siCeiling, uiCeiling,
        personalDeduction: rule.personalDeduction, dependentDeduction: rule.dependentDeduction,
        mealExemption: rule.mealExemption, accidentRate, withholdingThreshold: rule.withholdingThreshold,
        medicalCap: rule.medicalDeductionAnnualCap, educationCap: rule.educationDeductionAnnualCap
      },
      notes
    };
  }

  // Smallest whole-dong gross >= lo where pred holds; pred must switch from false to true at most once on [lo, hi] and hold at hi.
  function firstGross(pred, lo, hi) {
    if (pred(lo)) return lo;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (pred(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  // Smallest whole-dong gross whose net pay reaches the target. Net pay rises with gross except where flat 10%
  // withholding starts (net drops there), so the range below and above that point is searched separately.
  function grossFromNet(targetNet, input) {
    const target = Number(targetNet);
    if (!Number.isFinite(target)) throw new ValidationError([{ field: "netTarget", code: "notNumber" }]);
    if (target < 0) throw new ValidationError([{ field: "netTarget", code: "negative" }]);
    if (target > MONEY_MAX) throw new ValidationError([{ field: "netTarget", code: "max", params: { max: MONEY_MAX } }]);
    const netAt = (gross) => compute({ ...input, gross }).net;
    const reaches = (gross) => netAt(gross) >= target;
    if (reaches(0)) return 0;
    let high = Math.max(1e6, Math.ceil(target * 1.5));
    for (let n = 0; n < 40 && !reaches(high); n += 1) high *= 2;
    if (!reaches(high)) throw new ValidationError([{ field: "netTarget", code: "unreachable" }]);
    const withheld = (gross) => compute({ ...input, gross }).taxMethod === "withholding";
    if (!withheld(0) && withheld(high)) {
      const start = firstGross(withheld, 0, high);
      if (reaches(start - 1)) return firstGross(reaches, 0, start - 1);
      return firstGross(reaches, start, high);
    }
    return firstGross(reaches, 0, high);
  }

  function compareYears(input) {
    return rules.supportedYears.map((year) => compute({ ...input, year }));
  }

  return { DEFAULT_INPUT, ValidationError, validate, compute, grossFromNet, compareYears, progressiveTax };
});
