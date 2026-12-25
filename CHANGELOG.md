# Changelog

## 0.4.0

- Added an SPC and process-capability calculator with individuals/moving-range charts, control-limit signals, and optional specification limits for Cp/Cpk.
- Added local CSV inputs and downloadable example templates for ABC, line capacity, Pareto, forecasting and SPC.
- Added tests for quoted CSV fields, UTF-8 BOM, missing periods, numerical validation and SPC reference calculations.
- Improved README calculator links, spreadsheet workflow instructions and contribution guidance.

## 0.3.0

- Added ABC inventory classification with configurable cumulative cutoffs, exact decimal tie handling, class totals and CSV exports.
- Added a regression example from [issue #1](https://github.com/sujinsanthosh99-lang/leanlab/issues/1#issuecomment-8059693821), with tests of all 120 input permutations, cutoff boundaries and input validation.
- Preserved the existing count-based Pareto calculator.

## 0.2.1

- Reject missing demand observations instead of silently shifting forecast periods; preserve actual zero demand.
- Clarify that historical inputs must represent consecutive, equally spaced periods.
- Add regression tests for missing observations, zero demand, and comma/newline input.

## 0.2.0

- Added a statistical safety stock and reorder point calculator with demand and lead-time variability.
- Added three unit tests for normal service factors, uncertainty, and input validation.
- Linked the live demo from the README.

## 0.1.0

Initial implementation:
- Inventory planning, OEE, line capacity, Pareto analysis and demand forecasting.
- Example inputs, methodology notes and CSV exports.
- Responsive UI, local calculation engine and unit tests.
