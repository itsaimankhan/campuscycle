# CampusCycle Dataset Dictionary

- **Source:** Kaggle Bike Sharing Demand dataset (`data/raw/train.csv`, processed to `data/processed/train_cleaned.csv`).
- **Coverage:** 10,886 hourly records from `2011-01-01 00:00:00` to `2012-12-19 23:00:00`, with 0 missing values, 0 duplicate rows, and 0 duplicate timestamps.
- **Target & Leakage Rule:** `count` is total hourly rentals. `casual + registered == count` holds on all 10,886 rows, so `casual` and `registered` are strict target leakage and must be excluded from demand-prediction features.

## Columns
- `datetime`: Hourly timestamp (days 1–19 of each month in the Kaggle training split).
- `season`: 1 = Spring, 2 = Summer, 3 = Fall, 4 = Winter.
- `holiday`: Binary indicator (1 = holiday, 0 = non-holiday).
- `workingday`: Binary indicator (1 = weekday that is neither weekend nor holiday, 0 = otherwise).
- `weather`: 1 = Clear/Few Clouds, 2 = Mist/Cloudy, 3 = Light Snow/Rain, 4 = Heavy Rain/Ice (only 1 record in `train.csv`).
- `temp`: Temperature in Celsius.
- `atemp`: Feels-like temperature in Celsius. Excluded from Linear Regression due to 0.9849 collinearity with `temp`.
- `humidity`: Relative humidity (0–100). Contains 22 zero-value rows to flag during QA.
- `windspeed`: Wind speed. Contains 1,313 zero-value rows (often sensor/imputed zeros in this dataset).
- `casual`: Unregistered user rentals (leakage for `count`).
- `registered`: Registered user rentals (leakage for `count`).
- `count`: Total rentals (`casual + registered`).