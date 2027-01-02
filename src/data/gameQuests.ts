import { ProjectGameQuest } from '../types';

export const PROJECT_GAME_QUESTS: Record<string, ProjectGameQuest> = {
  // ==========================================================================
  // 1. CS235 PHASE 1 (COLAB) — SUPERVISED MINING, FROM-SCRATCH TREES & SVD
  // ==========================================================================
  'cs235-phase1-supervised-svd': {
    projectSlug: 'cs235-phase1-supervised-svd',
    portalShortName: 'CS235 Phase 1',
    portalGlyph: 'UΣVᵀ',
    realmSubtitle: 'From-Scratch Trees, Naive Bayes & SVD Rank Duality',
    architectSynthesis:
      'You combined custom Shannon-Entropy Decision Trees, custom Gaussian Naive Bayes, and SVD dimensionality reduction on 30 collinear Breast Cancer features—proving why Z-score standardization locked to training statistics unlocks 0.982 F1 at rank r = 10 while unregularized rank-30 noise destabilizes generative log-likelihoods.',
    chambers: [
      {
        id: 'gm-cs235p1-c1',
        chamberNumber: 1,
        chamberTitle: 'Purpose & Experimental Design',
        dimensionLabel: 'Project Purpose & Evaluation',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In `[CS235F24]_Phase 1 Project.ipynb`, the Wisconsin Breast Cancer dataset contains $N = 569$ biopsies ($37.3\\%$ malignant, $62.7\\%$ benign) across $30$ geometric nuclear measurements (`radius`, `perimeter`, `area`, `concavity`, `smoothness`).',
        questionLatex:
          'Why was 5-fold Stratified Cross-Validation with macro/minority $F_1$ chosen as the core benchmark instead of a single unstratified random split with raw accuracy?',
        clueLatex:
          'Consider both the $37.3\\%$ malignant class ratio on a modest $N = 569$ cohort (~$114$ test samples per fold) and how collinear radius/perimeter/area features affect tree variance.',
        optionsLatex: [
          'Stratification preserves the $37.3\\%$ malignant prior in every fold while $F_1 = \\frac{2\\,\\text{Prec}\\cdot\\text{Rec}}{\\text{Prec}+\\text{Rec}}$ penalizes both missed malignant tumors (FN) and false alarms (FP) across high-variance splits.',
          'Stratified folds guarantee zero correlation among the 30 input features without running SVD.',
          'Decision Trees cannot compile unless benign and malignant sample counts are strictly equal.',
          '5-fold cross-validation automatically standardizes `area_worst` and `smoothness_mean` to unit variance.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Preserving class priors across all 5 folds stabilizes evaluation on 569 samples, and F1 balances diagnostic sensitivity and precision.',
          'Stratification controls label proportions across train/validation splits; feature collinearity lives in the covariate matrix $X$ and requires orthogonal rotation (SVD).',
          'Decision Trees handle unequal class priors naturally via root entropy $H(S)$, though extreme skew shifts split thresholds.',
          'Cross-validation splits rows; feature scaling must still be fitted explicitly inside each training fold.',
        ],
        proofEquationLatex:
          'F_1 = \\frac{2\\,\\text{TP}}{2\\,\\text{TP} + \\text{FP} + \\text{FN}}, \\qquad P(Y=1 \\mid \\text{Fold } k) \\approx \\frac{212}{569} = 0.3726',
        takeawayLatex:
          'On $N = 569$ clinical biopsies, an unstratified split can swing malignant prevalence by $\\pm 6\\%$ purely by luck. Reporting Stratified 5-Fold $F_1$ ($\\text{mean} \\pm \\text{SD}$) gave your Phase 1 study reliable error bars to detect genuine algorithmic lift.',
      },
      {
        id: 'gm-cs235p1-c2',
        chamberNumber: 2,
        chamberTitle: 'From-Scratch Implementation & Coordinate Frame',
        dimensionLabel: 'From-Scratch Code & Pipeline Audit',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'You coded recursive `information_gain()` Decision Trees and `svd_transform()` from scratch in NumPy. In Cell #22, `transform_test_data(X_test, Vt, r)` centered `X_test` using `np.mean(X_test, axis=0)` and `np.std(X_test, axis=0)`, and Cell #34 tested `TruncatedSVD(5)` on unscaled raw features.',
        questionLatex:
          'What happens mathematically if a clinician passes a single incoming patient biopsy ($N_{\\text{test}} = 1$) into a test-restandardized SVD pipeline, or skips Z-scoring before `TruncatedSVD(5)`?',
        clueLatex:
          'For $N_{\\text{test}} = 1$, what is $x_{\\text{test}} - \\text{mean}(x_{\\text{test}})$ and $\\text{std}(x_{\\text{test}})$? And for unscaled $X$, compare $\\text{Var}(\\text{area\\_worst}) \\approx 3.2\\times 10^5$ against $\\text{Var}(\\text{smoothness}) \\approx 2\\times 10^{-4}$.',
        optionsLatex: [
          'Recomputing test mean/std collapses a single patient to $0/0$ (`NaN`) and shifts batch origins away from training split thresholds; skipping Z-scoring lets `area_worst` monopolize $>98\\%$ of Frobenius norm, dropping Tree $F_1$ from $0.982 \\to 0.872$.',
          'Recomputing test mean/std improves generalization by adapting the singular vectors $V_r$ to the patient.',
          'Unstandardized `TruncatedSVD(5)` fails only because $5$ is an odd rank.',
          'Standardizing features changes Shannon Entropy $H(S)$ of the root node labels.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! Locking $(\\mu_{\\text{train}}, \\sigma_{\\text{train}})$ preserves the exact affine coordinate frame of $V_r$, and Z-scoring equalizes unit scales before SVD.',
          'Right singular vectors $V_r$ were learned relative to $\\mu_{\\text{train}}$; shifting the origin on test batches misaligns every learned tree threshold $\\tau$.',
          'Rank parity ($r=5$ vs $r=6$) is not the culprit—scale dominance of $\\text{mm}^2$ area columns over dimensionless concavity ratios caused the 11-point F1 drop.',
          'Root label entropy $H(S)$ depends only on label counts $p_c$, never on monotonic scaling of $X$.',
        ],
        proofEquationLatex:
          'Z_{\\text{test}}^{(r)} = \\left((X_{\\text{test}} - \\mathbf{1}\\mu_{\\text{train}}^\\top)\\,\\text{diag}(\\sigma_{\\text{train}})^{-1}\\right) V_r',
        takeawayLatex:
          'An SVD projection is a rigid rotation of a specific standardized coordinate system. Applying $(\\mu_{\\text{train}}, \\sigma_{\\text{train}})$ ensures even a 1-row clinical query lands on the exact eigen-biomarker axes the tree was trained on.',
      },
      {
        id: 'gm-cs235p1-c3',
        chamberNumber: 3,
        chamberTitle: 'Eckart–Young & The Tree vs. Naive Bayes Duality',
        dimensionLabel: 'First-Principles Linear Algebra & Probability',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'Sweeping SVD rank $r = 2 \\dots 29$ in your Colab notebook revealed a striking duality: standardized SVD around $r = 10$ boosted Decision Tree $F_1$ ($0.914 \\to 0.982$), whereas keeping trailing singular axes ($r \\to 30$) degraded Gaussian Naive Bayes $F_1$ down to $\\sim 0.75$.',
        questionLatex:
          'From first principles, why do trailing low-energy singular components ($k > 15$, where singular value $s_k \\approx 0$) destabilize Gaussian Naive Bayes log-likelihoods while orthogonal top-$10$ SVD helps axis-aligned Decision Trees?',
        clueLatex:
          'Inspect the Gaussian Naive Bayes log-likelihood term $-\\frac{(z_k - \\mu_{c,k})^2}{2 v_{c,k}}$ when projected variance $v_{c,k} \\propto s_k^2 \\to 0$.',
        optionsLatex: [
          'Top-$10$ SVD fuses collinear `radius`/`perimeter`/`area` into oblique eigen-axes so trees avoid stair-stepping; in Naive Bayes, trailing noise axes have tiny class variance $v_{c,k} \\propto s_k^2 \\approx 0$, so dividing by $2 v_{c,k}$ explodes rounding noise into huge false log-odds.',
          'Gaussian Naive Bayes assumes features are correlated, so uncorrelated SVD components violate its assumption.',
          'At $r = 30$, the singular value matrix $\\Sigma$ contains negative diagonal entries that invert Naive Bayes priors.',
          'Shannon Information Gain becomes negative whenever $r > 10$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Brilliant! You nailed both halves of the geometric and probabilistic duality.',
          'Naive Bayes actually assumes conditional *independence* given the class! Orthogonal SVD helps decorrelate features, except trailing near-zero-variance noise axes blow up $(z_k - \\mu_{c,k})^2 / v_{c,k}$.',
          'Singular values $s_1 \\ge s_2 \\ge \\dots \\ge s_D \\ge 0$ are always non-negative real numbers.',
          'By strict concavity of Shannon entropy and Jensen’s inequality, Information Gain $\\text{IG}(S, j, \\tau)$ is always $\\ge 0$.',
        ],
        proofEquationLatex:
          '\\ell_c(z) = \\ln \\pi_c - \\frac{1}{2}\\sum_{k=1}^{r}\\left[\\ln(2\\pi v_{c,k}) + \\frac{(z_k - \\mu_{c,k})^2}{v_{c,k} + \\varepsilon}\\right]',
        takeawayLatex:
          'Truncating at the Eckart–Young scree knee ($r^* = 10$, $\\ge 97\\%$ energy) or adding variance smoothing $\\varepsilon$ prevents near-zero singular directions from acting as infinite-leverage noise amplifiers in Gaussian Naive Bayes.',
      },
      {
        id: 'gm-cs235p1-c4',
        chamberNumber: 4,
        chamberTitle: 'SMOTE Geometry & Fold Discipline',
        dimensionLabel: 'Statistical Synthesis & Hyperparameters',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'To raise malignant tumor recall, Phase 1 generated synthetic minority samples via convex interpolation $x_{\\text{new}} = x_i + \\lambda(x_{\\text{nn}} - x_i)$ with $\\lambda \\sim U(0, 1)$, and tuned tree depth alongside SVD rank (try toggling Z-Score and SVD Rank in the Live Lab!).',
        questionLatex:
          'Why must SMOTE oversampling be applied *strictly inside each training fold* rather than once on the full dataset before `StratifiedKFold`, and how does pairing `max_depth = 5` with `SVD-10` control bias–variance?',
        clueLatex:
          'If $x_{\\text{new}}$ lies on the line segment between $x_i$ and $x_{\\text{nn}}$ before splitting, what happens when $x_i$ lands in Train and $x_{\\text{new}}$ lands in Validation?',
        optionsLatex: [
          'Pre-split SMOTE leaks near-duplicate convex twins across train and validation folds (artificially inflating CV $F_1$), whereas fold-internal SMOTE + `max_depth = 5` ($\\le 32$ leaves) captures the rotated malignant boundary without memorizing 1-sample noise leaves.',
          'Running SMOTE before splitting reduces total sample size below $569$.',
          'SMOTE only works on categorical strings and fails on continuous SVD coordinates.',
          'Setting `max_depth = 50` reduces tree variance to zero on $N = 455$ training tumors.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Fold-scoped SMOTE prevents interpolation leakage, and depth-5 trees on 10 orthogonal SVD axes hit the bias-variance sweet spot.',
          'SMOTE adds synthetic minority rows, increasing sample count rather than shrinking it.',
          'Standard SMOTE specifically interpolates in continuous Euclidean feature spaces.',
          '`max_depth = 50` grows pure 1-sample terminal leaves, maximizing variance and overfitting boundary noise.',
        ],
        proofEquationLatex:
          'x_{\\text{new}} = (1 - \\lambda)x_i + \\lambda x_{\\text{nn}} \\in \\text{conv}(X_{\\text{train},\\,y=1}), \\quad \\lambda \\sim U(0,1)',
        takeawayLatex:
          'Every data-dependent transformation—Z-score $(\\mu, \\sigma)$, SVD basis $V_r$, and SMOTE synthesis—belongs strictly inside the training fold so validation metrics reflect true out-of-sample clinical performance.',
      },
    ],
  },

  // ==========================================================================
  // 2. CS235 PHASE 2 (COLAB) — SPECTRAL LAPLACIANS, K-MEANS++ & ISOLATION FOREST
  // ==========================================================================
  'cs235-phase2-spectral-isolation': {
    projectSlug: 'cs235-phase2-spectral-isolation',
    portalShortName: 'CS235 Phase 2',
    portalGlyph: 'L_sym',
    realmSubtitle: 'Spectral Graph Laplacians, D² k-Means++ & Isolation Forest',
    architectSynthesis:
      'You engineered three unsupervised algorithms from scratch in Colab—k-Means++, Graph Spectral Clustering, and Isolation Forest—discovering how D(x)² seeding, IEEE-754 kernel bandwidth scaling, Symmetric Normalized Laplacians, and ψ = 256 sub-sampling govern high-dimensional manifold recovery.',
    chambers: [
      {
        id: 'gm-cs235p2-c1',
        chamberNumber: 1,
        chamberTitle: 'Unsupervised Manifold Discovery & Validation',
        dimensionLabel: 'Project Purpose & Unsupervised Framing',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In `rona_antonio_mohamed_martino_cs235_phase_2.ipynb`, all diagnostic labels $y$ were withheld during training to test whether tumor cohorts and anomalous outliers could be discovered purely from $30$-D geometry.',
        questionLatex:
          'Why did your Phase 2 evaluation pair internal Silhouette Score (no labels) with external Adjusted Rand Index (ARI, chance-corrected label agreement), and why did trimming top Isolation Forest anomalies improve K-Means++ Silhouette?',
        clueLatex:
          'Think about how extreme boundary outliers pull K-Means centroids away from dense cluster cores and inflate within-cluster distances $a(i)$.',
        optionsLatex: [
          'Silhouette measures geometric compactness/separation $(b(i)-a(i))/\\max(a(i),b(i))$ without labels while ARI verifies true benign/malignant recovery above random chance ($\\text{ARI}=0$); stripping extreme outliers prevents squared-error centroid pull and sharpens inter-cluster margins.',
          'ARI equals $1.0$ whenever every sample is placed in its own singleton cluster ($k = 569$).',
          'Silhouette Score requires ground-truth class labels $y$ during training.',
          'Trimming anomalies forces all remaining tumors to have zero variance.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Nailed it! Pairing unsupervised geometry (Silhouette) with post-hoc chance-adjusted ground truth (ARI) proves clusters are both geometrically coherent and clinically meaningful.',
          'Adjusted Rand Index penalizes over-fragmentation; singleton clusters yield near-zero ARI.',
          'Silhouette uses only pairwise feature distances $a(i)$ (intra-cluster) and $b(i)$ (nearest-neighbor cluster), never labels $y$.',
          'Removing $1\\%\\text{--}15\\%$ extreme periphery points preserves core cluster variance while stabilizing $L_2^2$ centroids.',
        ],
        proofEquationLatex:
          's(i) = \\frac{b(i) - a(i)}{\\max\\{a(i), b(i)\\}} \\in [-1, 1], \\qquad \\text{ARI} = \\frac{\\text{RI} - \\mathbb{E}[\\text{RI}]}{\\max(\\text{RI}) - \\mathbb{E}[\\text{RI}]}',
        takeawayLatex:
          'Unsupervised data mining requires two lenses: internal geometric validity (Silhouette / eigengap) to tune structure without label leakage, and external chance-adjusted agreement (ARI) to audit scientific alignment.',
      },
      {
        id: 'gm-cs235p2-c2',
        chamberNumber: 2,
        chamberTitle: 'The Arthur–Vassilvitskii D² Exponent & IEEE-754 Underflow',
        dimensionLabel: 'From-Scratch Code Diagnosis',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'Auditing your from-scratch Colab code uncovered two classic numerical traps: Cell #9 seeded centroids with `distances / np.sum(distances)` (linear $D^1$), and Cell #38 ran `rbf_kernel` at $\\sigma = 0.1$ in $30$-D Z-scored space, triggering `RuntimeWarning: Mean of empty slice`.',
        questionLatex:
          'Why did $\\sigma = 0.1$ cause `Mean of empty slice` in $30$-D standardized space, and why must k-Means++ sample proportional to *squared* distance $D(x)^2$?',
        clueLatex:
          'In $D = 30$ standardized dimensions, $\\mathbb{E}[\\|x_i - x_j\\|_2^2] = 2D = 60$. Compute $\\exp(-60 / (2 \\cdot 0.1^2))$ in 64-bit floating point (which underflows below $e^{-745}$) and compare $D(x)^2$ to the K-Means SSE objective!',
        optionsLatex: [
          'At $\\sigma = 0.1$, $\\exp(-60 / 0.02) = \\exp(-3000)$ underflows to $0.0$ in IEEE-754 float64, zeroing the affinity graph into degenerate eigenvectors and empty clusters; meanwhile squaring $D(x)^2$ matches K-Means’ $L_2^2$ potential so distant unseeded clusters outweigh abundant jittered inliers.',
          'At $\\sigma = 0.1$, `np.exp` returns negative numbers that crash `np.linalg.eigh`.',
          'Squaring $D(x)^2$ is only used to remove negative Euclidean distances.',
          'Vectorizing `rbf_kernel` with Gram matrices changes the exact mathematical value of $\\|x_i - x_j\\|_2^2$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Masterful diagnosis! Both the IEEE-754 float64 underflow at $e^{-3000}$ and the Arthur–Vassilvitskii $D(x)^2$ potential-matching proof are crystal clear.',
          'The real exponential $\\exp(u)$ is always $\\ge 0$; for $u < -745$, float64 rounds silently to exact `0.0`.',
          'Euclidean distances $D(x) = \\min_j \\|x - c_j\\|_2$ are already non-negative; squaring weights candidate seeds by their exact contribution to SSE!',
          'The Gram identity $\\|x_i - x_j\\|_2^2 = \\|x_i\\|_2^2 + \\|x_j\\|_2^2 - 2 x_i^\\top x_j$ computes the same distances ~280x faster in BLAS.',
        ],
        proofEquationLatex:
          'S_{ij} = \\exp\\!\\left(-\\frac{60}{2(0.1)^2}\\right) = e^{-3000} \\to 0.0_{\\text{float64}}, \\qquad P(c_m = x) = \\frac{D(x)^2}{\\sum_{x\'} D(x\')^2}',
        takeawayLatex:
          'Choosing bandwidth via the median pairwise distance $\\sigma \\approx \\sqrt{D} \\approx 5.5\\text{--}7.7$ keeps affinities well-conditioned across any dimension $D$, while $D(x)^2$ seeding unlocks the $\\mathbb{E}[\\text{SSE}] \\le 8(\\ln k + 2)\\text{SSE}_{\\text{OPT}}$ guarantee.',
      },
      {
        id: 'gm-cs235p2-c3',
        chamberNumber: 3,
        chamberTitle: 'Graph Laplacian Quadratic Form & Normalized Cuts',
        dimensionLabel: 'First-Principles Spectral Graph Theory',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'Your spectral clustering code formed $L = D - S$ and extracted bottom eigenvectors via `np.linalg.eigh`. In the upgraded studio, we replace unnormalized $L$ with the Ng–Jordan–Weiss Symmetric Normalized Laplacian $L_{\\text{sym}} = I - D^{-1/2} S D^{-1/2}$ and unit-sphere row normalization.',
        questionLatex:
          'Why does minimizing the Laplacian quadratic form $f^\\top L f$ discover clusters, and why does Normalized $L_{\\text{sym}}$ avoid the "singleton outlier cut" trap of unnormalized $L = D - S$?',
        clueLatex:
          'Expand $f^\\top (D - S) f = \\frac{1}{2}\\sum_{i,j} S_{ij}(f_i - f_j)^2$. What happens in RatioCut vs. Normalized Cut when one isolated outlier node has tiny degree $d_i \\approx 0$?',
        optionsLatex: [
          'Because $f^\\top L f = \\frac{1}{2}\\sum_{i,j} S_{ij}(f_i - f_j)^2$, bottom eigenvectors keep strongly linked nodes together ($f_i \\approx f_j$) and cut only weak edges; unnormalized $L$ divides cut cost by vertex count $|A|$ (happily slicing off a 1-node outlier), whereas $L_{\\text{sym}}$ normalizes by degree volume $\\text{vol}(A) = \\sum_{i \\in A} d_i$ to enforce balanced communities.',
          'The bottom eigenvector of $L$ is always sparse with zeros on benign tumors and ones on malignant tumors without running K-Means.',
          'Unnormalized $L = D - S$ has negative eigenvalues whenever $S_{ij} > 0$.',
          '$L_{\\text{sym}}$ works by setting all diagonal degrees $d_i = 0$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! That quadratic-form identity is the heart of spectral graph theory, and degree-volume normalization explains why $L_{\\text{sym}}$ jumps ARI to 0.846.',
          'Continuous spectral relaxations rotate clusters into orthogonal coordinates; K-Means on row-normalized $U_{\\text{unit}}$ recovers the discrete partition.',
          'Because $f^\\top L f = \\frac{1}{2}\\sum S_{ij}(f_i - f_j)^2 \\ge 0$ for all $f$, $L$ is always positive semi-definite ($\\lambda_1 = 0 \\le \\lambda_2 \\le \\dots$).',
          '$L_{\\text{sym}} = I - D^{-1/2} S D^{-1/2}$ has $1$s on the diagonal (for non-isolated vertices) and scales off-diagonals by $1/\\sqrt{d_i d_j}$.',
        ],
        proofEquationLatex:
          'f^\\top (D - S) f = \\frac{1}{2}\\sum_{i=1}^{N}\\sum_{j=1}^{N} S_{ij}(f_i - f_j)^2, \\qquad \\text{NCut}(A, \\bar{A}) = \\text{ cut}(A, \\bar{A})\\!\\left(\\frac{1}{\\text{vol}(A)} + \\frac{1}{\\text{vol}(\\bar{A})}\\right)',
        takeawayLatex:
          'Whenever graph node degrees vary—such as dense benign tumor cores versus diffuse malignant outskirts—normalizing by degree volume via $L_{\\text{sym}}$ prevents spectral cuts from wasting clusters on single peripheral points.',
      },
      {
        id: 'gm-cs235p2-c4',
        chamberNumber: 4,
        chamberTitle: 'Isolation Forest Sub-Sampling & Harmonic BST Depth',
        dimensionLabel: 'Anomaly Mining Math & Hyperparameters',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'In Cell #45, your custom `IsolationTree` drew bootstrap samples of full size $N = 569$ (`replace=True`) on 2D UMAP embeddings. Liu, Ting & Zhou (2008) recommend small sub-samples $\\psi = 256$ *without* replacement (`replace=False`) up to height $\\lceil \\log_2 \\psi \\rceil = 8$ with normalization $c(\\psi)$.',
        questionLatex:
          'Why does smaller sub-sampling ($\\psi = 256$, `replace=False`) *improve* Isolation Forest anomaly detection compared to full-$N$ bootstrapping, and what does $s(x, \\psi) = 2^{-\\mathbb{E}[h(x)] / c(\\psi)} \\to 1$ signify?',
        clueLatex:
          'Consider **swamping** (normal points near an anomaly) and **masking** (a tight mini-cluster of anomalies needing many splits when all of them appear in every tree). Also check the exponent when path length $\\mathbb{E}[h(x)] \\ll c(\\psi)$!',
        optionsLatex: [
          'Small sub-samples $\\psi = 256$ thin out dense normal crowds (preventing swamping) and break up tight anomaly clusters (preventing masking); when an outlier is isolated near the root ($\\mathbb{E}[h(x)] \\to 1 \\ll c(\\psi)$), $s(x, \\psi) = 2^{-\\mathbb{E}[h(x)]/c(\\psi)}$ approaches $1.0$ (vs $\\approx 0.5$ for normal points).',
          'When $\\mathbb{E}[h(x)]$ is very small (isolated near the root), $s(x, \\psi)$ approaches $0.0$.',
          'Bootstrapping with replacement reduces duplicate rows at the leaves.',
          '$c(\\psi)$ is the Euclidean distance to the $k$-th nearest neighbor.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! Isolation Forest is one of the rare ML ensembles where *smaller* sub-samples outperform full-dataset trees both statistically and computationally.',
          'Check the negative sign in the exponent: $2^{-0} = 1.0$ (short path = strong anomaly), whereas $\\mathbb{E}[h(x)] \\approx c(\\psi) \\implies 2^{-1} = 0.50$ (normal interior point).',
          'Sampling *with* replacement creates ~36.8% duplicate exclusions and repeated twins at leaves; `replace=False` keeps every leaf distinct.',
          '$c(\\psi) = 2H(\\psi-1) - 2(\\psi-1)/\\psi$ is the expected unsuccessful search path length of a Random Binary Search Tree of size $\\psi$.',
        ],
        proofEquationLatex:
          's(x, \\psi) = 2^{-\\frac{\\mathbb{E}[h(x)]}{c(\\psi)}}, \\qquad c(\\psi) = 2 H(\\psi - 1) - \\frac{2(\\psi - 1)}{\\psi}',
        takeawayLatex:
          'In Isolation Forest, isolation speed *is* the signal: bounding $\\psi = 256$ without replacement in native $30$-D space eliminates anomaly masking and calibrates scores cleanly against random BST theory.',
      },
    ],
  },

  // ==========================================================================
  // 3. ENGR296 CAPSTONE — CLINICAL WAREHOUSE HYBRID RAG & GUARDRAILED SQL
  // ==========================================================================
  'engr296-clinical-rag-svd': {
    projectSlug: 'engr296-clinical-rag-svd',
    portalShortName: 'ENGR296 Capstone',
    portalGlyph: 'RRF',
    realmSubtitle: 'Clinical Hybrid RAG (Pinecone + BM25) & Read-Only Text-to-SQL',
    architectSynthesis:
      'Your M.S. Capstone bridged structured clinical SQL tables and unstructured medical literature—upgraded with scale-invariant Reciprocal Rank Fusion (Dense + BM25) for +19 pts biomarker recall and two-layer read-only SQLite URI + AST guardrails.',
    chambers: [
      {
        id: 'gm-engr296-c1',
        chamberNumber: 1,
        chamberTitle: 'Dual-Modality Clinical Architecture',
        dimensionLabel: 'Project Purpose & System Design',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In `ENGR296`, clinicians ask two fundamentally different kinds of questions: cohort aggregations (*"What is the mean ejection fraction among readmitted patients over age 65?"*) and clinical guideline lookups (*"What follow-up protocol applies to ICD-10 I50.9 with creatinine $\\ge 1.8$?"*).',
        questionLatex:
          'Why did your capstone separate structured queries into a Text-to-SQL Agent and unstructured literature queries into a Vector RAG pipeline instead of dumping raw database rows into an LLM prompt?',
        clueLatex:
          'Think about how dense text embeddings handle exact arithmetic (`AVG`, `COUNT`, `GROUP BY`) over thousands of patient records versus semantic retrieval over prose.',
        optionsLatex: [
          'Relational SQL executes exact, auditable set aggregations (`AVG`, `COUNT`, `JOIN`) over the full patient table without context-window truncation or arithmetic hallucination, while RAG grounds unstructured clinical prose in cited guideline chunks.',
          'SQLite databases cannot store floating-point numbers like ejection fraction.',
          'Vector databases automatically compute exact `GROUP BY` averages via cosine similarity.',
          'Separating agents disables LLM reasoning traces.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exactly right! Routing aggregation math to deterministic SQL and guideline synthesis to grounded RAG plays to each engine’s mathematical strength.',
          'SQLite stores IEEE-754 `REAL` floats natively.',
          'Top-$k$ cosine retrieval fetches only $k$ text snippets—it cannot sum or average across an entire relational table.',
          'Your capstone explicitly preserved ANSI-cleaned reasoning traces across both agents.',
        ],
        proofEquationLatex:
          '\\text{Query } q \\xrightarrow{\\text{Router}} \\begin{cases} \\text{SQL Engine: Exact } f_{\\text{agg}}(\\mathcal{D}_{\\text{rel}}) \\\\ \\text{Hybrid RAG: Top-}k\\text{ Grounded Context } \\mathcal{C}(q) \\end{cases}',
        takeawayLatex:
          'Production healthcare AI never asks an autoregressive LLM to do mental arithmetic over partial CSV snippets when a relational engine can compute exact cohort statistics deterministically.',
      },
      {
        id: 'gm-engr296-c2',
        chamberNumber: 2,
        chamberTitle: 'Defense-in-Depth Text-to-SQL Guardrails',
        dimensionLabel: 'From-Scratch Security & Engineering',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'Originally, `sql_agent.py` opened `SQLDatabase.from_uri("sqlite:///" + DB_PATH)` with read/write permissions. The revamped pipeline enforces both an OS/driver-level Read-Only URI (`file:...?mode=ro`) and a single-statement `SELECT` AST/token validator.',
        questionLatex:
          'Why is validating that a query starts with `SELECT` *not enough* on its own, and why combine single-statement AST validation with SQLite `?mode=ro`?',
        clueLatex:
          'What happens if an LLM or prompt injection generates `SELECT 1; DROP TABLE heart_failure_records;` on a read-write connection?',
        optionsLatex: [
          'A naive prefix check passes multi-statement payloads like `SELECT 1; DROP TABLE patients;`; blocking `;` chaining + DML/DDL keywords stops bad queries pre-execution, while `?mode=ro` enforces kernel/driver immutability even if an obscure SQLite pragma slips past parsing.',
          '`?mode=ro` speeds up `DROP TABLE` statements by skipping disk sync.',
          'Prefix checking blocks `JOIN` clauses between clinical tables.',
          'SQLite automatically rolls back all `DELETE` statements unless `COMMIT` is typed twice.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Textbook defense-in-depth! Parser-layer validation + storage-descriptor read-only enforcement guarantees 100% mutation safety.',
          '`?mode=ro` rejects any write attempt at the SQLite VFS/driver layer with `OperationalError: attempt to write a readonly database`.',
          'Read-only `SELECT ... JOIN ...` queries run unrestricted under both guards.',
          'Python drivers and toolkits often run autocommit or explicit commits; never rely on implicit rollback for LLM safety.',
        ],
        proofEquationLatex:
          '\\text{Safe}(q) \\iff (\\text{Statements}(q) = 1) \\land (\\text{Root}(q) = \\texttt{SELECT}) \\land (\\text{ConnMode} = \\texttt{ro})',
        takeawayLatex:
          'Whenever an LLM generates executable code or SQL against clinical data, enforce least privilege at the storage handle (`mode=ro`) alongside syntactic statement validation.',
      },
      {
        id: 'gm-engr296-c3',
        chamberNumber: 3,
        chamberTitle: 'Scale-Invariant Reciprocal Rank Fusion (RRF)',
        dimensionLabel: 'First-Principles Information Retrieval Math',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'Dense Pinecone embeddings capture semantic paraphrases (*"reduced ventricular pumping"*), while Okapi BM25 nails exact medical tokens (`LBXGH`, `LVEF <= 35%`, `ICD-10 I50.9`). Yet Cosine scores live in $[-1, 1]$ while BM25 scores live in $[0, \\infty)$ with heavy right tails.',
        questionLatex:
          'How does Reciprocal Rank Fusion $\\text{RRF}(d) = \\sum_{m} \\frac{1}{k_0 + r_m(d)}$ ($k_0 = 60$) solve hybrid score fusion without per-query min-max normalization fragility?',
        clueLatex:
          'Compare a document ranked `#3` by *both* Dense and BM25 against a noisy document ranked `#1` by BM25 (score $19.4$) and `#400` by Dense when $k_0 = 60$.',
        optionsLatex: [
          'Mapping raw scores to ordinal ranks $r_m(d) \\in \\{1,2,\\dots\\}$ makes fusion invariant to monotonic score scaling, and $k_0 = 60$ rewards dual-engine consensus ($\\frac{2}{63} = 0.0317$) over a single-engine `#1` outlier ($\\frac{1}{61} + \\frac{1}{460} = 0.0186$).',
          'RRF multiplies Cosine and BM25 scores together so negative cosines cancel rare keywords.',
          'Setting $k_0 = 60$ truncates the clinical database to 60 total documents.',
          'RRF requires training a neural reranker on 100,000 labeled medical queries first.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Look at that arithmetic: $2/63 = 0.0317 > 0.0186$! That exact calculation shows why Cormack et al.’s $k_0 = 60$ constant is so effective in hybrid RAG.',
          'Multiplying raw scores fails when scales differ or when a legitimate semantic match has zero exact keyword overlap ($\text{BM25}=0$).',
          '$k_0 = 60$ is a rank-smoothing offset in the denominator, not a corpus size cap.',
          'RRF is zero-parameter / training-free beyond $k_0 = 60$, making it deterministic and immune to calibration drift.',
        ],
        proofEquationLatex:
          '\\text{RRF}(d) = \\frac{1}{60 + r_{\\text{dense}}(d)} + \\frac{1}{60 + r_{\\text{bm25}}(d)}',
        takeawayLatex:
          'Ordinal rank harmonics sidestep incompatible metric distributions completely—lifting clinical biomarker Recall@5 from $76\\% \\to 95\\%$ with ten lines of deterministic Python.',
      },
      {
        id: 'gm-engr296-c4',
        chamberNumber: 4,
        chamberTitle: 'Candidate Pool Sizing & Decoding Temperature',
        dimensionLabel: 'Hyperparameters & Retrieval Tradeoffs',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'In the upgraded ENGR296 pipeline, each retriever fetches $\\text{top\\_k}_{\\text{pre}} = 25$ candidates before RRF selects the final $5$ context chunks, and the SQL Agent runs at decoding temperature $T_{\\text{LLM}} = 0.0$ with schema few-shot exemplars.',
        questionLatex:
          'Why fetch $25$ candidates per retriever before trimming to $5$ after RRF (rather than fusing only the top $5$ of each), and why set $T_{\\text{LLM}} = 0.0$ for SQL generation?',
        clueLatex:
          'If a document ranks `#4` in BM25 and `#11` in Dense, is its Dense rank visible if Dense only returns its top $5$?',
        optionsLatex: [
          'Widening the pre-fusion pool ($25 \\to 5$) lets RRF observe true cross-retriever consensus on items ranked `#6–#20` without bloating the LLM prompt, while greedy decoding ($T = 0.0$) maximizes syntactic SQL determinism and eliminates stochastic column hallucinations.',
          'Fetching $25$ chunks forces all $50$ chunks into the final LLM context window.',
          'Higher SQL temperature ($T = 1.2$) improves foreign-key join accuracy via creative sampling.',
          'Setting $T = 0.0$ disables few-shot prompt exemplars.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Wide candidate recall + narrow fused context gives high retrieval recall AND high LLM precision.',
          'RRF scores the union of the 25+25 candidates and passes only the top 5 fused chunks to the generator.',
          'SQL compilation has zero tolerance for "creative" column names; stochastic temperature injects syntax and join errors.',
          'Few-shot exemplars live in the prompt prefix and pair ideally with $T = 0.0$ greedy decoding.',
        ],
        proofEquationLatex:
          '\\mathcal{C}_{\\text{final}} = \\operatorname*{Top\\text{-}5}_{d \\in \\mathcal{D}_{\\text{dense}}^{(25)} \\cup \\mathcal{D}_{\\text{bm25}}^{(25)}} \\text{RRF}(d), \\qquad a_t^* = \\arg\\max_{v \\in \\mathcal{V}} P_\\theta(v \\mid a_{<t})',
        takeawayLatex:
          'Decoupling *retrieval recall depth* ($25$ per index) from *prompt context budget* ($5$ fused chunks) while locking SQL generation to $T = 0$ delivers reliable, low-latency clinical answers.',
      },
    ],
  },

  // ==========================================================================
  // 4. SANTANDER BANK CUSTOMER SATISFACTION — IMBALANCED CLASSIFICATION
  // ==========================================================================
  'bank-satisfaction-imbalanced': {
    projectSlug: 'bank-satisfaction-imbalanced',
    portalShortName: 'Santander FinTech',
    portalGlyph: 'τ*',
    realmSubtitle: 'Extreme Class Imbalance, XGBoost Hessians & Bayes Thresholds',
    architectSynthesis:
      'On 76,020 banking customers with 96.04% majority skew and 371 sparse features, you replaced unsupervised PCA + balanced-0.50 cutoffs with native sparse second-order Gradient Boosting and Bayes-optimal cost thresholding (0.179 → 0.448 minority F1).',
    chambers: [
      {
        id: 'gm-bank-c1',
        chamberNumber: 1,
        chamberTitle: 'The 96.04% Accuracy Illusion',
        dimensionLabel: 'Project Purpose & Imbalanced Metrics',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In Santander’s 76,020-customer cohort, only $\\pi_1 = 3.96\\%$ ($3{,}008$ accounts) are dissatisfied (`TARGET = 1`), while $96.04\\%$ are satisfied (`TARGET = 0`).',
        questionLatex:
          'Why is raw classification Accuracy a dangerously misleading metric here, and why is Precision–Recall AUC (`PR-AUC`) much more informative than `ROC-AUC` for retention operations?',
        clueLatex:
          'Compare `FPR = FP / (FP + TN)` vs `Precision = TP / (TP + FP)` when `TN` is massive ($73{,}012$ satisfied accounts)!',
        optionsLatex: [
          'A trivial all-zero classifier scores $96.04\\%$ accuracy with $0\\%$ recall; furthermore, huge `TN` dilutes `FPR` in ROC curves, whereas `Precision = TP/(TP+FP)` directly exposes whether retention agents are flooded with false alarms relative to true churners.',
          'ROC-AUC cannot be computed whenever $\\pi_1 < 10\\%$.',
          'Precision–Recall AUC ignores False Negatives (`FN`) completely.',
          'Accuracy always equals minority-class $F_1$ once constant columns are dropped.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! Even $3{,}000$ False Positives looks tiny in `FPR` ($3000/73012 = 4.1\\%$), yet destroys call-center Precision if `TP` is $1{,}000$ ($25\\%$ precision). PR-AUC sees this immediately!',
          'ROC-AUC is mathematically well-defined for any $0 < \\pi_1 < 1$, just optimistic when `TN` dwarfs `TP`.',
          'Recall $= \\text{TP}/(\\text{TP}+\\text{FN})$ is one of the two axes of the PR curve, directly penalizing `FN`.',
          'Dropping zero-variance columns cleans $X$, not the $96/4$ label skew.',
        ],
        proofEquationLatex:
          '\\text{FPR} = \\frac{\\text{FP}}{\\text{FP} + \\underbrace{\\text{TN}}_{96.04\\%}}, \\qquad \\text{Precision} = \\frac{\\text{TP}}{\\text{TP} + \\text{FP}}',
        takeawayLatex:
          'Under extreme class imbalance, evaluate ranking with `PR-AUC` and operational decisions with Asymmetric Expected Cost so massive True Negative counts never mask false-alarm fatigue.',
      },
      {
        id: 'gm-bank-c2',
        chamberNumber: 2,
        chamberTitle: 'Why Unsupervised PCA Hurt Sparse Banking Trees',
        dimensionLabel: 'Pipeline Audit & Feature Geometry',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'In `PHYS247.py` / `main.ipynb`, you wisely stripped 63 constant/duplicate columns—but then called `scaler.fit_transform(X_test)` and compressed 308 sparse banking columns into 95 dense PCA components before fitting trees.',
        questionLatex:
          'Beyond fixing `scaler.transform(X_test)`, why did removing the 95-component PCA projection and adding `zero_feature_count` dramatically lift XGBoost churn detection?',
        clueLatex:
          'Think about (1) whether unsupervised PCA cares about a $3.96\\%$ label when ranking variance directions, and (2) what happens to exact `balance == 0` indicators after dense orthogonal rotation!',
        optionsLatex: [
          'PCA is label-blind (discarding low-variance directions where rare $3.96\\%$ churn signals live) and smears crisp `balance == 0` indicators into dense linear combinations across all 95 axes—destroying sharp single-feature tree splits!',
          'XGBoost crashes whenever input matrices contain negative PCA scores.',
          'PCA increases feature count from 308 to 3,080.',
          'Tree splits change whenever a single feature is multiplied by a positive constant.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Brilliant insight! Sparse tabular indicators (`var_balance == 0`, count of inactive products) are gold for decision trees and get obliterated by dense unsupervised rotation.',
          'Boosted trees split cleanly on any real-valued coordinates, positive or negative.',
          'PCA projected 308 features *down* to 95 dense components.',
          'Decision trees are actually *invariant* to strictly monotonic single-feature scaling—you don’t even need `StandardScaler` for native XGBoost!',
        ],
        proofEquationLatex:
          'z_{\\text{zeros}}(x_i) = \\sum_{j=1}^{D} \\mathbb{I}(x_{ij} = 0) \\;\\;\\text{(preserved natively, lost under dense } X V_{95}\\text{)}',
        takeawayLatex:
          'While SVD/PCA shines on collinear continuous physical sensors (like CS235 tumor morphology), native sparse tabular features + explicit zero-count summaries dominate for Gradient Boosted Trees in FinTech.',
      },
      {
        id: 'gm-bank-c3',
        chamberNumber: 3,
        chamberTitle: 'Second-Order Taylor Boosting & Newton Leaf Weights',
        dimensionLabel: 'First-Principles Optimization Math',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'At boosting step $t$, XGBoost approximates regularized binary log-loss using both first derivatives $g_i = \\hat{p}_i - y_i$ and second derivatives (Hessians) $h_i = \\hat{p}_i(1 - \\hat{p}_i)$, yielding optimal leaf weight $w_j^* = -\\frac{\\sum_{i \\in I_j} g_i}{\\sum_{i \\in I_j} h_i + \\lambda}$.',
        questionLatex:
          'What physical role does the Hessian sum $H_j = \\sum_{i \\in I_j} \\hat{p}_i(1 - \\hat{p}_i)$ play alongside L2 regularization $\\lambda = 5.0$ in a leaf containing only a handful of rare banking accounts?',
        clueLatex:
          'Notice that $h_i = \\hat{p}_i(1 - \\hat{p}_i) \\le 0.25$ measures local log-loss curvature ("effective sample information"). What happens to $-G_j / (H_j + \\lambda)$ when $H_j$ is tiny?',
        optionsLatex: [
          '$H_j$ measures local Bernoulli variance (effective sample certainty) in leaf $j$; when a leaf isolates only a few noisy accounts ($H_j \\ll \\lambda$), $\\lambda$ dominates the denominator $(H_j + \\lambda)$ and shrinks $|w_j^*|$ smoothly toward zero, preventing log-odds explosion.',
          'When $H_j \\to 0$, $\\lambda = 5.0$ multiplies $|w_j^*|$ by $5$ to boost confidence on rare outliers.',
          'The Hessian $h_i = \\hat{p}_i(1 - \\hat{p}_i)$ is negative whenever $y_i = 1$.',
          'Adding $\\lambda > 0$ forces all trees to have depth $1$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Adaptive variance-aware shrinkage via $H_j + \\lambda$ is a primary reason regularized second-order boosting beats unregularized deep trees on noisy tabular data.',
          'Because $\\lambda$ sits in the *denominator* $(H_j + \\lambda)$, larger $\\lambda$ dampens (shrinks) step magnitudes rather than amplifying them.',
          'Since $\\hat{p}_i \\in (0, 1)$, $h_i = \\hat{p}_i(1 - \\hat{p}_i)$ is strictly positive for both $y_i = 0$ and $y_i = 1$, ensuring convex quadratic leaf subproblems.',
          'Depth is controlled by `max_depth` and split penalty $\\gamma$, while $\\lambda$ shrinks continuous leaf weights.',
        ],
        proofEquationLatex:
          'w_j^* = -\\frac{G_j}{H_j + \\lambda}, \\qquad \\text{Gain}_{\\text{split}} = \\frac{1}{2}\\left[\\frac{G_L^2}{H_L + \\lambda} + \\frac{G_R^2}{H_R + \\lambda} - \\frac{(G_L + G_R)^2}{H_L + H_R + \\lambda}\\right] - \\gamma',
        takeawayLatex:
          'Every XGBoost leaf update is a damped Newton–Raphson step: high-evidence leaves ($H_j \\gg \\lambda$) take full Newton steps, while sparse uncertain leaves ($H_j \\ll \\lambda$) are automatically regularized toward zero.',
      },
      {
        id: 'gm-bank-c4',
        chamberNumber: 4,
        chamberTitle: 'Prior Reweighting Shift & Bayes-Optimal Cutoff τ*',
        dimensionLabel: 'Decision Theory & Economic Calibration',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'In your original notebook, `class_weight="balanced"` reweighted minority churners by $\\omega_1 = \\pi_0/\\pi_1 \\approx 24.25$ and classified at default cutoff $0.50$. Suppose outreach costs $C_{\\text{FP}} = \\$15$ while losing a dissatisfied customer costs $C_{\\text{FN}} = \\$220$.',
        questionLatex:
          'Why did `class_weight="balanced"` at cutoff $0.50$ flood false positives, and what is the Bayes-optimal calibrated probability threshold $\\tau^*$ under $C_{\\text{FP}} = 15, C_{\\text{FN}} = 220$?',
        clueLatex:
          'Compute $\\tau^* = \\frac{C_{\\text{FP}}}{C_{\\text{FP}} + C_{\\text{FN}}}$, and check what true probability $\\hat{p}$ maps to reweighted posterior $\\tilde{p} = \\frac{24.25\\,\\hat{p}}{24.25\\,\\hat{p} + (1 - \\hat{p})} = 0.50$!',
        optionsLatex: [
          'Reweighting by $24.25\\times$ maps true risk $\\hat{p} = 0.0396$ to $\\tilde{p} = 0.50$ (flagging almost anyone above baseline prevalence!), whereas calibrating probabilities first and cutting at $\\tau^* = \\frac{15}{15 + 220} \\approx 0.0638$ (or maximizing $F_1$ on PR curve) aligns outreach directly with net ROI.',
          'The Bayes-optimal threshold is always $\\tau^* = 0.50$ regardless of $C_{\\text{FP}}$ and $C_{\\text{FN}}$.',
          'When $C_{\\text{FN}} > C_{\\text{FP}}$, the optimal threshold $\\tau^*$ moves above $0.90$.',
          'Prior reweighting changes the customer’s actual lifetime value in the database.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Cleanest decision-theory synthesis possible! Separating probability calibration from the economic threshold $\\tau^*$ doubled minority $F_1$ ($0.179 \\to 0.448$).',
          '$\\tau^* = 0.50$ is optimal *only* under symmetric error costs ($C_{\\text{FP}} = C_{\\text{FN}}$) on calibrated probabilities.',
          'When missing a churner is *more* expensive ($C_{\\text{FN}} = 220 \\gg C_{\\text{FP}} = 15$), you intervene earlier at a *lower* threshold $\\tau^* = 15/235 \\approx 6.4\\%$, not $90\\%$.',
          'Model weights alter predicted log-odds, not underlying business economics—which is why probabilities must be calibrated.',
        ],
        proofEquationLatex:
          '\\hat{p}_{\\text{cal}}(x)\\, C_{\\text{FN}} > (1 - \\hat{p}_{\\text{cal}}(x))\\, C_{\\text{FP}} \\iff \\hat{p}_{\\text{cal}}(x) > \\tau^* = \\frac{C_{\\text{FP}}}{C_{\\text{FP}} + C_{\\text{FN}}}',
        takeawayLatex:
          'Keep probability estimation honest (calibrated posteriors) and apply business asymmetry at the decision boundary $\\tau^* = C_{\\text{FP}} / (C_{\\text{FP}} + C_{\\text{FN}})$.',
      },
    ],
  },

  // ==========================================================================
  // 5. BUFFON'S NEEDLE — MEASURE INTEGRATION & QUASI-MONTE CARLO
  // ==========================================================================
  'buffons-needle-qmc': {
    projectSlug: 'buffons-needle-qmc',
    portalShortName: "Buffon's Needle",
    portalGlyph: 'π_QMC',
    realmSubtitle: 'Piecewise Measure Integration, Halton QMC & Delta Variance',
    architectSynthesis:
      'You combined exact SymPy calculus across the short- and long-needle regimes (L ≤ T and L > T) with Low-Discrepancy Halton Quasi-Monte Carlo, Antithetic Variates, and Delta-Method variance optimization—slashing π RMSE nearly 8x.',
    chambers: [
      {
        id: 'gm-buffon-c1',
        chamberNumber: 1,
        chamberTitle: 'Why Naive P = 2L / (πT) Breaks on Long Needles',
        dimensionLabel: 'Geometric Probability & Purpose',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In `martino_hw3.ipynb`, a needle of length $L$ is dropped onto parallel plank lines spaced $T$ apart. By symmetry, midpoint distance $X \\sim U(0, T/2)$ and acute angle $\\Theta \\sim U(0, \\pi/2)$ are independent, and a crossing occurs iff $X \\le \\frac{L}{2}\\sin\\Theta$.',
        questionLatex:
          'Why can’t the classic short-needle formula $P = \\frac{2L}{\\pi T}$ hold when $L > T$ (for example, $L = 10, T = 5$), and what physical phenomenon changes at the critical angle $\\theta_c = \\arcsin(T/L)$?',
        clueLatex:
          'Plug $L=10, T=5$ into $\\frac{2L}{\\pi T} = \\frac{4}{\\pi} \\approx 1.273 > 1$! Look at the upper bound of $X \\in [0, T/2]$ when $\\frac{L}{2}\\sin\\theta > T/2$.',
        optionsLatex: [
          'For $L=10, T=5$, $\\frac{2L}{\\pi T} \\approx 1.273$ violates probability axiom $P \\le 1$; geometrically, once $\\theta \\ge \\theta_c = \\arcsin(T/L)$, projected half-length $\\frac{L}{2}\\sin\\theta$ exceeds the maximum possible midpoint distance $T/2$, capping conditional crossing probability at $1$!',
          'When $L > T$, the needle bends so its crossing probability drops to zero.',
          'Above $\\theta_c = \\arcsin(T/L)$, $X$ and $\\Theta$ become negatively correlated.',
          'SymPy can only integrate polynomials, so $L > T$ has no closed form.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Recognizing $\\min\\!\\left(\\frac{L}{2}\\sin\\theta, \\frac{T}{2}\\right)$ and splitting the integral at $\\theta_c = \\arcsin(T/L)$ was the centerpiece strength of your original SymPy notebook ($P(10,5) = 0.837248$).',
          'Crossing probability increases monotonically toward $1$ as $L/T \\to \\infty$.',
          'Drop position $X$ and orientation $\\Theta$ remain independent; it is the *integration ceiling* $\\min(\\frac{L}{2}\\sin\\theta, \\frac{T}{2})$ that saturates at $T/2$.',
          'Your Cell #5 derived the exact closed-form elementary expression using $\\sqrt{1 - (T/L)^2}$ and $\\arcsin(T/L)$!',
        ],
        proofEquationLatex:
          'P(L, T) = \\frac{4}{\\pi T}\\left[\\int_{0}^{\\arcsin(T/L)} \\frac{L}{2}\\sin\\theta\\,d\\theta + \\int_{\\arcsin(T/L)}^{\\pi/2} \\frac{T}{2}\\,d\\theta\\right] \\quad (L > T)',
        takeawayLatex:
          'Always check boundary support constraints before integrating joint densities: capping $x \\le T/2$ turns an impossible $P > 1$ extrapolation into an exact bounded law.',
      },
      {
        id: 'gm-buffon-c2',
        chamberNumber: 2,
        chamberTitle: 'Halton Quasi-Monte Carlo vs. Pseudo-Random Clumping',
        dimensionLabel: 'From-Scratch Simulation & Discrepancy',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'Standard pseudo-random draws `np.random.uniform` converge as $\\mathcal{O}(N^{-1/2})$—meaning $10\\times$ higher $\\pi$ accuracy costs $100\\times$ more throws! The revamped simulator replaces uniform RNG loops with a 2D Halton sequence (radical-inverse base $2$ for $X$, base $3$ for $\\Theta$) plus Antithetic Variates.',
        questionLatex:
          'Why do coprime Halton radical-inverse bases $(2, 3)$ and antithetic angle pairing $(\\theta,\\; \\frac{\\pi}{2} - \\theta)$ cut $\\pi$ estimation error nearly $8\\times$ at $N = 2{,}500$?',
        clueLatex:
          'Recall the Koksma–Hlawka error bound $\\mathcal{O}((\\log N)^d / N)$ for low star-discrepancy point sets, and check $\\text{Cov}(\\sin\\theta, \\sin(\\frac{\\pi}{2}-\\theta))$ on $[0, \\pi/2]$!',
        optionsLatex: [
          'Halton sequences recursively subdivide $[0,1]^2$ to eliminate random clusters/voids (accelerating error toward $\\mathcal{O}((\\log N)^2/N)$), while pairing increasing $\\sin\\theta$ with decreasing $\\sin(\\frac{\\pi}{2}-\\theta) = \\cos\\theta$ induces negative covariance $\\text{Cov}(Z_1, Z_2) < 0$ that cancels sampling variance.',
          'Base 2 and Base 3 are used only so every angle $\\theta$ equals either $30^\\circ$ or $60^\\circ$.',
          'Antithetic variates work by doubling positive covariance $\\text{Cov}(Z_1, Z_2) > 0$.',
          'Quasi-Monte Carlo alters the analytic value of $\\pi$ to $22/7$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! Low star-discrepancy space filling + negative-covariance antithetic pairing is quantitative simulation engineering at its finest.',
          'Radical-inverse Halton points densely fill the entire continuous square $[0,1]^2$ as $N$ grows.',
          '$\\text{Var}((Z_1 + Z_2)/2) = \\frac{1}{4}(\\text{Var}(Z_1)+\\text{Var}(Z_2)+2\\,\\text{Cov}(Z_1,Z_2))$ shrinks below $\\text{Var}(Z)/2$ specifically because $\\text{Cov}(Z_1, Z_2) < 0$!',
          'Both estimators are consistent for true $\\pi = 3.14159265\\dots$; QMC dramatically shrinks finite-sample RMSE.',
        ],
        proofEquationLatex:
          '\\left|\\frac{1}{N}\\sum_{n=1}^{N} f(u_n) - \\int_{[0,1]^2} f(u)\\,du\\right| \\le V_{\\text{HK}}(f)\\, D_N^*(u_1,\\dots,u_N) = \\mathcal{O}\\!\\left(\\frac{(\\log N)^2}{N}\\right)',
        takeawayLatex:
          'For low-dimensional integrals ($d = 2$ here), Low-Discrepancy Quasi-Monte Carlo turns sluggish $N^{-0.5}$ convergence into near-$N^{-1}$ precision with vectorized microsecond speed.',
      },
      {
        id: 'gm-buffon-c3',
        chamberNumber: 3,
        chamberTitle: 'Delta-Method Asymptotic Variance of π̂',
        dimensionLabel: 'First-Principles Asymptotic Statistics',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'In the short-needle regime ($r = L/T \\le 1$), we invert empirical crossing rate $\\hat{P} = K/N$ via $g(\\hat{P}) = \\hat{\\pi} = \\frac{2r}{\\hat{P}}$. Since $\\hat{P}$ has binomial variance $\\frac{P(1-P)}{N}$, how does error propagate through the non-linear reciprocal $1/\\hat{P}$?',
        questionLatex:
          'Applying the first-order Delta Method $\\text{Var}(g(\\hat{P})) \\approx [g\'(P)]^2 \\text{Var}(\\hat{P})$, what is the asymptotic variance of $\\hat{\\pi}$ for $0 < r \\le 1$?',
        clueLatex:
          'Differentiate $g(P) = 2r / P$ to get $g\'(P) = -2r / P^2$, multiply $[g\'(P)]^2$ by $P(1-P)/N$, and substitute $P = 2r/\\pi$.',
        optionsLatex: [
          '$\\text{Var}(\\hat{\\pi}) \\approx \\left(-\\frac{2r}{P^2}\\right)^2 \\frac{P(1-P)}{N} = \\frac{\\pi^2}{N}\\left(\\frac{\\pi}{2r} - 1\\right)$, which shrinks monotonically as $r = L/T$ increases toward $1$!',
          '$\\text{Var}(\\hat{\\pi}) = \\frac{P(1-P)}{N}$, which is minimized by making the needle infinitesimally short ($r \\to 0$).',
          '$\\text{Var}(\\hat{\\pi})$ is independent of $N$ and $r$.',
          '$g\'(P) = +2r P^2$, so variance grows as $r \\to 1$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Flawless calculus! Watch how $(2r)^2 / P^3 = (2r)^2 / (2r/\\pi)^3 = \\pi^3 / (2r)$ simplifies straight into $\\frac{\\pi^2}{N}(\\frac{\\pi}{2r} - 1)$!',
          'As $r \\to 0$, $P \\to 0$, so $1/P^3$ blows up! Tiny needles almost never cross lines, making $\\hat{\\pi} = 2r/\\hat{P}$ wildly noisy.',
          'Variance scales inversely with throws $1/N$ and strongly depends on aspect ratio $r = L/T$.',
          'The derivative of $2r P^{-1}$ with respect to $P$ is $-2r P^{-2}$, not $+2r P^2$.',
        ],
        proofEquationLatex:
          '\\text{SE}(\\hat{\\pi}) \\approx \\frac{\\pi}{\\sqrt{N}}\\sqrt{\\frac{\\pi}{2r} - 1} \\quad (0 < r \\le 1)',
        takeawayLatex:
          'The Delta Method translates binomial count uncertainty directly into parameter uncertainty—giving exact 95% confidence bands around $\\hat{\\pi}$ and proving why tiny needles ($r \\ll 1$) starve Fisher information.',
      },
      {
        id: 'gm-buffon-c4',
        chamberNumber: 4,
        chamberTitle: 'Optimal Experimental Design: Choosing L / T',
        dimensionLabel: 'Statistical Tradeoffs & Inversion Conditioning',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'We just saw $r \\ll 1$ gives terrible variance because crossings are too rare ($P \\to 0$). In Cell #16 of `martino_hw3.ipynb`, you also swept very long needles up to $r = L/T = 11.0$ (test $L/T$ in the Live Lab!).',
        questionLatex:
          'Why shouldn’t we make the needle arbitrarily long ($r = L/T \\gg 1$, e.g. $r = 15$) when estimating $\\pi$ from single-crossing indicator throws, and why is $r \\in [1.0, 1.35]$ the sweet spot?',
        clueLatex:
          'As $r \\to \\infty$, $P(r) \\to 1$ and the curve $P(r)$ flattens out. What happens to the inverse Jacobian $|d\\pi / dP|$ when $P$ is flat near $1.0$?',
        optionsLatex: [
          'When $r \\gg 1$, almost every needle crosses ($P \\to 1$), flattening sensitivity $|\\partial P / \\partial \\pi| \\to 0$ so small binomial jitter explodes $|\\partial \\pi / \\partial P|$ during inversion; $r \\in [1.0, 1.35]$ balances high crossing signal against steep $\\pi$ sensitivity!',
          'Needles with $r > 1.35$ have $P(r) = 0$.',
          'Halton sequences cannot generate points when $L > T$.',
          'At $r = 15$, $\\arcsin(1/r)$ is undefined.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Both extremes ($P \\to 0$ for tiny $r$ and $P \\to 1$ saturation for huge $r$) suffer from ill-conditioned inversion; $r \\approx 1.0\\text{--}1.35$ maximizes Fisher information per binary throw.',
          'For $r > 1.35$, $P(r)$ approaches $1$, not $0$.',
          'Halton sequences sample $(u_1, u_2) \\in [0,1]^2$ regardless of physical constants $L$ and $T$.',
          'For $r = 15$, $1/r = 1/15 \\in [-1, 1]$, so $\\arcsin(1/15) \\approx 0.0667\\text{ rad}$ is completely well-defined.',
        ],
        proofEquationLatex:
          '\\text{Var}(\\hat{\\pi}) \\approx \\left|\\frac{\\partial P}{\\partial \\pi}\\right|^{-2} \\frac{P(1-P)}{N} \\;\\xrightarrow{r \\to 0 \\text{ or } r \\to \\infty}\\; \\infty',
        takeawayLatex:
          'Optimal experimental design maximizes Fisher Information $I(\\pi) = \\frac{(\\partial P/\\partial \\pi)^2}{P(1-P)}$—proving mathematically why $L \\approx 1.0\\text{--}1.35\\, T$ gets the most information out of every simulated throw.',
      },
    ],
  },

  // ==========================================================================
  // 6. NEURAL NETWORK 2D BOUNDARY + SENTIMENT NLP
  // ==========================================================================
  'neural-boundary-sentiment': {
    projectSlug: 'neural-boundary-sentiment',
    portalShortName: 'Neural & Sentiment',
    portalGlyph: 'φ(x)',
    realmSubtitle: 'Quadratic Feature Lifting, Negation Bigrams & Calibration',
    architectSynthesis:
      'You unified geometric feature engineering (lifting 2D conics onto 5D linear hyperplanes to shrink MLP parameters by 95%) with negation-aware sparse bigram NLP and Softmax temperature calibration.',
    chambers: [
      {
        id: 'gm-nn-c1',
        chamberNumber: 1,
        chamberTitle: 'Minimum Description Length & Architectural Parsimony',
        dimensionLabel: 'Project Purpose & Model Selection',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In Part A of `martino_final_project.ipynb`, you swept first-layer widths $[3, 9, 27, 81, 243]$ on a 3-class non-linear 2D dataset and then engineered explicit polynomial features $x_3 = x_1^2,\\; x_4 = x_2^2,\\; x_5 = x_1 x_2$.',
        questionLatex:
          'When a 63-parameter lifted network matches the validation accuracy of a 1,303-parameter raw-coordinate MLP, why does statistical learning theory (Occam’s Razor / BIC) strongly prefer the 63-parameter model?',
        clueLatex:
          'Consider estimation variance, VC dimension / Rademacher complexity on finite samples, and interpretability of decision boundaries.',
        optionsLatex: [
          'Matching empirical cross-entropy with $95\\%$ fewer parameters drastically lowers hypothesis-space complexity (BIC penalty $k \\ln N$) and generalization variance, avoiding jagged piecewise-linear ReLU memorization of boundary noise.',
          'Networks with more than 1,000 parameters cannot use Softmax output layers.',
          'Smaller parameter counts guarantee zero training loss on random labels.',
          'BIC always selects the model with the largest number of weights $k$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Inductive bias aligned with the true geometry lets a compact model generalize smoothly where an overparameterized raw MLP fits jagged facets to noise.',
          'Softmax works identically regardless of hidden-layer parameter count.',
          'Low-capacity models *resist* memorizing random labels—which is why their generalization gap stays tight!',
          '$\\text{BIC} = 2\\,\\text{NLL} + k\\ln N$ explicitly *penalizes* excess parameter count $k$.',
        ],
        proofEquationLatex:
          '\\text{BIC} = -2 \\sum_{i=1}^{N} \\ln \\hat{p}_{y_i}(x_i) + k \\ln N',
        takeawayLatex:
          'Encoding known domain geometry into features $\\phi(x)$ replaces brute-force hidden-layer width with clean, low-variance parsimony.',
      },
      {
        id: 'gm-nn-c2',
        chamberNumber: 2,
        chamberTitle: 'Why Stopwords & Unigrams Broke "Not Good" + Sparse CSR Memory',
        dimensionLabel: 'NLP Pipeline Audit & Engineering',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'In Part B (3-class Twitter sentiment), the original preprocessing removed standard NLTK English stopwords on unigram TF-IDF and called `X_test_tfidf.toarray()`. The revamp uses negation-scope `(1, 2)`-grams in sparse CSR matrices.',
        questionLatex:
          'What two bugs occur when you strip standard NLTK stopwords on unigram TF-IDF and call `.toarray()` on a $35{,}000$-feature tweet matrix?',
        clueLatex:
          'Check whether `"not"`, `"no"`, and `"never"` are inside NLTK’s default stopword list! And calculate memory for $50{,}000 \\times 35{,}000 \\times 8$ bytes dense vs. ~12 non-zero tokens per tweet.',
        optionsLatex: [
          'NLTK stopwords delete `"not"`/`"never"`, turning `"not good"` into `"good"` (flipping sentiment polarity!), while `.toarray()` materializes $>10\\text{ GB}$ of dense float64 zeros instead of $\\sim 15\\text{ MB}$ of sparse CSR non-zeros.',
          'NLTK stopwords delete nouns like `"flight"` and `"hotel"` while keeping `"not"`.',
          'Sparse CSR matrices change the dot product $w^\\top x$ compared to dense arrays.',
          'Bigrams `(1, 2)` reduce vocabulary size below $10$ tokens.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Bullseye! Preserving negation operators (`not_good`, `NOT_helpful`) raised negated-tweet accuracy from 38% to 93% while keeping memory tiny in CSR format.',
          'Default stopword lists keep domain nouns and strip function words—unfortunately including polarity inverters `"not"`, `"no"`, `"nor"`, `"don\'t"`!',
          'Sparse CSR matrix-vector multiplication computes the exact same mathematical inner product $w^\\top x$ in $\\mathcal{O}(\\text{nnz})$ time.',
          'Adding `(1, 2)`-grams expands candidate phrase features capped cleanly by `max_features=35_000`.',
        ],
        proofEquationLatex:
          '\\text{"not happy"} \\xrightarrow{\\text{NLTK stopword strip}} \\text{"happy"} \\;(\\text{Polarity Flip!}) \\quad\\text{vs.}\\quad \\texttt{NOT\\_happy} \\in \\mathbb{R}^{|V|}_{\\text{CSR}}',
        takeawayLatex:
          'Never apply generic stopword lists blindly to sentiment tasks: linguistic operators like `"not"` invert vector semantics and must be bound to their scope via bigrams or negation tagging.',
      },
      {
        id: 'gm-nn-c3',
        chamberNumber: 3,
        chamberTitle: 'Conic Lifting to R⁵ & The Softmax Cross-Entropy Gradient',
        dimensionLabel: 'First-Principles Geometry & Calculus',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'Consider an elliptical boundary $A x_1^2 + B x_1 x_2 + C x_2^2 + D x_1 + E x_2 + F = 0$ in $\\mathbb{R}^2$, lifted via $\\phi(x) = [x_1, x_2, x_1^2, x_2^2, x_1 x_2]^\\top \\in \\mathbb{R}^5$, trained with Softmax $\\hat{p}_k = \\frac{e^{z_k/T}}{\\sum_j e^{z_j/T}}$ and Cross-Entropy $\\mathcal{L} = -\\sum_k y_k \\ln \\hat{p}_k$.',
        questionLatex:
          'Why can a *single* linear hyperplane separate any ellipse or hyperbola after lifting to $\\phi(x) \\in \\mathbb{R}^5$, and what is the exact gradient $\\frac{\\partial \\mathcal{L}}{\\partial z_k}$ with respect to logit $z_k$?',
        clueLatex:
          'Write the conic equation as an inner product $w^\\top \\phi(x) + F = 0$, and differentiate $-\\ln(e^{z_y/T} / \\sum_j e^{z_j/T})$ with respect to $z_k$!',
        optionsLatex: [
          'Every degree-2 conic in $\\mathbb{R}^2$ is strictly linear ($w^\\top \\phi(x) + F = 0$) in $\\mathbb{R}^5$ where $w = [D, E, A, C, B]^\\top$; and by log-sum-exp differentiation, $\\frac{\\partial \\mathcal{L}}{\\partial z_k} = \\frac{1}{T}(\\hat{p}_k - y_k)$ (avoiding sigmoid saturation slowdown!).',
          'Conic sections require degree-5 monomials $x_1^5$ to become linear.',
          'The Softmax + Cross-Entropy logit gradient is $(\\hat{p}_k - y_k)\\,\\hat{p}_k(1 - \\hat{p}_k)$, which vanishes when $\\hat{p}_k \\approx 0$ on wrong confident predictions.',
          'Lifting to $\\mathbb{R}^5$ makes Softmax probabilities sum to $5.0$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Pure mathematical elegance! Both the conic-to-hyperplane isomorphism in $\\mathbb{R}^5$ and the clean $(\\hat{p}_k - y_k)/T$ gradient cancellation are spot on.',
          'Ellipses, circles, parabolas, and hyperbolas are all quadratic (degree 2) curves spanned completely by $\\{x_1, x_2, x_1^2, x_2^2, x_1 x_2\\}$.',
          'That extra $\\hat{p}_k(1-\\hat{p}_k)$ factor appears if you pair Softmax with *MSE* loss—Cross-Entropy’s $\\ln \\hat{p}_k$ cancels it out so confident mistakes get strong linear corrective gradients!',
          'Softmax normalizes by $\\sum_{j=1}^K e^{z_j/T}$, so $\\sum_{k=1}^K \\hat{p}_k = 1$ regardless of input dimension.',
        ],
        proofEquationLatex:
          'w^\\top \\phi(x) + F = D x_1 + E x_2 + A x_1^2 + C x_2^2 + B x_1 x_2 + F = 0, \\qquad \\frac{\\partial \\mathcal{L}}{\\partial z_k} = \\frac{1}{T}(\\hat{p}_k - y_k)',
        takeawayLatex:
          'Pairing Cross-Entropy with Softmax cancels exponential Jacobian factors into $(\\hat{p}_k - y_k)/T$, while quadratic feature lifting turns curved 2D manifolds into linearly separable half-spaces.',
      },
      {
        id: 'gm-nn-c4',
        chamberNumber: 4,
        chamberTitle: 'Post-Hoc Softmax Temperature Scaling (T > 1)',
        dimensionLabel: 'Probability Calibration & Uncertainty',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'Modern ReLU MLPs trained on sparse text often become overconfident (predicting $97\\%$ probability on tweets where empirical accuracy is $81\\%$, giving Expected Calibration Error $\\text{ECE} = 0.114$). Fitting scalar temperature $T = 1.35$ on a validation split cut ECE to $0.024$.',
        questionLatex:
          'How does dividing logits by $T = 1.35 > 1$ inside Softmax affect (1) output probability entropy/confidence and (2) the classifier’s top-1 predicted class accuracy?',
        clueLatex:
          'Since $T > 0$ scales every logit $z_1, z_2, z_3$ by the same positive factor $1/T$, does $\\arg\\max_k (z_k / T)$ ever differ from $\\arg\\max_k z_k$?',
        optionsLatex: [
          'Dividing by $T > 1$ softens overconfident probability spikes toward higher entropy (aligning confidence with true empirical accuracy) while leaving $\\arg\\max_k (z_k / T) = \\arg\\max_k z_k$—and therefore top-1 classification accuracy—$100\\%$ unchanged!',
          'Setting $T = 1.35$ flips Positive predictions into Negative predictions.',
          'As $T \\to \\infty$, Softmax outputs converge to deterministic one-hot vectors $[1, 0, 0]$.',
          'Temperature scaling must be fitted on the test set labels to prevent overfitting.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Monotonic positive scaling preserves argmax ordering identically while calibrating probability reliability (4.7x lower ECE).',
          'Positive scaling $z_k / 1.35$ cannot reverse inequalities $z_a > z_b \\iff z_a/1.35 > z_b/1.35$.',
          'That’s the $T \\to 0^+$ limit! As $T \\to \\infty$, $z_k/T \\to 0$ so Softmax approaches the uniform maximum-entropy distribution $[1/K, \\dots, 1/K]$.',
          '$T$ is a 1-parameter post-hoc calibrator fitted strictly on a held-out *validation* split, never test labels.',
        ],
        proofEquationLatex:
          '\\arg\\max_{k} \\frac{z_k}{T} = \\arg\\max_{k} z_k \\;\\;(\\forall\\, T > 0), \\qquad \\lim_{T \\to \\infty} \\frac{e^{z_k/T}}{\\sum_{j=1}^K e^{z_j/T}} = \\frac{1}{K}',
        takeawayLatex:
          'Single-parameter Temperature Scaling ($T > 1$) is the cleanest way to turn raw neural logits into trustworthy probabilities for downstream triage without risking a single point of top-1 accuracy.',
      },
    ],
  },

  // ==========================================================================
  // 7. MNIST CLASSIFICATION — MINKOWSKI SPACES & MANIFOLD CLUSTERING
  // ==========================================================================
  'mnist-minkowski-manifolds': {
    projectSlug: 'mnist-minkowski-manifolds',
    portalShortName: 'MNIST Geometry',
    portalGlyph: 'L_p',
    realmSubtitle: '784-D Minkowski Metrics, Bagging Variance & Manifold Clustering',
    architectSynthesis:
      'In 784-dimensional pixel space, you explained why 2D-PCA collapsed 8 of 10 digit clusters to 24–37% purity, proved Random Forest’s variance reduction over single trees, and lifted KNN/clustering accuracy with PCA-50 distance weighting and UMAP + GMM.',
    chambers: [
      {
        id: 'gm-mnist-c1',
        chamberNumber: 1,
        chamberTitle: 'Why 2D-PCA Collapsed 8 of 10 Digit Clusters',
        dimensionLabel: 'Dimensionality Reduction Audit',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In Cells 13–15 of `martino_hw4.ipynb`, projecting $28 \\times 28 = 784$-pixel digits down to `PCA(n_components=2)` before `KMeans(n_clusters=10)` yielded $83\\%\\text{--}89\\%$ purity on two clusters (`0` and `1`), yet only $24\\%\\text{--}37\\%$ purity across the remaining eight clusters!',
        questionLatex:
          'What geometric property of MNIST’s eigenspectrum caused `0` and `1` to separate cleanly in 2D PCA while `3, 4, 5, 7, 8, 9` piled on top of each other?',
        clueLatex:
          'Check how much total variance PC1 + PC2 explain in 784-D MNIST ($\\sim 17\\%$) and what global visual traits PC1 (total ink / loop width) and PC2 (stroke slant) represent!',
        optionsLatex: [
          'PC1 + PC2 capture only $\\sim 17\\%$ of 784-D variance (overall ink width and slant)—isolating extreme shapes (`0` wide loop vs. `1` thin vertical bar) while discarding $83\\%$ of local crossbar/loop subspace energy needed to separate `4, 7, 9` and `3, 5, 8`!',
          '`KMeans(n_clusters=10)` ignores 8 of its 10 centroids whenever input dimension is 2.',
          '2D PCA preserves $99.9\\%$ of pairwise Euclidean distances in 784-D MNIST.',
          'Digits `2` through `9` have identical pixel values in raw 784-D space.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! You solved the exact puzzle from your HW4 notebook output: 2 linear axes capture global ink mass and slant (`0` vs `1`), crushing the higher-order topological strokes.',
          'K-Means updates all 10 centroids actively, but on a flat 2D pancake where 8 digit classes overlap, Voronoi cells inevitably slice across mixed digit clouds.',
          'With 83% residual variance dropped, 2D PCA severely foreshortens distances orthogonal to the top-2 eigenplane.',
          'In 50-D PCA or UMAP space they separate cleanly (>86–97% accuracy/purity)!',
        ],
        proofEquationLatex:
          '\\frac{\\lambda_1 + \\lambda_2}{\\sum_{j=1}^{784} \\lambda_j} \\approx 0.168 \\implies 83.2\\% \\text{ digit-discriminating variance discarded}',
        takeawayLatex:
          'Never conflate a *2D visualization projection* with a *clustering representation*: retain ~83–90% spectral energy (`PCA-50`) or unfold curved manifolds (`UMAP-10` + `GMM`) before clustering.',
      },
      {
        id: 'gm-mnist-c2',
        chamberNumber: 2,
        chamberTitle: 'PCA-50 Whitened Subspace + Inverse-Distance Weighted KNN',
        dimensionLabel: 'Algorithmic Upgrade & Computational Complexity',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'Raw 784-D uniform-vote KNN (`K=5`) achieved $0.91$ $F_1$ on detecting `9`s (`4` and `7` look dangerously close to `9`!), while scanning all $784$ coordinates per training image. Upgrading to `PCA(50)` + inverse-distance weights $w_i = 1 / d_p(x, x_i)$ raised $F_1$ to $0.968$ at $15.6\\times$ lower query cost.',
        questionLatex:
          'How do `PCA(50)` and inverse-distance voting $w_i = d_p(x, x_i)^{-1}$ work together to sharpen boundary decisions between `9`, `4`, and `7`?',
        clueLatex:
          'Consider border-pixel jitter in components $51\\dots 784$, query cost $\\mathcal{O}(N \\cdot D)$, and what happens in a $K=4$ neighborhood when 2 neighbors are very close `9`s ($d=1.1$) and 2 are distant `4`s ($d=3.8$).',
        optionsLatex: [
          '`PCA(50)` strips high-frequency pixel jitter ($51\\dots 784$) and cuts distance compute from $\\mathcal{O}(784 N) \\to \\mathcal{O}(50 N)$, while $1/d_p$ weighting lets close `9` prototypes outweigh distant boundary `4`/`7` neighbors instead of deadlocking in a $2$–$2$ uniform tie!',
          '`PCA(50)` increases dimension from $784$ to $50{,}000$.',
          'Inverse-distance weighting gives the *farthest* neighbor the largest vote.',
          'Uniform voting is invariant to $K$ and never experiences ties.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! Denoising + 15.6x faster subspace search + distance-decayed voting eliminates tie jitter right on the `4`/`7`/`9` margin.',
          '`PCA(50)` compresses 784 pixel dimensions down to 50 orthogonal principal axes.',
          '$w_i = 1 / (d_p(x, x_i) + \\varepsilon)$ gives *closer* neighbors (smaller $d_p$) *larger* vote weight.',
          'Even $K$ values (`K=4`) or multi-class neighborhoods tie frequently under uniform $1/K$ weights.',
        ],
        proofEquationLatex:
          '\\hat{y}(x) = \\arg\\max_{c} \\sum_{i \\in \\mathcal{N}_K(x)} \\frac{\\mathbb{I}(y_i = c)}{d_p(x, x_i) + \\varepsilon}',
        takeawayLatex:
          'Subspace denoising (`PCA-50`) paired with inverse-distance KNN delivers both massive latency savings and smooth local probability interpolation.',
      },
      {
        id: 'gm-mnist-c3',
        chamberNumber: 3,
        chamberTitle: 'Minkowski Lp Norms & Random Forest Variance Decomposition',
        dimensionLabel: 'First-Principles Metric & Ensemble Theory',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'In `martino_hw4.ipynb`, you tested Minkowski distances $d_p(x,y) = (\\sum_{j=1}^{784} |x_j - y_j|^p)^{1/p}$ for $p \\in \\{1, 2, 3\\}$, and watched Random Forest jump Decision Tree precision from $0.81 \\to 0.97$.',
        questionLatex:
          'What happens to Minkowski distance $d_p(x, y)$ as $p \\to \\infty$ on slightly shifted handwritten strokes, and how does Random Forest’s variance formula $\\text{Var}(\\bar{T}) = \\rho\\sigma^2 + \\frac{1-\\rho}{B}\\sigma^2$ explain why feature subsampling (`max_features = sqrt(784) = 28`) is essential?',
        clueLatex:
          'Check $\\lim_{p \\to \\infty} (\\sum |x_j - y_j|^p)^{1/p} = \\max_j |x_j - y_j|$, and inspect the $\\rho\\sigma^2$ floor in $\\rho\\sigma^2 + \\frac{1-\\rho}{B}\\sigma^2$ even when $B \\to \\infty$ trees!',
        optionsLatex: [
          'As $p$ grows toward $\\infty$ ($L_\\infty$), $d_p$ becomes dominated by the single worst-aligned pixel difference (brittle to 1-pixel stroke shifts); in Random Forests, $B \\to \\infty$ kills $\\frac{1-\\rho}{B}\\sigma^2$, so subsampling $\\sqrt{D}=28$ pixels per split is required to shrink inter-tree correlation $\\rho$ and lower the $\\rho\\sigma^2$ floor!',
          'As $p \\to \\infty$, $d_p(x, y)$ averages all 784 pixels equally with zero sensitivity to outliers.',
          'Adding more trees ($B \\to \\infty$) drives $\\rho\\sigma^2 + \\frac{1-\\rho}{B}\\sigma^2$ to $0$ even when all trees are identical ($\\rho = 1$).',
          'Random Forest works by increasing individual tree bias while setting $\\sigma^2 = \\infty$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Bravo! You connected high-dimensional $L_p$ norm sensitivity AND the exact two-term ensemble variance floor $\\rho\\sigma^2$.',
          'Equal linear summation across coordinates is $p = 1$ (Manhattan $L_1$); $p \\to \\infty$ is the Chebyshev maximum single-coordinate difference.',
          'Plug $\\rho = 1$ into $\\rho\\sigma^2 + \\frac{1-\\rho}{B}\\sigma^2$: you get $\\sigma^2$ regardless of $B$! Decorrelating trees ($\\rho < 1$) via feature subsampling is what makes bagging + random subspaces shine.',
          'Each unpruned tree keeps low bias and finite variance $\\sigma^2$; averaging decorrelated trees slashes ensemble variance.',
        ],
        proofEquationLatex:
          '\\lim_{p \\to \\infty} \\left(\\sum_{j=1}^{D} |x_j - y_j|^p\\right)^{1/p} = \\max_{1 \\le j \\le D} |x_j - y_j|, \\qquad \\text{Var}(\\bar{T}) = \\rho\\sigma^2 + \\frac{1 - \\rho}{B}\\sigma^2',
        takeawayLatex:
          'Moderate norms ($p \\in \\{1, 2\\}$) aggregate evidence robustly across all 784 pixels, while random feature subspaces shrink $\\rho$ to break the ensemble variance floor.',
      },
      {
        id: 'gm-mnist-c4',
        chamberNumber: 4,
        chamberTitle: 'UMAP + Full-Covariance GMM vs. Spherical K-Means',
        dimensionLabel: 'Manifold Geometry & Clustering Assumptions',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'Replacing `PCA(2) + KMeans(10)` with non-linear manifold embedding (`UMAP-10`) + Gaussian Mixture Models (`GMM`, full covariance $\\Sigma_k$) nearly doubled unsupervised 10-digit purity ($43.9\\% \\to 86.4\\%$).',
        questionLatex:
          'Even on a rich embedding, what implicit geometric shape does standard K-Means impose on every digit cluster that full-covariance Expectation-Maximization (`GMM`) relaxes?',
        clueLatex:
          'Compare K-Means’ isotropic distance $\\|z - \\mu_k\\|_2^2$ against GMM’s Mahalanobis exponent $(z - \\mu_k)^\\top \\Sigma_k^{-1} (z - \\mu_k)$!',
        optionsLatex: [
          'K-Means implicitly assumes equal-radius, equal-prior *spherical* clusters ($\\Sigma_k = \\sigma^2 I$), whereas full-covariance GMM fits elongated, tilted *ellipsoids* $\\Sigma_k$ with soft posterior responsibilities $\\gamma_{ik}$—matching stretched digit stroke variations!',
          'K-Means requires knowing ground-truth digit labels $y$, whereas GMM is unsupervised.',
          'Full-covariance GMM forces every cluster to have zero variance along every axis.',
          'UMAP is a strictly linear matrix multiplication identical to 2D PCA.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Standard K-Means is the hard-assignment $\\sigma^2 \\to 0$ limit of an isotropic GMM ($\\Sigma_k = \\sigma^2 I$); allowing full $\\Sigma_k$ captures tilted, anisotropic digit manifolds.',
          'Both K-Means and EM Gaussian Mixture Models are completely unsupervised.',
          'Full-covariance $\\Sigma_k$ estimates positive-definite directional variances and cross-axis covariances (regularized by `reg_covar`).',
          'UMAP optimizes a non-linear fuzzy simplicial neighbor graph, unfolding curved stroke-slant trajectories that linear PCA pancakes together.',
        ],
        proofEquationLatex:
          '\\mathcal{N}(z \\mid \\mu_k, \\Sigma_k) \\propto |\\Sigma_k|^{-1/2} \\exp\\!\\left(-\\frac{1}{2}(z - \\mu_k)^\\top \\Sigma_k^{-1}(z - \\mu_k)\\right)',
        takeawayLatex:
          'Matching cluster geometry (non-linear UMAP neighborhoods + anisotropic Mahalanobis covariances $\\Sigma_k$) doubles unsupervised digit discovery purity.',
      },
    ],
  },

  // ==========================================================================
  // 8. RESUME VECTOR MATCHER — CORPUS-PRIOR TF-IDF & ATTRIBUTION
  // ==========================================================================
  'resume-vector-matcher': {
    projectSlug: 'resume-vector-matcher',
    portalShortName: 'Resume Matcher',
    portalGlyph: 'cos θ',
    realmSubtitle: 'The N = 2 IDF Paradox, Sublinear TF & Skill Vector Attribution',
    architectSynthesis:
      'Connected directly to mohamedmartino.com, you uncovered and proved the N = 2 TF-IDF inversion paradox in app.py, replacing 2-document unigrams with corpus-prior IDFs, sublinear 1 + ln(tf) damping, (1,2)-gram technical phrases, and exact per-skill Δcos(θ) attribution.',
    chambers: [
      {
        id: 'gm-resume-c1',
        chamberNumber: 1,
        chamberTitle: 'From Opaque Scalar Score to Actionable Skill Attribution',
        dimensionLabel: 'Project Purpose & Interpretability',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'Originally, `resume_matcher/app.py` printed a single raw cosine similarity float (e.g., `0.31`) between a candidate resume and a pasted job description.',
        questionLatex:
          'Why is a single uncalibrated cosine float unhelpful for career decision-making, and how does decomposing $\\cos\\theta = \\sum_{t \\in R \\cap J} \\tilde{u}_t \\tilde{v}_t$ transform the tool’s utility?',
        clueLatex:
          'Since $\\tilde{u} = u/\\|u\\|_2$ and $\\tilde{v} = v/\\|v\\|_2$ are unit vectors, notice that $\\cos\\theta$ is literally an *additive sum* of per-term contributions!',
        optionsLatex: [
          'Because $\\cos\\theta = \\sum_t \\tilde{u}_t \\tilde{v}_t$ is strictly additive across vocabulary terms, decomposing it reveals the exact $\\Delta\\cos\\theta$ earned by each matched skill (`Databricks`, `XGBoost`) and ranks missing JD requirements by their counterfactual lift!',
          'Cosine similarity cannot exceed $0.50$ on text documents.',
          'Unit-vector inner products are non-additive and require black-box Monte Carlo approximation to explain.',
          'A single scalar automatically tells the candidate which multi-word skills were missing.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Turning a black-box scalar into exact additive feature attributions + counterfactual gap lift makes the matcher genuinely actionable.',
          'For non-negative TF-IDF vectors, $\\cos\\theta$ spans the full interval $[0, 1]$ (reaching $1.0$ on proportional term profiles).',
          'Linear inner products decompose term-by-term with zero approximation error: $c_t = \\tilde{u}_t \\tilde{v}_t$.',
          'A single scalar hides both *what matched* and *which missing phrase* carries the highest JD weight.',
        ],
        proofEquationLatex:
          '\\cos\\theta(u, v) = \\frac{u^\\top v}{\\|u\\|_2 \\|v\\|_2} = \\sum_{t \\in R \\cap J} \\underbrace{\\left(\\frac{u_t}{\\|u\\|_2}\\right)\\left(\\frac{v_t}{\\|v\\|_2}\\right)}_{\\text{Exact Skill Contribution } c_t}',
        takeawayLatex:
          'Linear vector-space retrieval models have exact, closed-form feature attribution built directly into their inner-product geometry.',
      },
      {
        id: 'gm-resume-c2',
        chamberNumber: 2,
        chamberTitle: 'Proof of the N = 2 TF-IDF Inversion Paradox',
        dimensionLabel: 'From-Scratch Code Audit & Proof',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'In `app.py` (lines 53–55), `TfidfVectorizer().fit_transform([resume_text, job_desc_text])` fitted scikit-learn’s smoothed IDF $\\text{idf}(t) = \\ln\\!\\left(\\frac{1 + N}{1 + \\text{df}(t)}\\right) + 1$ on just $N = 2$ documents!',
        questionLatex:
          'Under $N = 2$, compare the IDF weight assigned to a rare technical skill like `"Databricks"` that appears in **both** your resume and the JD ($\\text{df} = 2$) versus generic HR boilerplate like `"opportunity"` appearing in **only** the JD ($\\text{df} = 1$)!',
        clueLatex:
          'Evaluate $\\ln\\!\\left(\\frac{1+2}{1+2}\\right) + 1$ versus $\\ln\\!\\left(\\frac{1+2}{1+1}\\right) + 1$!',
        optionsLatex: [
          'Every matched skill ($\\text{df}=2$) gets the *lowest* possible weight $\\ln(3/3)+1 = 1.000$, while every unmatched filler word ($\\text{df}=1$) gets a $40.5\\%$ *larger* weight $\\ln(3/2)+1 \\approx 1.405$—inflating the cosine denominator and actively penalizing shared expertise!',
          'Shared skills ($\\text{df}=2$) receive $\\text{idf} = \\infty$ while unmatched words receive $\\text{idf} = 0$.',
          'At $N = 2$, all words receive identical $\\text{idf} = 2.0$.',
          '`TfidfVectorizer` throws a `ValueError` whenever $N < 10$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'What a catch! Every numerator match was multiplied by $1.0^2 = 1.0$ while unmatched denominator noise was weighted by $1.405^2 \\approx 1.97$, crushing match scores!',
          'Smoothed IDF adds $1$ inside $\\ln((1+N)/(1+\\text{df})) + 1$, so it never divides by zero or diverges.',
          '$\\text{df}=1$ and $\\text{df}=2$ yield distinct values ($1.405$ vs. $1.000$).',
          'Scikit-learn runs silently on $N = 2$ without warning—which is why mathematical auditing is essential!',
        ],
        proofEquationLatex:
          '\\text{idf}_{N=2}(\\text{matched}) = \\ln\\!\\left(\\frac{3}{3}\\right) + 1 = 1.000 < \\text{idf}_{N=2}(\\text{unmatched}) = \\ln\\!\\left(\\frac{3}{2}\\right) + 1 \\approx 1.405',
        takeawayLatex:
          'IDF measures specificity relative to a *population corpus*, never a single query pair. Anchoring to background tech-corpus IDF priors weights `"Databricks"` or `"Pinecone"` ($\\sim 3.6$) far above generic verbs ($\\sim 1.1$).',
      },
      {
        id: 'gm-resume-c3',
        chamberNumber: 3,
        chamberTitle: 'Sublinear Term Frequency & Multi-Word Technical Phrases',
        dimensionLabel: 'NLP Representation Engineering',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'Unigram bag-of-words shatters `"Power BI"`, `"Random Forest"`, and `"Machine Learning"` into ambiguous isolated tokens (`"power"`, `"forest"`), while linear term counts `tf` let a JD repeating `"data"` 25 times drown out 15 distinct technical skills.',
        questionLatex:
          'How do sublinear term-frequency scaling $w_{\\text{tf}} = 1 + \\ln(\\text{tf})$ (for $\\text{tf} \\ge 1$) and `(1, 2)`-gram phrase tokenization fix both distortions?',
        clueLatex:
          'Compare linear $\\text{tf} = 25$ ($25\\times$ a single mention) against $1 + \\ln(25) \\approx 4.22$, and check how `"power_bi"` behaves vs `"power"`.',
        optionsLatex: [
          'Sublinear $1 + \\ln(\\text{tf})$ captures diminishing marginal information of repeated words ($25$ mentions $\\to 4.22\\times$ instead of $25\\times$), while `(1, 2)`-grams preserve compound technical entities (`"power bi"`, `"gradient boosting"`, `"crm dynamics"`) intact.',
          'Sublinear scaling sets $w_{\\text{tf}} = 0$ whenever a skill appears only once ($\\text{tf} = 1$).',
          'Using `(1, 2)`-grams deletes all single-word skills like `"Python"` and `"SQL"`.',
          'Linear `tf` is completely invariant to keyword stuffing.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Notice that at $\\text{tf} = 1$, $1 + \\ln(1) = 1.0$, preserving single mentions cleanly while logarithmically damping 25x boilerplate repetition.',
          'That’s why the `+ 1` is there: $1 + \\ln(1) = 1 + 0 = 1.0 > 0$!',
          '`ngram_range=(1, 2)` retains *both* unigrams (`Python`, `SQL`, `Databricks`) and bigrams (`Power BI`, `Isolation Forest`).',
          'Under linear `tf`, repeating one word 20 times scales its coordinate 20x, rotating the vector aggressively toward that single token.',
        ],
        proofEquationLatex:
          'w_{t,d} = \\bigl(1 + \\ln \\text{tf}(t, d)\\bigr) \\cdot \\text{idf}_{\\text{corpus}}(t) \\qquad (\\text{tf}(t, d) \\ge 1)',
        takeawayLatex:
          'Logarithmic TF damping reflects real human reading: seeing `"Python"` 15 times in a job posting doesn’t mean the role requires $15\\times$ more Python than a role mentioning `"Python"` twice alongside `"Databricks"` and `"SQL"`.',
      },
      {
        id: 'gm-resume-c4',
        chamberNumber: 4,
        chamberTitle: 'Counterfactual Skill-Gap Lift Ranking',
        dimensionLabel: 'Decision Optimization & Synthesis',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'In the Live Resume Matcher Lab (connected to your `mohamedmartino.com` profile), missing JD terms are ranked not alphabetically, but by their **projected cosine lift** if genuinely added to a tailored project bullet.',
        questionLatex:
          'Which missing JD term yields the *largest* counterfactual increase $\\Delta\\cos\\theta$ when tailoring a resume for a target role?',
        clueLatex:
          'Look at the inner-product term $\\tilde{u}_t \\tilde{v}_t$, where $\\tilde{v}_t \\propto (1 + \\ln \\text{tf}_{t,\\text{JD}})\\cdot \\text{idf}_{\\text{corpus}}(t)$!',
        optionsLatex: [
          'A domain-specific skill with **high corpus IDF** *and* **repeated JD emphasis** (large $\\tilde{v}_t$), because adding it introduces a high-leverage positive numerator term $\\tilde{u}_t \\tilde{v}_t$ while barely perturbing $\\|u\\|_2$.',
          'Common stopwords like `"and"` or `"with"` that appear in every paragraph.',
          'Skills that do *not* appear anywhere in the target job description ($\\tilde{v}_t = 0$).',
          'All missing words produce the exact same $\\Delta\\cos\\theta$ regardless of IDF.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! High $\\text{idf}_{\\text{corpus}}(t)^2 \\cdot (1 + \\ln \\text{tf}_{t,\\text{JD}})$ pinpoints the exact technical requirement the hiring team cares most about.',
          'Stopwords have near-zero IDF (or are filtered), contributing negligible vector leverage.',
          'If $\\tilde{v}_t = 0$ in the JD, adding $u_t > 0$ adds $0$ to the numerator $u^\\top v$ while slightly *increasing* $\\|u\\|_2$ (slightly *lowering* $\\cos\\theta$!).',
          'Contribution scales with the square of corpus IDF across resume and JD ($\\propto \\text{idf}_{\\text{corpus}}(t)^2$).',
        ],
        proofEquationLatex:
          '\\Delta \\cos\\theta(t^*) \\approx \\frac{\\text{idf}_{\\text{corpus}}(t^*)}{\\|u\\|_2} \\cdot \\tilde{v}_{t^*} \\propto \\bigl(1 + \\ln \\text{tf}_{t^*,\\text{JD}}\\bigr)\\,\\text{idf}_{\\text{corpus}}(t^*)^2',
        takeawayLatex:
          'Notice the subtle geometric corollary too: stuffing irrelevant buzzwords ($\\tilde{v}_t = 0$) actually *dilutes* $\\|u\\|_2$ and lowers alignment, whereas addressing high-IDF JD skills maximizes true vector cosine!',
      },
    ],
  },

  // ==========================================================================
  // 9. NHANES DIABETES TRIAGE — TARGET LEAKAGE & CLINICAL CALIBRATION
  // ==========================================================================
  'nhanes-diabetes-leakage': {
    projectSlug: 'nhanes-diabetes-leakage',
    portalShortName: 'NHANES Clinical',
    portalGlyph: 'I(Y;X)',
    realmSubtitle: 'Target-Leakage Ablation, Pre-Lab Screening & Net Benefit',
    architectSynthesis:
      'Across 23,106 harmonized multi-wave CDC NHANES records, you diagnosed why lab HbA1c inflated Random Forest accuracy to 99.97% and transformed the pipeline into a leak-free, isotonically calibrated non-invasive pre-lab diabetes screener.',
    chambers: [
      {
        id: 'gm-nhanes-c1',
        chamberNumber: 1,
        chamberTitle: 'Spotting the 99.97% Diagnostic Target Leakage',
        dimensionLabel: 'Clinical Problem Framing & Audit',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In `classification_three_years.ipynb` & `RandomForest.ipynb`, you harmonized 11 CDC NHANES SAS `.XPT` tables (2011–2016, $23{,}106$ subjects) and trained a Random Forest that reported **99.966% test accuracy**—with `glycohemoglobin` (`LBXGH`, lab HbA1c %) holding ~96% of Gini importance.',
        questionLatex:
          'Why is $99.97\\%$ accuracy on clinical diabetes prediction an immediate red flag of **Diagnostic Target Leakage** rather than a deployable screening breakthrough?',
        clueLatex:
          'How is the target label `diabetes` clinically defined by the American Diabetes Association (`HbA1c >= 6.5%`), and at what point in a patient visit is `glycohemoglobin` known?',
        optionsLatex: [
          'Because `diabetes` was defined directly from lab `HbA1c` cutoffs ($5.7\\%$ / $6.5\\%$), including `glycohemoglobin` inside $X$ hands the tree the post-blood-draw answer key—rendering the model useless for *pre-lab* screening before bloodwork is ordered!',
          'Random Forests always achieve $99.97\\%$ accuracy on any medical dataset.',
          'Merging SAS `.XPT` files duplicated the test rows into the training set.',
          'High Gini importance means `glycohemoglobin` is statistically independent of diabetes.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Clinical data science wisdom! If a patient already paid for and completed a venous HbA1c lab assay, you don’t need an ML model to tell you whether $6.8 \\ge 6.5$—the real clinical product screens *non-invasively* before the blood draw!',
          'Without leaked post-diagnostic lab assays, real non-invasive cardiometabolic screening achieves $\\sim 0.82\\text{--}0.85$ ROC-AUC due to biological variability.',
          'Even on completely disjoint patients, $Y = \\mathbb{I}(\\text{HbA1c} \\ge 6.5)$ is deterministic once HbA1c sits in $X$!',
          '96% Gini share means that single leaked feature deterministically resolves almost all label entropy.',
        ],
        proofEquationLatex:
          't_0:\\; X_{\\text{vitals}} \\;(\\text{Age, Waist, BMI, BP}) \\xrightarrow{\\text{Pre-Lab Screener}} \\text{Order Lab?} \\xrightarrow{t_1} Y = f(\\text{HbA1c})',
        takeawayLatex:
          'Always audit **causal and temporal measurement ordering**: every feature in $X(t_0)$ must be observable *prior* to the clinical decision the model supports.',
      },
      {
        id: 'gm-nhanes-c2',
        chamberNumber: 2,
        chamberTitle: 'Cardiometabolic Feature Engineering & Adult Wave Splits',
        dimensionLabel: 'Biostatistical Pipeline Upgrade',
        category: 'new_technique',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'Once `glycohemoglobin` is removed from $X$, we engineer non-invasive physiological interactions (`pulse_pressure = systolic - diastolic` and `waist_to_bmi = waist / bmi`), filter to adults (`Age >= 18`), and validate temporally (`2011–2014` train $\\to$ `2015–2016` test).',
        questionLatex:
          'Why is excluding pediatric subjects (`Age < 18`) and splitting by **CDC survey wave** (`2011–2014` $\\to$ `2015–2016`) far more rigorous than a random 70/30 shuffle across ages 9–80?',
        clueLatex:
          'Think about how a BMI of $21$ or waist of $72\\text{ cm}$ differs physiologically between a growing 10-year-old child and a 55-year-old adult, and how clinical populations drift over calendar years!',
        optionsLatex: [
          'Pediatric growth curves give `BMI` and `waist` completely different physiological meaning than adult visceral adiposity (skewing thresholds), while temporal wave splitting tests true prospective generalization across assay cycles and demographic shifts.',
          'CDC NHANES did not record blood pressure or BMI in 2015–2016.',
          '`pulse_pressure = systolic - diastolic` is always zero in adults.',
          'Temporal wave splitting guarantees higher accuracy than leaked HbA1c.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! Cohort eligibility (`Age >= 18` for adult Type-2 triage) + prospective temporal validation mirrors how clinical risk calculators are actually deployed in hospitals.',
          'NHANES collects standardized MEC exam vitals across every biennial wave.',
          'Adult pulse pressure (typically $40\\text{--}65\\text{ mmHg}$) tracks arterial stiffness—a strong cardiometabolic correlate of insulin resistance!',
          'Honest non-invasive prospective validation scores lower than a 99.97% leak ($0.836$ ROC-AUC)—and infinitely higher real-world clinical validity!',
        ],
        proofEquationLatex:
          '\\text{PP} = \\text{SBP} - \\text{DBP} \\;(\\text{arterial stiffness}), \\qquad \\text{Visceral Index} = \\frac{\\text{Waist (cm)}}{\\text{BMI (kg/m}^2\\text{)}}',
        takeawayLatex:
          'Domain-grounded physiological ratios (arterial pulse pressure + central visceral adiposity) recover strong non-invasive screening power ($0.836$ AUC) without drawing a single drop of blood.',
      },
      {
        id: 'gm-nhanes-c3',
        chamberNumber: 3,
        chamberTitle: 'Mutual Information Collapse & Clinical Decision Curve Net Benefit',
        dimensionLabel: 'First-Principles Information & Decision Theory',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'In information theory, conditional entropy satisfies $H(Y \\mid X) = H(Y) - I(Y; X)$. In clinical epidemiology (Vickers & Elkin), a screening model at referral probability threshold $p_t$ is evaluated by $\\text{Net Benefit}(p_t) = \\frac{\\text{TP}}{N} - \\frac{\\text{FP}}{N}\\cdot\\frac{p_t}{1 - p_t}$.',
        questionLatex:
          'What does the odds factor $\\frac{p_t}{1 - p_t}$ in Clinical Net Benefit represent when a physician sets a non-invasive HbA1c referral threshold of $p_t = 0.20$?',
        clueLatex:
          'Evaluate $\\frac{0.20}{1 - 0.20} = \\frac{1}{4}$: if referring a patient at $20\\%$ predicted risk is worthwhile, how many unnecessary lab blood draws (`FP`) is the clinician willing to tolerate to catch $1$ undiagnosed diabetic (`TP`)?',
        optionsLatex: [
          'At $p_t = 0.20$, $\\frac{p_t}{1 - p_t} = \\frac{1}{4}$ is the exact clinical harm-to-benefit exchange rate: ordering up to $4$ confirmatory blood draws (`FP`) is justified to catch $1$ true undiagnosed diabetes case (`TP`), beating both "Screen Everyone" and "Screen Nobody"!',
          '$\\frac{p_t}{1 - p_t}$ is the patient’s blood glucose in mg/dL.',
          'Setting $p_t = 0.20$ penalizes True Positives $4\\times$ harder than False Positives.',
          'Net Benefit ignores False Positives whenever $p_t > 0$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Clinical biostatistics mastery! Decision Curve Analysis translates probability thresholds directly into the clinician’s acceptable number-needed-to-test (`1 / 0.20 = 5` tests, i.e., 4 FPs per 1 TP).',
          '$p_t \\in (0, 1)$ is a dimensionless risk threshold, so $p_t/(1-p_t)$ is threshold odds.',
          'Look at $\\frac{\\text{TP}}{N} - \\frac{1}{4}\\frac{\\text{FP}}{N}$: each `FP` carries $1/4$ the weight of a `TP` because a routine venous HbA1c lab test is low-harm compared to missed diabetes!',
          'The $-\\frac{\\text{FP}}{N}\\frac{p_t}{1-p_t}$ term explicitly subtracts weighted false-referral burden.',
        ],
        proofEquationLatex:
          '\\text{Net Benefit}(p_t) = \\frac{\\text{TP}(p_t)}{N} - \\frac{\\text{FP}(p_t)}{N}\\left(\\frac{p_t}{1 - p_t}\\right), \\qquad \\frac{0.20}{1 - 0.20} = \\frac{1}{4}',
        takeawayLatex:
          'Decision Curve Net Benefit bridges machine learning and medicine—proving your non-invasive screener saves unnecessary venipunctures while catching $86.4\\%$ of undiagnosed cases.',
      },
      {
        id: 'gm-nhanes-c4',
        chamberNumber: 4,
        chamberTitle: 'Why Calibration (Brier Score & Isotonic Regression) Is Mandatory',
        dimensionLabel: 'Probability Calibration & Clinical Trust',
        category: 'parameter_decision',
        recommendedCodexTab: 'lab',
        contextSetup:
          'Tree ensembles (Random Forest / uncalibrated boosting) famously push predicted probabilities away from $0$ and $1$ (or distort mid-range risk), even when their ROC-AUC ranking is strong. The upgraded NHANES screener wraps `HistGradientBoostingClassifier` in 5-fold `CalibratedClassifierCV(method="isotonic")` (Brier score $0.091$).',
        questionLatex:
          'Why can two models have the *exact same* ROC-AUC ($0.836$), yet an uncalibrated model can actively harm patients if used with a clinical referral cutoff $p_t = 0.20$?',
        clueLatex:
          'Remember ROC-AUC depends only on *rank order*! What happens at fixed cutoff $p_t = 0.20$ if all true $25\\%$-risk patients are output by an uncalibrated forest as $0.12$?',
        optionsLatex: [
          'ROC-AUC measures only pairwise rank order (invariant to monotonic probability distortion); if uncalibrated scores systematically under-predict $25\\%$ true risk as $0.12$, cutting at $p_t = 0.20$ fails to refer high-risk patients—whereas isotonic calibration aligns $\\hat{p}(x)$ with true empirical prevalence!',
          'Isotonic calibration scrambles patient rank order randomly to raise Brier score.',
          'A Brier score of $1.0$ represents perfect probability calibration, while $0.0$ is the worst possible score.',
          'Clinicians only look at Gini impurity when counseling patients.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Exact! Whenever a model’s output $\\hat{p}(x)$ is compared against an economic or clinical risk threshold $p_t$, rank-only metrics (ROC-AUC) are insufficient—calibration is life-or-death.',
          'Isotonic regression fits a *monotonically non-decreasing* step function on out-of-fold predictions, preserving rank order while fixing probability bias.',
          'Brier score $\\frac{1}{N}\\sum (\\hat{p}_i - y_i)^2$ is mean squared probability error—so **smaller** ($0.091 \\to 0$) is better!',
          'Patients and physicians rely on calibrated absolute risk ("1 in 4 chance of dysglycemia"), never internal node Gini scores.',
        ],
        proofEquationLatex:
          '\\text{Brier} = \\frac{1}{N}\\sum_{i=1}^{N}(\\hat{p}_i - y_i)^2, \\qquad \\mathbb{P}(Y = 1 \\mid \\hat{p}_{\\text{iso}}(X) = p) \\approx p',
        takeawayLatex:
          'Rank discrimination (ROC-AUC) tells you *who is riskier than whom*; probability calibration (Brier / reliability curve) tells a clinician *whether to order the blood draw at $p_t = 0.20$*.',
      },
    ],
  },

  // ==========================================================================
  // 10. FUTURELEARNINGHUB & PROJECT-1 — SPACED REPETITION & ECONOMETRICS
  // ==========================================================================
  'education-forgetting-econometrics': {
    projectSlug: 'education-forgetting-econometrics',
    portalShortName: 'EdTech & Econometrics',
    portalGlyph: 'R*(t)',
    realmSubtitle: 'Power-Law Memory Stability, Omitted-Variable Bias & HC3 OLS',
    architectSynthesis:
      'Linking FutureLearningHub (2025) with your 10-year U.S. College Scorecard regression study (Project-1), you paired FSRS power-law spaced-repetition intervals with confounder-adjusted panel OLS and heteroskedasticity-robust HC3 inference.',
    chambers: [
      {
        id: 'gm-edu-c1',
        chamberNumber: 1,
        chamberTitle: 'Predictive Correlation vs. Confounded Causal Slopes',
        dimensionLabel: 'Econometric Framing & Purpose',
        category: 'past_audit',
        recommendedCodexTab: 'blueprint',
        contextSetup:
          'In `Project-1/Project-1.ipynb`, regressing 6-year university completion rate $Y$ on incoming `SAT` average alone across $n = 866$ U.S. universities (2008–2017) yielded a steep positive slope with $R^2 \\approx 0.68$.',
        questionLatex:
          'If a university policymaker concludes from bivariate `completion ~ SAT` ($R^2 = 0.68$) that raising SAT cutoffs alone causes the entire graduation gap—ignoring low-income `Pell_Grant_Share` and `Instructional_Spend`—what classic statistical error are they making?',
        clueLatex:
          'Do wealthier institutions simultaneously enroll higher-SAT applicants, fewer Pell-need students facing financial attrition, and spend $3\\text{--}5\\times$ more per student on advising/instruction?',
        optionsLatex: [
          'Omitted-Variable Confounding: `SAT` absorbs the unmodeled socioeconomic and institutional-resource pathways correlated with admissions test scores, overstating the direct partial effect of test scores on degree completion!',
          'An $R^2$ of $0.68$ proves $100\\%$ randomized causal identification.',
          'OLS slopes never change when correlated predictors are added to a regression.',
          'Sample size $n = 866$ is too large for linear regression.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Spot on! High bivariate $R^2$ measures predictive association, never unconfounded partial causation.',
          '$R^2$ measures in-sample variance explained; observational confounding bias persists even when $R^2 = 0.95$!',
          'OLS partial slopes change whenever an added predictor $Z$ has both $\\beta_Z \\neq 0$ and $\\text{Cov}(X, Z) \\neq 0$.',
          'Larger $n$ shrinks sampling standard errors, making Omitted-Variable Bias *more* precisely wrong unless confounders are controlled!',
        ],
        proofEquationLatex:
          'Y_{it} = \\beta_0 + \\beta_{\\text{SAT}}\\,\\text{SAT}_{it} + \\beta_{\\text{Pell}}\\,\\text{Pell}_{it} + \\beta_{\\text{Spend}}\\ln(\\text{Spend}_{it}) + \\alpha_t + \\varepsilon_{it}',
        takeawayLatex:
          'In observational policy analytics, distinguishing predictive proxy power from confounder-adjusted partial effects ($\\beta_{\\text{SAT}} \\mid \\text{Pell}, \\text{Spend}$) is the core discipline of econometrics.',
      },
      {
        id: 'gm-edu-c2',
        chamberNumber: 2,
        chamberTitle: 'Signing Exact Omitted-Variable Bias (OVB)',
        dimensionLabel: 'First-Principles Econometric Proof',
        category: 'first_principles_math',
        recommendedCodexTab: 'math',
        contextSetup:
          'Let true model be $Y = \\beta_0 + \\beta_{\\text{SAT}} X + \\beta_{\\text{Pell}} Z + \\varepsilon$. When $Z$ (`Pell_Grant_Share`) is omitted, the bivariate OLS estimator satisfies $\\mathbb{E}[\\tilde{\\beta}_{\\text{SAT}} \\mid X, Z] = \\beta_{\\text{SAT}} + \\beta_{\\text{Pell}}\\frac{\\text{Cov}(X, Z)}{\\text{Var}(X)}$.',
        questionLatex:
          'Empirically in College Scorecard data, financial hardship lowers 6-year completion ($\\beta_{\\text{Pell}} < 0$) and higher-SAT campuses enroll a lower share of Pell-recipient students ($\\text{Cov}(\\text{SAT}, \\text{Pell}) < 0$). What is the exact sign of the bias on $\\tilde{\\beta}_{\\text{SAT}}$?',
        clueLatex:
          'Multiply the signs of $\\beta_{\\text{Pell}} < 0$ and $\\frac{\\text{Cov}(\\text{SAT}, \\text{Pell})}{\\text{Var}(\\text{SAT})} < 0$!',
        optionsLatex: [
          'Strictly **positive (upward bias)**: $(- ) \\times (- ) = (+)$, so bivariate OLS **overestimates** $\\tilde{\\beta}_{\\text{SAT}} > \\beta_{\\text{SAT}}$ by attributing socioeconomic retention headwinds to SAT scores!',
          'Strictly **negative (downward bias)** because both $\\beta_{\\text{Pell}}$ and $\\text{Cov}(\\text{SAT}, \\text{Pell})$ are negative.',
          'Zero bias, because $\\text{Var}(\\text{SAT}) > 0$ cancels the numerator.',
          'Undefined unless $\\text{SAT}$ and $\\text{Pell}$ are uncorrelated.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Crystal-clear econometric algebra! Negative times negative equals positive upward bias—verified directly when controlling for Pell share shrinks $\\hat{\\beta}_{\\text{SAT}}$ and lifts $R^2$ from $0.68 \\to 0.79$.',
          'Watch the product of two negative numbers: $(-|\\beta_{\\text{Pell}}|) \\times (-|\\text{Cov}|/\\text{Var}) = + > 0$!',
          '$\\text{Var}(\\text{SAT}) > 0$ scales the magnitude of the positive bias; it only vanishes if $\\text{Cov}(\\text{SAT}, \\text{Pell}) = 0$ or $\\beta_{\\text{Pell}} = 0$.',
          'If they *were* uncorrelated ($\\text{Cov} = 0$), OVB would be zero; the non-zero negative correlation is precisely what creates the upward bias!',
        ],
        proofEquationLatex:
          '\\text{Bias}(\\tilde{\\beta}_{\\text{SAT}}) = \\underbrace{\\beta_{\\text{Pell}}}_{<\\,0} \\cdot \\frac{\\overbrace{\\text{Cov}(\\text{SAT}, \\text{Pell})}^{<\\,0}}{\\underbrace{\\text{Var}(\\text{SAT})}_{>\\,0}} > 0',
        takeawayLatex:
          'Being able to sign Omitted-Variable Bias on a whiteboard in ten seconds is one of the highest-signal statistical reasoning skills in data science.',
      },
      {
        id: 'gm-edu-c3',
        chamberNumber: 3,
        chamberTitle: 'FSRS Power-Law Forgetting Curve & Optimal Review Day t*',
        dimensionLabel: 'Cognitive Mathematical Modeling',
        category: 'new_technique',
        recommendedCodexTab: 'math',
        contextSetup:
          'In `FutureLearningHub`, memory retrievability $t$ days after study with stability $S > 0$ follows the FSRS power-law curve $R(t; S) = \\left(1 + \\frac{19}{81}\\frac{t}{S}\\right)^{-1/2}$, calibrated so $R(S; S) = (1 + 19/81)^{-1/2} = (100/81)^{-1/2} = 9/10 = 0.90$!',
        questionLatex:
          'Why did cognitive memory research move from pure exponential decay $e^{-t/S}$ to power-law forgetting $\\left(1 + \\frac{19}{81}\\frac{t}{S}\\right)^{-1/2}$, and what happens to optimal review interval $t^*$ when a learner successfully recalls a math derivation (doubling stability $S \\to 2.4\\,S$)?',
        clueLatex:
          'Notice $t^*(R^*, S) = \\frac{81}{19}S\\bigl((R^*)^{-2} - 1\\bigr)$ is *linear* in stability $S$, and compare the heavy right tail of $(1 + c\\,t)^{-1/2}$ vs $e^{-t/S}$ over months!',
        optionsLatex: [
          'Human memory exhibits a heavy power-law tail (forgetting slows down over time rather than crashing exponentially to zero), and because $t^*(R^*, S) \\propto S$, boosting stability $S \\to 2.4\\,S$ stretches the next $90\\%$-recall review interval by $2.4\\times$!',
          'At $t = S$, $R(S; S)$ equals $0.00$ under the FSRS formula.',
          'Doubling memory stability $S$ cuts the time until the next review in half.',
          'Power-law forgetting curves increase above $1.0$ as $t \\to \\infty$.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Look how clean that calibration constant $19/81$ is: $(1 + 19/81)^{-1/2} = \\sqrt{81/100} = 0.90$, making stability $S$ literally the exact day recall hits $90\\%$!',
          'Plug $t = S$ in: $(1 + 19/81)^{-1/2} = (100/81)^{-1/2} = 0.90$ ($90\\%$ recall probability, not $0\\%$).',
          'Higher stability $S$ means slower forgetting, proportionally *lengthening* optimal interval $t^*(0.90, S) = S$.',
          'Because the exponent is $-1/2 < 0$, $R(t; S)$ decreases monotonically from $1.0$ toward $0$ as $t \\to \\infty$.',
        ],
        proofEquationLatex:
          'R(t; S) = \\left(1 + \\frac{19}{81}\\frac{t}{S}\\right)^{-1/2} \\implies R(S; S) = \\sqrt{\\frac{81}{100}} = 0.90, \\qquad t^*(R^*, S) = \\frac{81}{19}S\\bigl((R^*)^{-2} - 1\\bigr)',
        takeawayLatex:
          'Game Mode itself embodies this principle: active retrieval practice right before forgetting strengthens stability $S$ far more than passive re-reading!',
      },
      {
        id: 'gm-edu-c4',
        chamberNumber: 4,
        chamberTitle: 'Why Bounded Rates Need HC3 Heteroskedasticity-Robust SEs',
        dimensionLabel: 'Statistical Inference & Diagnostics',
        category: 'parameter_decision',
        recommendedCodexTab: 'techniques',
        contextSetup:
          'In `fit_confounder_adjusted_scorecard_panel()`, university completion rates live in $[0, 1]$: elite universities cluster tightly near $92\\%\\text{--}97\\%$ (tiny residual variance), while open-access institutions span $20\\%\\text{--}70\\%$ (large residual variance). We fit OLS with `cov_type="HC3"` and year fixed effects `C(year)`.',
        questionLatex:
          'What OLS assumption fails when residual spread $\\text{Var}(\\varepsilon_i \\mid X_i)$ varies systematically across elite vs. broad-access campuses, and what does MacKinnon–White `HC3` fix?',
        clueLatex:
          'Does homoskedasticity ($\\text{Var}(\\varepsilon_i \\mid X_i) = \\sigma^2$) hold? Check whether heteroskedasticity biases $\\hat{\\beta}$ itself or invalidates classical standard errors $(\\hat{\\sigma}^2 (X^\\top X)^{-1})$!',
        optionsLatex: [
          'Homoskedasticity fails (heteroskedasticity): OLS coefficients $\\hat{\\beta}$ remain unbiased/consistent, but classical $\\hat{\\sigma}^2(X^\\top X)^{-1}$ standard errors and $p$-values become invalid; `HC3` sandwich covariance $(X^\\top X)^{-1}(\\sum \\frac{\\hat{e}_i^2}{(1-h_{ii})^2} x_i x_i^\\top)(X^\\top X)^{-1}$ delivers valid $t$-tests and confidence intervals with leverage adjustment!',
          'Heteroskedasticity makes $(X^\\top X)$ non-invertible so OLS cannot compute $\\hat{\\beta}$.',
          '`HC3` deletes all universities with completion rates above $90\\%$.',
          'Year fixed effects `C(year)` force every university to have the same intercept across all covariates.',
        ],
        correctIndex: 0,
        optionDiagnostics: [
          'Econometric perfection! Separating *coefficient consistency* (fixed by confounder controls) from *variance-covariance validity* (fixed by leverage-adjusted `HC3` sandwich SEs) completes the entire studio!',
          'Invertibility of $X^\\top X$ depends only on full column rank of predictors $X$, not error variance $\\text{Var}(\\varepsilon_i \\mid X_i)$.',
          '`HC3` keeps every observation and weights squared residuals $\\hat{e}_i^2 / (1 - h_{ii})^2$ by hat-matrix leverage $h_{ii}$ inside the sandwich meat.',
          '`C(year)` absorbs macro calendar shocks (e.g., 2009 recession impacts) shared across campuses in a given year while estimating covariate slopes cleanly.',
        ],
        proofEquationLatex:
          '\\widehat{\\text{Var}}_{\\text{HC3}}(\\hat{\\beta}) = (X^\\top X)^{-1}\\left(\\sum_{i=1}^{n} \\frac{\\hat{e}_i^2}{(1 - h_{ii})^2} x_i x_i^\\top\\right)(X^\\top X)^{-1}',
        takeawayLatex:
          'Bounded outcome proportions ($Y \\in [0,1]$) are almost universally heteroskedastic—defaulting to `HC3` sandwich standard errors keeps hypothesis tests and confidence bands statistically honest.',
      },
    ],
  },
};
