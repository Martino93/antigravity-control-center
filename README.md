# Mohamed Martino — Data Science Demo Studio & First-Principles Learning Lab

An interactive Data Science portfolio, stakeholder demo studio, and first-principles mathematical learning environment connecting **[mohamedmartino.com](https://mohamedmartino.com/)** and **[@Martino93's GitHub Data Science repositories](https://github.com/Martino93)**.

## Two Seamless Modes

1. **Showcase Demo Mode** — Built for live walkthroughs, technical interviews, and executive demos:
   - Clear decision goals, business/clinical framing, quantitative **Original → Revamped** metric lift cards, and real-time interactive visual laboratories (no static Jupyter cells or fragile local paths).
   - Direct crosswalk connecting roles, degrees, and certifications from `mohamedmartino.com` to each interactive project studio, plus production-ready upgraded Python snippets.
2. **First-Principles Learning Mode** — Built for deep technical mastery:
   - **Past Code & Notebook Audit**: Pinpoints both original engineering strengths and subtle statistical pitfalls (e.g., `scaler.fit_transform(X_test)` test-set leakage, diagnostic `HbA1c` target leakage, $N=2$ TF-IDF inversion, and 2D-PCA variance collapse prior to $K$-Means).
   - **Upgraded Techniques**: Explains every added method (Cost-Sensitive Second-Order Gradient Boosting & Bayes threshold $\tau^*$, Low-Discrepancy Halton Quasi-Monte Carlo, Quadratic Feature Lifting & Negation-Scoped Calibration, Manifold GMMs, Hybrid RRF + Read-Only AST Text-to-SQL, Corpus-Prior Sublinear TF-IDF, Target-Leakage Ablation, and FSRS Forgetting Curves + Confounder-Adjusted HC3 Panel OLS).
   - **Mathematics Under the Hood**: Publication-grade KaTeX derivations from first principles with symbol-by-symbol legends.
   - **Hyperparameter Decision Matrix, Self-Check Quizzes & Study Journal**: Explains algorithmic parameter choices via bias–variance geometry and persists mastered concepts and parameter experiment notes per signed-in user.

## Revamped GitHub Data Science Studios Included

- `Bank-Customer-Satisfaction-Classification` — Cost-sensitive imbalanced churn detection & Precision-Recall threshold optimization
- `BuffonsNeedle` — Short & long needle ($L \le T$ and $L > T$) measure integration & Halton Quasi-Monte Carlo
- `Neural-Network-Classifier-Sentiment-Analysis` — Quadratic feature lifting ($\mathbb{R}^2 \to \mathbb{R}^5$) & negation-calibrated sentiment NLP
- `MNIST-Classification` — High-dimensional Minkowski $L_p$ geometry, Random Forest variance reduction & manifold clustering
- `ENGR296` — M.S. Capstone clinical warehouse Hybrid RAG (Reciprocal Rank Fusion), guardrailed Text-to-SQL & CS235 Breast Cancer SVD rank duality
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
