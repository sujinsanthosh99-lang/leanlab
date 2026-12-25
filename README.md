# LeanLab

[**Open the live toolkit**](https://sujinsanthosh99-lang.github.io/leanlab/) · [Report a reproducible bug or request a feature](https://github.com/sujinsanthosh99-lang/leanlab/issues)

LeanLab is a dependency-free, browser-based industrial engineering toolkit for students, manufacturing engineers, and operations teams. It makes common operations calculations transparent, reproducible, and easy to explore without a paid API or account.

## Free calculators — open any tool directly

| Tool | Calculates |
| --- | --- |
| [Inventory planning](https://sujinsanthosh99-lang.github.io/leanlab/#inventory) | Economic order quantity, reorder point, ordering frequency, stock cycle and annual relevant costs |
| [Safety stock](https://sujinsanthosh99-lang.github.io/leanlab/#safety) | Demand and lead-time uncertainty, target cycle service level, service factor, safety stock and reorder point |
| [ABC classification](https://sujinsanthosh99-lang.github.io/leanlab/#abc) | Annual usage value, configurable cumulative cutoffs, tie-aware A/B/C classes and class totals |
| [OEE](https://sujinsanthosh99-lang.github.io/leanlab/#oee) | Availability, performance, quality, equipment effectiveness and equivalent productive minutes lost |
| [Line capacity](https://sujinsanthosh99-lang.github.io/leanlab/#capacity) | Takt time, capacity of serial stations (including identical parallel machines), bottlenecks and demand gaps |
| [Pareto analysis](https://sujinsanthosh99-lang.github.io/leanlab/#pareto) | Ranked cause frequencies, cumulative shares and the smallest set reaching 80% |
| [SPC & process capability](https://sujinsanthosh99-lang.github.io/leanlab/#spc) | Individuals and moving-range charts, limit signals, Cp and Cpk estimates, and specification checks |
| [Demand forecasting](https://sujinsanthosh99-lang.github.io/leanlab/#forecast) | Moving average, simple exponential smoothing and comparable historical one-step mean absolute errors |

Each module includes an example dataset, input validation, a description of its assumptions and CSV export. All calculations run in your browser. No account or external API is needed; no inputs are transmitted by the app.

## Work with your own spreadsheet data

Choose **Download input template** in a dataset-based calculator, open it in Excel or another spreadsheet editor, replace the example rows, and save as UTF-8 CSV. Then choose **Import CSV** in the same calculator, review the inputs, and calculate. All data stays in your browser.

| Calculator | CSV columns (header optional, exact order) |
| --- | --- |
| ABC classification | SKU, Annual usage, Unit cost |
| Line capacity | Station, Seconds per unit, Parallel machines |
| Pareto analysis | Cause, Count |
| Demand forecasting | Demand |
| SPC & capability | Measurement |

CSV import accepts up to 1,000 rows and 1 MB, with standard comma-separated fields, quoted names and UTF-8 BOM support. No native XLSX import. Use decimal points rather than thousands separators. Keep all observations in chronological order and resolve missing values before importing forecasting or SPC data. Results can be exported for spreadsheet analysis.

## Example: monitor a manufacturing dimension

Open [SPC & capability](https://sujinsanthosh99-lang.github.io/leanlab/#spc), enter consecutive measured dimensions or import their CSV, and optionally enter the engineering specification limits. Compare the individuals and moving-range charts, review points beyond control limits, and examine preliminary Cp and Cpk estimates. Control limits are calculated from the process; specification limits come from the product requirement. Small samples and a lack of limit violations do not establish process stability. See the [NIST engineering statistics handbook on individuals charts](https://itl.nist.gov/div898/handbook/pmc/section3/pmc322.htm) and [process capability](https://www.itl.nist.gov/div898/handbook/pmc/section1/pmc16.htm).

## Quick start

Clone or download this repository, then run from the repository root:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. Python is only used here as a development static-file server. ES modules require an HTTP server rather than opening the HTML file directly. GitHub Pages can host the repository without a build step.

## Run tests

Install Node.js 18 or newer and run:

```bash
npm test
```

There are no third-party runtime or test dependencies. Tests use the built-in Node test runner.

## Example: bottleneck analysis

With a 420-minute shift and demand of 350 units, an assembly station with a cycle time of 95 seconds and one machine can theoretically produce about 265.3 units per shift. If the other stations have higher capacity, assembly constrains the line. In LeanLab, change the number of parallel machines or cycle time and compare the modeled capacity to demand.

## Example: ABC inventory classification

The default ABC example assigns A to Carton, Tape and Pad (94% of annual value), B to Bag (4%), and C to Label (2%). Tape and Pad both have an annual value of 800, so they belong to the same class even though the 80% cutoff lies within their group. The entire group is assigned using the cumulative share before it starts. Equal-value SKUs are ordered by name for reproducible output.

The tie-group rule and synthetic regression case were suggested by [@Lz020316 in issue #1](https://github.com/sujinsanthosh99-lang/leanlab/issues/1#issuecomment-8059693821). The test suite checks all 120 orderings of the five SKUs.

## Model scope and limits

LeanLab is an educational and preliminary planning tool, not a validated production control system. The calculators use simplified assumptions appropriate for first-pass analysis.

- **Inventory:** steady demand, constant lead time and costs, instantaneous replenishment, no quantity discounts or shortages; safety stock is an input, not statistically optimized.
- **Safety stock:** approximates normally distributed lead-time demand with independent daily demand and lead time. The target is cycle service probability, not fill rate.
- **ABC:** rank annual usage × unit cost using a common currency; classify ties together using the cumulative percentage before the group starts. Cutoffs are configurable and actual shares may exceed them. Unique, case-sensitive SKU names; non-negative plain decimals (up to 12 whole and 6 fractional digits); positive total value. ABC does not measure criticality or stockout risk.
- **OEE:** availability × performance × quality; use consistent ideal cycle time and planned production time. Zero runtime or output yields zero OEE. Performance above 100% triggers an input error to flag inconsistent measurements.
- **Capacity:** steady-state serial flow; identical parallel machines; no setup, downtime, variability, starvation or blocking. Actual throughput may differ.
- **Pareto:** count-based prioritization, not proof of root cause or financial impact.
- **SPC & capability:** preliminary I-MR charts with limits estimated from entered data and a single beyond-limit signal rule; capability uses the moving-range estimate of within-process variation, not overall Pp/Ppk. Validate stability, independence, measurement quality, distribution shape and sample size before interpretation. No capability estimate without positive variation and two specification limits.
- **Forecasting:** univariate, non-seasonal methods. Errors compare forecasts on the same historical periods; they are not independent out-of-sample validation. Historical demand must describe consecutive, equally spaced periods. Missing values are rejected rather than removed; enter zero only when actual demand was zero.

Review each assumption before applying results to operational decisions.

## Repository structure

```text
index.html             Application entry point
core.js                Pure calculation functions
app.js                 User interface and CSV exports
styles.css             Responsive interface
core.test.js           Calculation and validation tests
.github/workflows/     Automated tests on GitHub
```

## Contribute

Bug reports, accessibility improvements, reproducible datasets, calculation corrections and new modules are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). For security concerns, see [SECURITY.md](SECURITY.md).

This is an early release. Please include your inputs, expected result, actual result and calculation rationale when reporting a discrepancy.

**Want to contribute?** Verify one calculator against a textbook example or hand calculation, try a CSV with non-sensitive sample data, or suggest a documented industrial engineering case. If you find a reproducible discrepancy, open an issue or propose a regression test. For student assignments, check your course conventions and cite the method you use.

## License

MIT; see [LICENSE](LICENSE).
