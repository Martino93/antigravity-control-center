# Mohamed Martino — Data Science Demo Studio & First-Principles Learning Lab

An interactive Data Science portfolio, stakeholder demo studio, and first-principles mathematical learning environment connecting **[mohamedmartino.com](https://mohamedmartino.com/)**, **Google Colab Data Mining notebooks (CS235)**, and **[@Martino93's GitHub Data Science repositories](https://github.com/Martino93)**.

## Highlights

1. **Showcase Demo Mode ⇄ First-Principles Learning Mode**
   - **Showcase Demo Mode:** Executive goal framing, **Original → Revamped** metric lift cards, real-time interactive visual simulators, resume alignment badges, and copy-ready upgraded Python code.
   - **First-Principles Learning Mode:** Past notebook/code audits, modern algorithmic upgrades, step-by-step KaTeX derivations from first principles, hyperparameter bias–variance matrices, interactive self-check quizzes, and personal study notes.
2. **Project & Repository Visibility Manager (`Hide / Show`)**
   - Hide or restore any interactive project studio or GitHub repository with one click (`Manage Projects` or inline hide toggles). When signed in as the portfolio owner, curated visibility also applies to public visitors.
3. **10 Interactive Data Science & Google Colab Studios**
   - `CS235 Phase 1 (Google Colab)` — From-scratch Information-Gain Decision Trees, Gaussian Naive Bayes, Standardized SVD rank-$r$ duality, and SMOTE
   - `CS235 Phase 2 (Google Colab)` — From-scratch Graph Laplacian Spectral Clustering ($L$ vs. $L_{\text{sym}}$), $D(x)^2$ $k$-Means++, UMAP + DBSCAN, and sub-sampled Isolation Forest anomaly trimming
   - `ENGR296` — M.S. Capstone clinical warehouse Hybrid RAG (Reciprocal Rank Fusion) & AST-guardrailed read-only Text-to-SQL
   - `Bank-Customer-Satisfaction-Classification` — Cost-sensitive imbalanced churn detection & Precision–Recall Bayes threshold optimization
   - `BuffonsNeedle` — Short & long needle ($L \le T$ and $L > T$) measure integration & Halton Quasi-Monte Carlo
   - `Neural-Network-Classifier-Sentiment-Analysis` — Quadratic feature lifting ($\mathbb{R}^2 \to \mathbb{R}^5$) & negation-calibrated sentiment NLP
   - `MNIST-Classification` — High-dimensional Minkowski $L_p$ geometry, Random Forest variance reduction & manifold clustering
   - `resume_matcher` — Live `mohamedmartino.com` resume vector alignment fixing the 2-document IDF paradox
   - `final-project` (+ `adc_summary_report` & `oura`) — Multi-wave CDC NHANES diabetes triage & target-leakage ablation
   - `FutureLearningHub` (+ `Project-1`, `D3-challenge` & `leaflet-challenge`) — FSRS power-law spaced-repetition forgetting curves & U.S. College Scorecard omitted-variable bias econometrics

## Local Development (Zero Committed Secrets)

1. Copy the safe configuration templates (`.env` and `firebase-applet-config.json` are gitignored):
   ```bash
   cp .env.example .env
   cp firebase-applet-config.example.json firebase-applet-config.json
   ```
2. Install dependencies, compile the TypeScript + Vite bundle, and launch the server:
   ```bash
   npm install
   npm run build
   npm start
   ```
3. Open `http://localhost:8080`.
