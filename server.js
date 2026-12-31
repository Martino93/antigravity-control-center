import crypto from 'node:crypto';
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
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const adminApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeAdminApp({
        projectId: firebaseConfig.projectId,
      });

const adminAuth = getAdminAuth(adminApp);
const adminDb = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

const DEFAULT_GITHUB_USER = (process.env.DEFAULT_GITHUB_USER || 'Martino93').trim();

// Short-lived cache for unauthenticated public GitHub API lookups to prevent 60 req/hr rate limiting
const publicRepoCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function clampString(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function clampNumber(val, min, max, fallback = 0) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 10) / 10));
}

async function requireFirebaseUser(req, res) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer ID token.' });
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Empty Bearer ID token.' });
    return null;
  }
  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return null;
  }
}

function normalizeGitHubRepo(r) {
  return {
    repoName: clampString(r.name, 140),
    fullName: clampString(r.full_name, 200),
    repoUrl: clampString(r.html_url, 500),
    description: clampString(r.description || '', 1000),
    language: clampString(r.language || 'Unspecified', 80),
    visibility: r.private ? 'private' : 'public',
    defaultBranch: clampString(r.default_branch || 'main', 140),
    stars: Number(r.stargazers_count) || 0,
    openIssues: Number(r.open_issues_count) || 0,
    lastPushedAt: clampString(r.pushed_at || r.updated_at || '', 64),
    topics: Array.isArray(r.topics) ? r.topics.slice(0, 8).map((t) => clampString(t, 40)) : [],
  };
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    defaultGitHubUser: DEFAULT_GITHUB_USER,
    timestamp: new Date().toISOString(),
  });
});

// Public GitHub repository catalog discovery (public repos only; never exposes private repos or secrets)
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
          'User-Agent': 'Antigravity-Control-Center/1.0',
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
  } catch (err) {
    if (cached) {
      return res.json({ username, source: 'stale_cache', repos: cached.repos });
    }
    return res.status(502).json({ error: 'Unable to reach GitHub API.' });
  }
});

// Authenticated GitHub discovery (supports optional transient GitHub PAT or local .env GITHUB_TOKEN for private repos)
app.post('/api/github/discover', async (req, res) => {
  const decoded = await requireFirebaseUser(req, res);
  if (!decoded) return;

  const transientToken = clampString(req.headers['x-github-pat'] || process.env.GITHUB_TOKEN || '', 256);
  const username = clampString(req.body?.username || DEFAULT_GITHUB_USER, 60, DEFAULT_GITHUB_USER);

  try {
    const endpoint = transientToken
      ? 'https://api.github.com/user/repos?per_page=100&sort=pushed&direction=desc&affiliation=owner,collaborator'
      : `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&direction=desc`;

    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Antigravity-Control-Center/1.0',
    };
    if (transientToken) {
      headers.Authorization = `Bearer ${transientToken}`;
    }

    const ghRes = await fetch(endpoint, { headers });
    if (!ghRes.ok) {
      return res.status(ghRes.status).json({
        error: `GitHub sync failed with HTTP ${ghRes.status}. Verify username or token permissions.`,
      });
    }

    const raw = await ghRes.json();
    const repos = Array.isArray(raw) ? raw.map(normalizeGitHubRepo) : [];
    return res.json({
      username,
      includesPrivate: Boolean(transientToken),
      count: repos.length,
      repos,
    });
  } catch (_err) {
    return res.status(502).json({ error: 'Failed to contact GitHub API.' });
  }
});

