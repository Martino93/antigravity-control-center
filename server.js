import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp as initializeAdminApp, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'firebase-applet-config.json');
let adminAuth = null;
let adminDb = null;

if (fs.existsSync(configPath)) {
  try {
    const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const adminApp =
      getApps().length > 0
        ? getApps()[0]
        : initializeAdminApp({ projectId: firebaseConfig.projectId });
    adminAuth = getAdminAuth(adminApp);
    adminDb = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
  } catch (err) {
    console.warn('Firebase Admin initialization skipped:', err);
  }
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

const DEFAULT_GITHUB_USER = (process.env.DEFAULT_GITHUB_USER || 'Martino93').trim();
const RESUME_SITE_URL = (process.env.RESUME_SITE_URL || 'https://mohamedmartino.com').trim();
const PORTFOLIO_OWNER_EMAIL = 'hamed.martino@gmail.com';
const OBSIDIAN_PUBLISH_BASE =
  'https://publish-01.obsidian.md/access/bf089165de82de52576ca1e287aaefbb/site%20home';

const DS_REPO_NAMES = new Set([
  'engr296',
  'bank-customer-satisfaction-classification',
  'buffonsneedle',
  'mnist-classification',
  'neural-network-classifier-sentiment-analysis',
  'resume_matcher',
  'final-project',
  'futurelearninghub',
  'project-1',
  'adc_summary_report',
  'oura',
  'd3-challenge',
  'leaflet-challenge',
  'postgresql',
  'highcharts',
  'streamlit-example',
  'python-challenge',
  'web-scraping-challenge',
]);

const publicRepoCache = new Map();
let resumeCache = null;
const CACHE_TTL_MS = 10 * 60 * 1000;

function clampString(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function classifyRepoRelevance(r) {
  const lowerName = String(r.name || '').toLowerCase();
  const lowerDesc = String(r.description || '').toLowerCase();
  const lang = String(r.language || '').toLowerCase();
  if (DS_REPO_NAMES.has(lowerName)) return true;
  if (lang === 'jupyter notebook' || lang === 'r' || lang === 'python') return true;
  return /data|machine learning|neural|classification|sentiment|sql|analytics|streamlit|plotly/.test(
    `${lowerName} ${lowerDesc}`
  );
}

function normalizeGitHubRepo(r) {
  return {
    repoName: clampString(r.name, 140),
    fullName: clampString(r.full_name, 200),
    repoUrl: clampString(r.html_url, 500),
    description: clampString(r.description || '', 1000),
    language: clampString(r.language || 'Jupyter Notebook', 80),
    defaultBranch: clampString(r.default_branch || 'main', 140),
    stars: Number(r.stargazers_count) || 0,
    lastPushedAt: clampString(r.pushed_at || r.updated_at || '', 64),
    isDataScience: classifyRepoRelevance(r),
  };
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    githubUser: DEFAULT_GITHUB_USER,
    resumeSiteUrl: RESUME_SITE_URL,
    timestamp: new Date().toISOString(),
  });
});

// Public read of portfolio owner's curated hidden projects list (via Admin SDK so firestore.rules never uses allow read: if true)
app.get('/api/portfolio/visibility', async (_req, res) => {
  if (!adminDb) {
    return res.json({ hiddenKeys: [] });
  }
  try {
    const snap = await adminDb.collection('portfolioSettings').doc('visibility').get();
    if (!snap.exists) {
      return res.json({ hiddenKeys: [] });
    }
    const raw = snap.data()?.hiddenKeysJson || '[]';
    const parsed = JSON.parse(raw);
    const hiddenKeys = Array.isArray(parsed)
      ? parsed.filter((k) => typeof k === 'string' && /^[a-zA-Z0-9._-]+$/.test(k)).slice(0, 200)
      : [];
    return res.json({ hiddenKeys, updatedAt: snap.data()?.updatedAt || '' });
  } catch {
    return res.json({ hiddenKeys: [] });
  }
});

