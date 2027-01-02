import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Code2,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  GraduationCap,
  Layers,
  LogIn,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Sigma,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  auth,
  db,
  ensureSignedInWithGoogle,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isEmbeddedIframe,
  normalizeLocalhostOrigin,
  OperationType,
} from './firebase';
import {
  ConceptMasteryRecord,
  GitHubCatalogRepo,
  HiddenProjectRecord,
  PrimaryView,
  StudioMode,
  StudyNoteRecord,
} from './types';
import {
  ADDITIONAL_DS_REPOS_SUMMARY,
  DS_PROJECT_STUDIOS,
  MOHAMED_RESUME,
} from './data/resumeAndProjects';
import { InteractiveProjectLab } from './components/InteractiveLabs';
import { GameModeView } from './components/GameMode';
import { MathTex, RichMathText } from './components/MathBlock';

interface LiveResumeSyncState {
  liveConnected: boolean;
  syncedAt: string;
  resumeMarkdown: string;
  source: string;
}

const PORTFOLIO_OWNER_EMAIL = 'hamed.martino@gmail.com';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [showStandaloneSignInLink, setShowStandaloneSignInLink] = useState<boolean>(
    isEmbeddedIframe()
  );

  // Core navigation & Showcase Demo <-> First-Principles Learning mode toggle
  const [studioMode, setStudioMode] = useState<StudioMode>('demo');
  const [primaryView, setPrimaryView] = useState<PrimaryView>('studio');
  const [selectedSlug, setSelectedSlug] = useState<string>(DS_PROJECT_STUDIOS[0].slug);
  const [showPythonCode, setShowPythonCode] = useState<boolean>(false);
  const [showRawResumeMd, setShowRawResumeMd] = useState<boolean>(false);

  // Project Visibility / Hide Controls
  const [publicHiddenKeys, setPublicHiddenKeys] = useState<string[]>([]);
  const [userHiddenRecords, setUserHiddenRecords] = useState<HiddenProjectRecord[]>([]);
  const [revealHiddenInUi, setRevealHiddenInUi] = useState<boolean>(false);
  const [showVisibilityModal, setShowVisibilityModal] = useState<boolean>(false);

  // Live GitHub & mohamedmartino.com sync state
  const [catalogRepos, setCatalogRepos] = useState<GitHubCatalogRepo[]>([]);
  const [onlyDsCatalog, setOnlyDsCatalog] = useState<boolean>(true);
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [loadingRepos, setLoadingRepos] = useState<boolean>(false);
  const [liveResume, setLiveResume] = useState<LiveResumeSyncState | null>(null);

  // Firestore per-user learning progress & study notes
  const [masteryRecords, setMasteryRecords] = useState<ConceptMasteryRecord[]>([]);
  const [studyNotes, setStudyNotes] = useState<StudyNoteRecord[]>([]);

  // Interactive self-check quiz state
  const [quizSelections, setQuizSelections] = useState<Record<string, number>>({});
  const [activeLabSnapshot, setActiveLabSnapshot] = useState<string>('{}');

  // New study note form state
  const [noteTitle, setNoteTitle] = useState<string>('');
  const [noteType, setNoteType] = useState<StudyNoteRecord['noteType']>('math_intuition');
  const [noteContent, setNoteContent] = useState<string>('');

  // Status & notifications
  const [bannerMsg, setBannerMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [busyKey, setBusyKey] = useState<string>('');

  useEffect(() => {
    normalizeLocalhostOrigin();
  }, []);

  const fetchLiveGitHubResumeAndVisibility = useCallback(async (forceRefresh = false) => {
    setLoadingRepos(true);
    try {
      const qs = forceRefresh ? '?refresh=1' : '';
      const [ghRes, resRes, visRes] = await Promise.all([
        fetch(`/api/github/repos${qs}`),
        fetch(`/api/resume${qs}`),
        fetch('/api/portfolio/visibility'),
      ]);
      if (ghRes.ok) {
        const ghData = await ghRes.json();
        if (Array.isArray(ghData.repos)) {
          setCatalogRepos(ghData.repos);
        }
      }
      if (resRes.ok) {
        const rData = await resRes.json();
        setLiveResume({
          liveConnected: Boolean(rData.liveConnected),
          syncedAt: rData.syncedAt || '',
          resumeMarkdown: rData.resumeMarkdown || '',
          source: rData.source || 'fallback',
        });
      }
      if (visRes.ok) {
        const vData = await visRes.json();
        if (Array.isArray(vData.hiddenKeys)) {
          setPublicHiddenKeys(vData.hiddenKeys);
        }
      }
    } catch {
      // Graceful offline fallback
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveGitHubResumeAndVisibility(false);
  }, [fetchLiveGitHubResumeAndVisibility]);

  // Scoped Firestore listeners strictly inside onAuthStateChanged
  useEffect(() => {
    let unsubMastery: (() => void) | null = null;
    let unsubNotes: (() => void) | null = null;
    let unsubHidden: (() => void) | null = null;

    const cleanup = () => {
      unsubMastery?.();
      unsubNotes?.();
      unsubHidden?.();
      unsubMastery = null;
      unsubNotes = null;
      unsubHidden = null;
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      cleanup();
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setMasteryRecords([]);
        setStudyNotes([]);
        setUserHiddenRecords([]);
        return;
      }

      const masteryQ = query(
        collection(db, 'conceptMastery'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubMastery = onSnapshot(
        masteryQ,
        (snap) => {
          setMasteryRecords(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ConceptMasteryRecord, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'conceptMastery')
      );

      const notesQ = query(
        collection(db, 'studyNotes'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubNotes = onSnapshot(
        notesQ,
        (snap) => {
          const items: StudyNoteRecord[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StudyNoteRecord, 'id'>),
          }));
          items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setStudyNotes(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'studyNotes')
      );

      const hiddenQ = query(
        collection(db, 'hiddenProjects'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubHidden = onSnapshot(
        hiddenQ,
        (snap) => {
          setUserHiddenRecords(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<HiddenProjectRecord, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'hiddenProjects')
      );
    });

    return () => {
      cleanup();
      unsubAuth();
    };
  }, []);

  // Effective set of hidden keys (signed-in user's preferences, or owner's public visibility list for visitors)
  const hiddenKeySet = useMemo(() => {
    if (user) {
      return new Set(
        userHiddenRecords.filter((r) => r.hidden).map((r) => `${r.targetType}_${r.targetKey}`)
      );
    }
    return new Set(publicHiddenKeys);
  }, [user, userHiddenRecords, publicHiddenKeys]);

  const isStudioHidden = useCallback(
    (slug: string) => hiddenKeySet.has(`studio_${slug}`),
    [hiddenKeySet]
  );

  const isRepoHidden = useCallback(
    (repoName: string) => hiddenKeySet.has(`repo_${repoName}`),
    [hiddenKeySet]
  );

  const visibleStudios = useMemo(
    () =>
      revealHiddenInUi
        ? DS_PROJECT_STUDIOS
        : DS_PROJECT_STUDIOS.filter((s) => !isStudioHidden(s.slug)),
    [revealHiddenInUi, isStudioHidden]
  );

  // If the currently selected studio gets hidden while revealHiddenInUi is false, smoothly switch to first visible studio
  useEffect(() => {
    if (!revealHiddenInUi && isStudioHidden(selectedSlug)) {
      const firstVisible = DS_PROJECT_STUDIOS.find((s) => !isStudioHidden(s.slug));
      if (firstVisible) {
        setSelectedSlug(firstVisible.slug);
      }
    }
  }, [revealHiddenInUi, isStudioHidden, selectedSlug]);

  const syncPublicPortfolioVisibility = async (activeUser: User, nextHiddenKeys: string[]) => {
    if (String(activeUser.email || '').toLowerCase() !== PORTFOLIO_OWNER_EMAIL) return;
    try {
      const idToken = await activeUser.getIdToken();
      const res = await fetch('/api/portfolio/visibility', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ hiddenKeys: nextHiddenKeys }),
      });
      if (res.ok) {
        setPublicHiddenKeys(nextHiddenKeys);
      }
    } catch {
      // Non-fatal; Firestore preference is already persisted
    }
  };

  const handleToggleProjectHidden = async (
    targetType: 'studio' | 'repo',
    targetKey: string,
    labelForNotice: string
  ) => {
    setErrorMsg('');
    const compositeKey = `${targetType}_${targetKey}`;
    setBusyKey(`hide-${compositeKey}`);
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const safeKey = targetKey.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140);
      const docId = `${activeUser.uid.slice(0, 10)}_${targetType}_${safeKey}`.replace(
        /[^a-zA-Z0-9._-]/g,
        '_'
      );

      const currentlyHidden = hiddenKeySet.has(compositeKey);
      // Prevent hiding every single studio simultaneously without keeping at least 1 visible
      if (
        !currentlyHidden &&
        targetType === 'studio' &&
        DS_PROJECT_STUDIOS.filter((s) => !isStudioHidden(s.slug)).length <= 1
      ) {
        setBannerMsg('Keep at least one project studio visible on your portfolio.');
        return;
      }

      const nextHidden = !currentlyHidden;
      await setDoc(doc(db, 'hiddenProjects', docId), {
        ownerId: activeUser.uid,
        targetKey: safeKey,
        targetType,
        hidden: nextHidden,
        updatedAt: new Date().toISOString(),
      });

      const updatedSet = new Set(hiddenKeySet);
      if (nextHidden) updatedSet.add(compositeKey);
      else updatedSet.delete(compositeKey);

      await syncPublicPortfolioVisibility(activeUser, Array.from(updatedSet));
      setBannerMsg(
        nextHidden
          ? `Hid "${labelForNotice}" from portfolio view. Click "Manage Hidden" anytime to restore it.`
          : `Restored "${labelForNotice}" to visible portfolio.`
      );
    } catch (err) {
      if (String(err).includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, 'hiddenProjects');
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Sign in with Google to customize visible projects.'
      );
    } finally {
      setBusyKey('');
    }
  };

  const handleSignIn = async () => {
    setErrorMsg('');
    try {
      await ensureSignedInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain' ||
        isEmbeddedIframe()
      ) {
        setShowStandaloneSignInLink(true);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Google Sign-In popup could not complete here. Open in a standalone browser tab.'
      );
    }
  };

  const handleToggleMastery = async (
    projectSlug: string,
    checkpointId: string,
    category: ConceptMasteryRecord['category'],
    confidence = 5
  ) => {
    setErrorMsg('');
    setBusyKey(checkpointId);
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const docId = `${activeUser.uid.slice(0, 12)}_${checkpointId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const existing = masteryRecords.find((m) => m.checkpointId === checkpointId);
      const nextMastered = existing ? !existing.mastered : true;

      await setDoc(doc(db, 'conceptMastery', docId), {
        ownerId: activeUser.uid,
        projectSlug: projectSlug.slice(0, 80),
        checkpointId: checkpointId.slice(0, 100),
        category,
        mastered: nextMastered,
        confidence: Math.min(5, Math.max(1, Math.round(confidence))),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (String(err).includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, 'conceptMastery');
      }
      setErrorMsg(err instanceof Error ? err.message : 'Sign in with Google to save mastery progress.');
    } finally {
      setBusyKey('');
    }
  };

  const handleSaveStudyNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    setErrorMsg('');
    setBusyKey('save-note');
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const nowIso = new Date().toISOString();
      const docId = `${activeUser.uid.slice(0, 10)}_note_${Date.now()}`;

      await setDoc(doc(db, 'studyNotes', docId), {
        ownerId: activeUser.uid,
        projectSlug: activeStudio.slug.slice(0, 80),
        title: noteTitle.trim().slice(0, 160),
        noteType,
        content: noteContent.trim().slice(0, 3000),
        parameterSnapshot: (activeLabSnapshot || '{}').slice(0, 1200),
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      setNoteTitle('');
      setNoteContent('');
      setBannerMsg('Saved study note & live simulator snapshot to your learning journal.');
    } catch (err) {
      if (String(err).includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, 'studyNotes');
      }
      setErrorMsg(err instanceof Error ? err.message : 'Sign in with Google to save personal notes.');
    } finally {
      setBusyKey('');
    }
  };

  const handleDeleteStudyNote = async (noteId: string) => {
    try {
      await ensureSignedInWithGoogle();
      await deleteDoc(doc(db, 'studyNotes', noteId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `studyNotes/${noteId}`);
    }
  };

  const copyToClipboard = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 2000);
    } catch {
      setBannerMsg('Clipboard unavailable; select and copy the code block directly.');
    }
  };

  const activeStudio = useMemo(
    () =>
      DS_PROJECT_STUDIOS.find((p) => p.slug === selectedSlug) ||
      visibleStudios[0] ||
      DS_PROJECT_STUDIOS[0],
    [selectedSlug, visibleStudios]
  );

  const openStudioBySlug = (slug: string, forceMode?: StudioMode) => {
    if (isStudioHidden(slug)) {
      setRevealHiddenInUi(true);
    }
    setSelectedSlug(slug);
    setPrimaryView('studio');
    if (forceMode) setStudioMode(forceMode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeStudioNotes = useMemo(
    () => studyNotes.filter((n) => n.projectSlug === activeStudio.slug),
    [studyNotes, activeStudio.slug]
  );

  // Strictly non-hidden studios for Game Mode portals
  const nonHiddenStudios = useMemo(
    () => DS_PROJECT_STUDIOS.filter((s) => !isStudioHidden(s.slug)),
    [isStudioHidden]
  );

  const handlePersistGameChamberMastery = useCallback(
    async (
      projectSlug: string,
      checkpointId: string,
      category: ConceptMasteryRecord['category'],
      confidence = 5,
      requireSignInPrompt = false
    ) => {
      if (!auth.currentUser && !requireSignInPrompt) return;
      setErrorMsg('');
      try {
        const activeUser = await ensureSignedInWithGoogle();
        const docId = `${activeUser.uid.slice(0, 12)}_${checkpointId}`.replace(
          /[^a-zA-Z0-9_-]/g,
          '_'
        );
        await setDoc(doc(db, 'conceptMastery', docId), {
          ownerId: activeUser.uid,
          projectSlug: projectSlug.slice(0, 80),
          checkpointId: checkpointId.slice(0, 100),
          category,
          mastered: true,
          confidence: Math.min(5, Math.max(1, Math.round(confidence))),
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        if (String(err).includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.WRITE, 'conceptMastery');
        }
        if (requireSignInPrompt) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Sign in with Google to save Game Mode progress.'
          );
        }
      }
    },
    []
  );

  const handleSyncBatchGameMastery = useCallback(
    async (
      items: {
        projectSlug: string;
        checkpointId: string;
        category: ConceptMasteryRecord['category'];
      }[]
    ) => {
      if (items.length === 0) return;
      setErrorMsg('');
      try {
        const activeUser = await ensureSignedInWithGoogle();
        const nowIso = new Date().toISOString();
        await Promise.all(
          items.map((item) => {
            const docId = `${activeUser.uid.slice(0, 12)}_${item.checkpointId}`.replace(
              /[^a-zA-Z0-9_-]/g,
              '_'
            );
            return setDoc(doc(db, 'conceptMastery', docId), {
              ownerId: activeUser.uid,
              projectSlug: item.projectSlug.slice(0, 80),
              checkpointId: item.checkpointId.slice(0, 100),
              category: item.category,
              mastered: true,
              confidence: 5,
              updatedAt: nowIso,
            });
          })
        );
        setBannerMsg(
          `Saved ${items.length} solved Game Mode ${
            items.length === 1 ? 'chamber' : 'chambers'
          } to your learning profile.`
        );
      } catch (err) {
        if (String(err).includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.WRITE, 'conceptMastery');
        }
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Open in a standalone browser tab to complete Google Sign-In.'
        );
      }
    },
    []
  );

  const masteredCountForStudio = useCallback(
    (slug: string) => {
      const studio = DS_PROJECT_STUDIOS.find((s) => s.slug === slug);
      if (!studio) return 0;
      const studioCheckpointIds = new Set(studio.checkpoints.map((c) => c.id));
      return masteryRecords.filter(
        (m) =>
          m.projectSlug === slug &&
          m.mastered &&
          studioCheckpointIds.has(m.checkpointId)
      ).length;
    },
    [masteryRecords]
  );

  const totalHiddenCount = hiddenKeySet.size;
  const hiddenStudiosCount = DS_PROJECT_STUDIOS.filter((s) => isStudioHidden(s.slug)).length;

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalogRepos.filter((r) => {
      if (!revealHiddenInUi && isRepoHidden(r.repoName)) return false;
      if (onlyDsCatalog && !r.isDataScience) return false;
      if (!q) return true;
      return (
        r.repoName.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.language.toLowerCase().includes(q)
      );
    });
  }, [catalogRepos, revealHiddenInUi, isRepoHidden, onlyDsCatalog, catalogSearch]);

  return (
    <div className="app-shell">
      {/* Top Identity & Mode Header */}
      <header className="top-header">
        <div className="brand-group">
          <div className="brand-kicker">
            <span>MOHAMED MARTINO · M.S. DATA SCIENCE (UC RIVERSIDE)</span>
            <span>·</span>
            <span>GITHUB + GOOGLE COLAB + RESUME STUDIO</span>
          </div>
          <h1 className="brand-title">
            Data Science Demo Studio &amp; First-Principles Learning Lab
          </h1>
          <p className="brand-subtitle">
            Interactive machine learning demos across your GitHub &amp; CS235 Google Colab
            notebooks, connected to{' '}
            <a href={MOHAMED_RESUME.websiteUrl} target="_blank" rel="noopener noreferrer">
              mohamedmartino.com
            </a>{' '}
            with instant toggling between stakeholder demos, first-principles mathematics, and
            playable Game Mode.
          </p>
        </div>

        <div className="header-controls">
          <div className="mode-toggle-track" role="group" aria-label="Experience Mode Switcher">
            <button
              id="btn-mode-demo"
              type="button"
              className={`mode-toggle-btn ${
                primaryView !== 'game' && studioMode === 'demo' ? 'active-demo' : ''
              }`}
              onClick={() => {
                setStudioMode('demo');
                if (primaryView === 'game') setPrimaryView('studio');
              }}
            >
              <Play size={14} />
              Showcase Demo Mode
            </button>
            <button
              id="btn-mode-learning"
              type="button"
              className={`mode-toggle-btn ${
                primaryView !== 'game' && studioMode === 'learning' ? 'active-learning' : ''
              }`}
              onClick={() => {
                setStudioMode('learning');
                if (primaryView === 'game') setPrimaryView('studio');
              }}
            >
              <Sigma size={14} />
              First-Principles Learning Mode
            </button>
            <button
              id="btn-mode-game"
              type="button"
              className={`mode-toggle-btn ${primaryView === 'game' ? 'active-game' : ''}`}
              onClick={() => setPrimaryView('game')}
            >
              <Compass size={14} />
              Game Mode
            </button>
          </div>

          <button
            id="btn-manage-visibility"
            type="button"
            className="btn btn-sm"
            onClick={() => setShowVisibilityModal(true)}
            title="Choose which projects and repos are visible or hidden"
          >
            <Eye size={14} />
            Manage Projects{totalHiddenCount > 0 ? ` (${totalHiddenCount} Hidden)` : ''}
          </button>

          {authReady && user ? (
            <div className="user-chip">
              <span>{user.email || user.displayName}</span>
              <button
                id="btn-sign-out"
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => signOut(auth)}
                title="Sign out"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <button
              id="btn-google-sign-in"
              type="button"
              className="btn"
              onClick={handleSignIn}
              title="Sign in to customize hidden projects and save study progress"
            >
              <LogIn size={14} />
              Sign in
            </button>
          )}
        </div>
      </header>

      {/* Primary View Navigation & External Resume/GitHub Links */}
      <div className="nav-bar-row">
        <nav className="nav-tabs" aria-label="Primary sections">
          <button
            id="nav-tab-studio"
            type="button"
            className={`nav-tab ${primaryView === 'studio' ? 'active' : ''}`}
            onClick={() => setPrimaryView('studio')}
          >
            <Sparkles size={15} />
            Interactive Project Studios
            <span className="tab-count">
              {DS_PROJECT_STUDIOS.length - hiddenStudiosCount}
            </span>
          </button>
          <button
            id="nav-tab-game"
            type="button"
            className={`nav-tab ${primaryView === 'game' ? 'active' : ''}`}
            onClick={() => setPrimaryView('game')}
          >
            <Compass size={15} />
            Game Mode
            <span className="tab-count">{nonHiddenStudios.length} Portals</span>
          </button>
          <button
            id="nav-tab-resume"
            type="button"
            className={`nav-tab ${primaryView === 'resume' ? 'active' : ''}`}
            onClick={() => setPrimaryView('resume')}
          >
            <Briefcase size={15} />
            Resume &amp; Career Map
            {liveResume?.liveConnected && (
              <span className="tab-count" style={{ color: 'var(--accent-emerald)' }}>
                Live
              </span>
            )}
          </button>
          <button
            id="nav-tab-catalog"
            type="button"
            className={`nav-tab ${primaryView === 'catalog' ? 'active' : ''}`}
            onClick={() => setPrimaryView('catalog')}
          >
            <FolderGit2 size={15} />
            GitHub &amp; Colab Index
            <span className="tab-count">{filteredCatalog.length || 14}</span>
          </button>
        </nav>

        <div className="external-links-strip">
          <a
            href={MOHAMED_RESUME.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
          >
            <FileText size={13} />
            mohamedmartino.com
            <ExternalLink size={12} />
          </a>
          <a
            href={MOHAMED_RESUME.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
          >
            <FolderGit2 size={13} />
            GitHub @Martino93
            <ExternalLink size={12} />
          </a>
          <a
            href={MOHAMED_RESUME.linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
          >
            LinkedIn
            <ExternalLink size={12} />
          </a>
        </div>
      </div>

      {showStandaloneSignInLink && !user && (
        <div className="banner" role="status">
          <span>
            Google OAuth popups can be restricted inside embedded preview frames. Open in a full
            browser tab to sign in and customize hidden projects:
          </span>
          <a
            href={getStandaloneBrowserUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm"
          >
            <ExternalLink size={13} />
            Open in Browser to Sign In
          </a>
        </div>
      )}

      {bannerMsg && (
        <div className="banner" role="status">
          <span>{bannerMsg}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBannerMsg('')}>
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="banner banner-error" role="alert">
          <span>{errorMsg}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setErrorMsg('')}>
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 1: INTERACTIVE PROJECT STUDIOS (DEMO MODE & LEARNING MODE)       */}
      {/* ===================================================================== */}
      {primaryView === 'studio' && (
        <div className="studio-workspace">
          {/* Left Rail: Interactive Project Studios + Inline Hide Controls */}
          <aside className="project-rail" aria-label="Revamped Data Science Projects">
            <div className="rail-header-row">
              <span className="rail-heading">GitHub &amp; Colab Studios</span>
              {hiddenStudiosCount > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '2px 7px', fontSize: '0.7rem' }}
                  onClick={() => setRevealHiddenInUi((v) => !v)}
                >
                  {revealHiddenInUi ? 'Hide Muted' : `Show Hidden (${hiddenStudiosCount})`}
                </button>
              )}
            </div>

            {visibleStudios.map((proj) => {
              const mastered = masteredCountForStudio(proj.slug);
              const hidden = isStudioHidden(proj.slug);
              return (
                <div
                  key={proj.slug}
                  className={`rail-item-wrap ${proj.slug === activeStudio.slug ? 'active' : ''} ${
                    hidden ? 'is-hidden' : ''
                  }`}
                >
                  <button
                    id={`rail-btn-${proj.slug}`}
                    type="button"
                    className="rail-item"
                    onClick={() => {
                      setSelectedSlug(proj.slug);
                      setShowPythonCode(false);
                    }}
                  >
                    <div className="rail-domain">
                      <span>{proj.domainTag}</span>
                      {mastered > 0 && (
                        <span style={{ color: 'var(--accent-emerald)' }}>
                          ✓ {mastered}/{proj.checkpoints.length}
                        </span>
                      )}
                    </div>
                    <div className="rail-repo">
                      <span>{proj.repoName}</span>
                      {proj.colabUrl && <span className="colab-pill">Colab</span>}
                      {hidden && <span className="colab-pill">Hidden</span>}
                    </div>
                    <div className="rail-sub">{proj.eraLabel}</div>
                  </button>

                  <div className="rail-hide-cell">
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={busyKey === `hide-studio_${proj.slug}`}
                      title={hidden ? `Show ${proj.repoName}` : `Hide ${proj.repoName}`}
                      aria-label={hidden ? `Show ${proj.repoName}` : `Hide ${proj.repoName}`}
                      onClick={() =>
                        handleToggleProjectHidden('studio', proj.slug, proj.repoName)
                      }
                    >
                      {hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </aside>

          {/* Main Project Studio Stage */}
          <main className="studio-stage">
            <section className="panel hero-brief">
              <div className="hero-meta-row">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <span className="mono-tag">{activeStudio.domainTag}</span>
                  <span className="mono-tag">{activeStudio.notebookPath}</span>
                  {activeStudio.relatedRepos && activeStudio.relatedRepos.length > 0 && (
                    <span className="mono-tag">
                      + Lineage: {activeStudio.relatedRepos.join(', ')}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {activeStudio.colabUrl && (
                    <a
                      href={activeStudio.colabUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-teal btn-sm"
                    >
                      Open in Google Colab
                      <ExternalLink size={12} />
                    </a>
                  )}
                  <a
                    href={activeStudio.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm"
                  >
                    <FolderGit2 size={14} />
                    GitHub Repo
                    <ExternalLink size={12} />
                  </a>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busyKey === `hide-studio_${activeStudio.slug}`}
                    onClick={() =>
                      handleToggleProjectHidden(
                        'studio',
                        activeStudio.slug,
                        activeStudio.repoName
                      )
                    }
                  >
                    {isStudioHidden(activeStudio.slug) ? (
                      <>
                        <Eye size={14} />
                        Unhide Project
                      </>
                    ) : (
                      <>
                        <EyeOff size={14} />
                        Hide Project
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setStudioMode((m) => (m === 'demo' ? 'learning' : 'demo'))
                    }
                  >
                    {studioMode === 'demo' ? (
                      <>
                        <Sigma size={14} />
                        Learning Mode
                      </>
                    ) : (
                      <>
                        <Play size={14} />
                        Demo Mode
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <h2 className="hero-title">{activeStudio.title}</h2>
                <p className="hero-subtitle">{activeStudio.subtitle}</p>
              </div>

              <div className="goal-callout">
                <div className="goal-col">
                  <h3>Project Goal &amp; Decision Target</h3>
                  <p>{activeStudio.goalStatement}</p>
                </div>
                <div className="goal-col">
                  <h3>
                    {studioMode === 'demo'
                      ? 'Executive Impact & Revamp Summary'
                      : 'Why This Upgrade Matters Mathematically'}
                  </h3>
                  <p>{activeStudio.executivePitch}</p>
                </div>
              </div>

              <div className="metrics-comparison-grid">
                {activeStudio.metrics.map((m) => (
                  <div key={m.metric} className="metric-compare-tile">
                    <span className="metric-compare-name">{m.metric}</span>
                    <div className="metric-compare-values">
                      <span className="val-old">{m.originalValue}</span>
                      <span>→</span>
                      <span className="val-new">{m.revampedValue}</span>
                    </div>
                    <span className="val-delta">{m.deltaLabel}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Interactive Visual Simulator */}
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">
                    <Sliders size={17} />
                    Interactive Visual Simulator &amp; Parameter Playground
                  </h3>
                  <p className="panel-desc">
                    {studioMode === 'demo'
                      ? 'Demo-ready interactive laboratory: toggle Original vs. Revamped pipelines and adjust live thresholds, kernels, and inputs.'
                      : 'Experiment with the controls below while reading the derivations to watch how each parameter reshapes the geometry and objective.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowPythonCode((v) => !v)}
                >
                  <Code2 size={14} />
                  {showPythonCode ? 'Hide Upgraded Python' : 'View Upgraded Python Code'}
                </button>
              </div>

              <div className="panel-body">
                <InteractiveProjectLab
                  labKind={activeStudio.labKind}
                  onParameterSnapshot={setActiveLabSnapshot}
                />

                {showPythonCode && (
                  <div style={{ marginTop: 18 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 6,
                      }}
                    >
                      <span className="lab-caption">
                        Production-Ready Upgraded Python Implementation ({activeStudio.repoName})
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          copyToClipboard(activeStudio.slug, activeStudio.upgradedPythonSnippet)
                        }
                      >
                        <Copy size={13} />
                        {copiedId === activeStudio.slug ? 'Copied Python!' : 'Copy Python Code'}
                      </button>
                    </div>
                    <div className="code-box" style={{ marginTop: 0 }}>
                      <pre>{activeStudio.upgradedPythonSnippet}</pre>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* DEMO MODE SUMMARY FOOTER */}
            {studioMode === 'demo' && (
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h3 className="panel-title">
                      <Briefcase size={16} />
                      Resume Alignment &amp; Technical Upgrade Highlights
                    </h3>
                    <p className="panel-desc">
                      How this project connects to your professional track record on
                      mohamedmartino.com.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setStudioMode('learning')}
                  >
                    <BookOpen size={14} />
                    Open First-Principles Math &amp; Past Code Audit →
                  </button>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {activeStudio.resumeAlignment.map((item, idx) => (
                      <span key={idx} className="mono-tag">
                        ✓ {item}
                      </span>
                    ))}
                  </div>

                  <div className="audit-list">
                    {activeStudio.upgradedTechniques.map((tech) => (
                      <div key={tech.name} className="audit-row">
                        <div className="audit-header">
                          <strong style={{ color: 'var(--text-primary)' }}>{tech.name}</strong>
                          <span className="mono-tag">Replaces: {tech.replaces}</span>
                        </div>
                        <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                          {tech.whyItImprovesGoal}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* LEARNING MODE: 5 FIRST-PRINCIPLES MODULES */}
            {studioMode === 'learning' && (
              <>
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">
                        <Layers size={17} />
                        1. What You Built Originally — Past Code &amp; Notebook Audit
                      </h3>
                      <p className="panel-desc">
                        Cell-by-cell review of {activeStudio.notebookPath}: celebrating original
                        strengths and diagnosing subtle statistical bottlenecks.
                      </p>
                    </div>
                  </div>
                  <div className="panel-body audit-list">
                    {activeStudio.pastAudit.map((item, idx) => (
                      <div key={idx} className="audit-row">
                        <div className="audit-header">
                          <span className="mono-tag">{item.fileRef}</span>
                          <span
                            className={`badge-pill ${
                              item.strengthOrPitfall === 'strength'
                                ? 'badge-strength'
                                : 'badge-pitfall'
                            }`}
                          >
                            {item.strengthOrPitfall === 'strength'
                              ? 'Original Engineering Strength'
                              : 'Diagnostic Bottleneck / Pitfall Found'}
                          </span>
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                          {item.whatYouDid}
                        </div>
                        <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                          {item.technicalDiagnosis}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">
                        <Sparkles size={17} />
                        2. New Techniques Added to Upgrade the Analysis &amp; Outcome
                      </h3>
                      <p className="panel-desc">
                        Algorithmic upgrades introduced in this revamp and the mechanism behind
                        their performance lift.
                      </p>
                    </div>
                  </div>
                  <div className="panel-body audit-list">
                    {activeStudio.upgradedTechniques.map((tech) => (
                      <div key={tech.name} className="audit-row">
                        <div className="audit-header">
                          <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                            {tech.name}
                          </strong>
                          <span className="mono-tag">Upgrades: {tech.replaces}</span>
                        </div>
                        <div style={{ fontSize: '0.87rem', color: 'var(--text-secondary)' }}>
                          <strong style={{ color: 'var(--accent-emerald)' }}>Outcome Impact:</strong>{' '}
                          {tech.whyItImprovesGoal}
                        </div>
                        <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                          <strong style={{ color: 'var(--text-secondary)' }}>
                            Mathematical Mechanism:
                          </strong>{' '}
                          {tech.mathematicalMechanism}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">
                        <Sigma size={17} />
                        3. Mathematics Under the Hood — Derived From First Principles
                      </h3>
                      <p className="panel-desc">
                        Step-by-step derivations explaining why each equation works and how every
                        symbol maps to the data.
                      </p>
                    </div>
                  </div>
                  <div className="panel-body">
                    {activeStudio.derivations.map((deriv) => (
                      <article key={deriv.id} className="derivation-block">
                        <h4 className="derivation-title">{deriv.title}</h4>
                        <p className="derivation-question">
                          <RichMathText text={deriv.intuitionQuestion} />
                        </p>
                        <MathTex tex={deriv.latexEquation} display />
                        <p className="derivation-prose">
                          <RichMathText text={deriv.stepByStepExplanation} />
                        </p>
                        <div className="symbol-legend">
                          {deriv.symbolLegend.map((sym, sIdx) => (
                            <div key={sIdx} className="symbol-item">
                              <MathTex tex={sym.symbolLatex} />
                              <span>—</span>
                              <span>
                                <RichMathText text={sym.meaning} />
                              </span>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">
                        <Sliders size={17} />
                        4. Hyperparameter &amp; Algorithm Selection Rationale
                      </h3>
                      <p className="panel-desc">
                        Why each hyperparameter was chosen, how it enters the objective function,
                        and what happens at extreme values.
                      </p>
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Algorithm</th>
                          <th>Parameter</th>
                          <th>Original Notebook</th>
                          <th>Revamped Choice</th>
                          <th>Mathematical Role</th>
                          <th>Bias–Variance Tradeoff</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeStudio.parameterDecisions.map((row, idx) => (
                          <tr key={idx}>
                            <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                              {row.algorithm}
                            </td>
                            <td>
                              <MathTex tex={row.parameterLatex} />
                            </td>
                            <td>{row.originalSetting}</td>
                            <td style={{ color: 'var(--accent-emerald)', fontWeight: 500 }}>
                              {row.revampedSetting}
                            </td>
                            <td>
                              <RichMathText text={row.mathematicalRole} />
                            </td>
                            <td>
                              <RichMathText text={row.biasVarianceTradeoff} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h3 className="panel-title">
                        <CheckCircle2 size={17} />
                        5. First-Principles Self-Check &amp; Personal Study Journal
                      </h3>
                      <p className="panel-desc">
                        Test your intuition on the derivations above and save personal talking
                        points or simulator snapshots.
                      </p>
                    </div>
                  </div>

                  <div
                    className="panel-body"
                    style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
                  >
                    {activeStudio.checkpoints.map((cp) => {
                      const picked = quizSelections[cp.id];
                      const isAnswered = picked !== undefined;
                      const isCorrect = picked === cp.correctIndex;
                      const savedMastery = masteryRecords.find(
                        (m) => m.checkpointId === cp.id && m.mastered
                      );

                      return (
                        <div key={cp.id} className="quiz-item">
                          <div className="audit-header">
                            <span className="mono-tag">{cp.prompt}</span>
                            <button
                              type="button"
                              className={`btn btn-sm ${savedMastery ? 'btn-primary' : ''}`}
                              disabled={busyKey === cp.id}
                              onClick={() =>
                                handleToggleMastery(activeStudio.slug, cp.id, cp.category, 5)
                              }
                            >
                              <CheckCircle2 size={13} />
                              {savedMastery ? 'Mastered (Saved)' : 'Mark Concept Mastered'}
                            </button>
                          </div>

                          <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{cp.question}</div>

                          <div className="quiz-options">
                            {cp.options.map((opt, oIdx) => {
                              let cls = 'quiz-option-btn';
                              if (isAnswered) {
                                if (oIdx === cp.correctIndex) cls += ' correct';
                                else if (oIdx === picked) cls += ' wrong';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  className={cls}
                                  onClick={() =>
                                    setQuizSelections((prev) => ({ ...prev, [cp.id]: oIdx }))
                                  }
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>

                          {isAnswered && (
                            <div className="math-live-note">
                              <strong
                                style={{
                                  color: isCorrect
                                    ? 'var(--accent-emerald)'
                                    : 'var(--accent-primary)',
                                }}
                              >
                                {isCorrect ? 'Exact! ' : 'Review Derivation: '}
                              </strong>
                              <RichMathText text={cp.explanationLatex} />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <form
                      onSubmit={handleSaveStudyNote}
                      className="audit-row"
                      style={{ gap: 10 }}
                    >
                      <div className="audit-header">
                        <strong>Save Personal Study Note &amp; Simulator Snapshot</strong>
                        <span className="mono-tag">Attaches current interactive parameters</span>
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 220px',
                          gap: 10,
                        }}
                      >
                        <input
                          type="text"
                          className="input"
                          placeholder="Note title (e.g., Why L_sym fixed sigma=0.1 singleton cuts)"
                          maxLength={160}
                          required
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                        />
                        <select
                          className="select"
                          value={noteType}
                          onChange={(e) =>
                            setNoteType(e.target.value as StudyNoteRecord['noteType'])
                          }
                        >
                          <option value="math_intuition">Math Intuition</option>
                          <option value="parameter_experiment">Parameter Experiment</option>
                          <option value="demo_talking_point">Demo Talking Point</option>
                        </select>
                      </div>

                      <textarea
                        className="textarea"
                        rows={3}
                        maxLength={3000}
                        required
                        placeholder="Write your takeaway, derivation insight, or interview explanation..."
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                      />

                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={busyKey === 'save-note'}
                        >
                          <Plus size={14} />
                          {user ? 'Save Note to Journal' : 'Sign In & Save Note'}
                        </button>
                      </div>
                    </form>

                    {activeStudioNotes.length > 0 && (
                      <div className="audit-list">
                        {activeStudioNotes.map((note) => (
                          <div key={note.id} className="audit-row">
                            <div className="audit-header">
                              <strong>{note.title}</strong>
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <span className="mono-tag">{note.noteType}</span>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handleDeleteStudyNote(note.id)}
                                  title="Delete note"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                            <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                              {note.content}
                            </div>
                            {note.parameterSnapshot && note.parameterSnapshot !== '{}' && (
                              <div className="mono-tag" style={{ wordBreak: 'break-all' }}>
                                Snapshot: {note.parameterSnapshot}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </>
            )}
          </main>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 1B: GAME MODE — PORTAL WAITING LOBBY & FIRST-PRINCIPLES QUESTS   */}
      {/* ===================================================================== */}
      {primaryView === 'game' && (
        <GameModeView
          visibleStudios={nonHiddenStudios}
          hiddenStudiosCount={hiddenStudiosCount}
          user={user}
          masteryRecords={masteryRecords}
          onPersistChamberMastery={handlePersistGameChamberMastery}
          onSyncBatchMastery={handleSyncBatchGameMastery}
          onOpenManageVisibility={() => setShowVisibilityModal(true)}
          onOpenFullStudio={openStudioBySlug}
        />
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: RESUME & CAREER MAP (CONNECTED LIVE TO MOHAMEDMARTINO.COM)    */}
      {/* ===================================================================== */}
      {primaryView === 'resume' && (
        <div className="resume-grid">
          <div className="studio-stage">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    <Briefcase size={18} />
                    {MOHAMED_RESUME.name} — Professional Experience &amp; Project Crosswalk
                  </h2>
                  <p className="panel-desc">
                    Synced from{' '}
                    <a href={MOHAMED_RESUME.websiteUrl} target="_blank" rel="noopener noreferrer">
                      mohamedmartino.com
                    </a>{' '}
                    — every role links directly to visible interactive Data Science demos.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => fetchLiveGitHubResumeAndVisibility(true)}
                  >
                    <RefreshCw size={13} />
                    Refresh Live Site
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openStudioBySlug('resume-vector-matcher', 'demo')}
                  >
                    Test Resume in NLP Matcher →
                  </button>
                </div>
              </div>

              <div className="panel-body">
                <p style={{ marginTop: 0, color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
                  {MOHAMED_RESUME.summary}
                </p>

                {MOHAMED_RESUME.experience.map((exp, idx) => (
                  <div key={idx} className="timeline-item">
                    <div className="audit-header">
                      <strong style={{ fontSize: '0.98rem' }}>
                        {exp.role} · {exp.organization}
                      </strong>
                      <span className="mono-tag">
                        {exp.period} · {exp.location}
                      </span>
                    </div>
                    <ul
                      style={{
                        margin: '8px 0 10px',
                        paddingLeft: 18,
                        color: 'var(--text-secondary)',
                        fontSize: '0.87rem',
                      }}
                    >
                      {exp.highlights.map((h, hIdx) => (
                        <li key={hIdx} style={{ marginBottom: 5 }}>
                          {h}
                        </li>
                      ))}
                    </ul>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {exp.linkedProjectSlugs
                        .filter((slug) => revealHiddenInUi || !isStudioHidden(slug))
                        .map((slug) => {
                          const proj = DS_PROJECT_STUDIOS.find((p) => p.slug === slug);
                          if (!proj) return null;
                          return (
                            <button
                              key={slug}
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openStudioBySlug(slug)}
                            >
                              <Play size={12} />
                              Demo: {proj.repoName}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                ))}

                {liveResume?.resumeMarkdown && (
                  <div style={{ marginTop: 16 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowRawResumeMd((v) => !v)}
                    >
                      <FileText size={13} />
                      {showRawResumeMd
                        ? 'Hide Raw mohamedmartino.com Markdown'
                        : 'Inspect Live Markdown Fetched from mohamedmartino.com'}
                    </button>
                    {showRawResumeMd && (
                      <div className="code-box">
                        <pre>{liveResume.resumeMarkdown}</pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>

          <aside className="studio-stage">
            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <GraduationCap size={17} />
                  Education
                </h3>
              </div>
              <div className="panel-body">
                {MOHAMED_RESUME.education.map((edu) => (
                  <div key={edu.degree} className="timeline-item">
                    <strong style={{ display: 'block', fontSize: '0.94rem' }}>{edu.degree}</strong>
                    <div style={{ fontSize: '0.84rem', color: 'var(--accent-primary)' }}>
                      {edu.institution} ({edu.period})
                    </div>
                    <p
                      style={{
                        margin: '6px 0 8px',
                        fontSize: '0.83rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {edu.focus}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {edu.linkedProjectSlugs
                        .filter((slug) => revealHiddenInUi || !isStudioHidden(slug))
                        .map((slug) => {
                          const proj = DS_PROJECT_STUDIOS.find((p) => p.slug === slug);
                          return proj ? (
                            <button
                              key={slug}
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openStudioBySlug(slug)}
                            >
                              {proj.repoName} →
                            </button>
                          ) : null;
                        })}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Award size={17} />
                  Certifications &amp; Technical Stack
                </h3>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {MOHAMED_RESUME.certifications.map((cert) => (
                    <a
                      key={cert.title}
                      href={cert.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mono-tag"
                      style={{ justifyContent: 'space-between', padding: '6px 10px' }}
                    >
                      <span>{cert.title}</span>
                      <ExternalLink size={12} />
                    </a>
                  ))}
                </div>

                {MOHAMED_RESUME.skillGroups.map((grp) => (
                  <div key={grp.category}>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.73rem',
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                        marginBottom: 6,
                      }}
                    >
                      {grp.category}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {grp.items.map((sk) => (
                        <span key={sk} className="mono-tag">
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: GITHUB & GOOGLE COLAB DATA SCIENCE REPOSITORY CATALOG         */}
      {/* ===================================================================== */}
      {primaryView === 'catalog' && (
        <div className="studio-stage" style={{ marginTop: 18 }}>
          {/* Google Colab Notebooks Section */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <Sparkles size={18} />
                  Connected Google Colab Data Mining Notebooks (CS235)
                </h2>
                <p className="panel-desc">
                  Google Colab notebooks discovered in Google Drive and transformed into
                  interactive first-principles studios.
                </p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Google Colab Notebook</th>
                    <th>Algorithms Implemented From Scratch</th>
                    <th>Actions &amp; Visibility</th>
                  </tr>
                </thead>
                <tbody>
                  {DS_PROJECT_STUDIOS.filter(
                    (s) => s.colabUrl && (revealHiddenInUi || !isStudioHidden(s.slug))
                  ).map((studio) => {
                    const hidden = isStudioHidden(studio.slug);
                    return (
                      <tr key={studio.slug} className={hidden ? 'row-hidden' : ''}>
                        <td>
                          <a
                            href={studio.colabUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontWeight: 600 }}
                          >
                            {studio.notebookPath}
                          </a>
                          <div style={{ fontSize: '0.8rem', marginTop: 2 }}>{studio.title}</div>
                        </td>
                        <td>{studio.subtitle}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => openStudioBySlug(studio.slug, 'demo')}
                            >
                              <Play size={12} />
                              Demo
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openStudioBySlug(studio.slug, 'learning')}
                            >
                              <Sigma size={12} />
                              Learn Math
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                handleToggleProjectHidden('studio', studio.slug, studio.repoName)
                              }
                            >
                              {hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                              {hidden ? 'Show' : 'Hide'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* GitHub Repositories Table */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  <FolderGit2 size={18} />
                  Connected GitHub Data Science &amp; Analytics Repositories (@Martino93)
                </h2>
                <p className="panel-desc">
                  Filter or hide any repository you do not want displayed in your public catalog.
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={onlyDsCatalog ? 'active' : ''}
                    onClick={() => setOnlyDsCatalog(true)}
                  >
                    Data Science &amp; Analytics
                  </button>
                  <button
                    type="button"
                    className={!onlyDsCatalog ? 'active' : ''}
                    onClick={() => setOnlyDsCatalog(false)}
                  >
                    All Public Repos
                  </button>
                </div>
                {totalHiddenCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setRevealHiddenInUi((v) => !v)}
                  >
                    {revealHiddenInUi ? 'Hide Muted Items' : `Show Hidden (${totalHiddenCount})`}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={loadingRepos}
                  onClick={() => fetchLiveGitHubResumeAndVisibility(true)}
                >
                  <RefreshCw size={13} />
                  Sync GitHub
                </button>
              </div>
            </div>

            <div className="panel-body" style={{ paddingBottom: 10 }}>
              <input
                type="search"
                className="input"
                placeholder="Filter repositories by name, language (Jupyter Notebook, Python, R), or topic..."
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
              />
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Repository</th>
                    <th>Language</th>
                    <th>Revamped Studio Mapping</th>
                    <th>Actions &amp; Visibility</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCatalog.map((repo) => {
                    const directStudio = DS_PROJECT_STUDIOS.find(
                      (s) =>
                        s.repoName.toLowerCase() === repo.repoName.toLowerCase() ||
                        s.relatedRepos?.some((r) => r.toLowerCase() === repo.repoName.toLowerCase())
                    );
                    const lineageInfo = ADDITIONAL_DS_REPOS_SUMMARY.find(
                      (a) => a.repoName.toLowerCase() === repo.repoName.toLowerCase()
                    );
                    const hidden = isRepoHidden(repo.repoName);

                    return (
                      <tr key={repo.fullName} className={hidden ? 'row-hidden' : ''}>
                        <td>
                          <a
                            href={repo.repoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontWeight: 600 }}
                          >
                            {repo.repoName}
                          </a>
                          <div style={{ fontSize: '0.8rem', marginTop: 2 }}>
                            {lineageInfo?.summary ||
                              directStudio?.subtitle ||
                              repo.description ||
                              'Connected GitHub repository'}
                          </div>
                        </td>
                        <td>
                          <span className="mono-tag">{repo.language}</span>
                        </td>
                        <td>
                          {directStudio ? (
                            <span style={{ color: 'var(--accent-emerald)', fontWeight: 500 }}>
                              {directStudio.title}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>Supporting Engineering Repo</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {directStudio ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => openStudioBySlug(directStudio.slug, 'demo')}
                                >
                                  <Play size={12} />
                                  Demo
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => openStudioBySlug(directStudio.slug, 'learning')}
                                >
                                  <Sigma size={12} />
                                  Learn Math
                                </button>
                              </>
                            ) : (
                              <a
                                href={repo.repoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-ghost btn-sm"
                              >
                                Source →
                              </a>
                            )}
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busyKey === `hide-repo_${repo.repoName}`}
                              onClick={() =>
                                handleToggleProjectHidden('repo', repo.repoName, repo.repoName)
                              }
                              title={hidden ? 'Restore repository' : 'Hide repository'}
                            >
                              {hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                              {hidden ? 'Show' : 'Hide'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* MODAL: MANAGE VISIBLE / HIDDEN PROJECTS & REPOSITORIES */}
      {showVisibilityModal && (
        <div className="modal-backdrop" onClick={() => setShowVisibilityModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div>
                <h3 className="panel-title">
                  <Eye size={17} />
                  Manage Visible Projects &amp; Repositories
                </h3>
                <p className="panel-desc">
                  Hide any studio or GitHub repository you don&rsquo;t want to display right now.
                  When signed in as the portfolio owner, your choices also curate what public
                  visitors see.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowVisibilityModal(false)}
              >
                Done
              </button>
            </div>

            <div>
              <div
                style={{
                  padding: '9px 16px',
                  background: 'var(--bg-inset)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.72rem',
                  color: 'var(--accent-primary)',
                  textTransform: 'uppercase',
                }}
              >
                Interactive Project Studios ({DS_PROJECT_STUDIOS.length})
              </div>
              {DS_PROJECT_STUDIOS.map((studio) => {
                const hidden = isStudioHidden(studio.slug);
                return (
                  <div key={studio.slug} className="visibility-list-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                        {studio.repoName}{' '}
                        {studio.colabUrl && <span className="colab-pill">Google Colab</span>}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {studio.title}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${hidden ? 'btn-teal' : 'btn-ghost'}`}
                      disabled={busyKey === `hide-studio_${studio.slug}`}
                      onClick={() =>
                        handleToggleProjectHidden('studio', studio.slug, studio.repoName)
                      }
                    >
                      {hidden ? (
                        <>
                          <Eye size={13} />
                          Hidden — Click to Show
                        </>
                      ) : (
                        <>
                          <EyeOff size={13} />
                          Visible — Click to Hide
                        </>
                      )}
                    </button>
                  </div>
                );
              })}

              {catalogRepos.length > 0 && (
                <>
                  <div
                    style={{
                      padding: '9px 16px',
                      background: 'var(--bg-inset)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.72rem',
                      color: 'var(--accent-steel)',
                      textTransform: 'uppercase',
                      borderTop: '1px solid var(--border-subtle)',
                    }}
                  >
                    GitHub Catalog Repositories ({catalogRepos.filter((r) => r.isDataScience).length} DS)
                  </div>
                  {catalogRepos
                    .filter((r) => r.isDataScience)
                    .map((repo) => {
                      const hidden = isRepoHidden(repo.repoName);
                      return (
                        <div key={repo.fullName} className="visibility-list-row">
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                              {repo.repoName}
                            </div>
                            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                              {repo.language}
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`btn btn-sm ${hidden ? 'btn-teal' : 'btn-ghost'}`}
                            disabled={busyKey === `hide-repo_${repo.repoName}`}
                            onClick={() =>
                              handleToggleProjectHidden('repo', repo.repoName, repo.repoName)
                            }
                          >
                            {hidden ? (
                              <>
                                <Eye size={13} />
                                Hidden — Click to Show
                              </>
                            ) : (
                              <>
                                <EyeOff size={13} />
                                Visible — Click to Hide
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
