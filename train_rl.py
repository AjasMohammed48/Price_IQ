"""Train both models.  Run:  pip install torch  &&  python train_rl.py

The DQN picks one of: price down 2%, hold, price up 2%.
Each step is judged on its own (a one-step problem), so the target Q value
is simply the reward of the resulting price.
"""
import json
import numpy as np
import torch
from torch import nn
import demand_model
from config import FAIRNESS_LAMBDA
from pricing_engine import STEP, make_state

class DQN(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(6, 128), nn.ReLU(),
                                 nn.Linear(128, 128), nn.ReLU(),
                                 nn.Linear(128, 3))
    def forward(self, x):
        return self.net(x)

def reward(ratio, cost, hour, day, weather, trend):
    """Profit per unit of market price x demand, minus a fairness penalty."""
    demand = demand_model.true_demand(ratio, hour, day, weather, trend)
    unfair = np.maximum(ratio - 1.15, 0) * FAIRNESS_LAMBDA
    return ((ratio - cost) - unfair) * demand / 100

def situations(n, rng):
    return (rng.uniform(0.5, 1.6, n), rng.uniform(0.4, 1.1, n),
            rng.integers(0, 24, n), rng.integers(0, 7, n),
            rng.uniform(0, 0.5, n), rng.uniform(0.2, 1.0, n))

def train_agent(steps=20000, batch=512):
    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    model = DQN()
    opt = torch.optim.Adam(model.parameters(), lr=2e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps)
    curve = []
    for i in range(steps):
        ratio, cost, hour, day, wx, trend = situations(batch, rng)
        states = torch.tensor(make_state(ratio, cost, hour, day, wx, trend))
        # reward for all 3 actions, so the agent learns the difference between them
        now = reward(ratio, cost, hour, day, wx, trend)
        gains = np.stack([reward(ratio * (1 + d), cost, hour, day, wx, trend) - now
                          for d in (-STEP, 0, STEP)], axis=1)
        target = torch.tensor(gains * 100, dtype=torch.float32)
        loss = nn.functional.mse_loss(model(states), target)
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        if i % 250 == 0:
            curve.append(round(float(loss.detach()), 5))
    return model, curve

def evaluate(model, n=2000):
    """Let the agent walk the price up to 15 steps in unseen situations."""
    rng = np.random.default_rng(123)
    _, _, hour, day, wx, trend = situations(n, rng)
    ratio = rng.uniform(0.85, 1.2, n)      # realistic starting prices
    cost = rng.uniform(0.6, 0.9, n)
    cur = ratio.copy()
    for _ in range(25):
        with torch.no_grad():
            a = model(torch.tensor(make_state(cur, cost, hour, day, wx, trend))).argmax(1).numpy()
        cur = cur * (1 + (a - 1) * STEP)
    grid = np.linspace(0.4, 1.8, 281)[:, None]
    best = reward(grid, cost, hour, day, wx, trend).max(axis=0)
    before = reward(ratio, cost, hour, day, wx, trend)
    after = reward(cur, cost, hour, day, wx, trend)
    return {
        "lift_pct": round(float((after.sum() / before.sum() - 1) * 100), 1),
        "of_best_pct": round(float(after.sum() / best.sum() * 100), 1),
        "above_115_pct": round(float((cur > 1.15).mean() * 100), 1),
        "situations": n,
    }

if __name__ == "__main__":
    demand = demand_model.train()
    agent, curve = train_agent()
    np.savez("dqn_weights.npz", **{k: v.numpy() for k, v in agent.state_dict().items()})
    rl = evaluate(agent)
    rl["loss_curve"] = curve
    json.dump({"demand": demand, "rl": rl}, open("metrics.json", "w"))
    print("demand:", demand["mae"], demand["r2"], demand["importance"])
    print("rl:", {k: v for k, v in rl.items() if k != "loss_curve"})
