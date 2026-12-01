(function (root, factory) {
  const rules = factory();
  if (typeof module === "object" && module.exports) module.exports = rules;
  else root.PayrollRules = rules;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const supportedYears = [2026, 2027];
  const reviewDate = "01/12/2026";
  const D = (vi, en) => ({ vi, en });

  /* ------------------------------------------------------------------
   * Effective-dated constants. Each period overrides the previous ones from
   * its "from" month (YYYY-MM). Update this table when a new instrument is
   * issued; calculator.js contains no dates or legal amounts.
   * ------------------------------------------------------------------ */
  const periods = [
    {
      from: "2026-01",
      set: {
        // Personal income tax - Law 109/2025/QH15 (resident salary rules apply from the 2026 tax period)
        taxBrackets: [
          { limit: 10000000, rate: 0.05 },
          { limit: 30000000, rate: 0.10 },
          { limit: 60000000, rate: 0.20 },
          { limit: 100000000, rate: 0.30 },
          { limit: Infinity, rate: 0.35 }
        ],
        personalDeduction: 15500000,
        dependentDeduction: 6200000,
        // Law 109/2025/QH15 Art. 11(2); Decree 253/2026 Arts. 49, 51(3): combined annual caps per taxpayer, claimed only at self-finalisation
        medicalDeductionAnnualCap: 23000000,
        educationDeductionAnnualCap: 24000000,
        nonResidentRate: 0.2,
        withholdingRate: 0.1,
        withholdingThreshold: 2000000,
        // Infinity = no statutory cap (the 730,000 VND cap lapsed on 15/06/2025; employer policy governs)
        mealExemption: Infinity,
        clothingExemptionAnnual: 5000000,
        housingCapRate: 0.15,
        overtimeExemption: { resident: "full", nonResident: "premium" },
        // Labour Code 2019 Arts. 98, 107; Decree 145/2020 Arts. 55-56
        overtime: { weekday: 1.5, rest: 2, holiday: 3, nightPremium: 0.3, nightOvertimeExtra: 0.2, monthlyHourLimit: 40 },
        probationMinShare: 0.85,
        // Mandatory insurance - Law 41/2024/QH15, Law 74/2025/QH15
        employeeRates: { social: 0.08, health: 0.015, unemployment: 0.01 },
        employerRates: { social: 0.17, health: 0.03, unemployment: 0.01 },
        foreignEmployeeRates: { social: 0.08, health: 0.015, unemployment: 0 },
        foreignEmployerRates: { social: 0.17, health: 0.03, unemployment: 0 },
        accidentRate: 0.005,
        foreignAccident: true,
        // Labour Code 2019 Art. 168(3): insured foreign employees receive the employer's UI share in cash with their pay
        foreignUnemploymentTopUp: true,
        referenceSalary: 2340000,
        ceilingMultiple: 20,
        insuranceFloorBasis: "referenceSalary",
        // Union - VGCL Decision 61/QD-TLD; Law 50/2024/QH15 Art. 29
        unionEmployeeRate: 0.005,
        unionEmployeeCapRate: 0.1,
        unionEmployerRate: 0.02,
        // Regional minimum wage - Decree 293/2025/ND-CP
        minimumWage: { 1: 5310000, 2: 4730000, 3: 4140000, 4: 3700000 },
        minimumWageHourly: { 1: 25500, 2: 22700, 3: 20000, 4: 17800 }
      }
    },
    {
      from: "2026-07",
      set: {
        // Decree 161/2026/ND-CP (base salary), Decree 253/2026/ND-CP (effective 01/07/2026)
        referenceSalary: 2530000,
        mealExemption: 1200000,
        withholdingThreshold: 5000000,
        overtimeExemption: { resident: "full", nonResident: "full" }
      }
    },
    {
      from: "2027-01",
      set: {
        // Decree 399/2026/ND-CP
        minimumWage: { 1: 5700000, 2: 5080000, 3: 4450000, 4: 4040000 },
        minimumWageHourly: { 1: 27400, 2: 24400, 3: 21400, 4: 19400 }
      }
    },
    {
      from: "2027-02",
      set: {
        // Decree 424/2026/ND-CP: 0.3% until 31/12/2027
        accidentRate: 0.003
      }
    }
  ];

  function deepFreeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.values(value).forEach(deepFreeze);
    }
    return value;
  }
  deepFreeze(periods);

  function forPeriod(year, month) {
    const y = Number(year);
    const m = Number(month);
    if (!supportedYears.includes(y) || !Number.isInteger(m) || m < 1 || m > 12) {
      throw new RangeError(`Unsupported pay period: ${year}-${month}`);
    }
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const merged = {};
    let periodId = null;
    for (const period of periods) {
      if (period.from <= key) {
        Object.assign(merged, period.set);
        periodId = period.from;
      }
    }
    return { ...merged, periodId, year: y, month: m };
  }

  /* ------------------------------------------------------------------
   * Source links (every URL below was opened or returned by an official or
   * well-known portal during the 01/12/2026 review).
   * ------------------------------------------------------------------ */
  const U = {
    vbPitLaw: "https://vanban.chinhphu.vn/?pageid=27160&docid=216495",
    xdBracket: "https://xaydungchinhsach.chinhphu.vn/chi-tiet-bieu-thue-thu-nhap-ca-nhan-luy-tien-tung-phan-119260327091407544.htm",
    xdDeduction: "https://xaydungchinhsach.chinhphu.vn/quy-dinh-giam-tru-gia-canh-trong-thue-thu-nhap-ca-nhan-119260327071750084.htm",
    xdSalaryTax: "https://xaydungchinhsach.chinhphu.vn/quy-dinh-thue-thu-nhap-ca-nhan-doi-voi-thu-nhap-tu-tien-luong-tien-cong-119260327070011016.htm",
    xdExempt: "https://xaydungchinhsach.chinhphu.vn/thu-nhap-nao-duoc-mien-thue-thu-nhap-ca-nhan-119260327055922989.htm",
    xdPitLawText: "https://xaydungchinhsach.chinhphu.vn/luat-thue-thu-nhap-ca-nhan-119260623093630882.htm",
    tvplLaw09: "https://thuvienphapluat.vn/van-ban/EN/Thue-Phi-Le-Phi/Law-09-2026-QH16-amendments-to-some-articles-of-the-Law-on-personal-income-tax/713126/tieng-anh.aspx",
    vbDecree253: "https://vanban.chinhphu.vn/?pageid=27160&docid=218684",
    vbplDecree253: "https://vbpl.vn/van-ban/chi-tiet/nghi-dinh-so-253-2026-nd-cp-quy-dinh-chi-tiet-mot-so-dieu-va-bien-phap-de-to-chuc-huong-dan-thi-hanh-luat-thue-thu-nhap-ca-nhan--56844f80-7e93-11f1-92c2-fd52353fce98",
    tvplDecree253: "https://thuvienphapluat.vn/van-ban/Thue-Phi-Le-Phi/Nghi-dinh-253-2026-ND-CP-huong-dan-Luat-Thue-thu-nhap-ca-nhan-699193.aspx",
    vbCircular87: "https://vanban.chinhphu.vn/?pageid=27160&docid=218772",
    vbCircular89: "https://vanban.chinhphu.vn/?pageid=27160&docid=218974",
    vbplCircular87: "https://vbpl.vn/en/van-ban/chi-tiet/thong-tu-so-87-2026-tt-btc-quy-dinh-chi-tiet-mot-so-dieu-cua-luat-thue-thu-nhap-ca-nhan-va-nghi-dinh-so-253-2026-nd-cp-cua-chinh-phu-quy-dinh-chi-tiet-mot-so-dieu-va-bien-phap-de-to-chuc-huong-dan-thi-hanh-luat-thue-thu-nhap-ca-nhan--34c6a180-7e67-11f1-ae2e-f33fa8a54625",
    xdWithholding: "https://xaydungchinhsach.chinhphu.vn/quy-dinh-moi-ve-khau-tru-thue-thu-nhap-ca-nhan-119260703150410707.htm",
    tvplWithholding: "https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/chinh-sach-moi/116418/khau-tru-thue-tncn-10-voi-thu-nhap-vang-lai-tu-5-trieu-dong-lan-tro-len-nghi-dinh-253-2026",
    tvplCommitment: "https://thuvienphapluat.vn/ma-so-thue/phap-luat-thue/tu-0172026-cam-ket-08-chinh-thuc-het-hieu-luc-237370.html",
    xdMedicalEducation: "https://xaydungchinhsach.chinhphu.vn/giam-tru-chi-phi-y-te-giao-duc-dao-tao-khi-tinh-thue-thu-nhap-ca-nhan-119260917164738421.htm",
    xdMedicalFinalise: "https://xaydungchinhsach.chinhphu.vn/nguoi-nop-thue-can-chuan-bi-gi-de-chi-phi-y-te-giao-duc-duoc-giam-tru-khi-tinh-thue-tncn-119260923170826068.htm",
    csoOvertime: "https://chinhsachonline.chinhphu.vn/cac-truong-hop-tien-luong-tien-cong-duoc-mien-thue-tncn-89971.htm",
    tchOvertime: "https://thuehaiquan.tapchikinhtetaichinh.vn/tien-lam-them-gio-duoc-mien-thue-thu-nhap-ca-nhan-doanh-nghiep-phai-co-can-cu-chung-minh-164628.html",
    tvplMealTimeline: "https://thuvienphapluat.vn/ma-so-thue/bai-viet/huong-dan-chi-tien-an-giua-ca-bang-tien-truoc-va-sau-01072026-theo-cong-van-13984-228676.html",
    eyMeal: "https://www.ey.com/vi_vn/technical/tax/tax-and-law-updates/tin-nhanh-tu-van-thue-nhan-su-thang-7-nam-2025-thay-doi-trong-viec-ap-dung-muc-tran-tien-an-giua-ca-duoc-mien-thue-thu-nhap-ca-nhan",
    csoCitDeductible: "https://chinhsachonline.chinhphu.vn/cac-khoan-chi-duoc-tru-khi-xac-dinh-thu-nhap-chiu-thue-tndn-92934.htm",
    tvplKhoanChi: "https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/chinh-sach-moi/123590/tien-dien-thoai-cong-tac-phi-van-phong-pham-co-phai-chiu-thue-tncn-khong",
    vbSiLaw: "https://vanban.chinhphu.vn/?pageid=27160&docid=211199",
    xdSiLaw: "https://xaydungchinhsach.chinhphu.vn/toan-van-luat-so-41-2024-qh15-bao-hiem-xa-hoi-119240723163650489.htm",
    xdSiBase: "https://xaydungchinhsach.chinhphu.vn/quy-dinh-can-cu-ty-le-dong-bhxh-119240726084122076.htm",
    vbDecree158: "https://vanban.chinhphu.vn/?docid=214189&pageid=27160",
    bcpRates2026: "https://baochinhphu.vn/chu-ho-kinh-doanh-dong-bhxh-bat-buoc-muc-nao-102260727110631734.htm",
    bcpUi: "https://baochinhphu.vn/quy-dinh-moi-ve-muc-dong-va-huong-bao-hiem-that-nghiep-102260107171705469.htm",
    vbEmploymentLaw: "https://vanban.chinhphu.vn/?pageid=27160&docid=214560",
    vbplDecree374: "https://vbpl.vn/van-ban/chi-tiet/nghi-dinh-so-374-2025-nd-cp-quy-dinh-chi-tiet-mot-so-dieu-cua-luat-viec-lam-ve-bao-hiem-that-nghiep--186281",
    vbDecree374: "https://vanban.chinhphu.vn/?pageid=27160&docid=216493",
    hnBhxhUi: "https://hanoi.baohiemxahoi.gov.vn/tintuc/Pages/chinh-sach-moi.aspx?ItemID=35866&CateID=266",
    tvplUiCeiling: "https://thuvienphapluat.vn/hoi-dap-phap-luat/muc-luong-toi-da-dong-bhtn-2026-bao-hiem-that-nghiep-la-bao-nhieu-138074502.html",
    bhxhForeign: "https://baohiemxahoi.gov.vn/tintuc/Pages/linh-vuc-bao-hiem-y-te.aspx?CateID=0&ItemID=25171",
    bcpForeignTopUp: "https://baochinhphu.vn/lao-dong-nuoc-ngoai-duoc-tra-them-1-tien-luong-thay-bao-hiem-that-nghiep-10226101211144485.htm",
    xdForeignGuide: "https://xaydungchinhsach.chinhphu.vn/huong-dan-nguoi-nuoc-ngoai-lam-viec-tai-viet-nam-tham-gia-bhxh-bhyt-bhtn-119261125104859501.htm",
    xdMinWage2026: "https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-293-2025-nd-cp-quy-dinh-muc-luong-toi-thieu-doi-voi-nguoi-lao-dong-lam-viec-theo-hop-dong-lao-dong-119251110172808433.htm",
    vbMinWage2026: "https://vanban.chinhphu.vn/?pageid=27160&docid=215832",
    congbaoMinWage2026: "https://congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2025/11/46568/59713-1-20251591-1592293-2025-nd-cp.pdf",
    vbMinWage2027: "https://vanban.chinhphu.vn/?pageid=27160&docid=220166",
    xdMinWage2027: "https://xaydungchinhsach.chinhphu.vn/tang-luong-toi-thieu-vung-119261103154957063.htm",
    xdMinWage2027Decree: "https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-399-2026-nd-cp-quy-dinh-muc-luong-toi-thieu-tu-01-01-2027-11926110315241276.htm",
    xdLocalities2027: "https://xaydungchinhsach.chinhphu.vn/danh-muc-dia-ban-ap-dung-muc-luong-toi-thieu-tu-01-01-2027-119261103153601628.htm",
    vbBaseSalary: "https://vanban.chinhphu.vn/?pageid=27160&docid=218107",
    bcpBaseSalary: "https://baochinhphu.vn/chinh-thuc-tang-luong-co-so-len-2530000-dong-thang-tu-01-7-2026-102260516214238878.htm",
    bhxhBaseSalary: "https://baohiemxahoi.gov.vn/tintuc/pages/linh-vuc-bao-hiem-y-te.aspx?CateID=0&ItemID=26780",
    vbAccident: "https://vanban.chinhphu.vn/?pageid=27160&docid=220428",
    bcpAccident: "https://baochinhphu.vn/quy-dinh-moi-ve-muc-dong-bhxh-bat-buoc-vao-quy-bao-hiem-tai-nan-lao-dong-benh-nghe-nghiep-102261128182252702.htm",
    vbLabourCode: "https://vanban.chinhphu.vn/?pageid=27160&docid=198540",
    vbDecree145: "https://vanban.chinhphu.vn/?pageid=27160&docid=201967",
    bcpProbation: "https://baochinhphu.vn/thoi-gian-thu-viec-co-phai-dong-bhxh-102260130123109512.htm",
    vidiUnion: "https://vidi.mof.gov.vn/bo-tai-chinh/lanh-dao-chi-dao-1/dieu-chinh-giam-muc-dong-doan-phi-cong-doan",
    tvplUnionDues: "https://thuvienphapluat.vn/phap-luat-doanh-nghiep/bai-viet/cap-nhat-muc-dong-doan-phi-cong-doan-tu-172026-cua-nguoi-lao-dong-21693.html",
    xdDecree105: "https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-dinh-105-2026-nd-cp-ve-quy-dinh-huong-dan-thi-hanh-tai-chinh-cong-doan-119260414115729178.htm",
    mojUnion: "https://moj.gov.vn/portal/tin-tuc/infographic/3-truong-hop-uoc-mien-giam-kinh-phi-cong-oan-ti1lu663e1.html",
    bcpUnionFund: "https://baochinhphu.vn/de-xuat-quy-dinh-moi-ve-doi-tuong-dong-kinh-phi-cong-doan-102250802172830192.htm",
    bcpHolidays: "https://baochinhphu.vn/quoc-hoi-dong-y-bo-sung-2-ngay-nghi-le-duoc-huong-nguyen-luong-102261121121448218.htm",
    xdResolution28: "https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-28-2026-qh16-ve-phat-trien-van-hoa-viet-nam-119260508142130402.htm",
    qhHolidays: "https://quochoi.vn/tintuc/Pages/tin-doan-dai-bieu-quoc-hoi.aspx?ItemID=103147"
  };

  function hostLabel(url) {
    return new URL(url).hostname.replace(/^www\./, "");
  }

  function labelled(urls) {
    const total = {};
    urls.forEach((url) => { total[hostLabel(url)] = (total[hostLabel(url)] || 0) + 1; });
    const seen = {};
    return urls.map((url) => {
      const host = hostLabel(url);
      seen[host] = (seen[host] || 0) + 1;
      return [total[host] > 1 ? `${host} (${seen[host]})` : host, url];
    });
  }

  /* ------------------------------------------------------------------
   * Source documents shown as cards in the "Legal basis" section.
   * ------------------------------------------------------------------ */
  const DOCUMENTS = [
    {
      title: "Luật Thuế thu nhập cá nhân số 109/2025/QH15",
      effective: D("Ban hành 10/12/2025; hiệu lực 01/07/2026; tiền lương, tiền công của cá nhân cư trú áp dụng từ kỳ tính thuế 2026. Luật 09/2026/QH16 (24/04/2026) chỉ sửa ngưỡng doanh thu kinh doanh, không đổi quy định tiền lương, tiền công", "Issued 10/12/2025; effective 01/07/2026; resident salary rules apply from the 2026 tax period. Luật 09/2026/QH16 (24/04/2026) only changes business revenue thresholds, not salary rules"),
      links: [U.vbPitLaw, U.xdPitLawText, U.xdBracket, U.xdDeduction, U.xdSalaryTax, U.xdExempt, U.tvplLaw09]
    },
    {
      title: D("Nghị định 253/2026/NĐ-CP và Thông tư 87/2026/TT-BTC; Thông tư 89/2026/TT-BTC (quản lý thuế)", "Nghị định 253/2026/NĐ-CP and Thông tư 87/2026/TT-BTC; Thông tư 89/2026/TT-BTC (tax administration)"),
      effective: D("01/07/2026; tiền lương, tiền công của cá nhân cư trú áp dụng từ kỳ tính thuế 2026", "01/07/2026; resident salary rules apply from the 2026 tax period"),
      links: [U.vbDecree253, U.vbplDecree253, U.vbCircular87, U.vbCircular89, U.csoOvertime, U.xdWithholding, U.xdMedicalEducation, U.xdMedicalFinalise]
    },
    {
      title: D("Nghị định 320/2025/NĐ-CP (thuế thu nhập doanh nghiệp, chi trang phục)", "Nghị định 320/2025/NĐ-CP (corporate income tax, clothing costs)"),
      effective: "15/12/2025",
      links: [U.csoCitDeductible]
    },
    {
      title: "Luật Bảo hiểm xã hội số 41/2024/QH15; Nghị định 158/2025/NĐ-CP; Luật Bảo hiểm y tế",
      effective: "01/07/2025",
      links: [U.vbSiLaw, U.vbDecree158, U.xdSiBase, U.bcpRates2026]
    },
    {
      title: "Luật Việc làm số 74/2025/QH15; Nghị định 374/2025/NĐ-CP",
      effective: "01/01/2026",
      links: [U.vbEmploymentLaw, U.vbplDecree374, U.bcpUi, U.hnBhxhUi]
    },
    {
      title: D("Nghị định 293/2025/NĐ-CP (lương tối thiểu vùng 2026)", "Nghị định 293/2025/NĐ-CP (2026 regional minimum wage)"),
      effective: "01/01/2026",
      when: (p) => p.year === 2026,
      links: [U.vbMinWage2026, U.xdMinWage2026, U.congbaoMinWage2026]
    },
    {
      title: D("Nghị định 399/2026/NĐ-CP (lương tối thiểu vùng 2027 và danh mục địa bàn)", "Nghị định 399/2026/NĐ-CP (2027 regional minimum wage and locality list)"),
      effective: "01/01/2027",
      when: (p) => p.year === 2027,
      links: [U.vbMinWage2027, U.xdMinWage2027, U.xdMinWage2027Decree, U.xdLocalities2027]
    },
    {
      title: D("Nghị định 161/2026/NĐ-CP (mức lương cơ sở, thay Nghị định 73/2024/NĐ-CP)", "Nghị định 161/2026/NĐ-CP (base salary, replacing Nghị định 73/2024/NĐ-CP)"),
      effective: "01/07/2026",
      links: [U.vbBaseSalary, U.bcpBaseSalary, U.bhxhBaseSalary]
    },
    {
      title: D("Nghị định 424/2026/NĐ-CP (mức đóng quỹ tai nạn lao động, bệnh nghề nghiệp)", "Nghị định 424/2026/NĐ-CP (workplace accident and occupational disease fund rate)"),
      effective: "01/02/2027",
      when: (p) => p.year === 2027,
      links: [U.vbAccident, U.bcpAccident]
    },
    {
      title: D("Bộ luật Lao động số 45/2019/QH14 (Điều 168 khoản 3: khoản trả thêm khi không thuộc diện bảo hiểm); Nghị định 145/2020/NĐ-CP", "Bộ luật Lao động số 45/2019/QH14 (Art. 168 clause 3: payment in lieu of insurance); Nghị định 145/2020/NĐ-CP"),
      effective: "01/01/2021",
      links: [U.vbLabourCode, U.vbDecree145, U.csoOvertime, U.bcpForeignTopUp]
    },
    {
      title: D("Nghị quyết 28/2026/QH16 (24/11 là Ngày Văn hóa Việt Nam, người lao động nghỉ hưởng nguyên lương)", "Nghị quyết 28/2026/QH16 (24 Nov is Vietnamese Culture Day, a paid day off)"),
      effective: "01/07/2026",
      when: (p) => p.year > 2026 || p.month >= 7,
      links: [U.xdResolution28, U.bcpHolidays]
    },
    {
      title: "Luật Công đoàn số 50/2024/QH15; Quyết định 61/QĐ-TLĐ, Quyết định 268/QĐ-TLĐ; Nghị định 105/2026/NĐ-CP",
      effective: D("Luật và Quyết định 61/QĐ-TLĐ: 01/07/2025; Quyết định 268/QĐ-TLĐ: 11/08/2026", "Law and Decision 61/QĐ-TLĐ: 01/07/2025; Decision 268/QĐ-TLĐ: 11/08/2026"),
      links: [U.vidiUnion, U.xdDecree105, U.mojUnion, U.bcpUnionFund]
    },
    {
      title: D("Luật sửa đổi, bổ sung một số điều của Bộ luật Lao động, Luật Việc làm… (Quốc hội thông qua 21/11/2026)", "Luật sửa đổi, bổ sung một số điều của Bộ luật Lao động, Luật Việc làm… (passed by the National Assembly on 21/11/2026)"),
      effective: D("01/03/2027; bổ sung ngày nghỉ lễ 27/7 và 24/11 (13 ngày lễ/năm); chưa có số hiệu luật chính thức", "01/03/2027; adds public holidays 27 Jul and 24 Nov (13 holidays a year); official law number not yet published"),
      when: (p) => p.year === 2027,
      links: [U.bcpHolidays, U.qhHolidays]
    }
  ];

  /* ------------------------------------------------------------------
   * Figures table: every applied amount with instrument, effective date,
   * cross-check sources, and a status flag ("ok" or "review").
   * ------------------------------------------------------------------ */
  const nf = (lang) => new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 2 });
  const vnd = (lang, value) => `${nf(lang).format(value)}\u00a0₫`;
  const pct = (lang, value) => new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US", { style: "percent", maximumFractionDigits: 2 }).format(value);
  const both = (fn) => ({ vi: fn("vi"), en: fn("en") });
  const regionList = (table, lang) => [1, 2, 3, 4]
    .map((region) => `${lang === "vi" ? "Vùng" : "Region"} ${["I", "II", "III", "IV"][region - 1]}: ${vnd(lang, table[region])}`).join(" · ");
  const CARRY_2027 = { vi: "Chưa có văn bản điều chỉnh riêng cho 2027; dùng mức đang có hiệu lực gần nhất.", en: "No 2027-specific instrument yet; the latest rule in force is used." };
  const positive = (value) => Number(value) > 0;

  const FIGURES = [
    {
      id: "minimumWage",
      label: { vi: "Lương tối thiểu vùng (tháng, giờ)", en: "Regional minimum wage (monthly, hourly)" },
      value: (p) => both((l) => `${regionList(p.minimumWage, l)} — ${l === "vi" ? "giờ" : "hourly"}: ${[1, 2, 3, 4].map((r) => nf(l).format(p.minimumWageHourly[r])).join(" / ")}`),
      basis: (p) => (p.year === 2026 ? "Nghị định 293/2025/NĐ-CP" : "Nghị định 399/2026/NĐ-CP"),
      effective: (p) => (p.year === 2026 ? "01/01/2026" : "01/01/2027"),
      links: (p) => (p.year === 2026 ? [U.vbMinWage2026, U.xdMinWage2026, U.congbaoMinWage2026] : [U.vbMinWage2027, U.xdMinWage2027, U.xdMinWage2027Decree]),
      status: () => "ok"
    },
    {
      id: "referenceSalary",
      label: { vi: "Mức tham chiếu (= lương cơ sở)", en: "Reference level (= base salary)" },
      value: (p) => both((l) => `${vnd(l, p.referenceSalary)} / ${l === "vi" ? "tháng" : "month"}`),
      basis: (p) => (p.referenceSalary === 2340000 ? D("Nghị định 73/2024/NĐ-CP (thay bởi Nghị định 161/2026/NĐ-CP)", "Nghị định 73/2024/NĐ-CP (replaced by Nghị định 161/2026/NĐ-CP)") : "Nghị định 161/2026/NĐ-CP"),
      effective: (p) => (p.referenceSalary === 2340000 ? D("01/07/2024 đến 30/06/2026", "01/07/2024 to 30/06/2026") : "01/07/2026"),
      links: () => [U.vbBaseSalary, U.bcpBaseSalary, U.bhxhBaseSalary],
      status: (p) => (p.year === 2027 ? "review" : "ok"),
      reason: (p) => (p.year === 2027 ? CARRY_2027 : null),
      relevant: (i) => i.insured !== false
    },
    {
      id: "insuranceCeiling",
      label: { vi: "Trần lương đóng BHXH, BHYT (20 lần mức tham chiếu)", en: "SI / HI salary ceiling (20× reference level)" },
      value: (p) => both((l) => vnd(l, p.ceilingMultiple * p.referenceSalary)),
      basis: () => "Luật Bảo hiểm xã hội 41/2024/QH15 Điều 31 khoản 1",
      effective: () => "01/07/2025",
      links: () => [U.xdSiBase, U.vbSiLaw, U.bhxhBaseSalary],
      status: (p) => (p.year === 2027 ? "review" : "ok"),
      reason: (p) => (p.year === 2027 ? CARRY_2027 : null),
      relevant: (i) => i.insured !== false
    },
    {
      id: "insuranceFloor",
      label: { vi: "Mức thấp nhất của lương đóng BHXH (mức tham chiếu)", en: "Minimum SI contribution salary (reference level)" },
      value: (p) => both((l) => (l === "vi"
        ? `${vnd(l, p.referenceSalary)}; tiền lương của người làm đủ thời giờ vẫn không được thấp hơn lương tối thiểu vùng (công cụ cảnh báo khi thấp hơn)`
        : `${vnd(l, p.referenceSalary)}; full-time pay still cannot be below the regional minimum wage (the tool warns when it is)`)),
      basis: () => "Luật Bảo hiểm xã hội 41/2024/QH15 Điều 31 khoản 1 điểm đ",
      effective: () => "01/07/2025",
      links: () => [U.xdSiBase, U.vbSiLaw, U.vbDecree158],
      status: (p) => (p.year === 2027 ? "review" : "ok"),
      reason: (p) => (p.year === 2027 ? CARRY_2027 : null),
      relevant: (i) => i.insured !== false
    },
    {
      id: "unemploymentCeiling",
      label: { vi: "Trần lương đóng BHTN (20 lần lương tối thiểu vùng)", en: "UI salary ceiling (20× regional minimum wage)" },
      value: (p) => both((l) => regionList(Object.fromEntries([1, 2, 3, 4].map((r) => [r, p.ceilingMultiple * p.minimumWage[r]])), l)),
      basis: () => "Luật Việc làm 74/2025/QH15 Điều 34 khoản 2",
      effective: () => "01/01/2026",
      links: () => [U.vbEmploymentLaw, U.hnBhxhUi, U.tvplUiCeiling],
      status: () => "ok",
      relevant: (i) => i.insured !== false && i.nationality !== "foreign"
    },
    {
      id: "insuranceRates",
      label: { vi: "Tỷ lệ BHXH, BHYT, BHTN", en: "SI, HI, and UI rates" },
      value: (p) => both((l) => {
        const e = p.employeeRates;
        const r = p.employerRates;
        return l === "vi"
          ? `Người lao động: ${pct(l, e.social)} + ${pct(l, e.health)} + ${pct(l, e.unemployment)}; doanh nghiệp: ${pct(l, r.social)} + ${pct(l, r.health)} + ${pct(l, r.unemployment)} (chưa gồm quỹ tai nạn lao động)`
          : `Employee: ${pct(l, e.social)} + ${pct(l, e.health)} + ${pct(l, e.unemployment)}; employer: ${pct(l, r.social)} + ${pct(l, r.health)} + ${pct(l, r.unemployment)} (excluding the accident fund)`;
      }),
      basis: () => "Luật BHXH 41/2024/QH15 Điều 32–34; Luật Bảo hiểm y tế; Luật Việc làm 74/2025/QH15; Nghị định 374/2025/NĐ-CP",
      effective: () => D("01/07/2025 (BHXH, BHYT); 01/01/2026 (BHTN)", "01/07/2025 (SI, HI); 01/01/2026 (UI)"),
      links: () => [U.bcpRates2026, U.bcpUi, U.xdSiBase],
      status: () => "ok",
      relevant: (i) => i.insured !== false
    },
    {
      id: "accidentFund",
      label: { vi: "Quỹ tai nạn lao động, bệnh nghề nghiệp (doanh nghiệp đóng)", en: "Workplace accident & disease fund (employer)" },
      value: (p) => both((l) => `${pct(l, p.accidentRate)} ${l === "vi" ? "quỹ tiền lương đóng BHXH" : "of the SI payroll"}${p.accidentRate === 0.003
        ? (l === "vi"
          ? "; doanh nghiệp thành lập hoặc chuyển đổi từ 01/02/2027 có 1–10 lao động: 0% trong 12 tháng (công cụ không tự áp dụng)"
          : "; firms set up or converted from 01/02/2027 with 1–10 employees: 0% for 12 months (not applied automatically)")
        : ""}`),
      basis: (p) => (p.accidentRate === 0.003
        ? D("Nghị định 424/2026/NĐ-CP (0,3% đến 31/12/2027; 0,5% từ 01/01/2028)", "Nghị định 424/2026/NĐ-CP (0.3% until 31/12/2027; 0.5% from 01/01/2028)")
        : D("Mức thông thường 0,5% (Nghị định 58/2020/NĐ-CP, thay bởi Nghị định 424/2026/NĐ-CP từ 01/02/2027)", "Standard rate 0.5% (Nghị định 58/2020/NĐ-CP, replaced by Nghị định 424/2026/NĐ-CP from 01/02/2027)")),
      effective: (p) => (p.accidentRate === 0.003 ? "01/02/2027" : D("đến 31/01/2027", "until 31/01/2027")),
      links: (p) => (p.accidentRate === 0.003 ? [U.vbAccident, U.bcpAccident] : [U.bcpRates2026, U.vbAccident]),
      status: () => "ok",
      relevant: (i) => i.insured !== false
    },
    {
      id: "foreignInsurance",
      label: { vi: "Người lao động nước ngoài", en: "Foreign employees" },
      value: (p) => both((l) => (l === "vi"
        ? `Người lao động: BHXH ${pct(l, p.foreignEmployeeRates.social)} + BHYT ${pct(l, p.foreignEmployeeRates.health)}; doanh nghiệp: BHXH ${pct(l, p.foreignEmployerRates.social)} + BHYT ${pct(l, p.foreignEmployerRates.health)} + quỹ tai nạn ${pct(l, p.accidentRate)}; không đóng BHTN, thay vào đó doanh nghiệp trả thêm cùng kỳ lương ${pct(l, p.employerRates.unemployment)} tiền lương (chịu thuế TNCN). Người không thuộc diện BHXH bắt buộc: khoản trả thêm tương đương mức doanh nghiệp đóng BHXH bắt buộc và BHTN`
        : `Employee: SI ${pct(l, p.foreignEmployeeRates.social)} + HI ${pct(l, p.foreignEmployeeRates.health)}; employer: SI ${pct(l, p.foreignEmployerRates.social)} + HI ${pct(l, p.foreignEmployerRates.health)} + accident fund ${pct(l, p.accidentRate)}; no UI — instead the employer pays an extra ${pct(l, p.employerRates.unemployment)} of salary with each pay (subject to PIT). Not covered by mandatory SI: the extra payment equals the employer's SI and UI shares`)),
      basis: () => D("Luật BHXH 41/2024/QH15 Điều 2 khoản 2; Luật Việc làm 74/2025/QH15 Điều 31; Bộ luật Lao động 2019 Điều 168 khoản 3; Nghị định 374/2025/NĐ-CP Điều 4 khoản 2", "Luật BHXH 41/2024/QH15 Art. 2 clause 2; Luật Việc làm 74/2025/QH15 Art. 31; Bộ luật Lao động 2019 Art. 168 clause 3; Nghị định 374/2025/NĐ-CP Art. 4 clause 2"),
      effective: () => D("01/07/2025 (HĐLĐ xác định thời hạn từ đủ 12 tháng); 01/01/2026 (mức 1%)", "01/07/2025 (fixed-term contracts of 12+ months); 01/01/2026 (1% rate)"),
      links: () => [U.bcpForeignTopUp, U.xdForeignGuide, U.vbDecree374, U.bhxhForeign],
      status: () => "ok",
      relevant: (i) => i.nationality === "foreign"
    },
    {
      id: "pitBrackets",
      label: { vi: "Biểu thuế lũy tiến từng phần (cá nhân cư trú, theo tháng)", en: "Progressive PIT brackets (residents, monthly)" },
      value: (p) => both((l) => p.taxBrackets.map((b, i) => {
        const lower = i === 0 ? 0 : p.taxBrackets[i - 1].limit;
        const range = b.limit === Infinity ? `> ${nf(l).format(lower / 1e6)}` : `${nf(l).format(lower / 1e6)}–${nf(l).format(b.limit / 1e6)}`;
        return `${range} ${l === "vi" ? "triệu" : "m"}: ${pct(l, b.rate)}`;
      }).join(" · ")),
      basis: () => "Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 8, 9",
      effective: () => D("Từ kỳ tính thuế 2026", "From the 2026 tax period"),
      links: () => [U.xdBracket, U.xdSalaryTax, U.vbPitLaw],
      status: () => "ok",
      relevant: (i) => i.residency !== "nonresident"
    },
    {
      id: "familyDeduction",
      label: { vi: "Giảm trừ gia cảnh", en: "Family deductions" },
      value: (p) => both((l) => `${l === "vi" ? "Bản thân" : "Taxpayer"}: ${vnd(l, p.personalDeduction)}; ${l === "vi" ? "mỗi người phụ thuộc" : "each dependant"}: ${vnd(l, p.dependentDeduction)} / ${l === "vi" ? "tháng" : "month"}`),
      basis: () => "Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 10",
      effective: () => D("Từ kỳ tính thuế 2026", "From the 2026 tax period"),
      links: () => [U.xdDeduction, U.vbPitLaw],
      status: (p) => (p.year === 2027 ? "review" : "ok"),
      reason: (p) => (p.year === 2027
        ? { vi: "Luật cho phép điều chỉnh mức giảm trừ theo biến động giá cả, thu nhập; chưa có điều chỉnh nào cho 2027 nên dùng mức hiện hành.", en: "The law allows deductions to be adjusted for price and income changes; none has been issued for 2027, so current amounts are used." }
        : null),
      relevant: (i) => i.residency !== "nonresident" && i.contract === "standard"
    },
    {
      id: "medicalEducation",
      label: { vi: "Giảm trừ chi y tế, giáo dục – đào tạo (khi tự quyết toán năm)", en: "Medical and education deductions (at annual self-finalisation)" },
      value: (p) => both((l) => (l === "vi"
        ? `Y tế: tối đa ${vnd(l, p.medicalDeductionAnnualCap)}; giáo dục – đào tạo: tối đa ${vnd(l, p.educationDeductionAnnualCap)} / năm, tính chung cho bản thân và người phụ thuộc. Chỉ được trừ khi tự quyết toán thuế (không ủy quyền cho doanh nghiệp), nên không làm thay đổi lương net hằng tháng; cần hóa đơn, chứng từ (y tế kèm bảng kê chi phí)`
        : `Medical: up to ${vnd(l, p.medicalDeductionAnnualCap)}; education: up to ${vnd(l, p.educationDeductionAnnualCap)} per year, combined for you and your dependants. Claimed only when you file your own annual finalisation (not via the employer), so monthly take-home does not change; invoices required (medical also needs the itemised statement)`)),
      basis: () => D("Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 11 khoản 2; Nghị định 253/2026/NĐ-CP Điều 49, Điều 51 khoản 3", "Luật Thuế thu nhập cá nhân 109/2025/QH15 Art. 11 clause 2; Nghị định 253/2026/NĐ-CP Art. 49, Art. 51 clause 3"),
      effective: () => D("Kỳ tính thuế 2026 trở đi (quyết toán năm)", "Tax period 2026 onwards (annual finalisation)"),
      links: () => [U.xdMedicalFinalise, U.xdMedicalEducation, U.vbDecree253],
      status: (p) => (p.year === 2026 ? "review" : "ok"),
      reason: (p) => (p.year === 2026
        ? { vi: "Hướng dẫn của Chính phủ nêu áp dụng “từ 01/07/2026”; chưa rõ chi phí phát sinh 01–06/2026 có được trừ khi quyết toán năm 2026 hay không.", en: "Government guidance says “from 1 Jul 2026”; it is unclear whether costs incurred in Jan–Jun 2026 count at the 2026 finalisation." }
        : null),
      relevant: (i) => positive(i.medicalAnnual) || positive(i.educationAnnual)
    },
    {
      id: "nonResident",
      label: { vi: "Cá nhân không cư trú", en: "Non-residents" },
      value: (p) => both((l) => (l === "vi"
        ? `${pct(l, p.nonResidentRate)} trên tiền lương, tiền công nhận được do làm việc tại Việt Nam, không giảm trừ; cư trú nếu có mặt từ 183 ngày hoặc có nơi ở thường xuyên`
        : `${pct(l, p.nonResidentRate)} on pay for work in Vietnam, no deductions; resident if present 183+ days or with a regular residence`)),
      basis: () => "Luật Thuế thu nhập cá nhân 109/2025/QH15",
      effective: () => "01/07/2026",
      links: () => [U.xdSalaryTax, U.vbPitLaw],
      status: () => "ok",
      relevant: (i) => i.residency === "nonresident"
    },
    {
      id: "withholding",
      label: { vi: "Khấu trừ 10% (không có HĐLĐ hoặc HĐLĐ dưới 3 tháng)", en: "10% withholding (no contract or under 3 months)" },
      value: (p) => both((l) => (l === "vi"
        ? `${pct(l, p.withholdingRate)} khi mỗi lần chi trả từ ${vnd(l, p.withholdingThreshold)}; dưới ngưỡng chỉ khấu trừ khi cá nhân yêu cầu`
        : `${pct(l, p.withholdingRate)} when a payment is ${vnd(l, p.withholdingThreshold)} or more; below that only on request`)),
      basis: (p) => (p.withholdingThreshold === 5000000
        ? "Nghị định 253/2026/NĐ-CP Điều 50 khoản 2"
        : D("Thông tư 111/2013/TT-BTC Điều 25 khoản 1 điểm i (ngưỡng cũ; số đã khấu trừ được quyết toán theo Nghị định 253/2026/NĐ-CP Điều 70 khoản 2)", "Thông tư 111/2013/TT-BTC Art. 25 clause 1 point i (old threshold; amounts withheld are trued up under Nghị định 253/2026/NĐ-CP Art. 70 clause 2)")),
      effective: (p) => (p.withholdingThreshold === 5000000 ? "01/07/2026" : D("đến 30/06/2026", "until 30/06/2026")),
      links: () => [U.xdWithholding, U.tvplWithholding, U.vbDecree253],
      status: () => "ok",
      relevant: (i) => i.contract !== "standard" && i.residency !== "nonresident"
    },
    {
      id: "commitment",
      label: { vi: "Cam kết để chưa khấu trừ 10% (trước đây mẫu 08/CK-TNCN)", en: "Commitment to skip 10% withholding (formerly form 08/CK-TNCN)" },
      value: () => both((l) => (l === "vi"
        ? "Áp dụng khi thu nhập chịu thuế ước tính sau giảm trừ gia cảnh chưa đến mức phải nộp thuế"
        : "Applies when estimated taxable income after family deductions is below the taxable level")),
      basis: (p) => (p.periodId === "2026-01"
        ? D("Thông tư 111/2013/TT-BTC Điều 25 khoản 1 điểm i; mẫu 08/CK-TNCN (Thông tư 80/2021/TT-BTC)", "Thông tư 111/2013/TT-BTC Art. 25 clause 1 point i; form 08/CK-TNCN (Thông tư 80/2021/TT-BTC)")
        : D("Nghị định 253/2026/NĐ-CP Điều 50 khoản 2; Thông tư 89/2026/TT-BTC (thay Thông tư 80/2021/TT-BTC)", "Nghị định 253/2026/NĐ-CP Art. 50 clause 2; Thông tư 89/2026/TT-BTC (replaces Thông tư 80/2021/TT-BTC)")),
      effective: (p) => (p.periodId === "2026-01" ? D("đến 30/06/2026", "until 30/06/2026") : "01/07/2026"),
      links: () => [U.xdWithholding, U.vbCircular89, U.tvplCommitment],
      status: (p) => (p.periodId === "2026-01" ? "ok" : "review"),
      reason: (p) => (p.periodId === "2026-01" ? null : {
        vi: "Nghị định 253/2026 vẫn cho phép cam kết theo mẫu của văn bản về quản lý thuế, nhưng Thông tư 89/2026/TT-BTC (thay Thông tư 80/2021/TT-BTC) không ban hành mẫu cam kết; mẫu 08/CK-TNCN hết căn cứ và chưa có mẫu chính thức thay thế.",
        en: "Decree 253/2026 still allows the commitment on the tax-administration template, but Circular 89/2026/TT-BTC (replacing Circular 80/2021/TT-BTC) issues no such template; form 08/CK-TNCN lost its basis and no official replacement exists yet."
      }),
      relevant: (i) => Boolean(i.taxCommitment)
    },
    {
      id: "meal",
      label: { vi: "Tiền ăn giữa ca, ăn trưa bằng tiền", en: "Cash meal allowance" },
      value: (p) => both((l) => (Number.isFinite(p.mealExemption)
        ? (l === "vi"
          ? `Miễn thuế đến ${vnd(l, p.mealExemption)} / người / tháng; phần vượt tính thuế; bữa ăn do doanh nghiệp tổ chức, mua suất hoặc cấp phiếu ăn không tính thuế`
          : `Exempt up to ${vnd(l, p.mealExemption)} per person per month; the excess is taxable; meals the employer provides or buys, or vouchers, are not taxed`)
        : (l === "vi"
          ? "Không có mức trần luật định (mức 730.000 ₫ hết hiệu lực từ 15/06/2025); đơn vị tự quy định trong hợp đồng, quy chế"
          : "No statutory cap (the VND 730,000 cap lapsed on 15 Jun 2025); the employer sets it in the contract or policy"))),
      basis: (p) => (Number.isFinite(p.mealExemption)
        ? "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm g"
        : D("Thông tư 003/2025/TT-BNV Điều 19 (bãi bỏ mức 730.000 ₫); Công văn 5106/CT-CS ngày 12/11/2025", "Thông tư 003/2025/TT-BNV Điều 19 (repeals the VND 730,000 cap); Công văn 5106/CT-CS of 12/11/2025")),
      effective: (p) => (Number.isFinite(p.mealExemption) ? "01/07/2026" : D("01/01/2026 đến 30/06/2026", "01/01/2026 to 30/06/2026")),
      links: (p) => (Number.isFinite(p.mealExemption) ? [U.vbDecree253, U.tvplDecree253, U.tchOvertime] : [U.eyMeal, U.tvplMealTimeline]),
      status: () => "ok",
      relevant: (i) => positive(i.meal)
    },
    {
      id: "housing",
      label: { vi: "Tiền thuê nhà do công ty trả thay", en: "Rent paid on the employee's behalf" },
      value: (p) => both((l) => (l === "vi"
        ? `Tính thuế theo số thực tế nhưng không vượt ${pct(l, p.housingCapRate)} thu nhập chịu thuế khác tại đơn vị; nhà ở do doanh nghiệp xây cho người lao động không tính thuế`
        : `Taxed at the actual amount but capped at ${pct(l, p.housingCapRate)} of other taxable income at the employer; employer-built housing is not taxed`)),
      basis: () => "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm h",
      effective: () => D("Kỳ tính thuế 2026 (cá nhân cư trú)", "Tax period 2026 (residents)"),
      links: () => [U.tvplDecree253, U.tchOvertime, U.vbDecree253],
      status: () => "ok",
      relevant: (i) => positive(i.housing)
    },
    {
      id: "clothing",
      label: { vi: "Trang phục bằng tiền", en: "Cash clothing allowance" },
      value: (p) => both((l) => (l === "vi"
        ? `Miễn thuế đến ${vnd(l, p.clothingExemptionAnnual)} / người / năm (công cụ chia đều 12 tháng); trang phục hiện vật có hóa đơn không bị khống chế mức này`
        : `Exempt up to ${vnd(l, p.clothingExemptionAnnual)} per person per year (spread over 12 months by the tool); in-kind uniforms with invoices are not capped`)),
      basis: () => "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm đ; Nghị định 320/2025/NĐ-CP Điều 10 khoản 8 điểm đ",
      effective: () => D("15/12/2025 (thuế TNDN); 01/07/2026", "15/12/2025 (corporate income tax); 01/07/2026"),
      links: () => [U.csoCitDeductible, U.vbDecree253, U.tvplKhoanChi],
      status: () => "ok",
      relevant: (i) => positive(i.clothing)
    },
    {
      id: "lumpSum",
      label: { vi: "Điện thoại, công tác phí, văn phòng phẩm (khoán chi)", en: "Phone, business travel, stationery (lump-sum expenses)" },
      value: () => both((l) => (l === "vi"
        ? "Không có mức trần số trong Nghị định; phần khoán chi theo quy chế, định mức được loại khỏi thu nhập chịu thuế, phần vượt tính thuế (nhập phần được miễn ở ô riêng)"
        : "No numeric cap in the decree; lump sums within the employer's policy and limits are excluded from taxable income, the excess is taxable (enter the exempt part in its own field)")),
      basis: () => "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm đ; Thông tư 87/2026/TT-BTC",
      effective: () => "01/07/2026",
      links: () => [U.vbDecree253, U.vbCircular87, U.tvplKhoanChi],
      status: () => "review",
      reason: () => ({ vi: "Chưa đọc toàn văn Thông tư 87/2026/TT-BTC; mức được miễn do người dùng khai theo quy chế đơn vị.", en: "The full text of Circular 87/2026/TT-BTC was not read; the exempt amount is entered by the user per employer policy." }),
      relevant: (i) => positive(i.phone) || positive(i.transport)
    },
    {
      id: "overtimeExemption",
      label: { vi: "Miễn thuế tiền lương làm thêm giờ, làm việc ban đêm", en: "PIT exemption for overtime and night-work pay" },
      value: (p) => both((l) => (l === "vi"
        ? `Miễn toàn bộ tiền lương trả cho giờ làm thêm, giờ làm ban đêm đúng pháp luật lao động (luật mới bỏ cụm “phần trả cao hơn”); phần trả vượt mức luật định tính thuế; doanh nghiệp phải có bảng chấm công hoặc chứng từ chứng minh (cá nhân không cư trú: ${p.overtimeExemption.nonResident === "full" ? "toàn bộ" : "chỉ phần chênh lệch so với giờ bình thường"} ở kỳ này)`
        : `All pay for lawful overtime and night hours is exempt (the new law drops the “part paid above normal” wording); amounts above the statutory level are taxable; the employer must keep timesheets or other proof (non-residents this period: ${p.overtimeExemption.nonResident === "full" ? "full pay" : "only the part above normal pay"})`)),
      basis: () => "Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 4 khoản 8; Nghị định 253/2026/NĐ-CP Điều 26",
      effective: () => D("Cá nhân cư trú: từ kỳ tính thuế 2026; không cư trú: từ 01/07/2026", "Residents: from the 2026 tax period; non-residents: from 01/07/2026"),
      links: () => [U.xdPitLawText, U.tchOvertime, U.csoOvertime, U.xdExempt],
      status: () => "ok",
      relevant: (i) => ["nightHours", "otWeekday", "otWeekdayNight", "otRest", "otRestNight", "otHoliday", "otHolidayNight"].some((k) => positive(i[k]))
    },
    {
      id: "overtimeRates",
      label: { vi: "Mức trả tối thiểu làm thêm giờ, làm đêm", en: "Minimum overtime and night-work pay" },
      value: (p) => both((l) => {
        const o = p.overtime;
        const night = (m) => pct(l, m + o.nightPremium + o.nightOvertimeExtra * m);
        return l === "vi"
          ? `Ngày thường ${pct(l, o.weekday)}; nghỉ hằng tuần ${pct(l, o.rest)}; lễ, tết ${pct(l, o.holiday)} (chưa kể lương ngày lễ); làm đêm thêm ${pct(l, o.nightPremium)}; làm thêm ban đêm thêm ${pct(l, o.nightOvertimeExtra)} mức ngày tương ứng (${night(o.weekday)} / ${night(o.rest)} / ${night(o.holiday)})`
          : `Normal day ${pct(l, o.weekday)}; weekly rest day ${pct(l, o.rest)}; public holiday ${pct(l, o.holiday)} (excluding holiday pay); night work adds ${pct(l, o.nightPremium)}; night overtime adds ${pct(l, o.nightOvertimeExtra)} of the day's rate (${night(o.weekday)} / ${night(o.rest)} / ${night(o.holiday)})`;
      }),
      basis: () => "Bộ luật Lao động 45/2019/QH14 Điều 98; Nghị định 145/2020/NĐ-CP Điều 55, 56",
      effective: () => "01/01/2021",
      links: () => [U.csoOvertime, U.vbLabourCode, U.vbDecree145],
      status: () => "ok",
      relevant: (i) => ["nightHours", "otWeekday", "otWeekdayNight", "otRest", "otRestNight", "otHoliday", "otHolidayNight"].some((k) => positive(i[k]))
    },
    {
      id: "overtimeLimit",
      label: { vi: "Giới hạn giờ làm thêm (dùng để cảnh báo)", en: "Overtime limits (used for a warning)" },
      value: (p) => both((l) => (l === "vi"
        ? `Không quá 50% giờ làm bình thường mỗi ngày; không quá ${p.overtime.monthlyHourLimit} giờ/tháng; không quá 200 giờ/năm (tối đa 300 giờ/năm ở một số ngành)`
        : `At most 50% of normal daily hours; ${p.overtime.monthlyHourLimit} hours per month; 200 hours per year (up to 300 in listed sectors)`)),
      basis: () => "Bộ luật Lao động 45/2019/QH14 Điều 107; Nghị định 145/2020/NĐ-CP Điều 59–62",
      effective: () => "01/01/2021",
      links: () => [U.vbLabourCode, U.vbDecree145],
      status: () => "ok",
      relevant: (i) => ["otWeekday", "otWeekdayNight", "otRest", "otRestNight", "otHoliday", "otHolidayNight"].some((k) => positive(i[k]))
    },
    {
      id: "holidays",
      label: { vi: "Ngày nghỉ lễ hưởng nguyên lương", en: "Paid public holidays" },
      value: (p) => both((l) => (p.year === 2026
        ? (l === "vi"
          ? "24/11 (Ngày Văn hóa Việt Nam) là ngày nghỉ hưởng nguyên lương từ năm 2026; làm việc ngày này tính như ngày lễ (300%)"
          : "24 Nov (Vietnamese Culture Day) is a paid day off from 2026; work on it is paid as a public holiday (300%)")
        : (l === "vi"
          ? "24/11 (Ngày Văn hóa Việt Nam) là ngày nghỉ hưởng nguyên lương; từ 01/03/2027 Bộ luật Lao động bổ sung 27/7 (Ngày Thương binh, liệt sĩ) và 24/11 vào danh mục ngày lễ (13 ngày/năm); làm việc những ngày này tính như ngày lễ (300%)"
          : "24 Nov (Vietnamese Culture Day) is a paid day off; from 01/03/2027 the Labour Code adds 27 Jul (War Invalids and Martyrs' Day) and 24 Nov to its holiday list (13 a year); work on them is paid as a public holiday (300%)"))),
      basis: (p) => (p.year === 2026
        ? D("Nghị quyết 28/2026/QH16 Điều 2", "Nghị quyết 28/2026/QH16 Art. 2")
        : D("Nghị quyết 28/2026/QH16 Điều 2; Luật sửa đổi, bổ sung một số điều của Bộ luật Lao động, Luật Việc làm… (thông qua 21/11/2026)", "Nghị quyết 28/2026/QH16 Art. 2; Luật sửa đổi, bổ sung một số điều của Bộ luật Lao động, Luật Việc làm… (passed 21/11/2026)")),
      effective: (p) => (p.year === 2026 ? "01/07/2026" : "01/07/2026; 01/03/2027"),
      links: (p) => (p.year === 2026 ? [U.xdResolution28, U.bcpHolidays] : [U.bcpHolidays, U.qhHolidays, U.xdResolution28]),
      when: (p) => p.year > 2026 || p.month >= 7,
      status: (p) => (p.year === 2026 ? "ok" : "review"),
      reason: (p) => (p.year === 2026 ? null
        : { vi: "Luật sửa đổi đã được thông qua nhưng chưa công bố số hiệu và toàn văn chính thức; ngày 24/11 đã có căn cứ từ Nghị quyết 28/2026/QH16.", en: "The amending law has passed but its number and official text are not yet published; 24 Nov already rests on Resolution 28/2026/QH16." }),
      relevant: (i) => positive(i.otHoliday) || positive(i.otHolidayNight)
    },
    {
      id: "probation",
      label: { vi: "Lương thử việc", en: "Probation pay" },
      value: (p) => both((l) => (l === "vi"
        ? `Tối thiểu ${pct(l, p.probationMinShare)} mức lương của công việc đó`
        : `At least ${pct(l, p.probationMinShare)} of the job's regular pay`)),
      basis: () => "Bộ luật Lao động 45/2019/QH14 Điều 26",
      effective: () => "01/01/2021",
      links: () => [U.vbLabourCode, U.bcpProbation],
      status: () => "ok",
      relevant: (i) => i.contract === "probation"
    },
    {
      id: "unionDues",
      label: { vi: "Đoàn phí công đoàn (người lao động là đoàn viên)", en: "Union dues (employee members)" },
      value: (p) => both((l) => (l === "vi"
        ? `${pct(l, p.unionEmployeeRate)} tiền lương đóng BHXH, tối đa ${pct(l, p.unionEmployeeCapRate)} mức lương cơ sở (= ${vnd(l, p.unionEmployeeCapRate * p.referenceSalary)}); Quyết định 61/QĐ-TLĐ tính đoàn phí ở doanh nghiệp nhà nước trên tiền lương thực lĩnh — công cụ dùng lương đóng BHXH`
        : `${pct(l, p.unionEmployeeRate)} of the SI salary, capped at ${pct(l, p.unionEmployeeCapRate)} of the base salary (= ${vnd(l, p.unionEmployeeCapRate * p.referenceSalary)}); Decision 61/QĐ-TLĐ bases dues at state-owned enterprises on net pay — the tool uses the SI salary`)),
      basis: () => D("Quyết định 61/QĐ-TLĐ (từ 01/07/2025); Quyết định 268/QĐ-TLĐ (từ 11/08/2026) của Tổng Liên đoàn Lao động Việt Nam", "Quyết định 61/QĐ-TLĐ (from 01/07/2025); Quyết định 268/QĐ-TLĐ (from 11/08/2026) of the Vietnam General Confederation of Labour"),
      effective: () => "01/07/2025; 11/08/2026",
      links: () => [U.vidiUnion, U.tvplUnionDues],
      status: (p) => (p.year === 2027 ? "review" : "ok"),
      reason: (p) => (p.year === 2027 ? CARRY_2027 : null),
      relevant: (i) => Boolean(i.unionMember)
    },
    {
      id: "unionFund",
      label: { vi: "Kinh phí công đoàn (doanh nghiệp đóng)", en: "Union fund (employer)" },
      value: (p) => both((l) => `${pct(l, p.unionEmployerRate)} ${l === "vi" ? "quỹ tiền lương làm căn cứ đóng BHXH" : "of the SI payroll"}`),
      basis: () => D("Luật Công đoàn 50/2024/QH15 Điều 29 khoản 1 điểm b (sửa đổi 2025); Nghị định 105/2026/NĐ-CP", "Luật Công đoàn 50/2024/QH15 Điều 29 khoản 1 điểm b (amended 2025); Nghị định 105/2026/NĐ-CP"),
      effective: () => "01/07/2025",
      links: () => [U.bcpUnionFund, U.xdDecree105, U.mojUnion],
      status: () => "ok"
    }
  ];

  const resolve = (value, p) => (typeof value === "function" ? value(p) : value);

  function figures(year, month) {
    const p = forPeriod(year, month);
    return FIGURES.filter((def) => !def.when || def.when(p)).map((def) => ({
      id: def.id,
      label: def.label,
      value: def.value(p),
      basis: def.basis(p),
      effective: def.effective(p),
      links: labelled(def.links(p)),
      status: def.status(p),
      reason: def.reason ? def.reason(p) : null,
      relevant: def.relevant || (() => true)
    }));
  }

  function documents(year, month) {
    const p = forPeriod(year, month);
    return DOCUMENTS.filter((doc) => !doc.when || doc.when(p)).map((doc) => ({
      title: doc.title,
      effective: doc.effective,
      links: labelled(doc.links)
    }));
  }

  return { supportedYears, reviewDate, periods, forPeriod, figures, documents };
});
