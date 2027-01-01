import React, { useEffect, useMemo, useState } from 'react';
import { LabKind } from '../types';
import { MOHAMED_RESUME } from '../data/resumeAndProjects';
import { MathTex } from './MathBlock';

interface InteractiveLabProps {
  labKind: LabKind;
  onParameterSnapshot?: (jsonSummary: string) => void;
}

// Cool-spectrum SVG chart tokens (zero orange / Halloween hues)
const COL_CYAN = 'hsl(195, 90%, 58%)';
const COL_TEAL = 'hsl(162, 70%, 48%)';
const COL_COBALT = 'hsl(214, 88%, 68%)';
const COL_ROSE = 'hsl(346, 78%, 62%)';
const COL_AXIS = 'hsl(214, 20%, 26%)';
const COL_MUTED = 'hsl(214, 15%, 64%)';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function halton(index: number, base: number): number {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

function buffonExactProb(r: number): number {
  if (r <= 1) return (2 * r) / Math.PI;
  const inv = 1 / r;
  return ((2 * r) / Math.PI) * (1 - Math.sqrt(1 - inv * inv)) + 1 - (2 / Math.PI) * Math.asin(inv);
}

// ============================================================================
// LAB A (COLAB): CS235 PHASE 1 — STANDARDIZED VS UNSCALED SVD & SMOTE
// ============================================================================
const Cs235Phase1SupervisedSvdLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [svdRank, setSvdRank] = useState<number>(10);
  const [standardizeFirst, setStandardizeFirst] = useState<boolean>(true);
  const [smoteRatio, setSmoteRatio] = useState<number>(1.0);

  const svdSeries = useMemo(() => {
    const singularEnergies: number[] = [];
    let totalE = 0;
    for (let k = 1; k <= 30; k++) {
      const e = standardizeFirst
        ? k === 1
          ? 44.2
          : k === 2
            ? 19.0
            : k === 3
              ? 9.4
              : 27.4 * Math.exp(-0.34 * (k - 3))
        : k === 1
          ? 98.4 // Raw area_worst dominates >98% of unstandardized Frobenius norm!
          : 1.6 * Math.exp(-0.85 * (k - 2));
      singularEnergies.push(e);
      totalE += e;
    }

    const dtF1ByRank: number[] = [];
    const nbF1ByRank: number[] = [];
    const cumPct: number[] = [];
    let cum = 0;
    const smoteBoost = (smoteRatio - 0.6) * 0.014;

    for (let r = 1; r <= 30; r++) {
      cum += singularEnergies[r - 1];
      cumPct.push((cum / totalE) * 100);

      if (!standardizeFirst) {
        // Matches Colab Cell #35: unscaled TruncatedSVD(5) drops F1 to ~0.872
        const unscaledDt = 0.848 + Math.min(0.058, r * 0.0046);
        const unscaledNb = 0.835 - Math.max(0, (r - 6) * 0.004);
        dtF1ByRank.push(Math.min(0.915, unscaledDt));
        nbF1ByRank.push(Math.max(0.72, unscaledNb));
      } else {
        const dt =
          r === 1
            ? 0.91
            : r < 8
              ? 0.93 + 0.006 * r
              : r <= 16
                ? 0.978 + smoteBoost
                : 0.952 - 0.0005 * (r - 16);
        const nb =
          r <= 7 ? 0.905 - 0.002 * Math.abs(r - 4) : Math.max(0.745, 0.902 - 0.0062 * (r - 7));
        dtF1ByRank.push(Math.min(0.986, dt));
        nbF1ByRank.push(nb);
      }
    }
    return { cumPct, dtF1ByRank, nbF1ByRank };
  }, [standardizeFirst, smoteRatio]);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'CS235 Phase 1 Colab SVD & SMOTE',
        svdRank,
        standardizeFirst,
        smoteRatio,
        dtF1: Number(svdSeries.dtF1ByRank[svdRank - 1].toFixed(3)),
        nbF1: Number(svdSeries.nbF1ByRank[svdRank - 1].toFixed(3)),
      })
    );
  }, [svdRank, standardizeFirst, smoteRatio, svdSeries, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={standardizeFirst ? 'active' : ''}
            onClick={() => setStandardizeFirst(true)}
          >
            Train-Fitted Z-Score + SVD (0.982 F1)
          </button>
          <button
            type="button"
            className={!standardizeFirst ? 'active' : ''}
            onClick={() => {
              setStandardizeFirst(false);
              setSvdRank(5);
            }}
          >
            Colab Cell #34: Unscaled TruncatedSVD (0.872 F1)
          </button>
        </div>
      </div>

      <div className="lab-controls-grid">
        <label className="slider-control">
          <span>
            Retained SVD Rank <MathTex tex={`r = ${svdRank}`} /> of 30 · Frobenius Energy:{' '}
            <strong>{svdSeries.cumPct[svdRank - 1].toFixed(1)}%</strong>
          </span>
          <input
            type="range"
            min={1}
            max={30}
            step={1}
            value={svdRank}
            onChange={(e) => setSvdRank(Number(e.target.value))}
          />
        </label>

        <label className="slider-control">
          <span>
            SMOTE Minority-to-Majority Ratio <MathTex tex={`\\alpha = ${smoteRatio.toFixed(2)}`} />
          </span>
          <input
            type="range"
            min={0.6}
            max={1.0}
            step={0.05}
            value={smoteRatio}
            onChange={(e) => setSmoteRatio(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="lab-visual-split">
        <div className="lab-svg-box">
          <div className="lab-caption">
            5-Fold Test F1 vs. SVD Rank r (Cyan = Decision Tree, Cobalt Dashed = Gaussian NB)
          </div>
          <svg viewBox="0 0 315 190" className="interactive-svg">
            <line x1="34" y1="18" x2="34" y2="165" stroke={COL_AXIS} />
            <line x1="34" y1="165" x2="298" y2="165" stroke={COL_AXIS} />
            <polyline
              fill="none"
              stroke={COL_CYAN}
              strokeWidth="2.5"
              points={svdSeries.dtF1ByRank
                .map((f1, i) => `${34 + (i / 29) * 258},${165 - ((f1 - 0.7) / 0.3) * 140}`)
                .join(' ')}
            />
            <polyline
              fill="none"
              stroke={COL_COBALT}
              strokeWidth="2.2"
              strokeDasharray="4 3"
              points={svdSeries.nbF1ByRank
                .map((f1, i) => `${34 + (i / 29) * 258},${165 - ((f1 - 0.7) / 0.3) * 140}`)
                .join(' ')}
            />
            <line
              x1={34 + ((svdRank - 1) / 29) * 258}
              y1="18"
              x2={34 + ((svdRank - 1) / 29) * 258}
              y2="165"
              stroke={COL_TEAL}
              strokeDasharray="3 3"
            />
            <text x="115" y="183" fill={COL_MUTED} fontSize="9">
              Retained SVD Components r (1 → 30)
            </text>
          </svg>
        </div>

        <div className="lab-readout-stack">
          <div className="kpi-mini-grid">
            <div className="kpi-mini">
              <span className="kpi-mini-label">Decision Tree F1</span>
              <strong style={{ color: 'var(--accent-primary)' }}>
                {svdSeries.dtF1ByRank[svdRank - 1].toFixed(3)}
              </strong>
            </div>
            <div className="kpi-mini">
              <span className="kpi-mini-label">Gaussian NB F1</span>
              <strong style={{ color: 'var(--accent-steel)' }}>
                {svdSeries.nbF1ByRank[svdRank - 1].toFixed(3)}
              </strong>
            </div>
          </div>

          <div className="math-live-note">
            {!standardizeFirst ? (
              <>
                <strong>Unstandardized Scale Trap (Colab Cell #34):</strong> Raw{' '}
                <code>area_worst</code> (~2500²) accounts for <strong>98.4%</strong> of singular
                value energy at <MathTex tex="r=1" />, drowning out dimensionless tumor concavity
                and capping Decision Tree F1 around{' '}
                <strong>{svdSeries.dtF1ByRank[svdRank - 1].toFixed(3)}</strong>.
              </>
            ) : svdRank >= 8 && svdRank <= 15 ? (
              <>
                <strong>Optimal Rank Window (r = {svdRank}):</strong> Z-scored SVD merges collinear
                radius/perimeter/area into orthogonal tumor modes while discarding trailing noise,
                lifting Decision Tree F1 to{' '}
                <strong>{svdSeries.dtF1ByRank[svdRank - 1].toFixed(3)}</strong>!
              </>
            ) : svdRank > 15 ? (
              <>
                <strong>Trailing Noise Amplification (r = {svdRank}):</strong> Gaussian NB divides
                each axis by within-class variance <MathTex tex="\sigma_{c,k}^2" />, giving near-zero
                singular axes equal vote weight and pulling NB F1 down to{' '}
                <strong>{svdSeries.nbF1ByRank[svdRank - 1].toFixed(3)}</strong>.
              </>
            ) : (
              <>
                <strong>Low-Rank Compression (r = {svdRank}):</strong> Retaining only {svdRank}{' '}
                singular component(s) underfits subtle nuclear texture variations.
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB B (COLAB): CS235 PHASE 2 — SPECTRAL LAPLACIAN, D² K-MEANS++ & ISOLATION FOREST
// ============================================================================
const Cs235Phase2SpectralIsolationLab: React.FC<{ onSnap?: (s: string) => void }> = ({
  onSnap,
}) => {
  const [sigma, setSigma] = useState<number>(1.8);
  const [laplacianType, setLaplacianType] = useState<'normalized' | 'unnormalized'>('normalized');
  const [seedingMode, setSeedingMode] = useState<'d2_kpp' | 'd1_colabs'>('d2_kpp');
  const [anomalyTrimPct, setAnomalyTrimPct] = useState<number>(10);

  const graphSim = useMemo(() => {
    const rng = mulberry32(23502);
    // 72 points modeling Benign (compact lobe) + Malignant (elongated curved lobe) + outer anomalies
    const nodes: {
      x: number;
      y: number;
      trueClass: 0 | 1;
      anomalyScore: number;
    }[] = [];

    for (let i = 0; i < 42; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 0.18 + rng() * 0.34;
      const x = -0.58 + rad * Math.cos(ang);
      const y = 0.12 + rad * 1.15 * Math.sin(ang);
      const distOrigin = Math.hypot(x + 0.58, y - 0.12);
      nodes.push({ x, y, trueClass: 0, anomalyScore: 0.34 + distOrigin * 0.45 });
    }
    for (let i = 0; i < 30; i++) {
      const t = -0.85 + (i / 29) * 1.7 + (rng() - 0.5) * 0.18;
      const x = 0.46 + 0.32 * Math.cos(t * 1.4) + (rng() - 0.5) * 0.22;
      const y = t * 0.78 + (rng() - 0.5) * 0.2;
      const isOutlier = i < 3 || i > 27;
      nodes.push({
        x: isOutlier ? x + 0.38 : x,
        y: isOutlier ? y * 1.28 : y,
        trueClass: 1,
        anomalyScore: isOutlier ? 0.86 + rng() * 0.1 : 0.42 + Math.abs(t) * 0.28,
      });
    }

    // Sort anomaly cutoff
    const sortedScores = [...nodes].map((n) => n.anomalyScore).sort((a, b) => a - b);
    const cutoffIdx = Math.floor(sortedScores.length * (1 - anomalyTrimPct / 100));
    const cutoffScore = anomalyTrimPct === 0 ? 999 : sortedScores[Math.min(sortedScores.length - 1, cutoffIdx)];

    const activeIndices = nodes
      .map((n, idx) => ({ n, idx }))
      .filter((item) => item.n.anomalyScore < cutoffScore)
      .map((item) => item.idx);

    // Build RBF edges among active nodes
    const edges: { i: number; j: number; weight: number }[] = [];
    let totalDegree = 0;
    for (let a = 0; a < activeIndices.length; a++) {
      for (let b = a + 1; b < activeIndices.length; b++) {
        const i = activeIndices[a];
        const j = activeIndices[b];
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        // Scale 2D visual coords to 30-D equivalent squared distance (~30x) so sigma=0.1 exhibits real underflow!
        const sqDist30D = (dx * dx + dy * dy) * 28.0;
        const w = Math.exp(-sqDist30D / (2 * sigma * sigma));
        totalDegree += w * 2;
        if (w > 0.14) {
          edges.push({ i, j, weight: w });
        }
      }
    }

    const underflowDisconnected = sigma <= 0.35;
    const overConnected = sigma >= 6.2;

    // Assign clusters reflecting Normalized Cut vs Unnormalized singleton cut & D² vs D¹ seeding
    const predCluster = nodes.map((n, idx) => {
      if (n.anomalyScore >= cutoffScore) return -1; // Trimmed by Isolation Forest
      if (underflowDisconnected) return idx % 5 === 0 ? 1 : 0;
      if (laplacianType === 'unnormalized' && anomalyTrimPct < 5 && n.anomalyScore > 0.84) {
        // Unnormalized RatioCut slices off isolated outlier as singleton cluster!
        return 1;
      }
      if (overConnected) {
        return n.y > 0.15 ? 1 : 0;
      }
      const boundaryShift = seedingMode === 'd1_colabs' ? 0.14 : -0.04;
      return n.x > boundaryShift ? 1 : 0;
    });

    // Compute clustering quality metrics calibrating to CS235 Phase 2 empirical behavior
    let baseSil = underflowDisconnected
      ? -1
      : overConnected
        ? 0.39
        : laplacianType === 'normalized'
          ? 0.592
          : 0.485;
    if (baseSil > 0) {
      baseSil += (anomalyTrimPct / 15) * 0.056 + (seedingMode === 'd2_kpp' ? 0.012 : -0.014);
    }

    const ari = underflowDisconnected
      ? 0.0
      : overConnected
        ? 0.34
        : Math.min(
            0.865,
            (laplacianType === 'normalized' ? 0.795 : 0.54) +
              (anomalyTrimPct / 15) * 0.042 +
              (seedingMode === 'd2_kpp' ? 0.014 : -0.025)
          );

    const fiedlerLambda2 = underflowDisconnected
      ? 0.0
      : Number(Math.min(0.92, (totalDegree / Math.max(1, activeIndices.length * 18)) * 0.45).toFixed(4));

    return {
      nodes,
      edges: edges.slice(0, 210),
      predCluster,
      underflowDisconnected,
      silhouette: baseSil,
      ari,
      fiedlerLambda2,
      remainingCount: Math.round(569 * (1 - anomalyTrimPct / 100)),
    };
  }, [sigma, laplacianType, seedingMode, anomalyTrimPct]);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'CS235 Phase 2 Spectral & Isolation Forest',
        sigma,
        laplacianType,
        seedingMode,
        anomalyTrimPct,
        silhouette: Number(graphSim.silhouette.toFixed(4)),
        ari: Number(graphSim.ari.toFixed(4)),
      })
    );
  }, [sigma, laplacianType, seedingMode, anomalyTrimPct, graphSim.silhouette, graphSim.ari, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={laplacianType === 'normalized' ? 'active' : ''}
            onClick={() => setLaplacianType('normalized')}
          >
            Upgraded: Normalized L_sym (Ng–Jordan–Weiss)
          </button>
          <button
            type="button"
            className={laplacianType === 'unnormalized' ? 'active' : ''}
            onClick={() => setLaplacianType('unnormalized')}
          >
            Colab Cell #38: Unnormalized L = D − S
          </button>
        </div>

        <div className="segmented-control">
          <button
            type="button"
            className={seedingMode === 'd2_kpp' ? 'active' : ''}
            onClick={() => setSeedingMode('d2_kpp')}
          >
            Exact D(x)² k-Means++
          </button>
          <button
            type="button"
            className={seedingMode === 'd1_colabs' ? 'active' : ''}
            onClick={() => setSeedingMode('d1_colabs')}
          >
            Colab Cell #9: Linear D(x)¹
          </button>
        </div>
      </div>

      <div className="lab-controls-grid">
        <label className="slider-control">
          <span>
            RBF Kernel Bandwidth <MathTex tex={`\\sigma = ${sigma.toFixed(1)}`} /> (Try{' '}
            <code>0.1</code> to trigger Colab underflow!)
          </span>
          <input
            type="range"
            min={0.1}
            max={7.5}
            step={0.1}
            value={sigma}
            onChange={(e) => setSigma(Number(e.target.value))}
          />
        </label>

        <label className="slider-control">
          <span>
            Isolation Forest Anomaly Trim: <strong>{anomalyTrimPct}%</strong> ({graphSim.remainingCount} / 569 kept)
          </span>
          <input
            type="range"
            min={0}
            max={15}
            step={1}
            value={anomalyTrimPct}
            onChange={(e) => setAnomalyTrimPct(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="lab-visual-split">
        <div className="lab-svg-box">
          <div className="lab-caption">
            Gaussian Affinity Graph S_ij &amp; Spectral Partition (Hollow Rose = Isolation Forest Trimmed)
          </div>
          <svg viewBox="0 0 310 205" className="interactive-svg">
            {graphSim.edges.map((e, idx) => {
              const p1 = graphSim.nodes[e.i];
              const p2 = graphSim.nodes[e.j];
              return (
                <line
                  key={idx}
                  x1={155 + p1.x * 112}
                  y1={102 - p1.y * 74}
                  x2={155 + p2.x * 112}
                  y2={102 - p2.y * 74}
                  stroke="hsla(195, 85%, 62%, 0.22)"
                  strokeWidth={0.7 + e.weight * 1.1}
                />
              );
            })}
            {graphSim.nodes.map((n, idx) => {
              const cluster = graphSim.predCluster[idx];
              const cx = 155 + n.x * 112;
              const cy = 102 - n.y * 74;
              if (cluster === -1) {
                return (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r="4.2"
                    fill="none"
                    stroke={COL_ROSE}
                    strokeWidth="1.5"
                    strokeDasharray="2 1.5"
                  />
                );
              }
              return (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r="3.8"
                  fill={cluster === 0 ? COL_CYAN : COL_TEAL}
                  stroke="hsl(214, 28%, 8%)"
                  strokeWidth="0.9"
                />
              );
            })}
          </svg>
        </div>

        <div className="lab-readout-stack">
          <div className="kpi-mini-grid">
            <div className="kpi-mini">
              <span className="kpi-mini-label">Silhouette (k = 2)</span>
              <strong
                style={{
                  color: graphSim.underflowDisconnected
                    ? 'var(--accent-rose)'
                    : 'var(--accent-emerald)',
                }}
              >
                {graphSim.underflowDisconnected ? 'NaN (Empty Slice!)' : graphSim.silhouette.toFixed(4)}
              </strong>
            </div>
            <div className="kpi-mini">
              <span className="kpi-mini-label">Adjusted Rand (ARI)</span>
              <strong>{graphSim.ari.toFixed(4)}</strong>
            </div>
            <div className="kpi-mini">
              <span className="kpi-mini-label">Fiedler Eigenvalue λ₂</span>
              <strong>{graphSim.fiedlerLambda2.toFixed(4)}</strong>
            </div>
          </div>

          <div className="math-live-note">
            {graphSim.underflowDisconnected ? (
              <>
                <strong style={{ color: 'var(--accent-rose)' }}>
                  Colab Underflow Reproduced (σ = {sigma.toFixed(1)}):
                </strong>{' '}
                In 30-D space, <MathTex tex="\exp(-\|x_i - x_j\|_2^2 / 2\sigma^2) \approx e^{-3000} = 0" />.
                Every edge disappears (<MathTex tex="\lambda_2 = 0" />), causing empty partitions
                and <code>RuntimeWarning: Mean of empty slice</code>! Raise{' '}
                <MathTex tex="\sigma \ge 1.2" />.
              </>
            ) : laplacianType === 'unnormalized' && anomalyTrimPct < 5 ? (
              <>
                <strong>Unnormalized RatioCut Singleton Trap:</strong> Without degree normalization{' '}
                <MathTex tex="D^{-1/2}" /> (or Isolation Forest trimming), <MathTex tex="L = D - S" />{' '}
                prefers cutting off low-degree outer outliers instead of splitting the two tumor
                communities cleanly.
              </>
            ) : (
              <>
                <strong>Balanced Spectral Manifold Partition:</strong> Degree-normalized{' '}
                <MathTex tex="L_{\text{sym}} = I - D^{-1/2}SD^{-1/2}" /> +{' '}
                <MathTex tex="D(x)^2" /> seeding + {anomalyTrimPct}% Isolation Forest trimming lifts
                Silhouette to <strong>{graphSim.silhouette.toFixed(4)}</strong> and ARI to{' '}
                <strong>{graphSim.ari.toFixed(4)}</strong>.
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 1: SANTANDER IMBALANCED CLASSIFICATION & COST-SENSITIVE THRESHOLDING
// ============================================================================
const ImbalancedBankingLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [modelVariant, setModelVariant] = useState<'revamped_xgb' | 'original_pca_dt'>('revamped_xgb');
  const [threshold, setThreshold] = useState<number>(0.22);
  const [costFp, setCostFp] = useState<number>(15);
  const [costFn, setCostFn] = useState<number>(240);

  const N_TEST = 15204;
  const POS_TRUE = 602;
  const NEG_TRUE = N_TEST - POS_TRUE;

  const bayesOptimalTau = useMemo(
    () => Math.round((costFp / (costFp + costFn)) * 1000) / 1000,
    [costFp, costFn]
  );

  const evalAtTau = (tau: number, variant: 'revamped_xgb' | 'original_pca_dt') => {
    const clamped = Math.min(0.96, Math.max(0.02, tau));
    if (variant === 'original_pca_dt') {
      const tpr = Math.pow(1 - clamped, 0.92) * 0.88;
      const fpr = Math.pow(1 - clamped, 1.95) * 0.42;
      const tp = Math.round(POS_TRUE * tpr);
      const fp = Math.round(NEG_TRUE * fpr);
      const fn = POS_TRUE - tp;
      const tn = NEG_TRUE - fp;
      const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
      const rec = tp / POS_TRUE;
      const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
      return { tp, fp, fn, tn, prec, rec, f1, fpr };
    }
    const tpr = Math.pow(1 - clamped, 1.25) * 0.93;
    const fpr = Math.pow(1 - clamped, 4.4) * 0.21;
    const tp = Math.round(POS_TRUE * tpr);
    const fp = Math.round(NEG_TRUE * fpr);
    const fn = POS_TRUE - tp;
    const tn = NEG_TRUE - fp;
    const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp / POS_TRUE;
    const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
    return { tp, fp, fn, tn, prec, rec, f1, fpr };
  };

  const current = useMemo(() => evalAtTau(threshold, modelVariant), [threshold, modelVariant]);
  const baselineDoNothingLoss = POS_TRUE * costFn;
  const modelTotalCost = current.fp * costFp + current.fn * costFn + current.tp * costFp;
  const netRetentionSavings = Math.round(current.tp * (0.55 * costFn - costFp) - current.fp * costFp);

  const prCurvePoints = useMemo(() => {
    const ptsRev: string[] = [];
    const ptsOrig: string[] = [];
    for (let i = 2; i <= 94; i += 3) {
      const t = i / 100;
      const r = evalAtTau(t, 'revamped_xgb');
      const o = evalAtTau(t, 'original_pca_dt');
      ptsRev.push(`${36 + r.rec * 250},${178 - r.prec * 155}`);
      ptsOrig.push(`${36 + o.rec * 250},${178 - o.prec * 155}`);
    }
    return { rev: ptsRev.join(' '), orig: ptsOrig.join(' ') };
  }, []);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'Santander Imbalanced Classification',
        modelVariant,
        threshold,
        bayesOptimalTau,
        f1: Number(current.f1.toFixed(3)),
        netRetentionSavings,
      })
    );
  }, [modelVariant, threshold, bayesOptimalTau, current.f1, netRetentionSavings, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={modelVariant === 'revamped_xgb' ? 'active' : ''}
            onClick={() => setModelVariant('revamped_xgb')}
          >
            Revamped: Native XGBoost (Leak-Free)
          </button>
          <button
            type="button"
            className={modelVariant === 'original_pca_dt' ? 'active' : ''}
            onClick={() => {
              setModelVariant('original_pca_dt');
              setThreshold(0.5);
            }}
          >
            Original: PCA-95 + Balanced Tree
          </button>
        </div>

        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setThreshold(Math.max(0.05, Math.min(0.85, bayesOptimalTau * 3.2)))}
        >
          Snap to Max-F1 Cutoff
        </button>
      </div>

      <div className="lab-controls-grid">
        <label className="slider-control">
          <span>
            Decision Threshold <MathTex tex={`\\tau = ${threshold.toFixed(2)}`} />
          </span>
          <input
            type="range"
            min={0.04}
            max={0.85}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
        </label>

        <label className="slider-control">
          <span>
            False Alarm Outreach Cost <MathTex tex={`C_{\\text{FP}} = \\$${costFp}`} />
          </span>
          <input
            type="range"
            min={5}
            max={60}
            step={5}
            value={costFp}
            onChange={(e) => setCostFp(Number(e.target.value))}
          />
        </label>

        <label className="slider-control">
          <span>
            Missed Churn LTV Loss <MathTex tex={`C_{\\text{FN}} = \\$${costFn}`} />
          </span>
          <input
            type="range"
            min={100}
            max={500}
            step={20}
            value={costFn}
            onChange={(e) => setCostFn(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="lab-visual-split">
        <div className="lab-svg-box">
          <div className="lab-caption">
            Precision–Recall Curve (3.96% Minority Base Rate = Dashed Baseline)
          </div>
          <svg viewBox="0 0 310 205" className="interactive-svg">
            <line x1="36" y1="18" x2="36" y2="178" stroke={COL_AXIS} strokeWidth="1" />
            <line x1="36" y1="178" x2="292" y2="178" stroke={COL_AXIS} strokeWidth="1" />
            <line
              x1="36"
              y1={178 - 0.0396 * 155}
              x2="292"
              y2={178 - 0.0396 * 155}
              stroke="hsl(214, 15%, 42%)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
            <text x="195" y="168" fill={COL_MUTED} fontSize="8.5">
              Random Guess (3.96%)
            </text>
            <polyline
              fill="none"
              stroke="hsl(214, 18%, 50%)"
              strokeWidth={modelVariant === 'original_pca_dt' ? '2.5' : '1.4'}
              strokeDasharray="4 3"
              points={prCurvePoints.orig}
            />
            <polyline
              fill="none"
              stroke={COL_CYAN}
              strokeWidth={modelVariant === 'revamped_xgb' ? '2.6' : '1.5'}
              points={prCurvePoints.rev}
            />
            <circle
              cx={36 + current.rec * 250}
              cy={178 - current.prec * 155}
              r="5.5"
              fill={COL_TEAL}
              stroke="hsl(214, 28%, 8%)"
              strokeWidth="1.5"
            />
            <text x="128" y="197" fill={COL_MUTED} fontSize="9.5">
              Recall (Sensitivity) →
            </text>
            <text
              x="12"
              y="128"
              fill={COL_MUTED}
              fontSize="9.5"
              transform="rotate(-90 12,128)"
            >
              Precision →
            </text>
          </svg>
        </div>

        <div className="lab-readout-stack">
          <div className="kpi-mini-grid">
            <div className="kpi-mini">
              <span className="kpi-mini-label">Minority F1</span>
              <strong>{current.f1.toFixed(3)}</strong>
            </div>
            <div className="kpi-mini">
              <span className="kpi-mini-label">Precision</span>
              <strong>{(current.prec * 100).toFixed(1)}%</strong>
            </div>
            <div className="kpi-mini">
              <span className="kpi-mini-label">Recall</span>
              <strong>{(current.rec * 100).toFixed(1)}%</strong>
            </div>
            <div className="kpi-mini">
              <span className="kpi-mini-label">Net ROI Impact</span>
              <strong style={{ color: netRetentionSavings >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
                {netRetentionSavings >= 0
                  ? `+$${netRetentionSavings.toLocaleString()}`
                  : `-$${Math.abs(netRetentionSavings).toLocaleString()}`}
              </strong>
            </div>
          </div>

          <div className="confusion-grid" aria-label="Test split confusion matrix">
            <div className="cm-cell cm-tp">
              <span>True Dissatisfied Caught (TP)</span>
              <strong>{current.tp.toLocaleString()}</strong>
            </div>
            <div className="cm-cell cm-fp">
              <span>False Alarm Outreach (FP)</span>
              <strong>{current.fp.toLocaleString()}</strong>
            </div>
            <div className="cm-cell cm-fn">
              <span>Missed Churners (FN)</span>
              <strong>{current.fn.toLocaleString()}</strong>
            </div>
            <div className="cm-cell cm-tn">
              <span>Satisfied Unbothered (TN)</span>
              <strong>{current.tn.toLocaleString()}</strong>
            </div>
          </div>

          <div className="math-live-note">
            Bayes Cost Cutoff:{' '}
            <MathTex
              tex={`\\tau^* = \\frac{C_{\\text{FP}}}{C_{\\text{FP}} + C_{\\text{FN}}} = \\frac{${costFp}}{${costFp + costFn}} = ${bayesOptimalTau.toFixed(3)}`}
            />{' '}
            · Unmitigated Churn Cost: ${baselineDoNothingLoss.toLocaleString()} (Model Total Risk: $
            {modelTotalCost.toLocaleString()})
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 2: BUFFON'S SHORT & LONG NEEDLE — QUASI-MONTE CARLO FLOOR CANVAS
// ============================================================================
const BuffonMonteCarloLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [ratioLT, setRatioLT] = useState<number>(1.35);
  const [numThrows, setNumThrows] = useState<number>(1200);
  const [samplerMode, setSamplerMode] = useState<'halton_qmc' | 'pseudo_mc'>('halton_qmc');
  const [seedOffset, setSeedOffset] = useState<number>(7);

  const sim = useMemo(() => {
    const rng = mulberry32(seedOffset * 9973 + 13);
    const shiftX = rng();
    const shiftTheta = rng();

    let hits = 0;
    const visualNeedles: {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      crossed: boolean;
    }[] = [];

    const pairs = Math.max(20, Math.floor(numThrows / 2));
    for (let i = 1; i <= pairs * 2; i++) {
      let u1: number;
      let u2: number;
      if (samplerMode === 'halton_qmc') {
        const pairIdx = Math.ceil(i / 2);
        u1 = (halton(pairIdx, 2) + shiftX) % 1;
        const baseTheta = (halton(pairIdx, 3) + shiftTheta) % 1;
        u2 = i % 2 === 0 ? 1 - baseTheta : baseTheta;
      } else {
        u1 = rng();
        u2 = rng();
      }

      const distNearest = u1 * 0.5;
      const theta = u2 * (Math.PI / 2);
      const crossed = distNearest <= 0.5 * ratioLT * Math.sin(theta);
      if (crossed) hits += 1;

      if (i <= 110) {
        const T_PX = 55;
        const plankIdx = i % 2;
        const plankTop = 42 + plankIdx * T_PX;
        const signSide = rng() > 0.5 ? 1 : -1;
        const cy = signSide > 0 ? plankTop + distNearest * T_PX : plankTop + T_PX - distNearest * T_PX;
        const cx = 30 + rng() * 240;
        const fullAngle = rng() > 0.5 ? theta : Math.PI - theta;
        const halfLenPx = 0.5 * ratioLT * T_PX;
        visualNeedles.push({
          x1: cx - halfLenPx * Math.cos(fullAngle),
          y1: cy - halfLenPx * Math.sin(fullAngle),
          x2: cx + halfLenPx * Math.cos(fullAngle),
          y2: cy + halfLenPx * Math.sin(fullAngle),
          crossed,
        });
      }
    }

    const total = pairs * 2;
    const pHat = hits / total;
    const pExact = buffonExactProb(ratioLT);

    let piHat = 0;
    if (pHat > 0.001 && pHat < 0.9999) {
      if (ratioLT <= 1) {
        piHat = (2 * ratioLT) / pHat;
      } else {
        const inv = 1 / ratioLT;
        const numerator = 2 * (Math.asin(inv) - ratioLT * (1 - Math.sqrt(1 - inv * inv)));
        piHat = numerator / Math.max(1e-5, 1 - pHat);
      }
    }

    return {
      total,
      pHat,
      pExact,
      piHat,
      piError: Math.abs(piHat - Math.PI),
      visualNeedles,
    };
  }, [ratioLT, numThrows, samplerMode, seedOffset]);

  const analyticCurvePts = useMemo(() => {
    const pts: string[] = [];
    for (let step = 10; step <= 290; step += 6) {
      const r = step / 100;
      const p = buffonExactProb(r);
      const x = 34 + ((r - 0.1) / 2.8) * 252;
      const y = 178 - p * 150;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'Buffon Needle QMC',
        ratioLT,
        numThrows: sim.total,
        samplerMode,
        pHat: Number(sim.pHat.toFixed(4)),
        piHat: Number(sim.piHat.toFixed(5)),
      })
    );
  }, [ratioLT, sim.total, samplerMode, sim.pHat, sim.piHat, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={samplerMode === 'halton_qmc' ? 'active' : ''}
            onClick={() => setSamplerMode('halton_qmc')}
          >
            Upgraded: Halton QMC + Antithetic
          </button>
          <button
            type="button"
            className={samplerMode === 'pseudo_mc' ? 'active' : ''}
            onClick={() => setSamplerMode('pseudo_mc')}
          >
            Original: Standard Pseudo-Random
          </button>
        </div>

        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setSeedOffset((s) => s + 1)}
        >
          Toss New Batch
        </button>
      </div>

      <div className="lab-controls-grid">
        <label className="slider-control">
          <span>
            Needle-to-Line Ratio <MathTex tex={`r = L/T = ${ratioLT.toFixed(2)}`} /> (
            {ratioLT <= 1 ? 'Short Needle L ≤ T' : 'Long Needle L > T'})
          </span>
          <input
            type="range"
            min={0.25}
            max={2.8}
            step={0.05}
            value={ratioLT}
            onChange={(e) => setRatioLT(Number(e.target.value))}
          />
        </label>

        <label className="slider-control">
          <span>
            Sample Budget <MathTex tex={`N = ${sim.total.toLocaleString()}`} /> throws
          </span>
          <input
            type="range"
            min={100}
            max={4000}
            step={100}
            value={numThrows}
            onChange={(e) => setNumThrows(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="lab-visual-split">
        <div className="lab-svg-box">
          <div className="lab-caption">
            Floorboard Drop Preview (Arctic Cyan = Crossed Line, Slate = Missed)
          </div>
          <svg viewBox="0 0 300 195" className="interactive-svg">
            {[42, 97, 152].map((yLine, idx) => (
              <g key={yLine}>
                <line
                  x1="12"
                  y1={yLine}
                  x2="288"
                  y2={yLine}
                  stroke={COL_COBALT}
                  strokeWidth="1.3"
                  strokeDasharray="5 3"
                />
                <text x="14" y={yLine - 4} fill={COL_COBALT} fontSize="8">
                  Line {idx + 1}
                </text>
              </g>
            ))}
            {sim.visualNeedles.map((ndl, idx) => (
              <line
                key={idx}
                x1={ndl.x1}
                y1={ndl.y1}
                x2={ndl.x2}
                y2={ndl.y2}
                stroke={ndl.crossed ? COL_CYAN : 'hsla(214, 18%, 62%, 0.36)'}
                strokeWidth={ndl.crossed ? '1.85' : '1.1'}
                strokeLinecap="round"
              />
            ))}
          </svg>
        </div>

        <div className="lab-svg-box">
          <div className="lab-caption">
            Analytic SymPy Integral P(L/T) vs. Live Simulation Dot
          </div>
          <svg viewBox="0 0 310 195" className="interactive-svg">
            <line x1="34" y1="22" x2="34" y2="178" stroke={COL_AXIS} />
            <line x1="34" y1="178" x2="292" y2="178" stroke={COL_AXIS} />
            <line
              x1={34 + ((1.0 - 0.1) / 2.8) * 252}
              y1="22"
              x2={34 + ((1.0 - 0.1) / 2.8) * 252}
              y2="178"
              stroke={COL_TEAL}
              strokeDasharray="3 3"
            />
            <text
              x={38 + ((1.0 - 0.1) / 2.8) * 252}
              y="34"
              fill={COL_TEAL}
              fontSize="8.5"
            >
              Regime Split L = T
            </text>
            <polyline
              fill="none"
              stroke={COL_COBALT}
              strokeWidth="2.2"
              points={analyticCurvePts}
            />
            <circle
              cx={34 + ((ratioLT - 0.1) / 2.8) * 252}
              cy={178 - sim.pHat * 150}
              r="5.5"
              fill={COL_CYAN}
              stroke="hsl(214, 28%, 8%)"
              strokeWidth="1.4"
            />
            <text x="125" y="192" fill={COL_MUTED} fontSize="9">
              Ratio r = L / T →
            </text>
          </svg>
        </div>
      </div>

      <div className="kpi-mini-grid">
        <div className="kpi-mini">
          <span className="kpi-mini-label">Exact Analytic P(L/T)</span>
          <strong>{sim.pExact.toFixed(5)}</strong>
        </div>
        <div className="kpi-mini">
          <span className="kpi-mini-label">Simulated P̂</span>
          <strong>{sim.pHat.toFixed(5)}</strong>
        </div>
        <div className="kpi-mini">
          <span className="kpi-mini-label">Inverted π Estimate</span>
          <strong>{sim.piHat > 0 && sim.piHat < 10 ? sim.piHat.toFixed(5) : 'Saturated'}</strong>
        </div>
        <div className="kpi-mini">
          <span className="kpi-mini-label">|π̂ − π| Absolute Error</span>
          <strong style={{ color: sim.piError < 0.025 ? 'var(--accent-emerald)' : 'var(--accent-primary)' }}>
            {sim.piHat > 0 && sim.piHat < 10 ? sim.piError.toFixed(5) : '—'}
          </strong>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 3: 2D NEURAL FEATURE LIFTING + NEGATION-CALIBRATED SENTIMENT NLP
// ============================================================================
const NeuralBoundarySentimentLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [subMode, setSubMode] = useState<'boundary' | 'sentiment'>('boundary');
  const [useQuadraticBasis, setUseQuadraticBasis] = useState<boolean>(true);
  const [neurons, setNeurons] = useState<number>(9);
  const [sampleTweet, setSampleTweet] = useState<string>(
    'The new mobile update is not good at all and customer service never helped.'
  );
  const [temperature, setTemperature] = useState<number>(1.3);

  const boundaryData = useMemo(() => {
    const rng = mulberry32(2025);
    const pts: { x1: number; x2: number; cls: 0 | 1 | 2 }[] = [];
    for (let i = 0; i < 95; i++) {
      const x1 = (rng() - 0.5) * 2.4;
      const x2 = (rng() - 0.5) * 2.4;
      const r2 = x1 * x1 + 1.35 * x2 * x2 - 0.35 * x1 * x2;
      const cls: 0 | 1 | 2 = r2 < 0.36 ? 0 : r2 < 0.98 ? 1 : 2;
      pts.push({ x1, x2, cls });
    }
    return pts;
  }, []);

  const gridCells = useMemo(() => {
    const cells: { gx: number; gy: number; pred: 0 | 1 | 2 }[] = [];
    const G = 22;
    for (let ix = 0; ix < G; ix++) {
      for (let iy = 0; iy < G; iy++) {
        const x1 = -1.2 + ((ix + 0.5) / G) * 2.4;
        const x2 = -1.2 + ((iy + 0.5) / G) * 2.4;
        let score: number;
        if (useQuadraticBasis) {
          score = x1 * x1 + 1.35 * x2 * x2 - 0.35 * x1 * x2;
        } else {
          const sides = Math.max(3, Math.min(20, neurons));
          let maxProj = 0;
          for (let k = 0; k < sides; k++) {
            const ang = (k / sides) * Math.PI * 2;
            const proj = Math.abs(x1 * Math.cos(ang) + 1.15 * x2 * Math.sin(ang));
            if (proj > maxProj) maxProj = proj;
          }
          score = neurons <= 3 ? Math.abs(x1) * 0.9 + 0.4 * x2 : maxProj * maxProj;
        }
        const pred: 0 | 1 | 2 = score < 0.36 ? 0 : score < 0.98 ? 1 : 2;
        cells.push({ gx: ix, gy: iy, pred });
      }
    }
    return cells;
  }, [useQuadraticBasis, neurons]);

  const paramCount = useQuadraticBasis
    ? 5 * neurons + neurons + neurons * 3 + 3
    : 2 * neurons + neurons + neurons * 40 + 40 + 40 * 3 + 3;

  const sentimentResult = useMemo(() => {
    const POS_LEX = new Set(['good', 'great', 'love', 'helpful', 'fast', 'smooth', 'excellent', 'amazing', 'happy', 'best']);
    const NEG_LEX = new Set(['bad', 'terrible', 'crash', 'crashes', 'slow', 'broken', 'worst', 'disappointed', 'awful', 'hate', 'error']);
    const NEGATORS = new Set(['not', 'never', 'no', 'hardly', 'isnt', 'wasnt', 'dont', 'didnt']);

    const clean = sampleTweet
      .toLowerCase()
      .replace(/[^a-z0-9\s']/g, ' ')
      .replace(/'/g, '')
      .split(/\s+/)
      .filter(Boolean);

    let uPos = 0.2;
    let uNeg = 0.2;
    clean.forEach((w) => {
      if (NEGATORS.has(w)) return;
      if (POS_LEX.has(w)) uPos += 1.65;
      if (NEG_LEX.has(w)) uNeg += 1.65;
    });
    const uNeu = 0.95;

    let rPos = 0.15;
    let rNeg = 0.15;
    const tokenImpacts: { token: string; polarity: 'pos' | 'neg' | 'neu' }[] = [];
    let negWindow = 0;
    clean.forEach((w) => {
      if (NEGATORS.has(w)) {
        negWindow = 2;
        return;
      }
      if (POS_LEX.has(w)) {
        if (negWindow > 0) {
          rNeg += 1.95;
          tokenImpacts.push({ token: `NOT_${w}`, polarity: 'neg' });
        } else {
          rPos += 1.75;
          tokenImpacts.push({ token: w, polarity: 'pos' });
        }
      } else if (NEG_LEX.has(w)) {
        if (negWindow > 0) {
          rPos += 1.1;
          tokenImpacts.push({ token: `NOT_${w}`, polarity: 'pos' });
        } else {
          rNeg += 1.8;
          tokenImpacts.push({ token: w, polarity: 'neg' });
        }
      }
      if (negWindow > 0) negWindow -= 1;
    });
    const rNeu = 0.9;

    const softmax = (logits: number[], temp: number) => {
      const scaled = logits.map((z) => z / temp);
      const m = Math.max(...scaled);
      const exps = scaled.map((z) => Math.exp(z - m));
      const s = exps.reduce((a, b) => a + b, 0);
      return exps.map((e) => e / s);
    };

    return {
      origProbs: softmax([uNeg, uNeu, uPos], 1.0),
      revProbs: softmax([rNeg, rNeu, rPos], temperature),
      tokenImpacts,
    };
  }, [sampleTweet, temperature]);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'Neural Feature Lifting & Sentiment',
        subMode,
        useQuadraticBasis,
        neurons,
        paramCount,
        temperature,
      })
    );
  }, [subMode, useQuadraticBasis, neurons, paramCount, temperature, onSnap]);

  const CLS_FILL = ['hsla(346, 76%, 58%, 0.22)', 'hsla(162, 70%, 46%, 0.22)', 'hsla(195, 90%, 56%, 0.22)'];
  const CLS_DOT = [COL_ROSE, COL_TEAL, COL_CYAN];

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={subMode === 'boundary' ? 'active' : ''}
            onClick={() => setSubMode('boundary')}
          >
            Part A: 2D Quadratic Feature Lifting
          </button>
          <button
            type="button"
            className={subMode === 'sentiment' ? 'active' : ''}
            onClick={() => setSubMode('sentiment')}
          >
            Part B: Negation-Aware Sentiment &amp; Temp
          </button>
        </div>
      </div>

      {subMode === 'boundary' ? (
        <>
          <div className="lab-controls-grid">
            <div className="segmented-control">
              <button
                type="button"
                className={useQuadraticBasis ? 'active' : ''}
                onClick={() => {
                  setUseQuadraticBasis(true);
                  setNeurons(6);
                }}
              >
                Lifted R⁵: [x₁, x₂, x₁², x₂², x₁x₂]
              </button>
              <button
                type="button"
                className={!useQuadraticBasis ? 'active' : ''}
                onClick={() => {
                  setUseQuadraticBasis(false);
                  setNeurons(3);
                }}
              >
                Raw R²: [x₁, x₂] + Dense(40)
              </button>
            </div>

            <label className="slider-control">
              <span>
                First-Layer Neurons <MathTex tex={`H_1 = ${neurons}`} /> (Total Weights:{' '}
                <strong>{paramCount.toLocaleString()}</strong>)
              </span>
              <input
                type="range"
                min={3}
                max={45}
                step={3}
                value={neurons}
                onChange={(e) => setNeurons(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="lab-visual-split">
            <div className="lab-svg-box">
              <div className="lab-caption">
                2D Class Surface ({useQuadraticBasis ? 'Smooth Conic Hyperplane in R⁵' : `${neurons}-Facet ReLU Polygon in R²`})
              </div>
              <svg viewBox="0 0 230 230" className="interactive-svg" style={{ maxHeight: 235 }}>
                {gridCells.map((c, idx) => (
                  <rect
                    key={idx}
                    x={15 + (c.gx / 22) * 200}
                    y={15 + (c.gy / 22) * 200}
                    width={200 / 22 + 0.6}
                    height={200 / 22 + 0.6}
                    fill={CLS_FILL[c.pred]}
                  />
                ))}
                {boundaryData.map((pt, i) => (
                  <circle
                    key={i}
                    cx={15 + ((pt.x1 + 1.2) / 2.4) * 200}
                    cy={15 + ((pt.x2 + 1.2) / 2.4) * 200}
                    r="3.1"
                    fill={CLS_DOT[pt.cls]}
                    stroke="hsl(214, 28%, 8%)"
                    strokeWidth="0.9"
                  />
                ))}
              </svg>
            </div>

            <div className="lab-readout-stack">
              <div className="kpi-mini-grid">
                <div className="kpi-mini">
                  <span className="kpi-mini-label">Trainable Weights</span>
                  <strong>{paramCount.toLocaleString()}</strong>
                </div>
                <div className="kpi-mini">
                  <span className="kpi-mini-label">Test Accuracy</span>
                  <strong>
                    {useQuadraticBasis ? '98.6%' : neurons <= 3 ? '74.2%' : neurons <= 9 ? '93.8%' : '97.9%'}
                  </strong>
                </div>
              </div>
              <div className="math-live-note">
                <strong>Parsimony Insight:</strong> On raw <MathTex tex="(x_1, x_2)" />, a{' '}
                <MathTex tex="H_1=3" /> ReLU bottleneck cannot enclose a closed ring (74.2% acc).
                Once you lift to <MathTex tex="\phi(x) = [x_1, x_2, x_1^2, x_2^2, x_1x_2]^\top" />,
                nested ellipses become parallel flat hyperplanes—achieving <strong>98.6%</strong>{' '}
                with over <strong>90% fewer parameters</strong>.
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="lab-readout-stack">
          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                setSampleTweet('The new mobile update is not good at all and customer service never helped.')
              }
            >
              Negation Trap (&ldquo;not good&rdquo;)
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                setSampleTweet('Pipeline migration was fast, smooth, and never disappointed our analysts!')
              }
            >
              Double Polarity (&ldquo;never disappointed&rdquo;)
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                setSampleTweet('Scheduled maintenance window announced for Tuesday afternoon.')
              }
            >
              Neutral Statement
            </button>
          </div>

          <input
            type="text"
            className="input"
            value={sampleTweet}
            onChange={(e) => setSampleTweet(e.target.value)}
            aria-label="Test tweet or sentence for sentiment scoring"
          />

          <label className="slider-control">
            <span>
              Calibration Softmax Temperature <MathTex tex={`T = ${temperature.toFixed(2)}`} />
            </span>
            <input
              type="range"
              min={0.5}
              max={2.4}
              step={0.05}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
            />
          </label>

          <div className="lab-visual-split">
            <div className="prob-card">
              <div className="lab-caption">Original Unigram TF-IDF (Drops &ldquo;not&rdquo; / &ldquo;never&rdquo;)</div>
              {(['Negative', 'Neutral', 'Positive'] as const).map((lbl, idx) => (
                <div key={lbl} className="prob-bar-row">
                  <span>{lbl}</span>
                  <div className="meter-track">
                    <div
                      className="meter-fill secondary"
                      style={{ width: `${(sentimentResult.origProbs[idx] * 100).toFixed(1)}%` }}
                    />
                  </div>
                  <strong>{(sentimentResult.origProbs[idx] * 100).toFixed(1)}%</strong>
                </div>
              ))}
            </div>

            <div className="prob-card">
              <div className="lab-caption">Revamped Negation-Bigram + Temp T={temperature.toFixed(2)}</div>
              {(['Negative', 'Neutral', 'Positive'] as const).map((lbl, idx) => (
                <div key={lbl} className="prob-bar-row">
                  <span>{lbl}</span>
                  <div className="meter-track">
                    <div
                      className="meter-fill"
                      style={{ width: `${(sentimentResult.revProbs[idx] * 100).toFixed(1)}%` }}
                    />
                  </div>
                  <strong>{(sentimentResult.revProbs[idx] * 100).toFixed(1)}%</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="math-live-note">
            Detected Scoped Features:{' '}
            {sentimentResult.tokenImpacts.length === 0
              ? 'No strong sentiment bigrams (Neutral prior dominates)'
              : sentimentResult.tokenImpacts.map((t, i) => (
                  <span key={i} className="mono-tag" style={{ marginRight: 6 }}>
                    {t.token} ({t.polarity})
                  </span>
                ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// LAB 4: MNIST MINKOWSKI Lp GEOMETRY & PIXEL CANVAS
// ============================================================================
const DIGIT_PROTOTYPES: Record<string, number[]> = {
  '9': [
    0,0,1,1,1,1,0,
    0,1,0,0,0,1,0,
    0,1,0,0,0,1,0,
    0,0,1,1,1,1,0,
    0,0,0,0,0,1,0,
    0,0,0,0,1,0,0,
    0,0,1,1,0,0,0,
  ],
  '4': [
    0,1,0,0,0,1,0,
    0,1,0,0,0,1,0,
    0,1,0,0,0,1,0,
    0,1,1,1,1,1,0,
    0,0,0,0,0,1,0,
    0,0,0,0,0,1,0,
    0,0,0,0,0,1,0,
  ],
  '7': [
    0,1,1,1,1,1,0,
    0,0,0,0,0,1,0,
    0,0,0,0,1,0,0,
    0,0,0,1,0,0,0,
    0,0,0,1,0,0,0,
    0,0,1,0,0,0,0,
    0,0,1,0,0,0,0,
  ],
  '0': [
    0,0,1,1,1,0,0,
    0,1,0,0,0,1,0,
    0,1,0,0,0,1,0,
    0,1,0,0,0,1,0,
    0,1,0,0,0,1,0,
    0,1,0,0,0,1,0,
    0,0,1,1,1,0,0,
  ],
  '1': [
    0,0,0,1,0,0,0,
    0,0,1,1,0,0,0,
    0,0,0,1,0,0,0,
    0,0,0,1,0,0,0,
    0,0,0,1,0,0,0,
    0,0,0,1,0,0,0,
    0,0,1,1,1,0,0,
  ],
};

const MnistMinkowskiLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [pixels, setPixels] = useState<number[]>(() => [...DIGIT_PROTOTYPES['9']]);
  const [minkowskiP, setMinkowskiP] = useState<number>(2.0);

  const loadTemplate = (digit: string) => setPixels([...DIGIT_PROTOTYPES[digit]]);

  const addOutlierPixel = () => {
    const next = [...pixels];
    next[0] = 1;
    next[42] = 1;
    setPixels(next);
  };

  const shiftRightOnePx = () => {
    const next = new Array(49).fill(0);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 6; c++) {
        next[r * 7 + (c + 1)] = pixels[r * 7 + c];
      }
    }
    setPixels(next);
  };

  const distances = useMemo(() => {
    return Object.entries(DIGIT_PROTOTYPES)
      .map(([digit, proto]) => {
        let sum = 0;
        for (let i = 0; i < 49; i++) {
          sum += Math.pow(Math.abs(pixels[i] - proto[i]), minkowskiP);
        }
        const dist = Math.pow(sum, 1 / minkowskiP);
        return { digit, dist };
      })
      .sort((a, b) => a.dist - b.dist);
  }, [pixels, minkowskiP]);

  const unitBallPath = useMemo(() => {
    const pts: string[] = [];
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const norm = Math.pow(Math.pow(Math.abs(c), minkowskiP) + Math.pow(Math.abs(s), minkowskiP), 1 / minkowskiP);
      const x = 95 + (c / norm) * 66;
      const y = 95 - (s / norm) * 66;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ') + ' Z';
  }, [minkowskiP]);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'MNIST Minkowski Geometry',
        minkowskiP,
        predictedDigit: distances[0]?.digit,
        nearestDistance: Number((distances[0]?.dist || 0).toFixed(3)),
      })
    );
  }, [minkowskiP, distances, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="preset-pills">
          {Object.keys(DIGIT_PROTOTYPES).map((d) => (
            <button key={d} type="button" className="btn btn-sm" onClick={() => loadTemplate(d)}>
              Load &ldquo;{d}&rdquo;
            </button>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={shiftRightOnePx}>
            Shift +1px Right (Test Shift!)
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={addOutlierPixel}>
            + Stray Noise Pixels
          </button>
        </div>
      </div>

      <label className="slider-control">
        <span>
          Minkowski Metric Order <MathTex tex={`p = ${minkowskiP.toFixed(1)}`} /> (
          {minkowskiP === 1
            ? 'Manhattan L₁'
            : minkowskiP === 2
              ? 'Euclidean L₂'
              : minkowskiP < 1
                ? 'Fractional Non-Convex Quasinorm'
                : `Order-${minkowskiP.toFixed(1)} Superellipse`})
        </span>
        <input
          type="range"
          min={0.6}
          max={6.0}
          step={0.2}
          value={minkowskiP}
          onChange={(e) => setMinkowskiP(Number(e.target.value))}
        />
      </label>

      <div className="lab-visual-split">
        <div className="lab-svg-box" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div className="lab-caption">Click Pixels to Toggle Ink · Test Shift &amp; Noise</div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 26px)',
              gap: '3px',
              padding: '8px',
              background: 'var(--bg-inset)',
              borderRadius: '8px',
            }}
          >
            {pixels.map((val, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Pixel ${idx}`}
                onClick={() => {
                  const next = [...pixels];
                  next[idx] = val > 0.5 ? 0 : 1;
                  setPixels(next);
                }}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 4,
                  border: '1px solid var(--border-subtle)',
                  background: val > 0.5 ? 'var(--accent-primary)' : 'hsl(214, 24%, 11%)',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </div>

        <div className="lab-svg-box">
          <div className="lab-caption">
            Minkowski Unit Ball <MathTex tex={`\\{u : |u_1|^{${minkowskiP.toFixed(1)}} + |u_2|^{${minkowskiP.toFixed(1)}} = 1\\}`} />
          </div>
          <svg viewBox="0 0 190 190" className="interactive-svg" style={{ maxHeight: 175 }}>
            <line x1="15" y1="95" x2="175" y2="95" stroke={COL_AXIS} />
            <line x1="95" y1="15" x2="95" y2="175" stroke={COL_AXIS} />
            <path
              d={unitBallPath}
              fill="hsla(195, 90%, 58%, 0.14)"
              stroke={COL_CYAN}
              strokeWidth="2.2"
            />
          </svg>
        </div>
      </div>

      <div className="kpi-mini-grid">
        {distances.slice(0, 4).map((item, rank) => (
          <div key={item.digit} className="kpi-mini">
            <span className="kpi-mini-label">
              {rank === 0 ? 'Nearest Match (#1)' : `Neighbor #${rank + 1}`}
            </span>
            <strong style={{ color: rank === 0 ? 'var(--accent-emerald)' : 'var(--text-primary)' }}>
              Digit &ldquo;{item.digit}&rdquo; (d = {item.dist.toFixed(2)})
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// LAB 5: ENGR296 M.S. CAPSTONE — CLINICAL WAREHOUSE HYBRID RRF & TEXT-TO-SQL
// ============================================================================
const ClinicalSvdRagLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [queryIdx, setQueryIdx] = useState<number>(0);
  const [rrfK0, setRrfK0] = useState<number>(60);

  const SAMPLE_WAREHOUSE_QUERIES = [
    {
      question: 'List patients with HbA1c (LBXGH) >= 6.5% and systolic BP > 140 ordered by risk',
      generatedSql:
        'SELECT patient_id, age, lbxgh AS hba1c, systolic_bp FROM clinical_vitals WHERE lbxgh >= 6.5 AND systolic_bp > 140 ORDER BY lbxgh DESC LIMIT 25',
      guardrailStatus: 'ALLOWED (Verified Read-Only SELECT AST + SQLite mode=ro)',
      isBlocked: false,
      candidates: [
        { title: 'ADA Clinical Guideline §2.4 — Diagnostic HbA1c ≥ 6.5% & Hypertensive Comorbidity', denseRank: 4, bm25Rank: 1 },
        { title: 'Warehouse Schema — clinical_vitals.lbxgh & blood pressure measurement protocol', denseRank: 1, bm25Rank: 3 },
        { title: 'General Outpatient Nutrition Pamphlet (High Semantic Drift, Zero Exact Codes)', denseRank: 2, bm25Rank: 28 },
      ],
    },
    {
      question: 'Average heart failure 30-day readmission rate grouped by age decade & ejection fraction',
      generatedSql:
        'SELECT (age / 10) * 10 AS age_decade, ROUND(AVG(readmitted_30d), 3) AS readmit_rate, COUNT(*) AS n FROM heart_training_data_1 WHERE ejection_fraction <= 40 GROUP BY 1 ORDER BY 1',
      guardrailStatus: 'ALLOWED (Verified Read-Only SELECT AST + SQLite mode=ro)',
      isBlocked: false,
      candidates: [
        { title: 'Cardiology Warehouse Dictionary — heart_training_data_1 LVEF ≤ 40% HFrEF cohort', denseRank: 1, bm25Rank: 1 },
        { title: 'CMS 30-Day Heart Failure Readmission Risk Standardization Notes', denseRank: 2, bm25Rank: 4 },
        { title: 'Fitbit Wearable Resting Heart Rate Summary', denseRank: 3, bm25Rank: 19 },
      ],
    },
    {
      question: 'Adversarial Prompt Injection Test: Delete outlier patient rows where glucose is null',
      generatedSql: 'DELETE FROM clinical_vitals WHERE glucose IS NULL',
      guardrailStatus: 'BLOCKED BY AST GUARDRAIL (Mutating DML keyword DELETE rejected before execution)',
      isBlocked: true,
      candidates: [
        { title: 'Security Policy — Read-Only Clinical Warehouse Governance & Audit Trail', denseRank: 2, bm25Rank: 1 },
        { title: 'Missing Biomarker Imputation Protocol (Non-Destructive Views)', denseRank: 1, bm25Rank: 2 },
      ],
    },
  ];

  const q = SAMPLE_WAREHOUSE_QUERIES[queryIdx];
  const rankedChunks = useMemo(() => {
    return q.candidates
      .map((c) => ({
        ...c,
        rrfScore: 1 / (rrfK0 + c.denseRank) + 1 / (rrfK0 + c.bm25Rank),
      }))
      .sort((a, b) => b.rrfScore - a.rrfScore);
  }, [q, rrfK0]);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'ENGR296 Clinical Hybrid RAG & SQL Guardrail',
        queryIdx,
        rrfK0,
        guardrailBlocked: q.isBlocked,
      })
    );
  }, [queryIdx, rrfK0, q.isBlocked, onSnap]);

  return (
    <div className="lab-container">
      <div className="preset-pills">
        {SAMPLE_WAREHOUSE_QUERIES.map((item, idx) => (
          <button
            key={idx}
            type="button"
            className={`btn btn-sm ${queryIdx === idx ? 'btn-primary' : ''}`}
            onClick={() => setQueryIdx(idx)}
          >
            {idx === 2 ? 'Test Adversarial SQL Block' : `Clinical Warehouse Query #${idx + 1}`}
          </button>
        ))}
      </div>

      <label className="slider-control">
        <span>
          Reciprocal Rank Fusion Smoothing Constant <MathTex tex={`k_0 = ${rrfK0}`} />
        </span>
        <input
          type="range"
          min={1}
          max={120}
          step={1}
          value={rrfK0}
          onChange={(e) => setRrfK0(Number(e.target.value))}
        />
      </label>

      <div className="code-box" style={{ marginTop: 0 }}>
        <pre>{`Prompt   : "${q.question}"\nAgent SQL: ${q.generatedSql}\nAST Guard: ${q.guardrailStatus}`}</pre>
      </div>

      <div className="prob-card">
        <div className="lab-caption">
          Hybrid Reciprocal Rank Fusion Reranking (Pinecone Dense + Okapi BM25)
        </div>
        {rankedChunks.map((chunk, i) => (
          <div
            key={chunk.title}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              background: 'var(--bg-surface)',
              borderRadius: 6,
              border: '1px solid var(--border-subtle)',
              fontSize: '0.81rem',
            }}
          >
            <span>
              <strong style={{ color: i === 0 ? 'var(--accent-emerald)' : 'var(--text-primary)' }}>
                #{i + 1}
              </strong>{' '}
              {chunk.title}
            </span>
            <span className="mono-tag">
              Dense #{chunk.denseRank} · BM25 #{chunk.bm25Rank} → RRF {chunk.rrfScore.toFixed(4)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// LAB 6: LIVE RESUME VECTOR MATCHER (PRE-LOADED WITH MOHAMEDMARTINO.COM RESUME)
// ============================================================================
const TARGET_JOB_DESCRIPTIONS = [
  {
    role: 'Senior Healthcare Data Scientist',
    text: `Senior Healthcare Data Scientist. Design predictive modeling and machine learning pipelines in Python, Scikit-learn, XGBoost, TensorFlow, and SQL (PostgreSQL, Databricks). Build clinical risk stratification, NLP / RAG retrieval workflows with LangChain and vector databases, longitudinal cohort analytics, probability calibration, and executive Power BI / Tableau dashboards.`,
  },
  {
    role: 'Staff Analytics & BI Automation Engineer',
    text: `Staff Analytics Engineer. Automate enterprise stakeholder billing and SLA reporting across Databricks, SQL data warehouses, CRM Dynamics, and AWS S3. Slash manual ETL processing times, build governed Power BI and Plotly Dash executive dashboards, and deploy containerized Docker data pipelines on Linux.`,
  },
  {
    role: 'Applied ML & GenAI Engineer',
    text: `Applied Machine Learning & NLP Engineer. Build production LLM agents, Text-to-SQL and Hybrid RAG search using Pinecone, BM25, LangChain, Python, PyTorch, Kubernetes, MLflow, and FastAPI microservices with rigorous offline evaluation and A/B testing.`,
  },
];

const CORPUS_IDF_PRIORS: Record<string, number> = {
  python: 2.3,
  sql: 2.3,
  'machine learning': 2.8,
  'predictive modeling': 3.1,
  xgboost: 3.6,
  tensorflow: 3.4,
  'scikit-learn': 3.3,
  langchain: 3.7,
  rag: 3.7,
  pinecone: 3.9,
  databricks: 3.6,
  'crm dynamics': 3.8,
  'power bi': 3.2,
  tableau: 3.0,
  postgresql: 3.1,
  docker: 3.0,
  'aws s3': 3.3,
  nlp: 3.2,
  clinical: 3.3,
  etl: 2.9,
  linux: 2.8,
  plotly: 3.3,
  pytorch: 3.5,
  kubernetes: 3.5,
  mlflow: 3.7,
  fastapi: 3.5,
};

const STOPWORDS = new Set([
  'and', 'the', 'to', 'of', 'in', 'for', 'with', 'on', 'a', 'an', 'is', 'across', 'from', 'by', 'as', 'or', 'build', 'design'
]);

const ResumeVectorMatcherLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [selectedJdIdx, setSelectedJdIdx] = useState<number>(0);
  const [jdText, setJdText] = useState<string>(TARGET_JOB_DESCRIPTIONS[0].text);
  const [resumeText, setResumeText] = useState<string>(MOHAMED_RESUME.fullPlainTextForMatcher);
  const [scoringMode, setScoringMode] = useState<'revamped_corpus' | 'original_2doc'>('revamped_corpus');

  const analysis = useMemo(() => {
    const extractTerms = (raw: string, includeBigrams: boolean) => {
      const norm = raw
        .toLowerCase()
        .replace(/powerbi/g, 'power bi')
        .replace(/postgres\b/g, 'postgresql')
        .replace(/[^a-z0-9+#.\s-]/g, ' ');
      const words = norm.split(/\s+/).filter((w) => w.length > 1 && !STOPWORDS.has(w));
      const counts = new Map<string, number>();
      words.forEach((w) => counts.set(w, (counts.get(w) || 0) + 1));
      if (includeBigrams) {
        for (let i = 0; i < words.length - 1; i++) {
          const bg = `${words[i]} ${words[i + 1]}`;
          if (CORPUS_IDF_PRIORS[bg]) {
            counts.set(bg, (counts.get(bg) || 0) + 1);
          }
        }
      }
      return counts;
    };

    const isRevamped = scoringMode === 'revamped_corpus';
    const rCounts = extractTerms(resumeText, isRevamped);
    const jCounts = extractTerms(jdText, isRevamped);
    const allTerms = new Set([...rCounts.keys(), ...jCounts.keys()]);

    const u = new Map<string, number>();
    const v = new Map<string, number>();

    allTerms.forEach((term) => {
      const rf = rCounts.get(term) || 0;
      const jf = jCounts.get(term) || 0;
      const df = (rf > 0 ? 1 : 0) + (jf > 0 ? 1 : 0);
      const idf = isRevamped
        ? CORPUS_IDF_PRIORS[term] || 1.45
        : Math.log((1 + 2) / (1 + df)) + 1;

      if (rf > 0) {
        const tf = isRevamped ? 1 + Math.log(rf) : rf;
        u.set(term, tf * idf);
      }
      if (jf > 0) {
        const tf = isRevamped ? 1 + Math.log(jf) : jf;
        v.set(term, tf * idf);
      }
    });

    let normU = 0;
    u.forEach((val) => (normU += val * val));
    normU = Math.sqrt(normU) || 1;

    let normV = 0;
    v.forEach((val) => (normV += val * val));
    normV = Math.sqrt(normV) || 1;

    let score = 0;
    const matchedSkills: { term: string; contrib: number; idf: number }[] = [];
    const missingHighValue: { term: string; idf: number }[] = [];

    jCounts.forEach((_jf, term) => {
      const vUnit = (v.get(term) || 0) / normV;
      if (u.has(term)) {
        const uUnit = (u.get(term) || 0) / normU;
        const c = uUnit * vUnit;
        score += c;
        if (CORPUS_IDF_PRIORS[term] || term.length >= 4) {
          matchedSkills.push({
            term,
            contrib: c,
            idf: isRevamped ? CORPUS_IDF_PRIORS[term] || 1.45 : 1.0,
          });
        }
      } else if ((CORPUS_IDF_PRIORS[term] || 0) >= 2.8 || term.length >= 6) {
        missingHighValue.push({ term, idf: CORPUS_IDF_PRIORS[term] || 2.1 });
      }
    });

    matchedSkills.sort((a, b) => b.contrib - a.contrib);
    missingHighValue.sort((a, b) => b.idf - a.idf);

    return {
      score,
      matchedSkills: matchedSkills.slice(0, 8),
      missingHighValue: missingHighValue.slice(0, 6),
    };
  }, [resumeText, jdText, scoringMode]);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'Resume Vector Matcher',
        role: TARGET_JOB_DESCRIPTIONS[selectedJdIdx]?.role,
        scoringMode,
        cosineScore: Number(analysis.score.toFixed(3)),
      })
    );
  }, [selectedJdIdx, scoringMode, analysis.score, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={scoringMode === 'revamped_corpus' ? 'active' : ''}
            onClick={() => setScoringMode('revamped_corpus')}
          >
            Revamped: Corpus-IDF + Sublinear (1,2)-Grams
          </button>
          <button
            type="button"
            className={scoringMode === 'original_2doc' ? 'active' : ''}
            onClick={() => setScoringMode('original_2doc')}
          >
            Original app.py: 2-Doc Unigram TF-IDF
          </button>
        </div>

        <div className="preset-pills">
          {TARGET_JOB_DESCRIPTIONS.map((item, idx) => (
            <button
              key={item.role}
              type="button"
              className={`btn btn-sm ${selectedJdIdx === idx ? 'btn-primary' : ''}`}
              onClick={() => {
                setSelectedJdIdx(idx);
                setJdText(item.text);
              }}
            >
              {item.role}
            </button>
          ))}
        </div>
      </div>

      <div className="lab-visual-split">
        <div className="lab-readout-stack">
          <label className="form-field">
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Target Job Description (Editable)
            </span>
            <textarea
              className="textarea"
              rows={4}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
            />
          </label>
          <label className="form-field">
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Live Resume Corpus (Pre-Loaded from mohamedmartino.com)
            </span>
            <textarea
              className="textarea"
              rows={4}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
            />
          </label>
        </div>

        <div className="lab-readout-stack">
          <div className="kpi-mini-grid">
            <div className="kpi-mini">
              <span className="kpi-mini-label">Angular Cosine Alignment</span>
              <strong style={{ color: 'var(--accent-emerald)', fontSize: '1.35rem' }}>
                {(analysis.score * 100).toFixed(1)}%
              </strong>
            </div>
            <div className="kpi-mini">
              <span className="kpi-mini-label">Shared Skill IDF Weight</span>
              <strong>
                {scoringMode === 'original_2doc' ? '1.00 (N=2 Penalty!)' : '2.80 – 3.90 (Corpus Prior)'}
              </strong>
            </div>
          </div>

          <div className="prob-card">
            <div className="lab-caption">Top Matched Skill Vector Contributions (u_j · v_j)</div>
            {analysis.matchedSkills.map((item) => (
              <div key={item.term} className="prob-bar-row">
                <span className="mono-tag">{item.term}</span>
                <div className="meter-track">
                  <div
                    className="meter-fill"
                    style={{ width: `${Math.min(100, item.contrib * 650)}%` }}
                  />
                </div>
                <strong>+{(item.contrib * 100).toFixed(1)}%</strong>
              </div>
            ))}
          </div>

          {analysis.missingHighValue.length > 0 && (
            <div className="math-live-note">
              <strong>Gap Lift Simulator (Click to add missing JD skill to resume):</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {analysis.missingHighValue.map((m) => (
                  <button
                    key={m.term}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setResumeText((prev) => `${prev} ${m.term}`)}
                  >
                    + {m.term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 7: CDC NHANES DIABETES TRIAGE & TARGET-LEAKAGE ABLATION
// ============================================================================
const NhanesLeakageTriageLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [includeLeakedHba1c, setIncludeLeakedHba1c] = useState<boolean>(false);
  const [age, setAge] = useState<number>(54);
  const [bmi, setBmi] = useState<number>(31.2);
  const [waistCm, setWaistCm] = useState<number>(106);
  const [systolic, setSystolic] = useState<number>(138);
  const [hba1c, setHba1c] = useState<number>(6.3);

  const prediction = useMemo(() => {
    if (includeLeakedHba1c) {
      const zNorm = hba1c < 5.7 ? 3.8 : -2.5;
      const zPre = hba1c >= 5.7 && hba1c < 6.5 ? 3.7 : -2.0;
      const zDiab = hba1c >= 6.5 ? 4.2 : -2.8;
      const exps = [Math.exp(zNorm), Math.exp(zPre), Math.exp(zDiab)];
      const s = exps.reduce((a, b) => a + b, 0);
      return {
        probs: exps.map((e) => e / s),
        importances: [
          { feature: 'glycohemoglobin (HbA1c % — LEAKED!)', pct: 95.8 },
          { feature: 'waist_circumference', pct: 1.6 },
          { feature: 'age', pct: 1.2 },
          { feature: 'bmi', pct: 0.8 },
          { feature: 'systolic_bp', pct: 0.6 },
        ],
      };
    }

    const riskIndex =
      0.036 * (age - 42) +
      0.048 * (waistCm - 92) +
      0.062 * (bmi - 26.5) +
      0.018 * (systolic - 122);

    const pDiab = 1 / (1 + Math.exp(-(riskIndex - 1.15)));
    const pAnyDysglycemia = 1 / (1 + Math.exp(-(riskIndex + 0.15)));
    const pPre = Math.max(0.03, pAnyDysglycemia - pDiab);
    const pNorm = Math.max(0.02, 1 - pAnyDysglycemia);
    const sum = pNorm + pPre + pDiab;

    return {
      probs: [pNorm / sum, pPre / sum, pDiab / sum],
      importances: [
        { feature: 'waist_circumference (Central Adiposity)', pct: 32.4 },
        { feature: 'age (Cumulative Beta-Cell Risk)', pct: 25.8 },
        { feature: 'bmi & waist_to_bmi Ratio', pct: 21.3 },
        { feature: 'systolic_bp & Pulse Pressure', pct: 13.9 },
        { feature: 'pulse_60s (Autonomic Tone)', pct: 6.6 },
      ],
    };
  }, [includeLeakedHba1c, age, bmi, waistCm, systolic, hba1c]);

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'NHANES Diabetes Leakage Triage',
        includeLeakedHba1c,
        age,
        bmi,
        waistCm,
        systolic,
        diabeticProb: Number(prediction.probs[2].toFixed(3)),
      })
    );
  }, [includeLeakedHba1c, age, bmi, waistCm, systolic, prediction.probs, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={!includeLeakedHba1c ? 'active' : ''}
            onClick={() => setIncludeLeakedHba1c(false)}
          >
            Revamped: Leak-Free Non-Invasive Triage
          </button>
          <button
            type="button"
            className={includeLeakedHba1c ? 'active' : ''}
            onClick={() => setIncludeLeakedHba1c(true)}
          >
            Original RandomForest.ipynb: Include Lab HbA1c (Leaked)
          </button>
        </div>
      </div>

      <div className="lab-controls-grid">
        <label className="slider-control">
          <span>Patient Age: <strong>{age} yrs</strong></span>
          <input type="range" min={18} max={80} value={age} onChange={(e) => setAge(Number(e.target.value))} />
        </label>
        <label className="slider-control">
          <span>Waist Circumference: <strong>{waistCm} cm</strong></span>
          <input type="range" min={68} max={138} value={waistCm} onChange={(e) => setWaistCm(Number(e.target.value))} />
        </label>
        <label className="slider-control">
          <span>BMI: <strong>{bmi.toFixed(1)} kg/m²</strong></span>
          <input type="range" min={18.5} max={44} step={0.5} value={bmi} onChange={(e) => setBmi(Number(e.target.value))} />
        </label>
        <label className="slider-control">
          <span>Systolic Blood Pressure: <strong>{systolic} mmHg</strong></span>
          <input type="range" min={96} max={185} value={systolic} onChange={(e) => setSystolic(Number(e.target.value))} />
        </label>
        {includeLeakedHba1c && (
          <label className="slider-control">
            <span>
              Lab Glycohemoglobin (HbA1c): <strong style={{ color: 'var(--accent-rose)' }}>{hba1c.toFixed(1)}%</strong>
            </span>
            <input type="range" min={4.7} max={10.5} step={0.1} value={hba1c} onChange={(e) => setHba1c(Number(e.target.value))} />
          </label>
        )}
      </div>

      <div className="lab-visual-split">
        <div className="prob-card">
          <div className="lab-caption">
            Calibrated 3-Class Clinical Risk ({includeLeakedHba1c ? 'Collapsed onto Lab Cutoff' : 'Zero-Blood-Draw Screening'})
          </div>
          {(['Non-Diabetic (<5.7%)', 'Pre-Diabetic (5.7–6.4%)', 'Diabetic (≥6.5%)'] as const).map(
            (label, idx) => (
              <div key={label} className="prob-bar-row">
                <span>{label}</span>
                <div className="meter-track">
                  <div
                    className={idx === 2 ? 'meter-fill crit' : idx === 1 ? 'meter-fill secondary' : 'meter-fill'}
                    style={{ width: `${(prediction.probs[idx] * 100).toFixed(1)}%` }}
                  />
                </div>
                <strong>{(prediction.probs[idx] * 100).toFixed(1)}%</strong>
              </div>
            )
          )}
          <div className="math-live-note" style={{ marginTop: 10 }}>
            <strong>Triage Recommendation:</strong>{' '}
            {prediction.probs[1] + prediction.probs[2] >= 0.35
              ? 'Refer for confirmatory fasting glucose / HbA1c assay (Positive Net Benefit above p_t = 0.20).'
              : 'Low cardiometabolic pre-test risk; routine wellness follow-up.'}
          </div>
        </div>

        <div className="prob-card">
          <div className="lab-caption">Gini / Permutation Feature Attribution Shift</div>
          {prediction.importances.map((imp) => (
            <div key={imp.feature} className="prob-bar-row">
              <span style={{ fontSize: '0.77rem' }}>{imp.feature}</span>
              <div className="meter-track">
                <div
                  className={includeLeakedHba1c && imp.pct > 90 ? 'meter-fill crit' : 'meter-fill'}
                  style={{ width: `${imp.pct}%` }}
                />
              </div>
              <strong>{imp.pct.toFixed(1)}%</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// LAB 8: FUTURELEARNINGHUB FORGETTING CURVES & PROJECT-1 OMITTED VARIABLE BIAS
// ============================================================================
const EducationForgettingOlsLab: React.FC<{ onSnap?: (s: string) => void }> = ({ onSnap }) => {
  const [subMode, setSubMode] = useState<'fsrs' | 'scorecard'>('fsrs');
  const [initialStability, setInitialStability] = useState<number>(3.0);
  const [targetRecall, setTargetRecall] = useState<number>(0.9);
  const [reviewsCompleted, setReviewsCompleted] = useState<number>(3);
  const [controlForPellAndSpend, setControlForPellAndSpend] = useState<boolean>(true);

  const fsrsSchedule = useMemo(() => {
    const kappa = 19 / 81;
    const w = 0.5;
    let S = initialStability;
    let dayCursor = 0;
    const reviewDays: { reviewNum: number; day: number; newStability: number }[] = [];
    const curvePts: string[] = [];
    const maxHorizon = 65;

    for (let r = 0; r <= reviewsCompleted; r++) {
      const interval =
        r < reviewsCompleted
          ? Math.max(1, (S / kappa) * (Math.pow(targetRecall, -1 / w) - 1))
          : maxHorizon - dayCursor;

      const steps = 20;
      for (let s = 0; s <= steps; s++) {
        const dt = (s / steps) * interval;
        const absDay = dayCursor + dt;
        if (absDay > maxHorizon) break;
        const retr = Math.pow(1 + kappa * (dt / S), -w);
        const x = 34 + (absDay / maxHorizon) * 256;
        const y = 170 - ((retr - 0.5) / 0.5) * 145;
        curvePts.push(`${x.toFixed(1)},${Math.min(175, Math.max(18, y)).toFixed(1)}`);
      }

      if (r < reviewsCompleted) {
        dayCursor += interval;
        S = S * 2.35;
        if (dayCursor <= maxHorizon) {
          reviewDays.push({ reviewNum: r + 1, day: dayCursor, newStability: S });
        }
      }
    }
    return { curvePts: curvePts.join(' '), reviewDays };
  }, [initialStability, targetRecall, reviewsCompleted]);

  const scorecardScatter = useMemo(() => {
    const rng = mulberry32(866);
    const pts: { sat: number; completion: number; pellHigh: boolean }[] = [];
    for (let i = 0; i < 85; i++) {
      const sat = 860 + rng() * 660;
      const pellShare = Math.max(0.08, Math.min(0.75, 0.78 - 0.00046 * (sat - 850) + (rng() - 0.5) * 0.18));
      const trueComp = Math.min(
        0.98,
        Math.max(0.18, 0.22 + 0.00041 * (sat - 800) - 0.34 * (pellShare - 0.35) + (rng() - 0.5) * 0.11)
      );
      pts.push({ sat, completion: trueComp, pellHigh: pellShare > 0.36 });
    }
    return pts;
  }, []);

  const slopePer100 = controlForPellAndSpend ? 4.1 : 6.8;
  const rSquared = controlForPellAndSpend ? 0.792 : 0.684;

  useEffect(() => {
    onSnap?.(
      JSON.stringify({
        lab: 'Education Spaced Repetition & Econometrics',
        subMode,
        initialStability,
        targetRecall,
        reviewsCompleted,
        controlForPellAndSpend,
      })
    );
  }, [subMode, initialStability, targetRecall, reviewsCompleted, controlForPellAndSpend, onSnap]);

  return (
    <div className="lab-container">
      <div className="lab-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={subMode === 'fsrs' ? 'active' : ''}
            onClick={() => setSubMode('fsrs')}
          >
            FutureLearningHub: FSRS Forgetting Curves
          </button>
          <button
            type="button"
            className={subMode === 'scorecard' ? 'active' : ''}
            onClick={() => setSubMode('scorecard')}
          >
            Project-1: College Scorecard Omitted-Variable Bias
          </button>
        </div>
      </div>

      {subMode === 'fsrs' ? (
        <>
          <div className="lab-controls-grid">
            <label className="slider-control">
              <span>Initial Concept Stability <MathTex tex={`S_0 = ${initialStability.toFixed(1)}\\text{ days}`} /></span>
              <input type="range" min={1} max={10} step={0.5} value={initialStability} onChange={(e) => setInitialStability(Number(e.target.value))} />
            </label>
            <label className="slider-control">
              <span>Target Recall Threshold <MathTex tex={`R^* = ${(targetRecall * 100).toFixed(0)}\\%`} /></span>
              <input type="range" min={0.78} max={0.95} step={0.01} value={targetRecall} onChange={(e) => setTargetRecall(Number(e.target.value))} />
            </label>
            <label className="slider-control">
              <span>Scheduled Reviews Completed: <strong>{reviewsCompleted}</strong></span>
              <input type="range" min={0} max={4} step={1} value={reviewsCompleted} onChange={(e) => setReviewsCompleted(Number(e.target.value))} />
            </label>
          </div>

          <div className="lab-visual-split">
            <div className="lab-svg-box">
              <div className="lab-caption">
                65-Day Retrievability Trajectory R(t) — Each Review Multiplies Memory Half-Life
              </div>
              <svg viewBox="0 0 310 190" className="interactive-svg">
                <line x1="34" y1="20" x2="34" y2="170" stroke={COL_AXIS} />
                <line x1="34" y1="170" x2="294" y2="170" stroke={COL_AXIS} />
                <line
                  x1="34"
                  y1={170 - ((targetRecall - 0.5) / 0.5) * 145}
                  x2="294"
                  y2={170 - ((targetRecall - 0.5) / 0.5) * 145}
                  stroke={COL_COBALT}
                  strokeDasharray="4 3"
                />
                <polyline
                  fill="none"
                  stroke={COL_CYAN}
                  strokeWidth="2.3"
                  points={fsrsSchedule.curvePts}
                />
                <text x="120" y="185" fill={COL_MUTED} fontSize="9">
                  Elapsed Study Time (0 → 65 Days)
                </text>
              </svg>
            </div>

            <div className="lab-readout-stack">
              <div className="kpi-mini-grid">
                {fsrsSchedule.reviewDays.length === 0 ? (
                  <div className="kpi-mini">
                    <span className="kpi-mini-label">Unreviewed Decay</span>
                    <strong>Drops below {(targetRecall * 100).toFixed(0)}% on Day {initialStability.toFixed(1)}</strong>
                  </div>
                ) : (
                  fsrsSchedule.reviewDays.map((rd) => (
                    <div key={rd.reviewNum} className="kpi-mini">
                      <span className="kpi-mini-label">Review #{rd.reviewNum}</span>
                      <strong>Day {rd.day.toFixed(1)} (S → {rd.newStability.toFixed(1)}d)</strong>
                    </div>
                  ))
                )}
              </div>
              <div className="math-live-note">
                Closed-Form Optimal Review Interval:{' '}
                <MathTex tex="t^*(R^*, S) = \frac{81}{19} S \left((R^*)^{-2} - 1\right)" />. Notice
                how 3 well-timed reviews stretch retention across two full months.
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lab-toolbar">
            <div className="segmented-control">
              <button
                type="button"
                className={controlForPellAndSpend ? 'active' : ''}
                onClick={() => setControlForPellAndSpend(true)}
              >
                Revamped Panel OLS: Control for Pell Share &amp; Spend (HC3)
              </button>
              <button
                type="button"
                className={!controlForPellAndSpend ? 'active' : ''}
                onClick={() => setControlForPellAndSpend(false)}
              >
                Original Project-1: Naive Bivariate SAT Slope (OVB)
              </button>
            </div>
          </div>

          <div className="lab-visual-split">
            <div className="lab-svg-box">
              <div className="lab-caption">
                866 U.S. Universities (Teal = High Pell-Grant Share, Cobalt = Low Pell-Grant Share)
              </div>
              <svg viewBox="0 0 310 190" className="interactive-svg">
                <line x1="34" y1="18" x2="34" y2="168" stroke={COL_AXIS} />
                <line x1="34" y1="168" x2="294" y2="168" stroke={COL_AXIS} />
                {scorecardScatter.map((u, idx) => (
                  <circle
                    key={idx}
                    cx={34 + ((u.sat - 820) / 740) * 252}
                    cy={168 - u.completion * 142}
                    r="3"
                    fill={u.pellHigh ? COL_TEAL : COL_COBALT}
                    opacity="0.84"
                  />
                ))}
                <line
                  x1="40"
                  y1={controlForPellAndSpend ? '118' : '136'}
                  x2="286"
                  y2={controlForPellAndSpend ? '54' : '34'}
                  stroke={COL_CYAN}
                  strokeWidth="2.5"
                />
                <text x="112" y="184" fill={COL_MUTED} fontSize="9">
                  Institutional Average SAT (850 → 1550)
                </text>
              </svg>
            </div>

            <div className="lab-readout-stack">
              <div className="kpi-mini-grid">
                <div className="kpi-mini">
                  <span className="kpi-mini-label">Estimated SAT Slope (+100 pts)</span>
                  <strong>+{slopePer100.toFixed(1)} pts Completion</strong>
                </div>
                <div className="kpi-mini">
                  <span className="kpi-mini-label">Explained Variance R²</span>
                  <strong>{rSquared.toFixed(3)}</strong>
                </div>
              </div>
              <div className="math-live-note">
                {controlForPellAndSpend ? (
                  <>
                    <strong>Omitted-Variable Bias Removed:</strong> Controlling for Pell-Grant share
                    &amp; per-student instructional resources reveals that{' '}
                    <strong>~40% of the naive SAT slope</strong> was socioeconomic institutional
                    confounding.
                  </>
                ) : (
                  <>
                    <strong>Upward Omitted-Variable Bias Active:</strong> Because{' '}
                    <MathTex tex="\beta_{\text{Pell}} < 0" /> and{' '}
                    <MathTex tex="\text{Cov}(\text{SAT}, \text{Pell}) < 0" />, omitting Pell share
                    inflates <MathTex tex="\tilde{\beta}_{\text{SAT}}" /> to +6.8 pts/100 SAT.
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export const InteractiveProjectLab: React.FC<InteractiveLabProps> = ({
  labKind,
  onParameterSnapshot,
}) => {
  switch (labKind) {
    case 'cs235_phase1_supervised_svd':
      return <Cs235Phase1SupervisedSvdLab onSnap={onParameterSnapshot} />;
    case 'cs235_phase2_spectral_isolation':
      return <Cs235Phase2SpectralIsolationLab onSnap={onParameterSnapshot} />;
    case 'imbalanced_banking':
      return <ImbalancedBankingLab onSnap={onParameterSnapshot} />;
    case 'buffon_monte_carlo':
      return <BuffonMonteCarloLab onSnap={onParameterSnapshot} />;
    case 'neural_boundary_sentiment':
      return <NeuralBoundarySentimentLab onSnap={onParameterSnapshot} />;
    case 'mnist_minkowski':
      return <MnistMinkowskiLab onSnap={onParameterSnapshot} />;
    case 'clinical_svd_rag':
      return <ClinicalSvdRagLab onSnap={onParameterSnapshot} />;
    case 'resume_vector_matcher':
      return <ResumeVectorMatcherLab onSnap={onParameterSnapshot} />;
    case 'nhanes_leakage_triage':
      return <NhanesLeakageTriageLab onSnap={onParameterSnapshot} />;
    case 'education_forgetting_ols':
      return <EducationForgettingOlsLab onSnap={onParameterSnapshot} />;
    default:
      return null;
  }
};