// Verified portfolio owner publish of curated hidden projects
app.post('/api/portfolio/visibility', async (req, res) => {
  if (!adminAuth || !adminDb) {
    return res.status(503).json({ error: 'Firestore Admin unavailable in this environment.' });
  }
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing Bearer token.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(authHeader.slice('Bearer '.length).trim());
    const callerEmail = String(decoded.email || '').toLowerCase();
    if (!decoded.email_verified || callerEmail !== PORTFOLIO_OWNER_EMAIL) {
      return res.status(403).json({ error: 'Only the verified portfolio owner can update public portfolio visibility.' });
    }

    const incoming = Array.isArray(req.body?.hiddenKeys) ? req.body.hiddenKeys : [];
    const sanitized = incoming
      .filter((k) => typeof k === 'string' && /^[a-zA-Z0-9._-]+$/.test(k))
      .map((k) => k.slice(0, 140))
      .slice(0, 200);

    const nowIso = new Date().toISOString();
    await adminDb.collection('portfolioSettings').doc('visibility').set({
      ownerEmail: callerEmail,
      hiddenKeysJson: JSON.stringify(Array.from(new Set(sanitized))).slice(0, 8000),
      updatedAt: nowIso,
    });

    return res.json({ ok: true, hiddenKeys: sanitized, updatedAt: nowIso });
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
});

// Public GitHub Data Science repository discovery
app.get('/api/github/repos', async (req, res) => {
  const username = clampString(req.query.username || DEFAULT_GITHUB_USER, 60, DEFAULT_GITHUB_USER);
  if (!/^[a-zA-Z0-9-]+$/.test(username)) {
    return res.status(400).json({ error: 'Invalid GitHub username format.' });
  }

  const cacheKey = username.toLowerCase();
  const cached = publicRepoCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS && req.query.refresh !== '1') {
    return res.json({ username, source: 'cache', repos: cached.repos });
  }

  try {
    const ghRes = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&direction=desc`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Martino-Data-Science-Studio/2.1',
        },
      }
    );

    if (!ghRes.ok) {
      if (cached) {
        return res.json({ username, source: 'stale_cache', repos: cached.repos });
      }
      return res.status(ghRes.status).json({
        error: `GitHub API returned HTTP ${ghRes.status} for ${username}.`,
      });
    }

    const raw = await ghRes.json();
    const repos = Array.isArray(raw) ? raw.map(normalizeGitHubRepo) : [];
    publicRepoCache.set(cacheKey, { fetchedAt: Date.now(), repos });
    return res.json({ username, source: 'github_live', repos });
  } catch {
    if (cached) {
      return res.json({ username, source: 'stale_cache', repos: cached.repos });
    }
    return res.status(502).json({ error: 'Unable to reach GitHub API.' });
  }
});

// Live resume & portfolio markdown sync from mohamedmartino.com
app.get('/api/resume', async (req, res) => {
  if (resumeCache && Date.now() - resumeCache.fetchedAt < CACHE_TTL_MS && req.query.refresh !== '1') {
    return res.json({ ...resumeCache.payload, source: 'cache' });
  }

  try {
    const [resumeRes, projectsRes, certsRes] = await Promise.all([
      fetch(`${OBSIDIAN_PUBLISH_BASE}/Resume.md`),
      fetch(`${OBSIDIAN_PUBLISH_BASE}/projects.md`),
      fetch(`${OBSIDIAN_PUBLISH_BASE}/certifications.md`),
    ]);

    const resumeMarkdown = resumeRes.ok ? await resumeRes.text() : '';
    const projectsMarkdown = projectsRes.ok ? await projectsRes.text() : '';
    const certificationsMarkdown = certsRes.ok ? await certsRes.text() : '';

    const payload = {
      siteUrl: RESUME_SITE_URL,
      syncedAt: new Date().toISOString(),
      liveConnected: Boolean(resumeMarkdown),
      resumeMarkdown: clampString(resumeMarkdown, 18000),
      projectsMarkdown: clampString(projectsMarkdown, 8000),
      certificationsMarkdown: clampString(certificationsMarkdown, 6000),
    };

    if (payload.liveConnected) {
      resumeCache = { fetchedAt: Date.now(), payload };
    }

    return res.json({ ...payload, source: payload.liveConnected ? 'mohamedmartino_live' : 'fallback' });
  } catch {
    if (resumeCache) {
      return res.json({ ...resumeCache.payload, source: 'stale_cache' });
    }
    return res.json({
      siteUrl: RESUME_SITE_URL,
      syncedAt: new Date().toISOString(),
      liveConnected: false,
      resumeMarkdown: '',
      projectsMarkdown: '',
      certificationsMarkdown: '',
      source: 'fallback',
    });
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  return res.status(503).send('Application bundle is building. Run npm run build.');
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`Data Science Studio listening at http://localhost:${port}`);
});
