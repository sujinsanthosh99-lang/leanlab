# LeanLab

[**Open the live toolkit**](https://sujinsanthosh99-lang.github.io/leanlab/)

LeanLab is a dependency-free, browser-based industrial engineering toolkit for students, manufacturing engineers, and operations teams. It makes common operations calculations transparent, reproducible, and easy to explore without a paid API or account.

## Features

| Tool | Calculates |
| --- | --- |
| Inventory planning | Economic order quantity, reorder point, ordering frequency, stock cycle and annual relevant costs |
| Safety stock | Demand and lead-time uncertainty, target cycle service level, service factor, safety stock and reorder point |
| ABC classification | Annual usage value, configurable cumulative cutoffs, tie-aware A/B/C classes and class totals |
| OEE | Availability, performance, quality, equipment effectiveness and equivalent productive minutes lost |
| Line capacity | Takt time, capacity of serial stations (including identical parallel machines), bottlenecks and demand gaps |
| Pareto analysis | Ranked cause frequencies, cumulative shares and the smallest set reaching 80% |
| Demand forecasting | Moving average, simple exponential smoothing and comparable historical one-step mean absolute errors |

Each module includes an example dataset, input validation, a description of its assumptions and CSV export. All calculations run in your browser. No account or external API is needed; no inputs are transmitted by the app.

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

## License

MIT; see [LICENSE](LICENSE).