// Mint or rotate a per-machine heartbeat ingest key (stored hashed in server-only /nodeTokens)
app.post('/api/nodes/:nodeId/token', async (req, res) => {
  const decoded = await requireFirebaseUser(req, res);
  if (!decoded) return;

  const nodeId = clampString(req.params.nodeId, 128);
  if (!nodeId || !/^[a-zA-Z0-9_-]+$/.test(nodeId)) {
    return res.status(400).json({ error: 'Invalid node identifier.' });
  }

  try {
    const nodeRef = adminDb.collection('nodes').doc(nodeId);
    const nodeSnap = await nodeRef.get();
    if (!nodeSnap.exists) {
      return res.status(404).json({ error: 'Compute node not found. Save the node first.' });
    }
    const nodeData = nodeSnap.data();
    if (!nodeData || nodeData.ownerId !== decoded.uid) {
      return res.status(403).json({ error: 'Access denied: you do not own this compute node.' });
    }

    // Remove previous tokens issued for this specific node
    const existingTokens = await adminDb
      .collection('nodeTokens')
      .where('nodeId', '==', nodeId)
      .where('ownerId', '==', decoded.uid)
      .get();

    const batch = adminDb.batch();
    existingTokens.forEach((docSnap) => batch.delete(docSnap.ref));

    const rawToken = `agyn_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const tokenPreview = `${rawToken.slice(0, 9)}...${rawToken.slice(-4)}`;
    const nowIso = new Date().toISOString();

    batch.set(adminDb.collection('nodeTokens').doc(tokenHash), {
      ownerId: decoded.uid,
      nodeId,
      tokenPreview,
      createdAt: nowIso,
    });

    batch.update(nodeRef, {
      tokenPreview,
      updatedAt: nowIso,
    });

    await batch.commit();
    return res.json({
      nodeId,
      token: rawToken,
      tokenPreview,
    });
  } catch (err) {
    console.error('Token minting error:', err);
    return res.status(500).json({ error: 'Failed to generate machine heartbeat key.' });
  }
});

// Unattended heartbeat ingestion endpoint called by Windows PowerShell and Synology NAS DSM scripts
app.post('/api/telemetry/heartbeat', async (req, res) => {
  const headerAuth = req.headers.authorization || '';
  const bearerToken = headerAuth.startsWith('Bearer ')
    ? headerAuth.slice('Bearer '.length).trim()
    : clampString(req.headers['x-node-token'] || '', 128);

  if (!bearerToken || !bearerToken.startsWith('agyn_')) {
    return res.status(401).json({ error: 'Missing or invalid machine heartbeat key (expected agyn_...).' });
  }

  const tokenHash = crypto.createHash('sha256').update(bearerToken).digest('hex');

  try {
    const tokenSnap = await adminDb.collection('nodeTokens').doc(tokenHash).get();
    if (!tokenSnap.exists) {
      return res.status(401).json({ error: 'Unrecognized or rotated machine heartbeat key.' });
    }

    const { nodeId, ownerId } = tokenSnap.data();
    const nodeRef = adminDb.collection('nodes').doc(nodeId);
    const nodeSnap = await nodeRef.get();
    if (!nodeSnap.exists || nodeSnap.data()?.ownerId !== ownerId) {
      return res.status(404).json({ error: 'Target compute node no longer exists.' });
    }

    const currentNode = nodeSnap.data();
    const body = req.body || {};
    const nowIso = new Date().toISOString();

    const allowedStates = new Set(['online', 'idle', 'sleeping', 'offline']);
    const powerState = allowedStates.has(body.powerState) ? body.powerState : 'online';

    let servicesJson = currentNode.servicesJson || '[]';
    if (Array.isArray(body.services)) {
      const sanitizedServices = body.services.slice(0, 40).map((s) => ({
        name: clampString(s?.name || 'Service', 80),
        port: clampNumber(s?.port, 0, 65535, 0),
        status: s?.status === 'stopped' ? 'stopped' : 'running',
        kind: clampString(s?.kind || 'process', 32),
        detail: clampString(s?.detail || '', 140),
      }));
      servicesJson = JSON.stringify(sanitizedServices).slice(0, 8000);
    }

    const activeProject =
      body.activeProject !== undefined
        ? clampString(body.activeProject, 200)
        : currentNode.activeProject || '';
    const activeBranch =
      body.activeBranch !== undefined
        ? clampString(body.activeBranch, 140)
        : currentNode.activeBranch || '';

    const updates = {
      powerState,
      lanIp: body.lanIp !== undefined ? clampString(body.lanIp, 100) : currentNode.lanIp || '',
      osVersion:
        body.osVersion !== undefined ? clampString(body.osVersion, 120) : currentNode.osVersion || '',
      activeProject,
      activeBranch,
      antigravityMode:
        body.antigravityMode !== undefined
          ? clampString(body.antigravityMode, 120)
          : currentNode.antigravityMode || '',
      cpuPercent:
        body.cpuPercent !== undefined
          ? clampNumber(body.cpuPercent, 0, 100, currentNode.cpuPercent || 0)
          : currentNode.cpuPercent || 0,
      ramPercent:
        body.ramPercent !== undefined
          ? clampNumber(body.ramPercent, 0, 100, currentNode.ramPercent || 0)
          : currentNode.ramPercent || 0,
      diskPercent:
        body.diskPercent !== undefined
          ? clampNumber(body.diskPercent, 0, 100, currentNode.diskPercent || 0)
          : currentNode.diskPercent || 0,
      tempCelsius:
        body.tempCelsius !== undefined
          ? clampNumber(body.tempCelsius, 0, 150, currentNode.tempCelsius || 0)
          : currentNode.tempCelsius || 0,
      raidStatus:
        body.raidStatus !== undefined
          ? clampString(body.raidStatus, 120)
          : currentNode.raidStatus || '',
      storageSummary:
        body.storageSummary !== undefined
          ? clampString(body.storageSummary, 200)
          : currentNode.storageSummary || '',
      uptimeText:
        body.uptimeText !== undefined
          ? clampString(body.uptimeText, 120)
          : currentNode.uptimeText || '',
      servicesJson,
      lastHeartbeatAt: nowIso,
      updatedAt: nowIso,
    };

    await nodeRef.update(updates);

    // Automatically link activeProject reported by the machine to any matching tracked project
    if (activeProject) {
      const projQuery = await adminDb
        .collection('projects')
        .where('ownerId', '==', ownerId)
        .where('repoName', '==', activeProject)
        .limit(1)
        .get();

      if (!projQuery.empty) {
        const projDoc = projQuery.docs[0];
        await projDoc.ref.update({
          assignedNodeId: currentNode.slug || nodeId,
          assignedNodeLabel: currentNode.name || nodeId,
          activeBranch: activeBranch || projDoc.data().activeBranch || 'main',
          status: projDoc.data().status === 'backlog' ? 'in_progress' : projDoc.data().status,
          updatedAt: nowIso,
        });
      }
    }

    return res.json({
      ok: true,
      nodeId,
      receivedAt: nowIso,
    });
  } catch (err) {
    console.error('Heartbeat ingestion error:', err);
    return res.status(500).json({ error: 'Failed to record machine heartbeat.' });
  }
});

// Serve compiled frontend assets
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
  console.log(`Control Center listening at http://localhost:${port}`);
});
