"""RL price recommendation. Runs the trained DQN with NumPy (no PyTorch on the server)."""
from functools import lru_cache
import numpy as np
from demand_model import predict_demand

STEP = 0.02   # one action = 2% price move

def make_state(ratio, cost_ratio, hour, day, weather, trend):
    cols = np.broadcast_arrays((np.asarray(ratio) - 1) * 4, (np.asarray(cost_ratio) - 0.8) * 4,
                               np.asarray(hour) / 23, np.asarray(day) / 6, weather, trend)
    return np.stack(cols, axis=-1).astype(np.float32)

@lru_cache(maxsize=1)
def _weights():
    return dict(np.load("dqn_weights.npz"))

def q_values(state):
    w, x = _weights(), state
    for i in (0, 2):
        x = np.maximum(x @ w[f"net.{i}.weight"].T + w[f"net.{i}.bias"], 0)
    return x @ w["net.4.weight"].T + w["net.4.bias"]

def get_recommended_price(signals: dict, product: dict) -> dict:
    avg = signals["comp_avg"]
    price, first = float(product["base_price"]), None
    for _ in range(25):
        state = make_state(price / avg, product["cost_price"] / avg, signals["hour"],
                           signals["day_of_week"], signals["weather_boost"],
                           signals["trend_score"])
        action = int(q_values(state).argmax())
        first = action if first is None else first
        nxt = float(np.clip(price * (1 + (action - 1) * STEP),
                            product["min_price"], product["max_price"]))
        if nxt == price:
            break
        price = nxt
    price = int(round(price / 50) * 50)
    price = int(np.clip(price, product["min_price"], product["max_price"]))
    demand = predict_demand(price, signals)
    return {
        "recommended_price": price,
        "rl_action": ["Price down", "Hold", "Price up"][first],
        "predicted_demand": round(demand, 1),
        "predicted_profit": int((price - product["cost_price"]) * demand),
        "current_demand": round(predict_demand(product["base_price"], signals), 1),
    }
