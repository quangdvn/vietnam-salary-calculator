(function () {
  "use strict";

  const calc = window.PayrollCalculator;
  const rules = window.PayrollRules;
  const form = document.getElementById("salary-form");
  if (!calc || !rules || !form) {
    console.error("Payroll scripts did not load.");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "vn-net-salary-calculator-v2";
  const LANGUAGE_KEY = "vn-salary-language";
  const THEME_KEY = "vn-salary-theme";
  let storageOk = true;
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (error) { storageOk = false; return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (error) { storageOk = false; } },
    remove(key) { try { localStorage.removeItem(key); } catch (error) { storageOk = false; } }
  };

  let language = store.get(LANGUAGE_KEY) === "en" ? "en" : "vi";
  const tr = (pair) => pair[language === "vi" ? 0 : 1];
  const CITATION_WORDS = { "Điều": "Art.", "khoản": "clause", "điểm": "point" };
  // Legal instrument names stay Vietnamese; only citation words and descriptions follow the UI language.
  function loc(value) {
    if (Array.isArray(value)) return tr(value);
    if (typeof value === "object") return value[language];
    return language === "vi" ? value : value.split(" ").map((word) => CITATION_WORDS[word] || word).join(" ");
  }
  const locale = () => (language === "vi" ? "vi-VN" : "en-US");
  const fmtNumber = (value) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(value);
  // A no-break space keeps "₫" on the same line as its amount.
  const money = (value) => `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(Math.round(value) || 0)}\u00a0₫`;
  const percent = (value) => new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 2 }).format(value);
  const reviewedOn = () => {
    const [day, month, year] = rules.reviewDate.split("/").map(Number);
    const options = language === "vi"
      ? { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }
      : { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" };
    return new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-GB", options).format(new Date(Date.UTC(year, month - 1, day)));
  };
  const reviewedOnISO = () => rules.reviewDate.split("/").reverse().join("-");

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "for") node.htmlFor = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children.flat()) {
      if (child !== undefined && child !== null && child !== false) node.append(child);
    }
    return node;
  }

  function bilingual(node, pair) {
    node.dataset.vi = pair[0];
    node.dataset.en = pair[1];
    node.textContent = tr(pair);
    return node;
  }

  // ---------------------------------------------------------------- field definitions
  const H = (what, where, example, basis) => ({ what, where, example, basis });
  const YES = ["Có", "Yes"];

  const OT_BASIS = "Bộ luật Lao động 2019 Điều 98, 106; Nghị định 145/2020/NĐ-CP Điều 55, 56; Nghị định 253/2026/NĐ-CP Điều 26";
  const OT_WHERE = ["Bảng chấm công, phiếu lương (dòng làm thêm giờ) hoặc thông báo làm thêm của công ty.", "Timesheet, payslip (overtime line), or the employer's overtime notice."];

  const GROUPS = [
    {
      id: "period", title: ["Kỳ lương & địa bàn", "Pay period & location"],
      fields: [
        {
          id: "mode", type: "select", wide: true, def: "gross",
          label: ["Chiều tính", "Calculation direction"],
          note: ["Từ lương gross ra net, hoặc từ net mong muốn tìm gross.", "From gross to net, or from a target net back to gross."],
          options: [["gross", "Gross → Net", "Gross → Net"], ["net", "Net → Gross", "Net → Gross"]],
          help: H(
            ["Chọn nhập lương gross để xem lương thực nhận, hoặc nhập net mong muốn để tìm mức gross tương ứng.", "Pick gross to see take-home pay, or enter a target net to find the gross salary that produces it."],
            ["Hợp đồng lao động ghi lương gross; phiếu lương hoặc thư mời nhận việc thường ghi mức net.", "Your contract states gross pay; a payslip or job offer often states net pay."],
            ["Thư mời ghi “net 30 triệu” → chọn Net → Gross và nhập 30.000.000.", "An offer of “VND 30m net” → choose Net → Gross and enter 30,000,000."],
            ["Phép tính ngược dùng đúng công thức Gross → Net của các văn bản nêu ở mục Căn cứ pháp lý", "The reverse calculation uses the same Gross → Net formulas as the instruments listed under Legal basis"]
          )
        },
        {
          id: "year", type: "select", def: "2027",
          label: ["Năm", "Year"],
          note: ["Quy tắc áp dụng theo năm của kỳ lương; mặc định 2027.", "Rules follow the pay period's year; default is 2027."],
          options: [["2026", "2026", "2026"], ["2027", "2027", "2027"]],
          help: H(
            ["Năm của kỳ lương cần tính (2026 hoặc 2027).", "The year of the pay period (2026 or 2027)."],
            ["Kỳ lương ghi trên phiếu lương hoặc lịch trả lương của công ty.", "The pay period on your payslip or the employer's payroll calendar."],
            ["Lương tháng 01/2027 → năm 2027, tháng 1.", "January 2027 salary → year 2027, month 1."],
            "Nghị định 293/2025/NĐ-CP (2026); Nghị định 399/2026/NĐ-CP (2027); Luật Thuế thu nhập cá nhân 109/2025/QH15"
          )
        },
        {
          id: "month", type: "select", def: "1",
          label: ["Tháng", "Month"],
          note: ["Một số mức đổi giữa năm (01/07/2026, 01/02/2027).", "Some figures change mid-year (1 Jul 2026, 1 Feb 2027)."],
          options: Array.from({ length: 12 }, (_, i) => [String(i + 1), `Tháng ${i + 1}`, `Month ${i + 1}`]),
          help: H(
            ["Tháng của kỳ lương; công cụ tự chọn bộ mức quy định có hiệu lực tại tháng đó.", "The pay month; the tool picks the rule set in force for that month."],
            ["Tháng trả lương trên phiếu lương.", "The pay month on your payslip."],
            ["Tháng 6/2026 dùng mức lương cơ sở 2,34 triệu; tháng 7/2026 dùng 2,53 triệu.", "June 2026 uses the VND 2.34m base salary; July 2026 uses VND 2.53m."],
            ["Nghị định 161/2026/NĐ-CP (hiệu lực 01/07/2026); Nghị định 424/2026/NĐ-CP (hiệu lực 01/02/2027)", "Nghị định 161/2026/NĐ-CP (effective 01/07/2026); Nghị định 424/2026/NĐ-CP (effective 01/02/2027)"]
          )
        },
        {
          id: "region", type: "select", def: "1",
          label: ["Vùng lương tối thiểu", "Regional minimum-wage area"],
          note: ["Theo nơi hoạt động của đơn vị/chi nhánh sử dụng lao động.", "Based on where the employer or branch operates."],
          options: [["1", "Vùng I", "Region I"], ["2", "Vùng II", "Region II"], ["3", "Vùng III", "Region III"], ["4", "Vùng IV", "Region IV"]],
          help: H(
            ["Vùng của địa bàn nơi đơn vị sử dụng lao động hoạt động; dùng để tính trần bảo hiểm thất nghiệp và cảnh báo lương thấp hơn mức tối thiểu.", "The region of the area where your employer operates; used for the unemployment-insurance ceiling and a below-minimum-wage warning."],
            ["Địa chỉ trụ sở/chi nhánh trong hợp đồng lao động; đối chiếu Phụ lục danh mục địa bàn kèm Nghị định (34 tỉnh, thành phố sau sắp xếp).", "The head-office or branch address in your contract, checked against the locality appendix of the decree (34 provinces and cities after the reorganisation)."],
            ["Doanh nghiệp trong khu công nghiệp nằm trên nhiều địa bàn khác vùng → áp dụng vùng có mức cao nhất; địa bàn mới hình thành từ nhiều địa bàn → vùng cao nhất cho đến khi có quy định mới.", "An employer in an industrial zone spanning areas of different regions → the highest region applies; a newly formed area made of several areas → the highest region until new rules are issued."],
            ["Nghị định 399/2026/NĐ-CP Điều 3 khoản 3 và Phụ lục (từ 01/01/2027); Nghị định 293/2025/NĐ-CP (2026)", "Nghị định 399/2026/NĐ-CP Art. 3 clause 3 and its appendix (from 01/01/2027); Nghị định 293/2025/NĐ-CP (2026)"]
          )
        }
      ]
    },
    {
      id: "income", title: ["Thu nhập & lương đóng bảo hiểm", "Pay & insurance salary"],
      fields: [
        {
          id: "gross", type: "money", def: "25000000", step: "100000",
          label: ["Lương gross / tháng", "Gross salary / month"],
          note: ["Chưa trừ bảo hiểm và thuế; chưa gồm các khoản khai riêng bên dưới.", "Before insurance and tax; excludes items entered separately below."],
          help: H(
            ["Lương gross hằng tháng ghi trong hợp đồng (lương theo công việc/chức danh và phụ cấp lương cố định).", "Monthly gross pay in your contract (job or title salary plus fixed salary allowances)."],
            ["Hợp đồng lao động, phụ lục hợp đồng hoặc dòng “Tổng thu nhập” trên phiếu lương.", "Employment contract, contract annex, or the “total earnings” line on the payslip."],
            ["Gross 25.000.000; tiền ăn 1.000.000 nhập riêng ở ô “Phụ cấp ăn ca”.", "Gross 25,000,000; a VND 1,000,000 meal allowance goes in the “Cash meal allowance” field."],
            ["Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 3 khoản 2 (thu nhập từ tiền lương, tiền công)", "Luật Thuế thu nhập cá nhân 109/2025/QH15 Art. 3 clause 2 (income from salaries and wages)"]
          )
        },
        {
          id: "netTarget", type: "money", def: "20000000", step: "100000",
          label: ["Lương net mục tiêu / tháng", "Target net / month"],
          note: ["Chỉ dùng ở chế độ Net → Gross.", "Used only in Net → Gross mode."],
          help: H(
            ["Số tiền thực nhận mong muốn mỗi tháng sau bảo hiểm, thuế TNCN và đoàn phí.", "The take-home amount you want each month after insurance, personal income tax, and union dues."],
            ["Thư mời nhận việc (net salary) hoặc số tiền thực nhận trên phiếu lương.", "A job offer (net salary) or the net amount on a payslip."],
            ["Muốn nhận 20.000.000 → công cụ tìm gross nhỏ nhất (làm tròn đồng) cho ra mức net đó.", "To receive 20,000,000 → the tool finds the smallest whole-dong gross that yields that net."],
            ["Cùng công thức Gross → Net; Luật 109/2025/QH15, Luật Bảo hiểm xã hội 41/2024/QH15", "Same Gross → Net formulas; Luật 109/2025/QH15, Luật Bảo hiểm xã hội 41/2024/QH15"]
          )
        },
        {
          id: "bonus", type: "money", def: "0", step: "100000",
          label: ["Thưởng & thu nhập chịu thuế khác", "Bonus & other taxable pay"],
          note: ["Khoản tiền chịu thuế trong tháng, không tính vào lương đóng bảo hiểm.", "Taxable cash this month, not part of the insurance salary."],
          help: H(
            ["Tổng thưởng, hoa hồng, phần tiền làm thêm/làm đêm trả vượt mức luật định và các khoản bằng tiền khác chịu thuế trong tháng.", "Bonuses, commissions, overtime or night pay above statutory rates, and other taxable cash this month."],
            ["Phiếu lương (dòng thưởng, hoa hồng), quyết định thưởng.", "Payslip (bonus or commission lines) or the bonus decision."],
            ["Thưởng KPI 3.000.000 → nhập 3.000.000.", "A KPI bonus of 3,000,000 → enter 3,000,000."],
            ["Luật 109/2025/QH15 Điều 3 khoản 2; Nghị định 253/2026/NĐ-CP Điều 26 khoản 3 (phần vượt mức luật định tính vào thu nhập chịu thuế)", "Luật 109/2025/QH15 Art. 3 clause 2; Nghị định 253/2026/NĐ-CP Art. 26 clause 3 (pay above the statutory level is taxable)"]
          )
        },
        {
          id: "insuranceBase", type: "money", def: "0", step: "100000",
          label: ["Lương làm căn cứ đóng bảo hiểm", "Insurance contribution salary"],
          note: ["Để 0 = bằng lương gross. Công cụ tự áp mức thấp nhất và mức trần.", "Leave 0 to use gross pay. The floor and ceiling are applied automatically."],
          help: H(
            ["Mức tiền lương làm căn cứ đóng BHXH, BHYT, BHTN theo hợp đồng: lương theo công việc/chức danh, phụ cấp lương và các khoản bổ sung thỏa thuận trả thường xuyên, ổn định.", "The salary used for social, health, and unemployment insurance under the contract: job or title pay, salary allowances, and other regular, stable supplements agreed in the contract."],
            ["Hợp đồng lao động hoặc thông báo đóng BHXH của công ty; sổ BHXH điện tử (ứng dụng VssID).", "The employment contract or the employer's insurance notice; the electronic social-insurance book (VssID app)."],
            ["Gross 40.000.000 nhưng hợp đồng ghi lương đóng BHXH 30.000.000 → nhập 30.000.000.", "Gross 40,000,000 but the contract sets the insurance salary at 30,000,000 → enter 30,000,000."],
            "Luật Bảo hiểm xã hội 41/2024/QH15 Điều 31; Luật Việc làm 74/2025/QH15; Nghị định 158/2025/NĐ-CP; Nghị định 374/2025/NĐ-CP"
          )
        }
      ]
    },
    {
      id: "status", title: ["Đối tượng, hợp đồng & giảm trừ", "Status, contract & deductions"],
      fields: [
        {
          id: "nationality", type: "select", def: "vietnamese",
          label: ["Quốc tịch", "Nationality"],
          note: ["Người nước ngoài không đóng BHTN mà được trả thêm 1% tiền lương; BHXH bắt buộc khi HĐLĐ từ đủ 12 tháng.", "Foreign workers pay no unemployment insurance and instead receive an extra 1% of salary; social insurance applies to contracts of 12+ months."],
          options: [["vietnamese", "Người Việt Nam", "Vietnamese"], ["foreign", "Người nước ngoài", "Foreign national"]],
          help: H(
            ["Quốc tịch của người lao động; quyết định đối tượng và tỷ lệ bảo hiểm bắt buộc. Người nước ngoài đóng BHXH 8% và BHYT 1,5% (doanh nghiệp đóng BHXH 17%, BHYT 3% và quỹ tai nạn lao động), không đóng BHTN. Thay cho BHTN, doanh nghiệp phải trả thêm cùng kỳ lương một khoản bằng 1% tiền lương (mức doanh nghiệp đóng BHTN); công cụ tự cộng khoản này vào thu nhập (chịu thuế TNCN). Nếu không thuộc diện BHXH bắt buộc (ví dụ HĐLĐ dưới 12 tháng), khoản trả thêm tương đương mức doanh nghiệp đóng BHXH bắt buộc và BHTN — nhập số thực nhận vào ô “Thưởng & thu nhập chịu thuế khác”.", "The worker's nationality; it determines mandatory insurance coverage and rates. Foreign workers pay 8% SI and 1.5% HI (the employer pays 17% SI, 3% HI, and the accident fund) and no UI. Instead of UI, the employer must pay an extra 1% of salary (its UI share) with each pay; the tool adds it to income (subject to PIT). If you are not covered by mandatory SI (e.g., a contract under 12 months), the extra payment equals the employer's SI and UI shares — enter what you receive under “Bonus & other taxable pay”."],
            ["Hộ chiếu/CCCD, giấy phép lao động và hợp đồng lao động.", "Passport or ID card, work permit, and employment contract."],
            ["Chuyên gia nước ngoài có HĐLĐ xác định thời hạn 24 tháng, lương 50.000.000 → chọn “Người nước ngoài”; công cụ cộng thêm 500.000 thay BHTN.", "A foreign expert on a 24-month fixed-term contract earning 50,000,000 → choose “Foreign national”; the tool adds 500,000 in lieu of UI."],
            ["Luật Bảo hiểm xã hội 41/2024/QH15 Điều 2 khoản 2; Luật Việc làm 74/2025/QH15 Điều 31; Bộ luật Lao động 2019 Điều 168 khoản 3; Nghị định 374/2025/NĐ-CP Điều 4 khoản 2", "Luật Bảo hiểm xã hội 41/2024/QH15 Art. 2 clause 2; Luật Việc làm 74/2025/QH15 Art. 31; Bộ luật Lao động 2019 Art. 168 clause 3; Nghị định 374/2025/NĐ-CP Art. 4 clause 2"]
          )
        },
        {
          id: "residency", type: "select", def: "resident",
          label: ["Tình trạng cư trú thuế", "Tax residency"],
          note: ["Cư trú: biểu lũy tiến, có giảm trừ. Không cư trú: 20% trên thu nhập.", "Resident: progressive tax with deductions. Non-resident: 20% of income."],
          options: [["resident", "Cá nhân cư trú", "Resident"], ["nonresident", "Cá nhân không cư trú", "Non-resident"]],
          help: H(
            ["Cá nhân cư trú nếu có mặt tại Việt Nam từ 183 ngày trở lên trong một năm dương lịch hoặc 12 tháng liên tục kể từ ngày đầu tiên có mặt, hoặc có nơi ở thường xuyên (đăng ký thường trú hoặc nhà thuê có thời hạn). Không thuộc các trường hợp đó là không cư trú.", "A resident is present in Vietnam 183+ days in a calendar year or in 12 consecutive months from the first day of presence, or has a regular residence (registered permanent residence or a fixed-term rented home). Otherwise the person is a non-resident."],
            ["Dấu xuất nhập cảnh, thẻ tạm trú, hợp đồng thuê nhà, giấy xác nhận cư trú.", "Entry and exit stamps, temporary residence card, tenancy agreement, residence confirmation."],
            ["Có mặt 200 ngày trong năm 2027 → cư trú.", "Present for 200 days in 2027 → resident."],
            ["Luật Thuế thu nhập cá nhân 109/2025/QH15 (cá nhân cư trú, Điều 8; không cư trú: thuế suất 20%)", "Luật Thuế thu nhập cá nhân 109/2025/QH15 (residents, Art. 8; non-residents: 20% rate)"]
          )
        },
        {
          id: "contract", type: "select", def: "standard",
          label: ["Loại hợp đồng", "Contract type"],
          note: ["Quyết định khấu trừ thuế theo biểu lũy tiến hay 10%.", "Decides progressive withholding or flat 10%."],
          options: [["standard", "Chính thức (từ 3 tháng)", "Regular (3+ months)"], ["probation", "Thử việc (hợp đồng riêng)", "Probation (separate contract)"], ["under3", "Dưới 3 tháng / không có HĐLĐ", "Under 3 months / no labour contract"]],
          help: H(
            ["Hợp đồng lao động từ đủ 3 tháng: khấu trừ theo biểu lũy tiến. Không có hợp đồng, hợp đồng dưới 3 tháng hoặc hợp đồng thử việc riêng: khấu trừ 10% khi mỗi lần chi trả đạt ngưỡng. Thử việc ghi trong HĐLĐ chính thức thì chọn “Chính thức”. Lương thử việc tối thiểu 85% lương của công việc đó.", "A labour contract of 3+ months: progressive withholding. No contract, under 3 months, or a separate probation contract: flat 10% when a payment reaches the threshold. Probation written into a regular contract → choose “Regular”. Probation pay is at least 85% of the job's pay."],
            ["Hợp đồng lao động hoặc hợp đồng thử việc (mục loại và thời hạn hợp đồng).", "The labour or probation contract (contract type and term)."],
            ["Hợp đồng thử việc 2 tháng, trả 12.000.000 → khấu trừ 10% nếu đạt ngưỡng; có thể nộp bản cam kết (trước đây mẫu 08/CK-TNCN) nếu đủ điều kiện.", "A 2-month probation contract paying 12,000,000 → 10% withholding if the threshold is met; a commitment letter (formerly form 08/CK-TNCN) may be filed if eligible."],
            ["Nghị định 253/2026/NĐ-CP (khấu trừ thuế); Bộ luật Lao động 2019 Điều 24, 26 (thử việc, 85% lương)", "Nghị định 253/2026/NĐ-CP (tax withholding); Bộ luật Lao động 2019 Art. 24, 26 (probation, 85% pay)"]
          )
        },
        {
          id: "insured", type: "checkbox", def: true,
          label: ["Có tham gia BHXH, BHYT, BHTN bắt buộc", "Covered by mandatory insurance"],
          note: ["Có với HĐLĐ từ đủ 1 tháng, kể cả HĐLĐ dưới 3 tháng; bỏ chọn nếu là hợp đồng thử việc riêng hoặc không có HĐLĐ.", "Yes for labour contracts of 1+ month, including those under 3 months; untick for a separate probation contract or no labour contract."],
          help: H(
            ["Chọn nếu công ty đóng bảo hiểm bắt buộc cho bạn. HĐLĐ từ đủ 1 tháng trở lên (kể cả dưới 3 tháng) thuộc diện bắt buộc; hợp đồng thử việc riêng, hợp đồng dịch vụ hoặc không có HĐLĐ thì không. Người có HĐLĐ nhưng không thuộc diện bắt buộc được doanh nghiệp trả thêm khoản tương đương mức doanh nghiệp đóng bảo hiểm.", "Tick this if your employer pays mandatory insurance for you. Labour contracts of 1 month or more (including under 3 months) are covered; a separate probation contract, a service contract, or no labour contract is not. Employees on a labour contract who are not covered receive an equivalent extra payment from the employer."],
            ["Bảng lương (dòng khấu trừ BHXH, BHYT, BHTN), hợp đồng lao động, sổ BHXH (VssID).", "Payslip (insurance deduction lines), employment contract, insurance book (VssID)."],
            ["Phiếu lương có dòng trừ BHXH 8%, BHYT 1,5%, BHTN 1% → chọn.", "The payslip shows 8% SI, 1.5% HI, 1% UI deductions → tick."],
            ["Luật Bảo hiểm xã hội 41/2024/QH15 Điều 2; Nghị định 158/2025/NĐ-CP Điều 3 khoản 5; Bộ luật Lao động 2019 Điều 168 khoản 3", "Luật Bảo hiểm xã hội 41/2024/QH15 Art. 2; Nghị định 158/2025/NĐ-CP Art. 3 clause 5; Bộ luật Lao động 2019 Art. 168 clause 3"]
          )
        },
        {
          id: "dependents", type: "integer", def: "0",
          label: ["Số người phụ thuộc", "Number of dependants"],
          note: ["Chỉ cho cá nhân cư trú; phải đăng ký giảm trừ.", "Residents only; each dependant must be registered."],
          help: H(
            ["Số người phụ thuộc đã đăng ký giảm trừ gia cảnh (6,2 triệu đồng/người/tháng). Gồm con chưa thành niên, con mất năng lực hành vi/khuyết tật, và người không có thu nhập hoặc thu nhập bình quân không vượt mức Bộ trưởng Bộ Tài chính quy định (3 triệu đồng/tháng) như con đang học đại học, vợ/chồng không có khả năng lao động, cha mẹ hết tuổi lao động.", "The number of dependants registered for the family deduction (VND 6.2m per person per month): minor children, children with incapacity or disability, and people with no income or average income within the Minister of Finance's limit (VND 3m per month), such as university-age children, a spouse unable to work, or parents beyond working age."],
            ["Hồ sơ đăng ký người phụ thuộc đã nộp cho công ty hoặc cơ quan thuế; mã số thuế người phụ thuộc.", "The dependant registration filed with your employer or the tax authority; dependants' tax codes."],
            ["Vợ/chồng không có khả năng lao động và 2 con chưa thành niên = 3 người.", "A spouse unable to work and 2 minor children = 3 dependants."],
            ["Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 10; Thông tư 87/2026/TT-BTC (thu nhập bình quân không quá 3 triệu đồng/tháng)", "Luật Thuế thu nhập cá nhân 109/2025/QH15 Art. 10; Thông tư 87/2026/TT-BTC (average income of at most VND 3m per month)"]
          )
        },
        {
          id: "otherDeduction", type: "money", def: "0", step: "100000",
          label: ["Giảm trừ khác trong tháng", "Other deductions this month"],
          note: ["Có chứng từ hợp lệ. Không nhập chi y tế, giáo dục ở đây (dùng 2 ô “cả năm” bên dưới).", "Documented amounts only. Do not enter medical or education costs here (use the two annual fields below)."],
          help: H(
            ["Các khoản giảm trừ khác luật cho phép trừ khi tính thuế trong tháng, có chứng từ: đóng góp từ thiện, nhân đạo, khuyến học; bảo hiểm hưu trí bổ sung, hưu trí tự nguyện, bảo hiểm nhân thọ trong mức Chính phủ quy định. Chi y tế, giáo dục – đào tạo chỉ được trừ khi tự quyết toán năm nên nhập ở 2 ô “cả năm” bên dưới.", "Other deductions the law allows when tax is computed for the month, with records: charitable, humanitarian, and study-promotion donations; supplementary or voluntary pension and life insurance within the Government's limit. Medical and education costs are deducted only at your own annual finalisation, so enter them in the two annual fields below."],
            ["Biên lai quỹ từ thiện/khuyến học, hợp đồng bảo hiểm hưu trí tự nguyện; hướng dẫn của công ty hoặc cơ quan thuế.", "Receipts from approved charities or funds, voluntary pension contracts, and your employer's or tax authority's guidance."],
            ["Đóng góp quỹ khuyến học 500.000 có biên lai → nhập 500.000.", "A study-promotion fund donation of 500,000 with a receipt → enter 500,000."],
            ["Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 8, Điều 11", "Luật Thuế thu nhập cá nhân 109/2025/QH15 Art. 8, Art. 11"]
          )
        },
        {
          id: "medicalAnnual", type: "money", def: "0", step: "100000",
          label: ["Chi y tế cả năm (ước tính quyết toán)", "Annual medical costs (finalisation estimate)"],
          note: ["Không đổi lương net hằng tháng; tối đa 23 triệu/năm cho bạn và người phụ thuộc.", "Does not change monthly net pay; up to VND 23m a year for you and your dependants."],
          help: H(
            ["Tổng chi khám, chữa bệnh trong năm của bạn và người phụ thuộc tại cơ sở trong nước, thuộc danh mục bảo hiểm y tế chi trả, không do nguồn khác (kể cả bảo hiểm) chi trả. Khoản này chỉ được trừ khi bạn tự quyết toán thuế năm (không ủy quyền cho công ty), nên công cụ chỉ ước tính số thuế được hoàn, không trừ vào lương tháng.", "Your and your dependants' medical costs for the year at domestic facilities, within the health-insurance list and not paid by any other source (including insurance). They are deducted only when you file your own annual finalisation (not via the employer), so the tool estimates the refund and does not reduce monthly tax."],
            ["Hóa đơn điện tử và bảng kê chi phí khám, chữa bệnh mang tên bạn hoặc người phụ thuộc.", "E-invoices and the itemised medical statement in your or your dependant's name."],
            ["Chi 30.000.000 trong năm → nhập 30.000.000; công cụ chỉ tính tối đa 23.000.000.", "VND 30,000,000 spent in the year → enter 30,000,000; the tool counts at most 23,000,000."],
            ["Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 11 khoản 2; Nghị định 253/2026/NĐ-CP Điều 49, Điều 51 khoản 3", "Luật Thuế thu nhập cá nhân 109/2025/QH15 Art. 11 clause 2; Nghị định 253/2026/NĐ-CP Art. 49, Art. 51 clause 3"]
          )
        },
        {
          id: "educationAnnual", type: "money", def: "0", step: "100000",
          label: ["Chi giáo dục – đào tạo cả năm (ước tính quyết toán)", "Annual education costs (finalisation estimate)"],
          note: ["Không đổi lương net hằng tháng; tối đa 24 triệu/năm cho bạn và người phụ thuộc.", "Does not change monthly net pay; up to VND 24m a year for you and your dependants."],
          help: H(
            ["Tổng học phí trong năm của bạn và người phụ thuộc tại cơ sở giáo dục – đào tạo trong nước (mầm non, phổ thông, nghề nghiệp, đại học, kỹ năng chuyên môn), không do công ty hay nguồn khác trả thay. Chỉ được trừ khi tự quyết toán thuế năm.", "Your and your dependants' tuition for the year at domestic institutions (preschool, school, vocational, university, professional skills), not paid by the employer or another source. Deducted only at your own annual finalisation."],
            ["Hóa đơn, chứng từ học phí mang tên bạn hoặc người phụ thuộc.", "Tuition invoices or receipts in your or your dependant's name."],
            ["Học phí của con 18.000.000/năm → nhập 18.000.000.", "A child's tuition of 18,000,000 a year → enter 18,000,000."],
            ["Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 11 khoản 2; Nghị định 253/2026/NĐ-CP Điều 49, Điều 51 khoản 3", "Luật Thuế thu nhập cá nhân 109/2025/QH15 Art. 11 clause 2; Nghị định 253/2026/NĐ-CP Art. 49, Art. 51 clause 3"]
          )
        },
        {
          id: "taxCommitment", type: "checkbox", def: false,
          label: ["Đã nộp bản cam kết (trước đây mẫu 08/CK-TNCN)", "Filed a commitment letter (formerly form 08/CK-TNCN)"],
          note: ["Chỉ có tác dụng với cá nhân cư trú thuộc diện khấu trừ 10% và đủ điều kiện.", "Only relevant for residents subject to 10% withholding who qualify."],
          help: H(
            ["Cam kết để đơn vị chi trả chưa khấu trừ 10% khi tổng thu nhập ước tính sau giảm trừ chưa đến mức phải nộp thuế. Công cụ chỉ chấp nhận cam kết khi thu nhập ước tính sau giảm trừ không dương.", "A commitment letting the payer skip the 10% withholding when estimated income after deductions is below the taxable level. The tool accepts the commitment only if estimated income after deductions is not positive."],
            ["Bản cam kết bạn đã nộp cho công ty. Mẫu 08/CK-TNCN dùng đến 30/06/2026; từ 01/07/2026 chưa có mẫu chính thức thay thế, hãy hỏi công ty hoặc cơ quan thuế.", "The commitment you handed to your employer. Form 08/CK-TNCN applied until 30/06/2026; from 01/07/2026 there is no official replacement yet, so ask your employer or the tax office."],
            ["Thu nhập 12.000.000/tháng thấp hơn giảm trừ bản thân 15.500.000 → được áp dụng cam kết.", "Income of 12,000,000 per month is below the 15,500,000 personal deduction → the commitment applies."],
            ["Nghị định 253/2026/NĐ-CP Điều 50 khoản 2; Thông tư 89/2026/TT-BTC (thay Thông tư 80/2021/TT-BTC, không ban hành mẫu cam kết)", "Nghị định 253/2026/NĐ-CP Art. 50 clause 2; Thông tư 89/2026/TT-BTC (replaces Thông tư 80/2021/TT-BTC; issues no commitment template)"]
          )
        },
        {
          id: "unionMember", type: "checkbox", def: false,
          label: ["Là đoàn viên công đoàn", "Trade-union member"],
          note: ["Đoàn phí chỉ tính khi bạn là đoàn viên.", "Union dues apply only to members."],
          help: H(
            ["Chọn nếu bạn là đoàn viên đang đóng đoàn phí hằng tháng. Công cụ tính đoàn phí bằng 0,5% tiền lương đóng BHXH, tối đa 10% mức lương cơ sở; kinh phí công đoàn 2% do doanh nghiệp đóng chỉ tính vào chi phí doanh nghiệp. Ở doanh nghiệp nhà nước, Quyết định 61/QĐ-TLĐ tính 0,5% trên tiền lương thực lĩnh (sau bảo hiểm và thuế), nên đoàn phí thực tế có thể thấp hơn.", "Tick this if you are a union member paying monthly dues. The tool charges 0.5% of the SI salary, capped at 10% of the base salary; the 2% union fund is paid by the employer and only enters employer cost. At state-owned enterprises, Decision 61/QĐ-TLĐ applies 0.5% to net pay (after insurance and tax), so actual dues can be lower."],
            ["Thẻ đoàn viên; phiếu lương (dòng đoàn phí).", "Union membership card; payslip (union dues line)."],
            ["Lương đóng BHXH 20.000.000 → đoàn phí 100.000/tháng.", "An insurance salary of 20,000,000 → dues of 100,000 per month."],
            ["Luật Công đoàn 50/2024/QH15 Điều 29; Quyết định 61/QĐ-TLĐ (0,5%, tối đa 10% lương cơ sở); Quyết định 268/QĐ-TLĐ (từ 11/08/2026); Nghị định 105/2026/NĐ-CP", "Luật Công đoàn 50/2024/QH15 Art. 29; Quyết định 61/QĐ-TLĐ (0.5%, capped at 10% of the base salary); Quyết định 268/QĐ-TLĐ (from 11/08/2026); Nghị định 105/2026/NĐ-CP"]
          )
        }
      ]
    },
    {
      id: "allowances", title: ["Phụ cấp & phúc lợi", "Allowances & benefits"],
      fields: [
        {
          id: "meal", type: "money", def: "0", step: "50000",
          label: ["Phụ cấp ăn ca bằng tiền", "Cash meal allowance"],
          note: ["Miễn thuế đến 1,2 triệu/tháng từ 07/2026; trước đó không có mức trần luật định.", "Exempt up to VND 1.2m/month from Jul 2026; no statutory cap before that."],
          help: H(
            ["Tiền ăn giữa ca, ăn trưa công ty trả bằng tiền mỗi tháng. Từ 01/07/2026 chỉ phần vượt 1,2 triệu đồng/người/tháng tính vào thu nhập chịu thuế. Với 01–06/2026, mức 730.000 đồng đã hết hiệu lực từ 15/06/2025 và chưa có mức trần số mới: công cụ coi khoản chi theo quy chế đơn vị là không chịu thuế (khoản chi vượt quy chế nhập vào “Thưởng & thu nhập chịu thuế khác”).", "Meal money the employer pays in cash each month. From 1 Jul 2026 only the part above VND 1.2m per person per month is taxable. For Jan–Jun 2026 the VND 730,000 cap lapsed on 15 Jun 2025 and no new numeric cap exists: the tool treats amounts within the employer's policy as untaxed (anything above the policy goes under “Bonus & other taxable pay”)."],
            ["Phiếu lương (phụ cấp ăn trưa), hợp đồng lao động hoặc quy chế lương.", "Payslip (lunch allowance), employment contract, or pay policy."],
            ["Nhận 1.500.000 tiền ăn tháng 8/2026 → miễn 1.200.000, chịu thuế 300.000.", "Receiving 1,500,000 in August 2026 → 1,200,000 exempt, 300,000 taxable."],
            ["Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm g (1,2 triệu đồng/người/tháng, từ 01/07/2026); Thông tư 003/2025/TT-BNV Điều 19 (bãi bỏ mức 730.000 đồng)", "Nghị định 253/2026/NĐ-CP Art. 8 clause 2 point g (VND 1.2m per person per month, from 01/07/2026); Thông tư 003/2025/TT-BNV Art. 19 (repeals the VND 730,000 cap)"]
          )
        },
        {
          id: "mealProvided", type: "money", def: "0", step: "50000",
          label: ["Bữa ăn công ty tổ chức / phiếu ăn", "Employer-provided meals / vouchers"],
          note: ["Không cộng vào tiền mặt nhận; không tính vào thu nhập chịu thuế.", "Not added to take-home cash; not taxable."],
          help: H(
            ["Giá trị bữa ăn công ty trực tiếp nấu, mua suất ăn hoặc cấp phiếu ăn. Khoản này không tính vào thu nhập chịu thuế và chỉ làm tăng chi phí của doanh nghiệp.", "The value of meals the employer cooks, buys, or provides via vouchers. It is not taxable and only raises employer cost."],
            ["Hợp đồng suất ăn/căng-tin, chi phí do bộ phận nhân sự hoặc kế toán cung cấp.", "Canteen or meal-supply contracts; cost data from HR or accounting."],
            ["Công ty chi 1.000.000/tháng cho suất ăn của bạn → nhập 1.000.000.", "The employer spends 1,000,000 per month on your meals → enter 1,000,000."],
            "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm g"
          )
        },
        {
          id: "phone", type: "money", def: "0", step: "50000",
          label: ["Phụ cấp / khoán chi điện thoại", "Phone allowance / reimbursement"],
          note: ["Nhập số tiền trả; phần đủ điều kiện miễn khai ở ô kế tiếp.", "Enter the amount paid; the qualifying part goes in the next field."],
          help: H(
            ["Số tiền điện thoại công ty trả cho bạn trong tháng. Khoản khoán chi theo quy chế được loại khỏi thu nhập chịu thuế trong mức quy định; công cụ không tự đặt hạn mức vì phụ thuộc quy chế của đơn vị.", "The phone amount the employer pays you in the month. Lump-sum expense allowances under the employer's policy are excluded within the permitted limit; the tool sets no limit itself because it depends on the employer's policy."],
            ["Phiếu lương, quy chế chi tiêu nội bộ hoặc hợp đồng lao động.", "Payslip, internal expense policy, or employment contract."],
            ["Phụ cấp điện thoại 500.000, quy chế cho phép 300.000 → nhập 500.000 ở đây và 300.000 ở ô “Phần được miễn”.", "A phone allowance of 500,000 with a policy limit of 300,000 → enter 500,000 here and 300,000 in the “exempt portion” field."],
            ["Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm đ (khoán chi theo quy chế) — cần kiểm tra lại mức áp dụng", "Nghị định 253/2026/NĐ-CP Art. 8 clause 2 point đ (lump sums under the employer's policy) — recheck the applicable limit"]
          )
        },
        {
          id: "phoneExempt", type: "money", def: "0", step: "50000",
          label: ["Phần điện thoại được miễn thuế", "Tax-exempt phone portion"],
          note: ["Không vượt quá phụ cấp điện thoại; theo quy chế và chứng từ.", "Cannot exceed the phone allowance; per policy and records."],
          help: H(
            ["Phần phụ cấp điện thoại nằm trong mức khoán/hoàn trả hợp lệ theo quy chế.", "The part of the phone allowance within the policy's valid limit."],
            ["Quy chế chi tiêu nội bộ, bộ phận kế toán/nhân sự.", "Internal expense policy; accounting or HR."],
            ["Xem ví dụ ở ô “Phụ cấp / khoán chi điện thoại”.", "See the example under “Phone allowance / reimbursement”."],
            "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm đ"
          )
        },
        {
          id: "clothing", type: "money", def: "0", step: "50000",
          label: ["Phụ cấp trang phục bằng tiền", "Cash clothing allowance"],
          note: ["Miễn thuế đến 5 triệu đồng/năm (chia đều 12 tháng); phần vượt chịu thuế.", "Exempt up to VND 5m/year (spread over 12 months); the excess is taxable."],
          help: H(
            ["Tiền trang phục công ty trả bằng tiền trong tháng. Mức chi trang phục bằng tiền được trừ khi tính thuế doanh nghiệp tối đa 5 triệu đồng/người/năm nên phần vượt tính vào thu nhập chịu thuế; công cụ chia đều 5 triệu đồng cho 12 tháng. Trang phục cấp bằng hiện vật có hóa đơn nhập ở ô riêng.", "Cash uniform money paid in the month. The employer may deduct cash clothing costs up to VND 5m per person per year, so the excess is taxable; the tool spreads the VND 5m over 12 months. Invoiced in-kind uniforms go in their own field."],
            ["Phiếu lương, quy chế trang phục của công ty.", "Payslip, employer's uniform policy."],
            ["Nhận 600.000 trong tháng; mức miễn tháng là 5.000.000 ÷ 12 ≈ 416.667 → chịu thuế khoảng 183.333.", "Receiving 600,000 in a month; the monthly exemption is 5,000,000 ÷ 12 ≈ 416,667 → about 183,333 is taxable."],
            ["Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm đ; Nghị định 320/2025/NĐ-CP Điều 10 khoản 8 điểm đ (thuế thu nhập doanh nghiệp)", "Nghị định 253/2026/NĐ-CP Art. 8 clause 2 point đ; Nghị định 320/2025/NĐ-CP Art. 10 clause 8 point đ (corporate income tax)"]
          )
        },
        {
          id: "clothingProvided", type: "money", def: "0", step: "50000",
          label: ["Trang phục cấp bằng hiện vật", "In-kind uniform"],
          note: ["Không cộng vào tiền mặt nhận; chỉ tăng chi phí doanh nghiệp.", "Not added to take-home cash; only raises employer cost."],
          help: H(
            ["Giá trị trang phục công ty cấp bằng hiện vật theo quy chế (đồng phục, bảo hộ).", "The value of uniforms or protective clothing the employer provides in kind under its policy."],
            ["Quy chế cấp phát đồng phục, chứng từ mua của công ty.", "The uniform issue policy and the employer's purchase records."],
            ["Công ty cấp đồng phục trị giá 800.000 trong tháng → nhập 800.000.", "The employer issues uniforms worth 800,000 this month → enter 800,000."],
            "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm đ"
          )
        },
        {
          id: "transport", type: "money", def: "0", step: "50000",
          label: ["Phụ cấp đi lại / xăng xe", "Travel / commuting allowance"],
          note: ["Phụ cấp đi lại thường xuyên chịu thuế; công tác phí hợp lệ khai ở ô kế tiếp.", "Routine commuting allowances are taxable; qualifying business travel goes in the next field."],
          help: H(
            ["Tiền đi lại, xăng xe công ty trả bằng tiền trong tháng.", "Travel or fuel money the employer pays in cash in the month."],
            ["Phiếu lương, quy chế phụ cấp.", "Payslip, allowance policy."],
            ["Phụ cấp xăng xe 1.000.000 là khoản cố định hằng tháng → nhập 1.000.000, ô miễn thuế để 0.", "A fixed VND 1,000,000 fuel allowance → enter 1,000,000 and leave the exempt field at 0."],
            "Luật Thuế thu nhập cá nhân 109/2025/QH15 Điều 3 khoản 2; Nghị định 253/2026/NĐ-CP Điều 8"
          )
        },
        {
          id: "transportExempt", type: "money", def: "0", step: "50000",
          label: ["Phần công tác phí đủ điều kiện miễn thuế", "Qualifying tax-exempt business travel"],
          note: ["Không vượt quá phụ cấp đi lại; cần quy chế và chứng từ.", "Cannot exceed the travel allowance; policy and records required."],
          help: H(
            ["Phần hoàn trả công tác phí hợp lệ theo quy chế, định mức và chứng từ. Phụ cấp đi làm hằng ngày không tự động được miễn.", "The part that is a valid business-travel reimbursement under policy, limits, and receipts. Routine commuting allowances are not automatically exempt."],
            ["Quy chế công tác phí, vé/hóa đơn đi công tác.", "Business-travel policy; tickets or invoices."],
            ["Trong 3.000.000 có 2.000.000 là công tác phí có chứng từ → nhập 2.000.000.", "Of 3,000,000, 2,000,000 is documented business travel → enter 2,000,000."],
            "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm đ"
          )
        },
        {
          id: "housing", type: "money", def: "0", step: "100000",
          label: ["Tiền thuê nhà do công ty trả thay", "Rent paid on your behalf by the employer"],
          note: ["Không phải tiền mặt nhận; phần tính thuế tối đa 15% thu nhập chịu thuế khác.", "Not cash received; the taxable part is capped at 15% of your other taxable income."],
          help: H(
            ["Tiền thuê nhà (cùng điện, nước, dịch vụ kèm theo) công ty trả thay bạn trong tháng. Tính vào thu nhập chịu thuế theo số thực tế nhưng không quá 15% tổng thu nhập chịu thuế phát sinh tại đơn vị (chưa gồm tiền nhà, điện, nước).", "Rent (plus utilities and related services) the employer pays for you. It is taxable at the actual amount but capped at 15% of your total taxable income at the employer (excluding housing, utilities, and services)."],
            ["Hợp đồng thuê nhà do công ty thanh toán, chi phí thuê trong bảng lương.", "A lease paid by the employer; the rent entry in payroll."],
            ["Công ty trả tiền thuê nhà 10.000.000; thu nhập chịu thuế khác 40.000.000 → chịu thuế tối đa 6.000.000 (15%).", "The employer pays 10,000,000 rent; other taxable income is 40,000,000 → at most 6,000,000 (15%) is taxable."],
            "Nghị định 253/2026/NĐ-CP Điều 8 khoản 2 điểm h"
          )
        }
      ]
    },
    {
      id: "overtime", title: ["Làm thêm giờ & làm đêm", "Overtime & night work"],
      hint: ["Tùy chọn", "Optional"],
      fields: [
        {
          id: "hourlyRate", type: "money", def: "0", step: "1000",
          label: ["Lương giờ bình thường", "Normal hourly rate"],
          note: ["Ví dụ: lương tháng ÷ 26 ngày ÷ 8 giờ.", "For example: monthly pay ÷ 26 days ÷ 8 hours."],
          help: H(
            ["Đơn giá tiền lương theo giờ của công việc đang làm, dùng để tính tiền làm thêm giờ và làm đêm.", "The hourly pay rate for your job, used for overtime and night-work pay."],
            ["Quy chế lương hoặc hợp đồng (cách quy đổi lương giờ). Nếu chưa có: lương tháng ÷ số ngày làm việc chuẩn ÷ 8 giờ.", "The pay policy or contract (how hourly pay is converted). Otherwise: monthly pay ÷ standard working days ÷ 8 hours."],
            ["25.000.000 ÷ 26 ngày ÷ 8 giờ ≈ 120.192 đồng/giờ.", "25,000,000 ÷ 26 days ÷ 8 hours ≈ 120,192 VND per hour."],
            OT_BASIS
          )
        },
        {
          id: "nightHours", type: "hours", def: "0",
          label: ["Giờ làm ban đêm (trong giờ bình thường)", "Night hours (normal working time)"],
          note: ["Cộng thêm 30%; tiền lương giờ đêm được miễn thuế.", "Adds a 30% premium; pay for night hours is tax-exempt."],
          help: H(
            ["Số giờ làm việc ban đêm (22:00–06:00) nằm trong thời giờ làm việc bình thường, không phải giờ làm thêm. Công cụ cộng thêm 30% tiền lương giờ và loại toàn bộ tiền lương giờ đêm (đúng mức luật định) khỏi thu nhập chịu thuế.", "Hours worked at night (10 p.m.–6 a.m.) within normal working time, not overtime. The tool adds the 30% night premium and excludes the whole statutory pay for night hours from taxable income."],
            ["Bảng chấm công, lịch ca đêm.", "Timesheet, night-shift schedule."],
            ["Làm 10 ca đêm, mỗi ca 8 giờ trong khung 22:00–06:00 → nhập 80.", "Ten night shifts of 8 hours within 22:00–06:00 → enter 80."],
            "Bộ luật Lao động 2019 Điều 98 khoản 2, Điều 106; Nghị định 253/2026/NĐ-CP Điều 26"
          )
        },
        {
          id: "otWeekday", type: "hours", def: "0",
          label: ["Làm thêm ngày thường (ban ngày)", "Overtime, normal day (daytime)"],
          note: ["Trả ít nhất 150%.", "Paid at least 150%."],
          help: H(
            ["Số giờ làm thêm vào ngày làm việc bình thường, ngoài khung giờ ban đêm. Mức trả tối thiểu 150% lương giờ.", "Overtime hours on a normal working day outside night hours. Minimum pay is 150% of the hourly rate."],
            OT_WHERE,
            ["Làm thêm 3 giờ x 4 buổi = 12 giờ.", "3 hours × 4 evenings = 12 hours."],
            OT_BASIS
          )
        },
        {
          id: "otWeekdayNight", type: "hours", def: "0",
          label: ["Làm thêm ngày thường (ban đêm)", "Overtime, normal day (night)"],
          note: ["Trả ít nhất 210% (150% + 30% + 20% × 150%).", "Paid at least 210% (150% + 30% + 20% × 150%)."],
          help: H(
            ["Số giờ làm thêm vào ngày thường nhưng rơi vào khung 22:00–06:00. Mức trả tối thiểu 150% + 30% + 20% × 150% = 210%.", "Overtime on a normal day that falls between 10 p.m. and 6 a.m. Minimum pay is 150% + 30% + 20% × 150% = 210%."],
            OT_WHERE,
            ["Làm thêm đến 24:00 sau giờ tan ca, 2 giờ trong khung đêm x 5 ngày = 10 giờ.", "Working until midnight, 2 night-time overtime hours × 5 days = 10 hours."],
            OT_BASIS
          )
        },
        {
          id: "otRest", type: "hours", def: "0",
          label: ["Làm thêm ngày nghỉ hằng tuần (ban ngày)", "Overtime, weekly rest day (daytime)"],
          note: ["Trả ít nhất 200%.", "Paid at least 200%."],
          help: H(
            ["Số giờ làm thêm vào ngày nghỉ hằng tuần, ban ngày. Mức trả tối thiểu 200%.", "Overtime hours on the weekly rest day, daytime. Minimum pay is 200%."],
            OT_WHERE,
            ["Làm 8 giờ vào Chủ nhật → nhập 8.", "Working 8 hours on a Sunday → enter 8."],
            OT_BASIS
          )
        },
        {
          id: "otRestNight", type: "hours", def: "0",
          label: ["Làm thêm ngày nghỉ hằng tuần (ban đêm)", "Overtime, weekly rest day (night)"],
          note: ["Trả ít nhất 270% (200% + 30% + 20% × 200%).", "Paid at least 270% (200% + 30% + 20% × 200%)."],
          help: H(
            ["Số giờ làm thêm vào ngày nghỉ hằng tuần trong khung 22:00–06:00. Mức trả tối thiểu 200% + 30% + 20% × 200% = 270%.", "Overtime on the weekly rest day between 10 p.m. and 6 a.m. Minimum pay is 200% + 30% + 20% × 200% = 270%."],
            OT_WHERE,
            ["Làm đêm Chủ nhật 4 giờ → nhập 4.", "Four night hours on a Sunday → enter 4."],
            OT_BASIS
          )
        },
        {
          id: "otHoliday", type: "hours", def: "0",
          label: ["Làm thêm ngày lễ, tết (ban ngày)", "Overtime, public holiday (daytime)"],
          note: ["Trả ít nhất 300% (chưa kể lương ngày lễ).", "Paid at least 300% (excluding holiday pay)."],
          help: H(
            ["Số giờ làm thêm vào ngày nghỉ lễ, tết, ngày nghỉ có hưởng lương, ban ngày. Mức trả tối thiểu 300%, chưa kể tiền lương ngày lễ của người hưởng lương ngày. Gồm cả 24/11 (Ngày Văn hóa Việt Nam, từ 01/07/2026) và 27/7 (từ 01/03/2027).", "Overtime on public holidays or paid days off, daytime. Minimum pay is 300%, excluding holiday pay for daily-paid staff. Includes 24 Nov (Vietnamese Culture Day, from 1 Jul 2026) and 27 Jul (from 1 Mar 2027)."],
            OT_WHERE,
            ["Làm 8 giờ ngày Quốc khánh → nhập 8.", "Working 8 hours on National Day → enter 8."],
            OT_BASIS
          )
        },
        {
          id: "otHolidayNight", type: "hours", def: "0",
          label: ["Làm thêm ngày lễ, tết (ban đêm)", "Overtime, public holiday (night)"],
          note: ["Trả ít nhất 390% (300% + 30% + 20% × 300%).", "Paid at least 390% (300% + 30% + 20% × 300%)."],
          help: H(
            ["Số giờ làm thêm vào ngày lễ, tết trong khung 22:00–06:00. Mức trả tối thiểu 300% + 30% + 20% × 300% = 390%.", "Overtime on public holidays between 10 p.m. and 6 a.m. Minimum pay is 300% + 30% + 20% × 300% = 390%."],
            OT_WHERE,
            ["Trực đêm giao thừa 6 giờ → nhập 6.", "A 6-hour New Year's Eve night duty → enter 6."],
            OT_BASIS
          )
        }
      ]
    }
  ];

  const FIELDS = GROUPS.flatMap((group) => group.fields);
  const FIELD_BY_ID = Object.fromEntries(FIELDS.map((def) => [def.id, def]));
  const labelOf = (id) => tr(FIELD_BY_ID[id].label);

  // ---------------------------------------------------------------- form construction
  function buildField(def) {
    const wrap = el("div", { class: `field${def.wide ? " wide" : ""}`, "data-field": def.id });
    const line = el("div", { class: "field-label-line" });
    const labelNode = def.type === "checkbox"
      ? el("span", { class: "field-label" })
      : el("label", { for: def.id });
    line.append(bilingual(labelNode, def.label));
    const helpButton = el("button", { type: "button", class: "help-button", "data-help": def.id, "aria-haspopup": "dialog", text: "?" });
    line.append(helpButton);
    wrap.append(line);

    let control;
    if (def.type === "select") {
      control = el("select", { id: def.id, name: def.id });
      for (const [value, vi, en] of def.options) control.append(bilingual(el("option", { value }), [vi, en]));
      control.value = def.def;
      wrap.append(control);
    } else if (def.type === "checkbox") {
      control = el("input", { type: "checkbox", id: def.id, name: def.id });
      control.checked = Boolean(def.def);
      wrap.append(el("label", { class: "choice", for: def.id }, control, bilingual(el("span"), YES)));
    } else {
      control = el("input", {
        type: "number", id: def.id, name: def.id, min: "0", step: def.type === "hours" ? "0.5" : (def.step || "1"),
        inputmode: def.type === "integer" ? "numeric" : "decimal", value: def.def
      });
      wrap.append(control);
    }
    // Preview, note, and error share one grid row so controls stay aligned across columns.
    const meta = el("div", { class: "field-meta" });
    if (def.type === "money") meta.append(el("output", { class: "money-preview", id: `${def.id}-preview`, for: def.id }));
    const noteNode = bilingual(el("p", { class: "field-note", id: `${def.id}-note` }), def.note);
    const errorNode = el("p", { class: "field-error", id: `${def.id}-error`, hidden: true, role: "alert" });
    control.setAttribute("aria-describedby", `${def.id}-note ${def.id}-error`);
    meta.append(noteNode, errorNode);
    wrap.append(meta);
    return wrap;
  }

  function buildForm() {
    const host = $("fields");
    for (const group of GROUPS) {
      const title = el("legend", { class: "group-title" });
      title.append(bilingual(el("span", { class: "group-name" }), group.title));
      if (group.hint) {
        title.append(" ");
        title.append(bilingual(el("span", { class: "hint" }), [`· ${group.hint[0]}`, `· ${group.hint[1]}`]));
      }
      host.append(el("fieldset", { class: "group", id: `group-${group.id}` }, title,
        el("div", { class: "field-grid" }, group.fields.map(buildField))));
    }
  }

  function readValues() {
    const values = {};
    for (const def of FIELDS) {
      const control = $(def.id);
      values[def.id] = def.type === "checkbox" ? control.checked : control.value;
    }
    return values;
  }

  function writeValues(values) {
    for (const def of FIELDS) {
      if (!(def.id in values)) continue;
      const control = $(def.id);
      if (def.type === "checkbox") control.checked = Boolean(values[def.id]);
      else if (def.type === "select") {
        if (Array.from(control.options).some((option) => option.value === String(values[def.id]))) control.value = String(values[def.id]);
      } else control.value = String(values[def.id]);
    }
  }

  function defaultValues() {
    return Object.fromEntries(FIELDS.map((def) => [def.id, def.def]));
  }

  function saveValues() {
    store.set(STORAGE_KEY, JSON.stringify({ v: 2, values: readValues() }));
    updateStorageNote();
  }

  function restoreValues() {
    const raw = store.get(STORAGE_KEY);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      if (saved && saved.v === 2 && saved.values) writeValues(saved.values);
    } catch (error) {
      console.error("Saved calculator data is unreadable and was ignored:", error);
    }
  }

  function updateStorageNote() {
    $("storage-note").textContent = storageOk
      ? tr(["Dữ liệu nhập được lưu tự động trên thiết bị này và không gửi lên máy chủ.", "What you enter is saved automatically on this device and never sent to a server."])
      : tr(["Trình duyệt này không cho lưu dữ liệu; phép tính vẫn hoạt động bình thường.", "This browser cannot save data; calculations still work normally."]);
  }

  // ---------------------------------------------------------------- validation messages
  const ERROR_TEXT = {
    notNumber: () => ["Vui lòng nhập một số hợp lệ.", "Please enter a valid number."],
    negative: () => ["Giá trị không được âm.", "The value cannot be negative."],
    integer: () => ["Phải là số nguyên.", "It must be a whole number."],
    max: (p) => [`Giá trị tối đa là ${fmtNumber(p.max)}.`, `The maximum is ${fmtNumber(p.max)}.`],
    exceeds: (p) => [`Không được lớn hơn “${FIELD_BY_ID[p.other].label[0]}”.`, `It cannot exceed “${FIELD_BY_ID[p.other].label[1]}”.`],
    range: (p) => [`Giá trị phải từ ${p.min} đến ${p.max}.`, `The value must be between ${p.min} and ${p.max}.`],
    invalid: () => ["Lựa chọn không hợp lệ.", "Invalid selection."],
    unsupported: () => ["Chỉ hỗ trợ quy định năm 2026 và 2027.", "Only 2026 and 2027 rules are supported."],
    unreachable: () => ["Không tìm được mức gross phù hợp với net này.", "No gross salary produces this net amount."]
  };
  const errorMessage = (error) => tr((ERROR_TEXT[error.code] || ERROR_TEXT.invalid)(error.params || {}));

  function clearErrors() {
    document.querySelectorAll(".field.invalid").forEach((node) => node.classList.remove("invalid"));
    document.querySelectorAll(".field-error").forEach((node) => { node.hidden = true; node.textContent = ""; });
    $("form-error").hidden = true;
  }

  function showErrors(errors) {
    clearErrors();
    const summary = [];
    for (const error of errors) {
      const wrap = document.querySelector(`[data-field="${error.field}"]`);
      const text = errorMessage(error);
      if (wrap) {
        wrap.classList.add("invalid");
        const node = $(`${error.field}-error`);
        node.textContent = text;
        node.hidden = false;
        summary.push(`${labelOf(error.field)}: ${text}`);
      } else summary.push(text);
    }
    const box = $("form-error");
    box.textContent = `${tr(["Vui lòng kiểm tra lại dữ liệu nhập:", "Please check the entered values:"])} ${summary.join(" · ")}`;
    box.hidden = false;
  }

  // ---------------------------------------------------------------- notes
  const NOTE_TEXT = {
    belowMinimumWage: (p) => ["warn", [`Lương gross thấp hơn mức lương tối thiểu tháng của vùng (${money(p.minimum)}). Mức này áp dụng cho người làm đủ thời giờ; hãy kiểm tra lại hợp đồng.`, `Gross pay is below the regional monthly minimum wage (${money(p.minimum)}), which applies to full working time; please recheck the contract.`]],
    floorApplied: (p) => ["info", [`Lương đóng bảo hiểm thấp hơn mức thấp nhất theo luật nên được nâng lên ${money(p.floor)}. Nếu bạn làm việc không trọn thời gian và lương dưới mức này thì có thể không thuộc diện bắt buộc.`, `The insurance salary is below the statutory minimum, so it was raised to ${money(p.floor)}. A part-time worker paid less than this may not be covered at all.`]],
    insuranceBelowMinimumWage: (p) => ["warn", [`Lương đóng bảo hiểm thấp hơn lương tối thiểu tháng của vùng (${money(p.minimum)}). Sàn đóng theo luật là mức tham chiếu, nhưng tiền lương của người làm đủ thời giờ không được thấp hơn lương tối thiểu vùng; hãy kiểm tra lại hợp đồng.`, `The insurance salary is below the regional monthly minimum wage (${money(p.minimum)}). The statutory contribution floor is the reference level, but full-time pay cannot be below the regional minimum wage; please recheck the contract.`]],
    siCeilingApplied: (p) => ["info", [`Lương đóng BHXH/BHYT vượt trần ${money(p.ceiling)} (20 lần mức tham chiếu); phần vượt không tính đóng.`, `The SI/HI salary exceeds the ${money(p.ceiling)} ceiling (20× reference salary); the excess is not charged.`]],
    uiCeilingApplied: (p) => ["info", [`Lương đóng BHTN vượt trần ${money(p.ceiling)} (20 lần lương tối thiểu vùng); phần vượt không tính đóng.`, `The UI salary exceeds the ${money(p.ceiling)} ceiling (20× regional minimum wage); the excess is not charged.`]],
    foreignInsurance: () => ["info", ["Người nước ngoài thuộc BHXH bắt buộc khi có HĐLĐ xác định thời hạn từ đủ 12 tháng và không đóng BHTN; thay vào đó doanh nghiệp trả thêm 1% tiền lương cùng kỳ lương (đã cộng vào thu nhập). Hãy xác nhận hợp đồng của bạn đủ điều kiện.", "Foreign workers are covered by mandatory social insurance on fixed-term contracts of 12+ months and pay no unemployment insurance; instead the employer pays an extra 1% of salary with each pay (already added to income). Confirm your contract qualifies."]],
    uninsuredTopUp: (p) => ["info", p.foreign
      ? ["Người nước ngoài có HĐLĐ nhưng không thuộc diện BHXH bắt buộc (ví dụ HĐLĐ dưới 12 tháng): doanh nghiệp phải trả thêm cùng kỳ lương khoản tương đương mức doanh nghiệp đóng BHXH bắt buộc và BHTN (Điều 168 khoản 3 Bộ luật Lao động). Công cụ không tự cộng; nhập số thực nhận vào ô “Thưởng & thu nhập chịu thuế khác”.", "A foreign employee on a labour contract who is not covered by mandatory SI (e.g., a contract under 12 months) must receive, with each pay, an amount equal to the employer's SI and UI shares (Labour Code, Art. 168 clause 3). The tool does not add it; enter what you receive under “Bonus & other taxable pay”."]
      : ["Nếu bạn có HĐLĐ nhưng không thuộc diện tham gia BHXH, BHYT, BHTN bắt buộc, doanh nghiệp phải trả thêm cùng kỳ lương khoản tương đương mức doanh nghiệp đóng các loại bảo hiểm đó (Điều 168 khoản 3 Bộ luật Lao động). Công cụ không tự cộng; nhập số thực nhận vào ô “Thưởng & thu nhập chịu thuế khác”.", "If you are on a labour contract but not covered by mandatory SI, HI, and UI, the employer must pay you, with each pay, an amount equal to its share of those contributions (Labour Code, Art. 168 clause 3). The tool does not add it; enter what you receive under “Bonus & other taxable pay”."]],
    finalisationShortContract: () => ["info", ["Chi y tế, giáo dục được trừ khi bạn tự quyết toán thuế năm; với khấu trừ 10%, số thuế cuối cùng chỉ xác định khi quyết toán nên công cụ không ước tính số được hoàn.", "Medical and education costs are deducted when you file your own annual finalisation; with 10% withholding the final tax is only set at finalisation, so the tool does not estimate a refund."]],
    finalisationNonResident: () => ["info", ["Cá nhân không cư trú không được giảm trừ chi y tế, giáo dục.", "Non-residents cannot deduct medical or education costs."]],
    medicalEducationCapped: (p) => ["info", [`Chi y tế được tính tối đa ${money(p.medical)}/năm và chi giáo dục – đào tạo tối đa ${money(p.education)}/năm, chung cho bạn và người phụ thuộc.`, `Medical costs count up to ${money(p.medical)} a year and education costs up to ${money(p.education)} a year, combined for you and your dependants.`]],
    probationShare: (p) => ["info", [`Lương thử việc tối thiểu ${percent(p.share)} mức lương của công việc đó (Điều 26 Bộ luật Lao động 2019).`, `Probation pay must be at least ${percent(p.share)} of the job's regular pay (Labour Code 2019, Art. 26).`]],
    overtimeHoursHigh: (p) => ["warn", [`Tổng giờ làm thêm vượt ${p.limit} giờ/tháng, mức thường áp dụng theo Bộ luật Lao động; phần trả vượt quy định của pháp luật không được miễn thuế. Hãy đối chiếu hạn mức áp dụng cho đơn vị bạn.`, `Overtime exceeds ${p.limit} hours/month, the usual Labour Code limit; pay beyond what the law allows is not tax-exempt. Check the limit that applies to your employer.`]],
    nonResidentOvertimeOldRule: () => ["info", ["Trước 01/07/2026, cá nhân không cư trú chỉ được miễn phần tiền lương làm thêm/làm đêm trả cao hơn giờ bình thường.", "Before 1 Jul 2026, non-residents were exempt only on the part of overtime or night pay above normal hourly pay."]],
    withholdingBelowThreshold: (p) => ["info", [`Mỗi lần chi trả dưới ${money(p.threshold)} nên chưa khấu trừ 10%; bạn vẫn có thể có nghĩa vụ thuế khi quyết toán.`, `Each payment is under ${money(p.threshold)}, so 10% is not withheld; you may still owe tax at annual finalisation.`]],
    commitmentApplied: () => ["info", ["Áp dụng bản cam kết: chưa khấu trừ vì thu nhập ước tính sau giảm trừ chưa đến mức phải nộp thuế.", "Commitment letter applied: nothing is withheld because estimated income after deductions is below the taxable level."]],
    commitmentRejected: () => ["warn", ["Thu nhập ước tính sau giảm trừ vẫn dương nên bản cam kết không áp dụng; khấu trừ 10%.", "Estimated income after deductions is still positive, so the commitment letter does not apply; 10% is withheld."]]
  };

  function renderNotes(result) {
    const list = $("result-notes");
    list.replaceChildren();
    for (const note of result.notes) {
      const [kind, pair] = NOTE_TEXT[note.code](note.params || {});
      list.append(el("li", { class: kind === "warn" ? "warn" : "" , text: tr(pair) }));
    }
  }

  // ---------------------------------------------------------------- results
  function row(label, value, options = {}) {
    return el("div", { class: `detail-row${options.total ? " total" : ""}${options.sub ? " sub" : ""}` },
      el("span", { text: label }), el("strong", { text: value }));
  }

  function group(title, ...rows) {
    return el("section", { class: "detail-group" }, el("h3", { text: title }), rows.flat().filter(Boolean));
  }

  function renderDetails(result, input) {
    const rule = rules.forPeriod(result.year, result.month);
    const L = (vi, en) => tr([vi, en]);
    const rates = input.nationality === "foreign" ? rule.foreignEmployeeRates : rule.employeeRates;
    const employerRates = input.nationality === "foreign" ? rule.foreignEmployerRates : rule.employerRates;
    const host = $("result-details");
    host.replaceChildren();
    const c = result.components;
    const ei = result.employeeInsurance;
    const er = result.employerInsurance;
    const insured = ei.total + er.total > 0;

    host.append(group(L("Thu nhập tiền mặt trong tháng", "Cash earnings this month"),
      row(L("Lương gross", "Gross salary"), money(result.gross)),
      c.bonus > 0 && row(L("Thưởng & thu nhập chịu thuế khác", "Bonus & other taxable pay"), money(c.bonus)),
      c.foreignTopUp > 0 && row(L("Khoản trả thêm thay BHTN (1%)", "Payment in lieu of UI (1%)"), money(c.foreignTopUp)),
      input.meal > 0 && row(L("Phụ cấp ăn ca bằng tiền", "Cash meal allowance"), money(input.meal)),
      input.phone > 0 && row(L("Phụ cấp điện thoại", "Phone allowance"), money(input.phone)),
      input.clothing > 0 && row(L("Phụ cấp trang phục", "Clothing allowance"), money(input.clothing)),
      input.transport > 0 && row(L("Phụ cấp đi lại", "Travel allowance"), money(input.transport)),
      c.overtimePay > 0 && row(L("Tiền lương làm thêm giờ", "Overtime pay"), money(c.overtimePay)),
      c.nightWorkPremium > 0 && row(L("Phụ cấp làm đêm (30%)", "Night-work premium (30%)"), money(c.nightWorkPremium)),
      row(L("Tổng thu nhập tiền mặt", "Total cash earnings"), money(result.cashEarnings), { total: true })));

    const classified = [
      [L("Ăn ca bằng tiền", "Cash meal"), input.meal, c.mealTaxable, result.exempt.meal],
      [L("Điện thoại", "Phone"), input.phone, c.phoneTaxable, result.exempt.phone],
      [L("Trang phục bằng tiền", "Cash clothing"), input.clothing, c.clothingTaxable, result.exempt.clothing],
      [L("Đi lại", "Travel"), input.transport, c.transportTaxable, result.exempt.transport],
      [L("Nhà ở công ty trả thay", "Employer-paid rent"), input.housing, c.housingTaxable, result.exempt.housing]
    ].filter(([, amount]) => amount > 0);
    if (classified.length || input.mealProvided > 0 || input.clothingProvided > 0) {
      host.append(group(L("Phân loại phụ cấp: chịu thuế / không tính thuế", "Allowances: taxable / not taxed"),
        classified.map(([label, , taxable, exempt]) => row(label, `${money(taxable)} / ${money(exempt)}`)),
        input.mealProvided > 0 && row(L("Bữa ăn công ty tổ chức", "Employer-provided meals"), `${money(0)} / ${money(input.mealProvided)}`),
        input.clothingProvided > 0 && row(L("Trang phục hiện vật", "In-kind uniform"), `${money(0)} / ${money(input.clothingProvided)}`)));
    }

    if (insured || ei.total > 0) {
      host.append(group(L("Bảo hiểm bắt buộc (phần người lao động)", "Mandatory insurance (employee share)"),
        row(L("Lương đóng BHXH, BHYT", "SI / HI contribution salary"), money(result.insuranceBase.si), { sub: true }),
        row(L("Lương đóng BHTN", "UI contribution salary"), money(result.insuranceBase.ui), { sub: true }),
        row(`${L("BHXH", "Social insurance")} (${percent(rates.social)})`, money(ei.social)),
        row(`${L("BHYT", "Health insurance")} (${percent(rates.health)})`, money(ei.health)),
        rates.unemployment > 0 && row(`${L("BHTN", "Unemployment insurance")} (${percent(rates.unemployment)})`, money(ei.unemployment)),
        row(L("Tổng bảo hiểm người lao động", "Total employee insurance"), money(ei.total), { total: true })));
    }

    const d = result.deductions;
    const taxRows = [
      row(L("Thu nhập chịu thuế (trước miễn thuế)", "Taxable income (before exemptions)"), money(result.taxableIncome)),
      result.exempt.overtime > 0 && row(L("Trừ: lương làm thêm/làm đêm được miễn thuế", "Less: tax-exempt overtime and night pay"), `− ${money(result.exempt.overtime)}`)
    ];
    if (result.taxMethod === "progressive") {
      taxRows.push(
        row(L("Trừ: giảm trừ bản thân", "Less: personal deduction"), `− ${money(d.personal)}`),
        d.dependents > 0 && row(`${L("Trừ: giảm trừ người phụ thuộc", "Less: dependant deduction")} (${input.dependents})`, `− ${money(d.dependents)}`),
        row(L("Trừ: bảo hiểm bắt buộc", "Less: mandatory insurance"), `− ${money(d.insurance)}`),
        d.other > 0 && row(L("Trừ: giảm trừ khác", "Less: other deductions"), `− ${money(d.other)}`));
    }
    taxRows.push(row(L("Thu nhập tính thuế", "Taxable base"), money(result.taxableBase), { total: true }));
    host.append(group(L("Thu nhập chịu thuế & giảm trừ", "Taxable income & deductions"), taxRows));

    const taxTitle = L("Thuế thu nhập cá nhân", "Personal income tax");
    if (result.taxMethod === "progressive") {
      const rows = result.taxBreakdown.filter((b) => b.taxable > 0).map((b) => {
        const range = b.upper === Infinity
          ? `${L("Trên", "Above")} ${money(b.lower)}`
          : `${fmtNumber(b.lower)}\u00a0– ${money(b.upper)}`;
        return el("div", { class: "bracket-row" },
          el("span", { class: "bracket-tier", text: `${L("Bậc", "Tier")} ${result.taxBreakdown.indexOf(b) + 1} · ${percent(b.rate)}` }),
          el("span", { class: "bracket-tax", text: money(b.tax) }),
          el("span", { class: "bracket-range", text: range }),
          el("span", { class: "bracket-calc", text: `${money(b.taxable)} × ${percent(b.rate)}` }));
      });
      host.append(group(`${taxTitle} — ${L("theo bậc", "by bracket")}`, rows.length ? rows : el("p", { class: "field-note", text: L("Thu nhập tính thuế bằng 0, không phát sinh thuế.", "Taxable base is zero, so no tax is due.") }), row(L("Thuế TNCN phải khấu trừ", "Personal income tax withheld"), money(result.pit), { total: true })));
    } else {
      const methodText = {
        nonresident: [`Cá nhân không cư trú: ${percent(rule.nonResidentRate)} trên thu nhập chịu thuế, không có giảm trừ.`, `Non-resident: ${percent(rule.nonResidentRate)} of taxable income, with no deductions.`],
        withholding: [`Khấu trừ ${percent(rule.withholdingRate)} trên mỗi lần chi trả từ ${money(rule.withholdingThreshold)}; chưa phải thuế quyết toán cuối cùng.`, `${percent(rule.withholdingRate)} withholding on each payment of ${money(rule.withholdingThreshold)} or more; not necessarily the final tax.`],
        commitment: ["Chưa khấu trừ nhờ bản cam kết.", "Nothing withheld thanks to the commitment letter."],
        belowThreshold: ["Dưới ngưỡng khấu trừ nên chưa khấu trừ thuế.", "Below the withholding threshold, so nothing is withheld."]
      }[result.taxMethod];
      host.append(group(taxTitle, el("p", { class: "field-note", text: tr(methodText) }), row(L("Thuế TNCN phải khấu trừ", "Personal income tax withheld"), money(result.pit), { total: true })));
    }

    host.append(group(L("Từ thu nhập đến thực nhận", "From earnings to take-home"),
      row(L("Tổng thu nhập tiền mặt", "Total cash earnings"), money(result.cashEarnings)),
      row(L("Trừ: bảo hiểm người lao động", "Less: employee insurance"), `− ${money(ei.total)}`),
      row(L("Trừ: thuế TNCN", "Less: personal income tax"), `− ${money(result.pit)}`),
      result.unionFee > 0 && row(L("Trừ: đoàn phí công đoàn", "Less: union dues"), `− ${money(result.unionFee)}`),
      row(L("Lương thực nhận (Net)", "Take-home pay (Net)"), money(result.net), { total: true })));

    const fin = result.finalisation;
    if (fin) {
      host.append(group(L("Ước tính quyết toán thuế năm (chi y tế, giáo dục)", "Annual finalisation estimate (medical, education)"),
        el("p", { class: "field-note", text: L("Không làm thay đổi lương net hằng tháng. Bạn phải tự quyết toán (không ủy quyền cho công ty); giả định 12 tháng có thu nhập như tháng này.", "This does not change monthly net pay. You must file your own finalisation (not via the employer); assumes twelve months like this one.") }),
        fin.medical > 0 && row(L("Chi y tế được trừ", "Medical costs deducted"), money(fin.medical)),
        fin.education > 0 && row(L("Chi giáo dục – đào tạo được trừ", "Education costs deducted"), money(fin.education)),
        row(L("Thuế TNCN cả năm theo khấu trừ hằng tháng", "Annual PIT under monthly withholding"), money(fin.annualTax)),
        row(L("Thuế ước tính được hoàn khi quyết toán", "Estimated refund at finalisation"), money(fin.refund), { total: true })));
    }

    host.append(group(L("Tổng chi phí doanh nghiệp", "Total employer cost"),
      row(L("Tổng thu nhập tiền mặt", "Total cash earnings"), money(result.cashEarnings)),
      result.inKind > 0 && row(L("Phúc lợi không bằng tiền (nhà, suất ăn, trang phục)", "Non-cash benefits (rent, meals, uniform)"), money(result.inKind)),
      er.total > 0 && row(`${L("BHXH doanh nghiệp", "Employer social insurance")} (${percent(employerRates.social)})`, money(er.social)),
      er.total > 0 && row(`${L("BHYT doanh nghiệp", "Employer health insurance")} (${percent(employerRates.health)})`, money(er.health)),
      er.unemployment > 0 && row(`${L("BHTN doanh nghiệp", "Employer unemployment insurance")} (${percent(employerRates.unemployment)})`, money(er.unemployment)),
      er.accident > 0 && row(`${L("Quỹ tai nạn lao động, bệnh nghề nghiệp", "Workplace accident & disease fund")} (${percent(result.params.accidentRate)})`, money(er.accident)),
      result.unionFund > 0 && row(`${L("Kinh phí công đoàn", "Union fund")} (${percent(rule.unionEmployerRate)})`, money(result.unionFund)),
      row(L("Tổng chi phí doanh nghiệp / tháng", "Total employer cost / month"), money(result.employerCost), { total: true })));
  }

  const COMPARE_ROWS = [
    { section: ["Kết quả theo tháng", "Monthly results"] },
    { label: ["Lương thực nhận (Net)", "Take-home pay (Net)"], get: (r) => r.net, better: "higher" },
    { label: ["Thuế thu nhập cá nhân", "Personal income tax"], get: (r) => r.pit, better: "lower" },
    { label: ["BHXH người lao động", "Employee social insurance"], get: (r) => r.employeeInsurance.social, better: "lower" },
    { label: ["BHYT người lao động", "Employee health insurance"], get: (r) => r.employeeInsurance.health, better: "lower" },
    { label: ["BHTN người lao động", "Employee unemployment insurance"], get: (r) => r.employeeInsurance.unemployment, better: "lower" },
    { label: ["Đoàn phí", "Union dues"], get: (r) => r.unionFee, better: "lower" },
    { label: ["BHXH doanh nghiệp", "Employer social insurance"], get: (r) => r.employerInsurance.social, better: "lower" },
    { label: ["BHYT doanh nghiệp", "Employer health insurance"], get: (r) => r.employerInsurance.health, better: "lower" },
    { label: ["BHTN doanh nghiệp", "Employer unemployment insurance"], get: (r) => r.employerInsurance.unemployment, better: "lower" },
    { label: ["Quỹ tai nạn lao động", "Workplace accident fund"], get: (r) => r.employerInsurance.accident, better: "lower" },
    { label: ["Kinh phí công đoàn", "Union fund"], get: (r) => r.unionFund, better: "lower" },
    { label: ["Tổng chi phí doanh nghiệp", "Total employer cost"], get: (r) => r.employerCost, better: "lower" },
    { section: ["Mức quy định áp dụng", "Rules applied"] },
    { label: ["Lương tối thiểu vùng", "Regional minimum wage"], get: (r) => r.params.minimumWage, better: "neutral" },
    { label: ["Mức tham chiếu (lương cơ sở)", "Reference (base) salary"], get: (r) => r.params.referenceSalary, better: "neutral" },
    { label: ["Trần lương đóng BHXH, BHYT", "SI / HI salary ceiling"], get: (r) => r.params.siCeiling, better: "neutral" },
    { label: ["Trần lương đóng BHTN", "UI salary ceiling"], get: (r) => r.params.uiCeiling, better: "neutral" },
    { label: ["Giảm trừ bản thân", "Personal deduction"], get: (r) => r.params.personalDeduction, better: "higher" },
    { label: ["Giảm trừ mỗi người phụ thuộc", "Deduction per dependant"], get: (r) => r.params.dependentDeduction, better: "higher" },
    { label: ["Mức miễn thuế tiền ăn ca", "Meal allowance exemption"], get: (r) => r.params.mealExemption, better: "higher" }
  ];

  function renderComparison(results, input) {
    const table = $("comparison-table");
    table.replaceChildren();
    $("comparison-note").textContent = tr([
      `Cùng dữ liệu nhập và cùng tháng ${String(input.month).padStart(2, "0")}; mỗi năm dùng bộ số liệu riêng. Chênh lệch = 2027 − 2026.`,
      `Same inputs and the same month (${String(input.month).padStart(2, "0")}); each year uses its own figures. Change = 2027 − 2026.`
    ]);
    const [first, second] = results;
    table.append(el("thead", {}, el("tr", {},
      el("th", { text: tr(["Khoản mục", "Item"]) }), el("th", { text: String(first.year) }),
      el("th", { text: String(second.year) }), el("th", { text: tr(["Chênh lệch", "Change"]) }))));
    const body = el("tbody");
    for (const spec of COMPARE_ROWS) {
      if (spec.section) {
        body.append(el("tr", { class: "section" }, el("th", { colspan: "4", text: tr(spec.section) })));
        continue;
      }
      const a = spec.get(first);
      const b = spec.get(second);
      const shown = (value) => (Number.isFinite(value) ? money(value) : tr(["Theo quy chế đơn vị", "Per employer policy"]));
      let cls = "zero";
      let text = "—";
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const diff = b - a;
        if (Math.round(diff) !== 0) {
          text = `${diff > 0 ? "+" : "−"}${money(Math.abs(diff))}`;
          if (spec.better === "neutral") cls = "";
          else cls = (spec.better === "higher") === (diff > 0) ? "good" : "bad";
        }
      } else if (a !== b) {
        text = tr(["Có thay đổi", "Changed"]);
        cls = "";
      }
      const changeLabel = tr(["Chênh lệch", "Change"]);
      body.append(el("tr", {}, el("td", { text: tr(spec.label) }), el("td", { class: "num", "data-label": String(first.year), text: shown(a) }),
        el("td", { class: "num", "data-label": String(second.year), text: shown(b) }), el("td", { class: `num diff ${cls}`, "data-label": changeLabel, text })));
    }
    table.append(body);
  }

  // ---------------------------------------------------------------- legal section
  let legalKey = "";
  let legalFigures = [];

  function renderLegal(year, month) {
    const key = `${language}|${year}|${month}`;
    if (key === legalKey) return legalFigures;
    const figures = rules.figures(year, month);
    $("review-date").textContent = `${tr(["Rà soát", "Reviewed"])}: ${reviewedOn()}`;
    $("legal-intro").textContent = tr([
      `Các mức dưới đây là bộ số liệu đang được dùng cho kỳ ${String(month).padStart(2, "0")}/${year}. Mỗi con số ghi văn bản, ngày hiệu lực và nguồn đối chiếu; số liệu chưa có văn bản chính thức cho kỳ này được dùng theo mức hiện hành gần nhất và đánh dấu “cần kiểm tra lại”. Tên văn bản pháp luật giữ nguyên tiếng Việt.`,
      `These are the figures used for the ${String(month).padStart(2, "0")}/${year} period. Each figure lists its instrument, effective date, and cross-checked sources; figures without an official instrument for this period use the latest rule in force and are flagged “needs rechecking”. Legal instrument names stay in Vietnamese.`
    ]);
    const table = $("figures-table");
    table.replaceChildren();
    const heads = [["Khoản mục", "Item"], ["Mức áp dụng", "Applied value"], ["Văn bản", "Instrument"], ["Hiệu lực", "Effective"], ["Nguồn đối chiếu", "Sources"], ["Trạng thái", "Status"]].map(tr);
    table.append(el("thead", {}, el("tr", {}, ...heads.map((text) => el("th", { text })))));
    const body = el("tbody");
    for (const f of figures) {
      const ok = f.status === "ok";
      body.append(el("tr", {},
        el("td", { text: tr([f.label.vi, f.label.en]) }),
        el("td", { "data-label": heads[1], text: tr([f.value.vi, f.value.en]) }),
        el("td", { "data-label": heads[2], text: loc(f.basis) }),
        el("td", { "data-label": heads[3], text: loc(f.effective) }),
        el("td", { class: "links", "data-label": heads[4] }, f.links.map(([text, url]) => el("a", { href: url, target: "_blank", rel: "noopener noreferrer", text }))),
        el("td", {}, el("span", { class: `badge ${ok ? "ok" : "review"}`, text: ok ? tr(["Đã đối chiếu", "Cross-checked"]) : tr(["Cần kiểm tra lại", "Needs rechecking"]) }),
          f.reason ? el("span", { class: "reason", text: tr([f.reason.vi, f.reason.en]) }) : null)));
    }
    table.append(body);

    const grid = $("legal-sources");
    grid.replaceChildren();
    for (const doc of rules.documents(year, month)) {
      grid.append(el("article", { class: "source-card" },
        el("h3", { text: loc(doc.title) }),
        el("p", { text: `${tr(["Hiệu lực", "Effective"])}: ${loc(doc.effective)}` }),
        el("ul", {}, doc.links.map(([text, url]) => el("li", {}, el("a", { href: url, target: "_blank", rel: "noopener noreferrer", text }))))));
    }
    legalKey = key;
    legalFigures = figures;
    return figures;
  }

  function renderReviewWarning(figures, input) {
    const pending = figures.filter((f) => f.status !== "ok" && f.relevant(input));
    const box = $("review-warning");
    if (!pending.length) { box.hidden = true; return; }
    box.replaceChildren(
      el("strong", { text: tr(["Cần kiểm tra lại: ", "Needs rechecking: "]) }),
      pending.map((f) => tr([f.label.vi, f.label.en])).join("; ") + ". ",
      el("a", { href: "#legal", text: tr(["Xem căn cứ pháp lý", "See legal basis"]) }));
    box.hidden = false;
  }

  // ---------------------------------------------------------------- print summary
  function renderPrintSummary(values, result) {
    const host = $("print-inputs");
    host.replaceChildren();
    const optionLabel = (id) => {
      const option = Array.from($(id).options).find((o) => o.value === values[id]);
      return option ? option.textContent : values[id];
    };
    const items = [
      [tr(["Kỳ lương", "Pay period"]), `${String(result.month).padStart(2, "0")}/${result.year}`],
      [labelOf("region"), optionLabel("region")],
      [tr(["Lương gross", "Gross salary"]), money(result.gross)],
      [labelOf("insuranceBase"), money(result.insuranceBase.input)],
      [labelOf("dependents"), values.dependents || "0"],
      [labelOf("nationality"), optionLabel("nationality")],
      [labelOf("residency"), optionLabel("residency")],
      [labelOf("contract"), optionLabel("contract")],
      [labelOf("insured"), values.insured ? tr(YES) : tr(["Không", "No"])],
      [labelOf("unionMember"), values.unionMember ? tr(YES) : tr(["Không", "No"])]
    ];
    ["otherDeduction", "medicalAnnual", "educationAnnual"].forEach((id) => {
      if (Number(values[id]) > 0) items.push([labelOf(id), money(Number(values[id]))]);
    });
    host.append(el("h2", { text: tr(["Dữ liệu đầu vào", "Inputs"]) }),
      el("dl", {}, items.map(([term, value]) => el("div", {}, el("dt", { text: term }), el("dd", { text: String(value) })))));
    $("print-stamp").textContent = `${tr(["Lập ngày", "Generated"])} ${new Date().toLocaleString(locale())} · ${reviewSentence()} — ${tr(["Kết quả chỉ mang tính tham khảo.", "For reference only."])}`;
  }

  // ---------------------------------------------------------------- update pipeline
  function toEngineInput(values) {
    const input = {};
    for (const def of FIELDS) {
      if (def.id !== "mode" && def.id !== "netTarget") input[def.id] = values[def.id];
    }
    return input;
  }

  function syncModeState(mode) {
    $("gross").disabled = mode === "net";
    $("netTarget").disabled = mode !== "net";
  }

  function updateMoneyPreviews() {
    for (const def of FIELDS) {
      if (def.type !== "money") continue;
      const value = Number($(def.id).value);
      $(`${def.id}-preview`).textContent = Number.isFinite(value) && value > 0 ? money(value) : "";
    }
  }

  function update() {
    const values = readValues();
    syncModeState(values.mode);
    updateMoneyPreviews();
    clearErrors();
    const input = toEngineInput(values);
    try {
      if (values.mode === "net") input.gross = calc.grossFromNet(values.netTarget === "" ? 0 : Number(values.netTarget), input);
      const result = calc.compute(input);
      const results = calc.compareYears(input);
      $("net-result").textContent = money(result.net);
      $("net-bar-value").textContent = money(result.net);
      const period = `${String(result.month).padStart(2, "0")}/${result.year}`;
      $("net-subtitle").textContent = values.mode === "net"
        ? `${tr(["Gross ước tính", "Estimated gross"])}: ${money(result.gross)} · ${period}`
        : `${tr(["Kỳ lương", "Pay period"])}: ${period} · ${tr(["Tổng chi phí doanh nghiệp", "Total employer cost"])}: ${money(result.employerCost)}`;
      renderNotes(result);
      renderDetails(result, input);
      renderComparison(results, input);
      renderPrintSummary(values, result);
      renderReviewWarning(renderLegal(result.year, result.month), input);
      saveValues();
    } catch (error) {
      if (error instanceof calc.ValidationError) {
        showErrors(error.errors);
        $("net-result").textContent = "—";
        $("net-bar-value").textContent = "—";
        $("net-subtitle").textContent = "—";
        $("result-details").replaceChildren();
        $("result-notes").replaceChildren();
        $("comparison-table").replaceChildren();
      } else {
        console.error("Unexpected calculation error:", error);
        const box = $("form-error");
        box.textContent = tr(["Đã xảy ra lỗi khi tính toán. Vui lòng tải lại trang.", "A calculation error occurred. Please reload the page."]);
        box.hidden = false;
      }
    }
  }

  // ---------------------------------------------------------------- help dialog
  const dialog = $("help-dialog");
  let openHelpId = null;

  function renderHelp() {
    if (!openHelpId) return;
    const def = FIELD_BY_ID[openHelpId];
    $("help-title").textContent = tr(def.label);
    const section = (title, text, cls) => el("div", { class: `help-section ${cls || ""}` }, el("h4", { text: title }), el("p", { text }));
    $("help-body").replaceChildren(
      section(tr(["Cần điền gì", "What to enter"]), tr(def.help.what)),
      section(tr(["Lấy số ở đâu", "Where to find it"]), tr(def.help.where)),
      section(tr(["Ví dụ", "Example"]), tr(def.help.example)),
      section(loc(["Căn cứ pháp lý", "Legal basis"]), loc(def.help.basis), "basis"));
  }

  function openHelp(id) {
    openHelpId = id;
    renderHelp();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  // ---------------------------------------------------------------- language and theme
  const reviewSentence = () => tr([`Số liệu được đối chiếu đến ngày ${reviewedOn()}`, `Figures fact-checked as of ${reviewedOn()}`]);

  function renderReviewStamp() {
    $("footer-review").replaceChildren(
      tr(["Số liệu được đối chiếu đến ngày ", "Figures fact-checked as of "]),
      el("time", { datetime: reviewedOnISO(), text: reviewedOn() }));
  }

  function applyLanguage() {
    document.documentElement.lang = language;
    document.querySelectorAll("[data-vi][data-en]").forEach((node) => { node.textContent = node.dataset[language]; });
    renderReviewStamp();
    document.querySelectorAll(".help-button").forEach((button) => {
      button.setAttribute("aria-label", `${tr(["Giải thích", "Explain"])}: ${labelOf(button.dataset.help)}`);
    });
    document.querySelectorAll("input[type=number]").forEach((input) => {
      if (FIELD_BY_ID[input.id].type === "money") input.placeholder = tr(["VND / tháng", "VND / month"]);
    });
    $("language-toggle").textContent = language === "vi" ? "EN" : "VI";
    $("language-toggle").setAttribute("aria-label", language === "vi" ? "Switch to English" : "Chuyển sang tiếng Việt");
    $("print-results").setAttribute("aria-label", tr(["In hoặc lưu kết quả thành PDF", "Print or save the results as PDF"]));
    document.title = tr(["Máy tính lương Việt Nam 2026–2027", "Vietnam salary calculator 2026–2027"]);
    updateStorageNote();
    updateThemeControl();
    renderHelp();
  }

  const systemDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const currentTheme = () => document.documentElement.dataset.theme || (systemDark && systemDark.matches ? "dark" : "light");

  function updateThemeControl() {
    const dark = currentTheme() === "dark";
    $("theme-icon").textContent = dark ? "☀" : "☾";
    $("theme-toggle").setAttribute("aria-label", dark ? tr(["Chuyển sang giao diện sáng", "Switch to light theme"]) : tr(["Chuyển sang giao diện tối", "Switch to dark theme"]));
  }

  // ---------------------------------------------------------------- start
  buildForm();
  restoreValues();
  applyLanguage();
  updateThemeControl();
  update();

  form.addEventListener("input", (event) => {
    if (event.target.id === "contract") $("insured").checked = event.target.value !== "probation";
    update();
  });
  form.addEventListener("click", (event) => {
    const button = event.target.closest(".help-button");
    if (button) openHelp(button.dataset.help);
  });
  $("help-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { openHelpId = null; });
  $("language-toggle").addEventListener("click", () => {
    language = language === "vi" ? "en" : "vi";
    store.set(LANGUAGE_KEY, language);
    applyLanguage();
    update();
  });
  $("theme-toggle").addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store.set(THEME_KEY, next);
    updateThemeControl();
  });
  if (systemDark) systemDark.addEventListener("change", updateThemeControl);
  $("print-results").addEventListener("click", () => window.print());
  $("clear-data").addEventListener("click", () => {
    store.remove(STORAGE_KEY);
    writeValues(defaultValues());
    update();
    store.remove(STORAGE_KEY);
    updateStorageNote();
  });
})();
