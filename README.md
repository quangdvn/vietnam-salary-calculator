# Vietnam salary calculator 2026–2027

**Máy tính lương thực nhận theo quy định Việt Nam 2026–2027.** A static web tool that turns gross pay into take-home pay, and back, under Vietnam's 2026–2027 tax, insurance and labour rules.

**Live site:** https://quangdvn.github.io/vietnam-salary-calculator/

## Features

- Gross → Net and Net → Gross for any month of 2026 or 2027. Rules that change mid-year (1 Jul 2026, 1 Jan 2027, 1 Feb 2027) are applied by month.
- Personal income tax: resident brackets, the 20% non-resident rate, 10% withholding for short or probation contracts, family deductions, taxable and exempt allowances, and the overtime and night-work exemption.
- Mandatory insurance with its floors and ceilings, foreign-worker rules, union dues, and total employer cost.
- An annual finalisation estimate for medical and education costs.
- A side-by-side comparison of the 2026 and 2027 rules.
- A legal-basis table giving the instrument, effective date and official sources for every figure. Figures still waiting for a 2027 instrument are flagged "needs rechecking".
- Vietnamese and English, light and dark themes, print or save as PDF, and a "?" explanation for every field.

## Run locally

There is no build step: open `index.html` in a browser.

Run the tests (tested with Node.js 22):

```sh
node --test
```

## Project structure

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Page layout and styling |
| `app.js` | Form, field help, results, language and theme |
| `calculator.js` | Calculation logic, with no dates or legal amounts |
| `rules.js` | Effective-dated legal figures and their sources |
| `calculator.test.js` | Tests with hand-calculated expected values |

## Updating the rules

Legal amounts live only in `rules.js`. When a new instrument changes an amount, add an entry to `periods` with the month it takes effect (`from: "YYYY-MM"`) and only the changed values. Then update the matching rows in `FIGURES` and `DOCUMENTS`. Adding a new year also needs `supportedYears` in `rules.js` and the year options in `app.js`.

## Deployment

The site is published with GitHub Pages from the root of `main`. Every push to `main` republishes it automatically.

## Disclaimer

For reference only. This is not legal or tax advice, and the tool is not affiliated with any government agency. Figures were last reviewed on 01/12/2026. Inputs are processed and saved only in your browser.
