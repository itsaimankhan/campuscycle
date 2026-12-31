# CampusCycle Baseline Modeling Notes

- **Split Strategy:** Chronological 80/20 split (no random shuffling):
  - Train: `2011-01-01 00:00:00` to `2012-08-05 04:00:00` (8,708 rows)
  - Test: `2012-08-05 05:00:00` to `2012-12-19 23:00:00` (2,178 rows)
- **Feature Set:** Leakage-free engineered calendar fields (`year`, `month`, `hour`, `day_of_week`, `is_weekend`) plus weather/flag inputs, with `atemp` dropped for collinearity.

## Test Metrics
- **Naive Mean Baseline:** MAE `176.582`, RMSE `233.932`, R² `-0.1558` (negative R² reflects 2012 test demand sitting above the historical training mean).
- **Linear Regression (Baseline ML):** MAE `139.963`, RMSE `182.067`, R² `0.2999` (beats the naive mean, but underfits non-linear rush-hour spikes and `hour × workingday` interactions).
- **Lag-1 Reference (Test):** MAE `89.414`, RMSE `132.611`, R² `0.6286` (reference only—uses actual prior-hour test ground truth, not a standalone multi-step forecast).