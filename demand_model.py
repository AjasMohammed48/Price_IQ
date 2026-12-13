"""XGBoost demand model.

Demand depends on your price RELATIVE to the market average, so one model
works for a Rs 1,200 earbud and a Rs 1,70,000 laptop.
Training data is simulated: there are no real sales records yet.
"""
from functools import lru_cache
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, r2_score
from xgboost import XGBRegressor

MODEL_PATH = "demand_model.json"
FEATURES = ["price_ratio", "hour", "day_of_week", "weather_boost", "trend_score"]

def true_demand(ratio, hour, day, weather, trend):
    """The simulator: average units for a given situation (no noise)."""
    base = (60 + 60 * trend + 40 * weather + 25 * (day >= 5)
            + 30 * ((hour >= 19) & (hour <= 22)))
    return 2 * base / (1 + np.exp(10 * (ratio - 1)))

def generate_data(n=20000, seed=42):
    rng = np.random.default_rng(seed)
    df = pd.DataFrame({
        "price_ratio":   rng.uniform(0.4, 1.8, n),
        "hour":          rng.integers(0, 24, n),
        "day_of_week":   rng.integers(0, 7, n),
        "weather_boost": rng.uniform(0, 0.5, n),
        "trend_score":   rng.uniform(0.2, 1.0, n),
    })
    clean = true_demand(*(df[c].to_numpy() for c in FEATURES))
    df["demand"] = np.clip(clean + rng.normal(0, 8, n), 0, None)
    return df

def train():
    df = generate_data()
    X_tr, X_te, y_tr, y_te = train_test_split(df[FEATURES], df["demand"],
                                              test_size=0.2, random_state=42)
    model = XGBRegressor(n_estimators=300, learning_rate=0.05, max_depth=6,
                         subsample=0.8, random_state=42,
                         monotone_constraints={"price_ratio": -1})
    model.fit(X_tr, y_tr)
    preds = model.predict(X_te)
    model.save_model(MODEL_PATH)
    return {
        "mae": round(float(mean_absolute_error(y_te, preds)), 2),
        "r2": round(float(r2_score(y_te, preds)), 4),
        "samples": len(df),
        "importance": {f: round(float(v), 3) for f, v in zip(FEATURES, model.feature_importances_)},
        "sample": [[round(float(a), 1), round(float(p), 1)]
                   for a, p in zip(y_te.iloc[:200], preds[:200])],
    }

@lru_cache(maxsize=1)
def _model():
    m = XGBRegressor()
    m.load_model(MODEL_PATH)
    return m

def predict_many(prices, signals: dict):
    X = pd.DataFrame({
        "price_ratio":   np.asarray(prices, dtype=float) / signals["comp_avg"],
        "hour":          signals["hour"],
        "day_of_week":   signals["day_of_week"],
        "weather_boost": signals["weather_boost"],
        "trend_score":   signals["trend_score"],
    })[FEATURES]
    return np.maximum(0, _model().predict(X))

def predict_demand(price, signals: dict):
    return float(predict_many([price], signals)[0])

if __name__ == "__main__":
    print(train())
