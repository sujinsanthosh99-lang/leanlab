# Changelog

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
