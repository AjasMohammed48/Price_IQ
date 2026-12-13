"""PriceIQ web app: Flask API + HTML/CSS/JS front end. Run: python app.py"""
import json
import os
import threading
import pandas as pd
from flask import Flask, abort, jsonify, render_template, request

from scheduler import get_cached_prices, get_price_history
from price_manager import load_products, save_price, get_price_changes, compute_margin
from market_fetcher import compute_suggestion
from forecaster import forecast_24h, get_best_pricing_window
from pricing_engine import get_recommended_price
from demand_model import predict_many

app = Flask(__name__)
write_lock = threading.Lock()


def snapshot():
    """Cached market data + current prices. Suggestions are recalculated here,
    so they update as soon as a price is applied."""
    products = {p["id"]: p for p in load_products().to_dict("records")}
    rows, signals = [], {}
    for d in get_cached_prices():
        p = products.get(d.get("product_id"))
        if p is None:
            continue
        live = d.get("data_source") == "live"
        price, cost = int(p["base_price"]), int(p["cost_price"])
        margin = compute_margin(price, cost)
        row = {
            "id": p["id"], "name": p["name"], "category": p["category"], "brand": p["brand"],
            "your_price": price, "cost_price": cost, "stock": int(p["stock"]),
            "min_price": int(p["min_price"]), "max_price": int(p["max_price"]),
            "profit": margin["profit"], "margin_pct": margin["margin_pct"],
            "margin_label": margin["margin_label"],
            "market_min": int(d["comp_min"]), "market_avg": int(d["comp_avg"]),
            "market_max": int(d["comp_max"]), "sellers_found": d.get("sellers_found", 0),
            "sellers": d.get("sellers", []), "has_market": live,
            "action": "Hold", "urgency": "none", "gap_pct": 0.0, "suggested": price,
        }
        if live:
            s = compute_suggestion(p, {"market_avg": d["comp_avg"], "market_min": d["comp_min"]})
            row.update(action=s["action"], urgency=s["urgency"],
                       gap_pct=s["gap_pct"], suggested=s["suggested_price"])
            # min/max limits can cancel a move; then there is nothing to apply
            moved = row["suggested"] - price
            if (s["action"] == "Lower price" and moved >= 0) or (s["action"] == "Raise price" and moved <= 0):
                row.update(action="Hold", urgency="none", suggested=price)
        row["margin_after"] = compute_margin(row["suggested"], cost)["margin_pct"]
        rows.append(row)
        signals[p["id"]] = d
    return rows, signals


def find(product_id):
    rows, signals = snapshot()
    for r in rows:
        if r["id"] == product_id:
            return r, signals[product_id]
    abort(404)


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/data")
def api_data():
    rows, signals = snapshot()
    updated = max((s["timestamp"] for s in signals.values()), default="")
    return jsonify(products=rows, updated=updated[:16].replace("T", " "),
                   changes=get_price_changes(days=30))


@app.get("/api/ml/<product_id>")
def api_ml(product_id):
    row, sig = find(product_id)
    product = {**row, "base_price": row["your_price"]}
    rec = get_recommended_price(sig, product)
    lo, hi = row["min_price"], row["max_price"]
    prices = [round(lo + (hi - lo) * i / 30) for i in range(31)]
    demand = predict_many(prices, sig)
    forecast = forecast_24h(product, sig)
    return jsonify(
        recommendation=rec, forecast=forecast, window=get_best_pricing_window(forecast),
        curve=[{"price": p, "demand": round(float(d), 1),
                "profit": int((p - row["cost_price"]) * d)} for p, d in zip(prices, demand)])


@app.get("/api/history/<product_id>")
def api_history(product_id):
    find(product_id)
    days = min(max(request.args.get("days", 7, type=int), 1), 30)
    rows = get_price_history(product_id, days=36500)
    if rows:  # count days back from the newest record, so a saved snapshot still shows
        start = (pd.Timestamp(rows[-1]["recorded_at"]) - pd.Timedelta(days=days)).isoformat()
        rows = [r for r in rows if r["recorded_at"] >= start]
    return jsonify(rows)


@app.get("/api/metrics")
def api_metrics():
    with open("metrics.json") as f:
        return jsonify(json.load(f))


@app.post("/api/price")
def api_price():
    body = request.get_json(silent=True) or {}
    try:
        new_price = int(body["price"])
    except (KeyError, TypeError, ValueError):
        return jsonify(error="Enter a whole number for the price."), 400
    with write_lock:
        row, _ = find(body.get("id"))
        low, high = int(row["market_min"] * 0.5), int(row["market_max"] * 1.5)
        if not low <= new_price <= high:
            return jsonify(error=f"Price must be between ₹{low:,} and ₹{high:,}."), 400
        if not save_price(row["id"], new_price, row["your_price"]):
            return jsonify(error="The price could not be saved."), 500
    return jsonify(ok=True)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", 5000)))
