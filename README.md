# 🚀 Dynamic Pricing Engine — PriceIQ

### **Price Smarter. Sell Faster. 🚀**

---

## 📖 About

**PriceIQ** is an AI-powered dynamic pricing platform designed to help businesses make intelligent pricing decisions using real-time market signals, machine learning, and automation.

The system analyzes competitor pricing, demand trends, weather signals, and user behavior to recommend optimal pricing strategies that maximize revenue while maintaining fairness and competitiveness.

This project combines **data science, machine learning, and real-time analytics** into a production-style dashboard built with HTML, CSS and Flask.

---

## 📌 Overview

PriceIQ enables businesses to:

* 📈 Dynamically adjust prices based on market conditions
* 💰 Maximize profit margins and revenue
* ⚔️ Stay competitive with real-time competitor tracking
* 🚨 Detect pricing risks and opportunities instantly

---

## ✨ Key Features

* 📊 **Real-Time Pricing Dashboard**
* 🤖 **AI-Based Price Recommendations (RL + ML)**
* 📉 **Profit Margin Analysis**
* 🚨 **Smart Alerts for Pricing Optimization**
* 📈 **Price History Tracking**
* 🧠 **Machine Learning Pipeline (Demand Forecasting + RL Agent)**
* 🌦️ **Weather & Trend-Based Demand Signals**
* 🛒 **Competitor Price Monitoring (SerpAPI)**

---

## 🖼️ Screenshots

### 🏠 Dashboard

![Dashboard](screenshots/dashboard.png)

### 📊 Profit Margins

![Profit](screenshots/profit.png)

### 🚨 Alerts System

![Alerts](screenshots/alerts.png)

### 📈 Update Prices

![Update](screenshots/update.png)

---

## 🏗️ Project Structure

```
dynamic-pricing-engine/
│
├── app.py                 # Flask server and API
├── templates/, static/    # HTML, CSS, JavaScript
├── train_rl.py            # Trains both models
├── scheduler.py          # Fetches and updates market data
├── price_manager.py      # Pricing updates & logging
├── pricing_engine.py     # RL-based pricing decisions
├── market_fetcher.py     # API + competitor data logic
├── demand_model.py       # XGBoost demand prediction
├── forecaster.py         # 24-hour demand forecasting
├── config.py             # Configurations & constants
├── products.csv          # Product dataset
│
├── pricing_cache.db      # Cached pricing data
├── demand_model.json     # Trained demand model
├── dqn_weights.npz       # Trained RL agent
│
└── README.md
```

---

## ⚙️ Tech Stack

* **Frontend/UI:** HTML, CSS, JavaScript, Flask
* **Backend:** Python
* **Data Processing:** Pandas, NumPy
* **Visualization:** Chart.js
* **Machine Learning:** XGBoost, Reinforcement Learning (DQN - PyTorch)
* **Database:** SQLite
* **APIs:** SerpAPI (market data), Open-Meteo (weather)

---

## 🧠 How It Works

### 1. Market Intelligence

* Fetches competitor prices using SerpAPI
* Calculates market min, avg, and max

### 2. Pricing Engine

* Compares your price with market average
* Decides:

  * 🔻 Lower Price
  * 🔼 Raise Price
  * ⏸️ Hold

### 3. Demand Forecasting

* Uses ML model (XGBoost)
* Inputs:

  * Price
  * Competitor price
  * Time of day
  * Trend score
  * Weather signals

### 4. Reinforcement Learning (DQN)

* Learns optimal pricing strategy
* Balances:

  * Revenue maximization
  * Fair pricing constraints

---

## ▶️ Run the Project

```bash
pip install -r requirements.txt
python app.py            # open http://localhost:5000
```

Python 3.12 or newer.

**Retrain the models** (optional): `pip install -r requirements-train.txt && python train_rl.py`

**Fetch new market prices** (optional): set `SERP_API_KEY`, then `python scheduler.py`.
The SerpAPI free plan is limited, and each full run uses one search per product.

**Host on Render:** push to GitHub, then New → Blueprint → select the repository.

The interface is HTML/CSS/JavaScript served by Flask. Both models are trained on
simulated data. There is no login, so anyone with the link can change prices.

## 📊 Example Insights

* Detect overpriced products instantly
* Identify safe price increase opportunities
* Track category-level profit margins
* Get real-time actionable recommendations

---

## 🔮 Future Improvements

* 🔗 Live Amazon/Flipkart scraping
* 🤖 Advanced RL optimization
* 🏪 Multi-store support
* ☁️ Cloud database integration
* 📡 Real-time streaming pipeline

---

## 👩‍💻 Author

**Salva Fathima** , **Ajas Mohammed**

---

## ⭐ Support

If you like this project:

⭐ Star the repository
🚀 Share it with others

---

## 🏁 Final Note

This project demonstrates how **AI + real-time data + pricing strategy** can be combined to build an intelligent revenue optimization system similar to industry-level solutions.

---
