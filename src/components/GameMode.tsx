import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  ExternalLink,
  Eye,
  FolderGit2,
  HelpCircle,
  Layers,
  LogIn,
  RotateCcw,
  Sigma,
  Sliders,
  Sparkles,
} from 'lucide-react';
import {
  CodexTabKind,
  ConceptMasteryRecord,
  DSProjectStudio,
  GameChamberQuestion,
  StudioMode,
} from '../types';
import { PROJECT_GAME_QUESTS } from '../data/gameQuests';
import { InteractiveProjectLab } from './InteractiveLabs';
import { MathTex, RichMathText } from './MathBlock';

interface GameModeProps {
  visibleStudios: DSProjectStudio[];
  hiddenStudiosCount: number;
  user: User | null;
  masteryRecords: ConceptMasteryRecord[];
  onPersistChamberMastery: (
    projectSlug: string,
    checkpointId: string,
    category: ConceptMasteryRecord['category'],
    confidence?: number,
    requireSignInPrompt?: boolean
  ) => Promise<void>;
  onSyncBatchMastery: (
    items: {
      projectSlug: string;
      checkpointId: string;
      category: ConceptMasteryRecord['category'];
    }[]
  ) => Promise<void>;
  onOpenManageVisibility: () => void;
  onOpenFullStudio: (slug: string, mode?: StudioMode) => void;
}

interface PortalNode {
  slug: string;
  shortName: string;
  glyph: string;
  domainTag: string;
  isColab: boolean;
  x: number;
  y: number;
  angle: number;
  solvedCount: number;
  totalChambers: number;
}

interface ShuffledChamberOption {
  originalIndex: number;
  labelLatex: string;
  diagnosticLatex: string;
  isCorrect: boolean;
}

const CANVAS_W = 900;
const CANVAS_H = 520;
const CENTER_X = CANVAS_W / 2;
const CENTER_Y = 266;
const PORTAL_RX = 342;
const PORTAL_RY = 186;
const ENTER_RADIUS = 27;
const PROXIMITY_RADIUS = 74;

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getBalancedOptions(chamber: GameChamberQuestion): ShuffledChamberOption[] {
  const items: ShuffledChamberOption[] = chamber.optionsLatex.map((opt, idx) => ({
    originalIndex: idx,
    labelLatex: opt,
    diagnosticLatex: chamber.optionDiagnostics[idx] || '',
    isCorrect: idx === chamber.correctIndex,
  }));

  // Deterministic seeded Fisher-Yates so A/B/C/D are evenly distributed yet stable
  let seed = hashString(chamber.id);
  for (let i = items.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export const GameModeView: React.FC<GameModeProps> = ({
  visibleStudios,
  hiddenStudiosCount,
  user,
  masteryRecords,
  onPersistChamberMastery,
  onSyncBatchMastery,
  onOpenManageVisibility,
  onOpenFullStudio,
}) => {
  // Active portal slug when inside a portal; null = inside the Waiting Lobby
  const [activePortalSlug, setActivePortalSlug] = useState<string | null>(null);
  const [portalWarpFlash, setPortalWarpFlash] = useState<boolean>(false);

  // Lobby inspector / proximity state
  const [focusedPortalSlug, setFocusedPortalSlug] = useState<string>(
    visibleStudios[0]?.slug || ''
  );
  const [nearbyPortalSlug, setNearbyPortalSlug] = useState<string | null>(null);

  // Inside-portal expedition state
  const [chamberIdx, setChamberIdx] = useState<number>(0);
  const [codexTab, setCodexTab] = useState<CodexTabKind>('blueprint');
  const [showPythonInLab, setShowPythonInLab] = useState<boolean>(false);
  const [showSynthesisModal, setShowSynthesisModal] = useState<boolean>(false);

  // In-session quiz exploration & mastery tracking (seamlessly merged with Firestore masteryRecords)
  const [sessionSolvedIds, setSessionSolvedIds] = useState<Set<string>>(() => new Set());
  const [firstTryIds, setFirstTryIds] = useState<Set<string>>(() => new Set());
  const [wrongAttemptsByChamber, setWrongAttemptsByChamber] = useState<
    Record<string, number[]>
  >({});
  const [revealedClues, setRevealedClues] = useState<Record<string, boolean>>({});
  const [syncingProgress, setSyncingProgress] = useState<boolean>(false);

  // Canvas & physics refs for 60fps smooth character exploration
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysPressedRef = useRef<Set<string>>(new Set());
  const playerRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    facingAngle: number;
    targetX: number | null;
    targetY: number | null;
    autoEnterSlug: string | null;
    stepPhase: number;
    exitGraceUntil: number;
  }>({
    x: CENTER_X,
    y: CENTER_Y + 8,
    vx: 0,
    vy: 0,
    facingAngle: -Math.PI / 2,
    targetX: null,
    targetY: null,
    autoEnterSlug: null,
    stepPhase: 0,
    exitGraceUntil: 0,
  });
  const ripplesRef = useRef<{ x: number; y: number; born: number; maxR: number }[]>([]);

  // Merged set of all solved Game Mode chamber IDs (Firestore + current browser session)
  const solvedChamberIdSet = useMemo(() => {
    const merged = new Set<string>(sessionSolvedIds);
    for (const rec of masteryRecords) {
      if (rec.mastered && rec.checkpointId.startsWith('gm-')) {
        merged.add(rec.checkpointId);
      }
    }
    return merged;
  }, [sessionSolvedIds, masteryRecords]);

  // Build elliptical portal layout strictly from non-hidden projects
  const portalNodes: PortalNode[] = useMemo(() => {
    const count = visibleStudios.length;
    if (count === 0) return [];
    return visibleStudios.map((studio, idx) => {
      const quest = PROJECT_GAME_QUESTS[studio.slug];
      // Start at top (-PI/2) and distribute evenly around the atrium rotunda
      const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
      const x = CENTER_X + Math.cos(angle) * PORTAL_RX;
      const y = CENTER_Y + Math.sin(angle) * PORTAL_RY;
      const chambers = quest?.chambers || [];
      const solvedCount = chambers.filter((c) => solvedChamberIdSet.has(c.id)).length;

      return {
        slug: studio.slug,
        shortName: quest?.portalShortName || studio.repoName,
        glyph: quest?.portalGlyph || 'Σ',
        domainTag: studio.domainTag,
        isColab: Boolean(studio.colabUrl),
        x,
        y,
        angle,
        solvedCount,
        totalChambers: chambers.length || 4,
      };
    });
  }, [visibleStudios, solvedChamberIdSet]);

  const portalNodesRef = useRef<PortalNode[]>(portalNodes);
  useEffect(() => {
    portalNodesRef.current = portalNodes;
    if (
      portalNodes.length > 0 &&
      !portalNodes.some((p) => p.slug === focusedPortalSlug)
    ) {
      setFocusedPortalSlug(portalNodes[0].slug);
    }
  }, [portalNodes, focusedPortalSlug]);

  // If the currently entered portal becomes hidden externally, return gracefully to lobby
  useEffect(() => {
    if (
      activePortalSlug &&
      !visibleStudios.some((s) => s.slug === activePortalSlug)
    ) {
      setActivePortalSlug(null);
    }
  }, [activePortalSlug, visibleStudios]);

  const enterPortal = useCallback((slug: string) => {
    const quest = PROJECT_GAME_QUESTS[slug];
    if (!quest) return;
    keysPressedRef.current.clear();
    playerRef.current.vx = 0;
    playerRef.current.vy = 0;
    playerRef.current.targetX = null;
    playerRef.current.targetY = null;
    playerRef.current.autoEnterSlug = null;

    setPortalWarpFlash(true);
    setTimeout(() => setPortalWarpFlash(false), 360);

    // Land on the first unsolved chamber, or Chamber 1 if all are solved
    const firstUnsolvedIdx = quest.chambers.findIndex(
      (c) => !solvedChamberIdSet.has(c.id)
    );
    const nextIdx = firstUnsolvedIdx >= 0 ? firstUnsolvedIdx : 0;
    setActivePortalSlug(slug);
    setFocusedPortalSlug(slug);
    setChamberIdx(nextIdx);
    setCodexTab(quest.chambers[nextIdx].recommendedCodexTab);
    setShowPythonInLab(false);
    setShowSynthesisModal(false);
  }, [solvedChamberIdSet]);

  const enterPortalRef = useRef(enterPortal);
  useEffect(() => {
    enterPortalRef.current = enterPortal;
  }, [enterPortal]);

  const returnToLobbyFromPortal = useCallback(() => {
    const prevSlug = activePortalSlug;
    setActivePortalSlug(null);
    setShowSynthesisModal(false);

    // Place character just inward from the portal archway they exited
    const exitedNode = portalNodesRef.current.find((p) => p.slug === prevSlug);
    if (exitedNode) {
      const inwardDx = CENTER_X - exitedNode.x;
      const inwardDy = CENTER_Y - exitedNode.y;
      const len = Math.hypot(inwardDx, inwardDy) || 1;
      playerRef.current.x = exitedNode.x + (inwardDx / len) * 56;
      playerRef.current.y = exitedNode.y + (inwardDy / len) * 52;
      playerRef.current.facingAngle = Math.atan2(inwardDy, inwardDx);
    } else {
      playerRef.current.x = CENTER_X;
      playerRef.current.y = CENTER_Y;
    }
    playerRef.current.vx = 0;
    playerRef.current.vy = 0;
    playerRef.current.targetX = null;
    playerRef.current.targetY = null;
    playerRef.current.autoEnterSlug = null;
    playerRef.current.exitGraceUntil = performance.now() + 850;
  }, [activePortalSlug]);

  const walkCharacterToPortal = useCallback((slug: string, autoEnter: boolean) => {
    const node = portalNodesRef.current.find((p) => p.slug === slug);
    if (!node) return;
    setFocusedPortalSlug(slug);
    if (autoEnter) {
      playerRef.current.targetX = node.x;
      playerRef.current.targetY = node.y;
      playerRef.current.autoEnterSlug = slug;
    } else {
      const inwardDx = CENTER_X - node.x;
      const inwardDy = CENTER_Y - node.y;
      const len = Math.hypot(inwardDx, inwardDy) || 1;
      playerRef.current.targetX = node.x + (inwardDx / len) * 46;
      playerRef.current.targetY = node.y + (inwardDy / len) * 44;
      playerRef.current.autoEnterSlug = null;
    }
    ripplesRef.current.push({
      x: playerRef.current.targetX,
      y: playerRef.current.targetY,
      born: performance.now(),
      maxR: 22,
    });
  }, []);

  // Lobby keyboard listener (WASD / Arrow keys + Enter / Space to step into nearby portal)
  useEffect(() => {
    if (activePortalSlug !== null) return;

    const movementCodes = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (movementCodes.has(e.code)) {
        e.preventDefault();
        keysPressedRef.current.add(e.code);
        playerRef.current.targetX = null;
        playerRef.current.targetY = null;
        playerRef.current.autoEnterSlug = null;
        return;
      }

      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') {
        // Check if standing within proximity of a portal
        const p = playerRef.current;
        let closest: PortalNode | null = null;
        let bestDist = Infinity;
        for (const node of portalNodesRef.current) {
          const d = Math.hypot(node.x - p.x, node.y - p.y);
          if (d < PROXIMITY_RADIUS && d < bestDist) {
            bestDist = d;
            closest = node;
          }
        }
        if (closest) {
          e.preventDefault();
          enterPortalRef.current(closest.slug);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
    };

    const onWindowBlur = () => {
      keysPressedRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [activePortalSlug]);

  // 60fps Observatory Atrium Canvas Loop
  useEffect(() => {
    if (activePortalSlug !== null) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();
    let lastFootstep = 0;
    let prevNearby: string | null = null;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(CANVAS_W * dpr);
      const targetH = Math.round(CANVAS_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // --- 1. Physics Update ---
      const p = playerRef.current;
      const keys = keysPressedRef.current;
      let ix = 0;
      let iy = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) ix -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) ix += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) iy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) iy += 1;

      const MAX_SPEED = 225;
      if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        const nx = ix / len;
        const ny = iy / len;
        p.vx += (nx * MAX_SPEED - p.vx) * Math.min(1, dt * 13);
        p.vy += (ny * MAX_SPEED - p.vy) * Math.min(1, dt * 13);
      } else if (p.targetX !== null && p.targetY !== null) {
        const dx = p.targetX - p.x;
        const dy = p.targetY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 6) {
          p.x = p.targetX;
          p.y = p.targetY;
          p.vx = 0;
          p.vy = 0;
          const pendingSlug = p.autoEnterSlug;
          p.targetX = null;
          p.targetY = null;
          p.autoEnterSlug = null;
          if (pendingSlug) {
            ctx.restore();
            enterPortalRef.current(pendingSlug);
            return;
          }
        } else {
          const desiredSpeed = Math.min(MAX_SPEED, Math.max(75, dist * 3.4));
          p.vx = (dx / dist) * desiredSpeed;
          p.vy = (dy / dist) * desiredSpeed;
        }
      } else {
        p.vx *= Math.pow(0.0015, dt);
        p.vy *= Math.pow(0.0015, dt);
        if (Math.hypot(p.vx, p.vy) < 2) {
          p.vx = 0;
          p.vy = 0;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Keep character smoothly inside the elliptical rotunda stone floor
      const boundRx = 412;
      const boundRy = 228;
      const normEll = Math.hypot((p.x - CENTER_X) / boundRx, (p.y - CENTER_Y) / boundRy);
      if (normEll > 1) {
        p.x = CENTER_X + ((p.x - CENTER_X) / normEll);
        p.y = CENTER_Y + ((p.y - CENTER_Y) / normEll);
      }

      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 8) {
        p.facingAngle = Math.atan2(p.vy, p.vx);
        p.stepPhase += dt * (speed * 0.055);
        if (now - lastFootstep > 230) {
          lastFootstep = now;
          ripplesRef.current.push({
            x: p.x,
            y: p.y + 10,
            born: now,
            maxR: 15,
          });
        }
      }

      // Check portal proximity & direct walk-in trigger
      const nodes = portalNodesRef.current;
      let nearestSlug: string | null = null;
      let nearestDist = Infinity;
      for (const node of nodes) {
        const d = Math.hypot(node.x - p.x, node.y - p.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestSlug = node.slug;
        }
      }

      if (nearestSlug && nearestDist < ENTER_RADIUS && now > p.exitGraceUntil) {
        ctx.restore();
        enterPortalRef.current(nearestSlug);
        return;
      }

      const nextNearby =
        nearestSlug && nearestDist < PROXIMITY_RADIUS ? nearestSlug : null;
      if (nextNearby !== prevNearby) {
        prevNearby = nextNearby;
        setNearbyPortalSlug(nextNearby);
        if (nextNearby) {
          setFocusedPortalSlug(nextNearby);
        }
      }

      // --- 2. Render Observatory Atrium Floor ---
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      const bgGrad = ctx.createRadialGradient(
        CENTER_X,
        CENTER_Y - 10,
        18,
        CENTER_X,
        CENTER_Y,
        470
      );
      bgGrad.addColorStop(0, 'hsl(213, 27%, 12.2%)');
      bgGrad.addColorStop(0.58, 'hsl(214, 28%, 8.2%)');
      bgGrad.addColorStop(1, 'hsl(215, 32%, 5.4%)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Architectural Rotunda Stone Plinth & Concentric Astrolabe Inlays
      ctx.save();
      ctx.translate(CENTER_X, CENTER_Y);
      const rings = [
        { rx: 420, ry: 234, alpha: 0.16, dash: [] as number[] },
        { rx: 342, ry: 186, alpha: 0.13, dash: [5, 7] },
        { rx: 215, ry: 118, alpha: 0.09, dash: [] as number[] },
        { rx: 92, ry: 52, alpha: 0.15, dash: [] as number[] },
      ];
      for (const r of rings) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r.rx, r.ry, 0, 0, Math.PI * 2);
        ctx.setLineDash(r.dash);
        ctx.strokeStyle = `hsla(206, 35%, 82%, ${r.alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Central Sundial Emblem
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 25, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'hsla(214, 30%, 7%, 0.75)';
      ctx.fill();
      ctx.strokeStyle = 'hsla(195, 80%, 62%, 0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = 'hsla(208, 28%, 84%, 0.34)';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OBSERVATORY', 0, -4);
      ctx.font = '500 8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'hsla(195, 78%, 68%, 0.45)';
      ctx.fillText('ATRIUM', 0, 7);
      ctx.restore();

      // Engraved Walkways from Sundial to Each Active Portal
      for (const node of nodes) {
        const isNear = node.slug === nextNearby;
        const isComplete = node.solvedCount >= node.totalChambers;
        ctx.beginPath();
        ctx.moveTo(
          CENTER_X + Math.cos(node.angle) * 46,
          CENTER_Y + Math.sin(node.angle) * 26
        );
        ctx.lineTo(node.x, node.y);
        ctx.strokeStyle = isNear
          ? 'hsla(195, 90%, 62%, 0.42)'
          : isComplete
            ? 'hsla(162, 70%, 52%, 0.22)'
            : 'hsla(208, 26%, 78%, 0.08)';
        ctx.lineWidth = isNear ? 2 : 1;
        ctx.stroke();
      }

      // Destination Walk Marker (if click-to-walk active)
      if (p.targetX !== null && p.targetY !== null) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
        ctx.beginPath();
        ctx.ellipse(p.targetX, p.targetY, 10 + pulse * 4, 6 + pulse * 2.5, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'hsla(195, 90%, 62%, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Footstep & Tap Ripples
      ripplesRef.current = ripplesRef.current.filter((rip) => {
        const age = (now - rip.born) / 620;
        if (age >= 1) return false;
        ctx.beginPath();
        ctx.ellipse(
          rip.x,
          rip.y,
          rip.maxR * age,
          rip.maxR * age * 0.56,
          0,
          0,
          Math.PI * 2
        );
        ctx.strokeStyle = `hsla(195, 85%, 68%, ${(1 - age) * 0.26})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        return true;
      });

      // --- 3. Render Non-Hidden Project Portals ---
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const isNear = node.slug === nextNearby;
        const isComplete = node.solvedCount >= node.totalChambers;
        const hue = isComplete ? 162 : 195;
        const sat = isComplete ? 72 : 90;
        const light = isComplete ? 48 : 58;

        ctx.save();
        ctx.translate(node.x, node.y);

        // Threshold Stone Floor Ring
        ctx.beginPath();
        ctx.ellipse(0, 12, isNear ? 38 : 31, isNear ? 18 : 14, 0, 0, Math.PI * 2);
        ctx.fillStyle = isNear
          ? `hsla(${hue}, ${sat}%, ${light}%, 0.17)`
          : 'hsla(215, 32%, 5%, 0.72)';
        ctx.fill();
        ctx.strokeStyle = isNear
          ? `hsla(${hue}, ${sat}%, ${light + 10}%, 0.75)`
          : `hsla(${hue}, ${sat}%, ${light}%, 0.28)`;
        ctx.lineWidth = isNear ? 1.8 : 1;
        ctx.stroke();

        // Dimensional Horizon Aperture Inside Archway
        const shimmer = 0.5 + 0.5 * Math.sin(now * 0.0032 + i * 1.1);
        const portalGrad = ctx.createRadialGradient(0, -6, 2, 0, -6, 25);
        portalGrad.addColorStop(
          0,
          `hsla(${hue}, ${sat}%, ${light + 18}%, ${isNear ? 0.58 : 0.36 + shimmer * 0.1})`
        );
        portalGrad.addColorStop(
          0.65,
          `hsla(${hue}, ${sat}%, ${light}%, ${isNear ? 0.28 : 0.16})`
        );
        portalGrad.addColorStop(1, 'hsla(215, 30%, 6%, 0)');

        ctx.beginPath();
        ctx.moveTo(-17, 12);
        ctx.lineTo(-17, -11);
        ctx.arc(0, -11, 17, Math.PI, 0, false);
        ctx.lineTo(17, 12);
        ctx.closePath();
        ctx.fillStyle = portalGrad;
        ctx.fill();

        // Inner Harmonic Ripple Ring
        const waveR = 6 + ((now * 0.016 + i * 7) % 13);
        ctx.beginPath();
        ctx.ellipse(0, -7, waveR * 0.82, waveR, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${light + 16}%, ${
          (1 - waveR / 20) * 0.45
        })`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Architectural Stone Pillars & Arch Lintel
        ctx.beginPath();
        ctx.moveTo(-20, 13);
        ctx.lineTo(-20, -11);
        ctx.arc(0, -11, 20, Math.PI, 0, false);
        ctx.lineTo(20, 13);
        ctx.strokeStyle = isNear
          ? 'hsl(206, 40%, 92%)'
          : isComplete
            ? 'hsla(162, 58%, 68%, 0.85)'
            : 'hsla(208, 26%, 76%, 0.62)';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Stone Plinth Base
        ctx.fillStyle = 'hsl(214, 24%, 15%)';
        ctx.strokeStyle = 'hsla(208, 28%, 82%, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-24, 11, 48, 5, 2);
        ctx.fill();
        ctx.stroke();

        // Mathematical Glyph Inside the Portal
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'hsl(208, 35%, 96%)';
        ctx.fillText(node.glyph, 0, -6);

        // 4 Mastery Constellation Pips Above Arch
        const pipSpacing = 8;
        const startPipX = -((node.totalChambers - 1) * pipSpacing) / 2;
        for (let c = 0; c < node.totalChambers; c++) {
          const px = startPipX + c * pipSpacing;
          const py = -38;
          const filled = c < node.solvedCount;
          ctx.beginPath();
          ctx.arc(px, py, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = filled
            ? 'hsl(162, 74%, 54%)'
            : 'hsla(214, 25%, 16%, 0.9)';
          ctx.fill();
          ctx.strokeStyle = filled
            ? 'hsl(162, 82%, 72%)'
            : 'hsla(208, 26%, 74%, 0.45)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Engraved Nameplate Pill Below Threshold
        const label = node.shortName;
        ctx.font = '600 11px "Inter", sans-serif';
        const textW = ctx.measureText(label).width;
        const pillW = textW + (node.isColab ? 26 : 16);
        ctx.fillStyle = isNear
          ? 'hsla(213, 28%, 14%, 0.96)'
          : 'hsla(215, 30%, 7.5%, 0.88)';
        ctx.strokeStyle = isNear
          ? `hsla(${hue}, ${sat}%, ${light}%, 0.7)`
          : 'hsla(208, 28%, 80%, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-pillW / 2, 20, pillW, 19, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isNear
          ? 'hsl(208, 32%, 97%)'
          : 'hsl(210, 20%, 84%)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, node.isColab ? -4 : 0, 29.5);

        if (node.isColab) {
          ctx.beginPath();
          ctx.arc(pillW / 2 - 8, 29.5, 3, 0, Math.PI * 2);
          ctx.fillStyle = 'hsl(212, 88%, 68%)';
          ctx.fill();
        }

        ctx.restore();
      }

      // --- 4. Render Player Character ("The Scholar") ---
      ctx.save();
      const bob = speed > 8 ? Math.sin(p.stepPhase * 2.2) * 1.8 : Math.sin(now * 0.003) * 1.1;
      ctx.translate(p.x, p.y);

      // Ground Shadow
      ctx.beginPath();
      ctx.ellipse(0, 12, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'hsla(218, 50%, 2%, 0.58)';
      ctx.fill();

      // Subtle Compass Aura Ring Under Character
      ctx.beginPath();
      ctx.ellipse(0, 11, 15, 7.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'hsla(195, 90%, 60%, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Directional Heading Pointer on Floor Ring
      ctx.beginPath();
      ctx.arc(
        Math.cos(p.facingAngle) * 15,
        11 + Math.sin(p.facingAngle) * 7.5,
        2.2,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = 'hsl(195, 92%, 66%)';
      ctx.fill();

      // Scholar Cloak / Mantle
      ctx.beginPath();
      ctx.moveTo(0, -13 + bob);
      ctx.lineTo(-10, 9 + bob * 0.4);
      ctx.quadraticCurveTo(0, 13 + bob * 0.4, 10, 9 + bob * 0.4);
      ctx.closePath();
      const cloakGrad = ctx.createLinearGradient(0, -14, 0, 12);
      cloakGrad.addColorStop(0, 'hsl(210, 42%, 34%)');
      cloakGrad.addColorStop(1, 'hsl(214, 34%, 17%)');
      ctx.fillStyle = cloakGrad;
      ctx.fill();
      ctx.strokeStyle = 'hsla(204, 60%, 84%, 0.65)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Illuminated Astrolabe Core Lantern
      ctx.beginPath();
      ctx.arc(
        Math.cos(p.facingAngle) * 2.5,
        -1 + bob,
        3.2,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = 'hsl(195, 95%, 72%)';
      ctx.fill();

      // Scholar Head / Hood Crest
      ctx.beginPath();
      ctx.arc(0, -14 + bob, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = 'hsl(208, 32%, 93%)';
      ctx.fill();
      ctx.strokeStyle = 'hsl(214, 30%, 18%)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.restore();

      // --- 5. Proximity Action Callout Banner on Canvas ---
      if (nextNearby) {
        const nearNode = nodes.find((n) => n.slug === nextNearby);
        if (nearNode) {
          const promptText = `PORTAL READY: ${nearNode.shortName.toUpperCase()}  ·  PRESS ENTER / SPACE OR WALK IN`;
          ctx.font = '600 11px "JetBrains Mono", monospace';
          const pw = ctx.measureText(promptText).width + 28;
          const px = CENTER_X - pw / 2;
          const py = CANVAS_H - 38;

          ctx.fillStyle = 'hsla(214, 32%, 8%, 0.94)';
          ctx.strokeStyle = 'hsla(195, 90%, 60%, 0.65)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(px, py, pw, 26, 6);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = 'hsl(195, 92%, 76%)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(promptText, CENTER_X, py + 13);
        }
      }

      ctx.restore();
      animId = window.requestAnimationFrame(renderFrame);
    };

    animId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(animId);
  }, [activePortalSlug]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;

    // Check if the player clicked directly on a Portal archway
    for (const node of portalNodesRef.current) {
      const distToNode = Math.hypot(clickX - node.x, clickY - node.y);
      if (distToNode <= 36) {
        setFocusedPortalSlug(node.slug);
        const playerDist = Math.hypot(
          playerRef.current.x - node.x,
          playerRef.current.y - node.y
        );
        if (playerDist < PROXIMITY_RADIUS) {
          enterPortal(node.slug);
        } else {
          walkCharacterToPortal(node.slug, true);
        }
        return;
      }
    }

    // Otherwise walk smoothly to the clicked atrium coordinate
    playerRef.current.targetX = clickX;
    playerRef.current.targetY = clickY;
    playerRef.current.autoEnterSlug = null;
    ripplesRef.current.push({
      x: clickX,
      y: clickY,
      born: performance.now(),
      maxR: 20,
    });
  };

  // Global Game Mode progress totals across all visible portals
  const totalVisibleChambers = portalNodes.reduce((acc, n) => acc + n.totalChambers, 0);
  const totalVisibleSolved = portalNodes.reduce((acc, n) => acc + n.solvedCount, 0);
  const completedPortalsCount = portalNodes.filter(
    (n) => n.solvedCount >= n.totalChambers
  ).length;
  const insightScore = useMemo(() => {
    let pts = 0;
    for (const id of solvedChamberIdSet) {
      pts += firstTryIds.has(id) ? 100 : 80;
    }
    return pts;
  }, [solvedChamberIdSet, firstTryIds]);

  // Inside-Portal active objects
  const activePortalStudio = useMemo(
    () => visibleStudios.find((s) => s.slug === activePortalSlug) || null,
    [visibleStudios, activePortalSlug]
  );
  const activeQuest = activePortalSlug ? PROJECT_GAME_QUESTS[activePortalSlug] : null;
  const activeChamber = activeQuest ? activeQuest.chambers[chamberIdx] : null;
  const balancedOptions = useMemo(
    () => (activeChamber ? getBalancedOptions(activeChamber) : []),
    [activeChamber]
  );

  // Keyboard 1-4 option shortcuts inside a portal chamber
  const handleSelectChamberOption = useCallback(
    async (opt: ShuffledChamberOption) => {
      if (!activeChamber || !activePortalStudio) return;
      const cid = activeChamber.id;
      const alreadySolved = solvedChamberIdSet.has(cid);

      if (opt.isCorrect) {
        const hadWrongBefore = (wrongAttemptsByChamber[cid] || []).length > 0;
        setSessionSolvedIds((prev) => {
          const next = new Set(prev);
          next.add(cid);
          return next;
        });
        if (!hadWrongBefore && !alreadySolved) {
          setFirstTryIds((prev) => {
            const next = new Set(prev);
            next.add(cid);
            return next;
          });
        }

        // Persist automatically in background when signed in (no unsolicited popup wall for guests)
        if (user && !alreadySolved) {
          await onPersistChamberMastery(
            activePortalStudio.slug,
            cid,
            activeChamber.category,
            hadWrongBefore ? 4 : 5,
            false
          );
        }
      } else if (!alreadySolved) {
        setWrongAttemptsByChamber((prev) => {
          const existing = prev[cid] || [];
          if (existing.includes(opt.originalIndex)) return prev;
          return { ...prev, [cid]: [...existing, opt.originalIndex] };
        });
      }
    },
    [
      activeChamber,
      activePortalStudio,
      solvedChamberIdSet,
      wrongAttemptsByChamber,
      user,
      onPersistChamberMastery,
    ]
  );

  useEffect(() => {
    if (!activeChamber || showSynthesisModal) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        if (balancedOptions[idx]) {
          handleSelectChamberOption(balancedOptions[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeChamber, balancedOptions, handleSelectChamberOption, showSynthesisModal]);

  const handleSyncAllSolvedToAccount = async () => {
    setSyncingProgress(true);
    try {
      const batch: {
        projectSlug: string;
        checkpointId: string;
        category: ConceptMasteryRecord['category'];
      }[] = [];

      for (const studio of visibleStudios) {
        const q = PROJECT_GAME_QUESTS[studio.slug];
        if (!q) continue;
        for (const ch of q.chambers) {
          if (sessionSolvedIds.has(ch.id)) {
            batch.push({
              projectSlug: studio.slug,
              checkpointId: ch.id,
              category: ch.category,
            });
          }
        }
      }
      await onSyncBatchMastery(batch);
    } finally {
      setSyncingProgress(false);
    }
  };

  // ============================================================================
  // RENDER VIEW A: WAITING LOBBY (OBSERVATORY ATRIUM WITH NON-HIDDEN PORTALS)
  // ============================================================================
  if (!activePortalStudio || !activeQuest || !activeChamber) {
    const inspectedSlug = nearbyPortalSlug || focusedPortalSlug || portalNodes[0]?.slug;
    const inspectedStudio =
      visibleStudios.find((s) => s.slug === inspectedSlug) || visibleStudios[0];
    const inspectedQuest = inspectedStudio
      ? PROJECT_GAME_QUESTS[inspectedStudio.slug]
      : null;
    const inspectedNode = portalNodes.find((n) => n.slug === inspectedStudio?.slug);

    return (
      <div className={`game-shell ${portalWarpFlash ? 'warp-flash' : ''}`}>
        {/* Observatory Waiting Lobby Status Strip */}
        <section className="panel game-header-bar">
          <div className="game-header-copy">
            <div className="game-kicker">
              <Compass size={14} />
              <span>FIRST-PRINCIPLES OBSERVATORY · INTERACTIVE LEARNING GAME</span>
            </div>
            <h2 className="game-lobby-title">
              The Portal Atrium — Walk Into Any Visible Project to Master How It Was Built
            </h2>
            <p className="panel-desc">
              Move with <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> or <kbd>Arrow Keys</kbd> (or click/tap any archway) to guide your
              scholar through a portal. Each portal holds 4 interactive chambers covering
              project purpose, from-scratch code, first-principles mathematics, and statistical
              tradeoffs.
            </p>
          </div>

          <div className="game-kpi-cluster">
            <div className="game-stat-pill">
              <span className="game-stat-label">Active Portals</span>
              <strong>{portalNodes.length}</strong>
            </div>
            <div className="game-stat-pill">
              <span className="game-stat-label">Chambers Cleared</span>
              <strong>
                {totalVisibleSolved} / {totalVisibleChambers}
              </strong>
            </div>
            <div className="game-stat-pill">
              <span className="game-stat-label">Portals Sealed</span>
              <strong>
                {completedPortalsCount} / {portalNodes.length}
              </strong>
            </div>
            <div className="game-stat-pill">
              <span className="game-stat-label">Insight Score</span>
              <strong style={{ color: 'var(--accent-emerald)' }}>{insightScore} XP</strong>
            </div>
          </div>
        </section>

        {/* Main Two-Column Lobby: Interactive Atrium Canvas + Active Portal Inspector */}
        <div className="game-lobby-grid">
          <section className="panel game-canvas-panel">
            <div className="game-canvas-wrap">
              <canvas
                id="game-lobby-canvas"
                ref={canvasRef}
                className="game-lobby-canvas"
                onPointerDown={handleCanvasPointerDown}
                aria-label="Interactive Waiting Lobby with Project Portals"
              />
            </div>

            <div className="game-canvas-footer">
              <div className="game-legend-row">
                <span className="mono-tag">
                  <span className="legend-dot cyan" /> Portal Open
                </span>
                <span className="mono-tag">
                  <span className="legend-dot emerald" /> All 4 Chambers Mastered
                </span>
                <span className="mono-tag">
                  <span className="legend-dot cobalt" /> Google Colab From-Scratch
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {hiddenStudiosCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={onOpenManageVisibility}
                  >
                    <Eye size={13} />
                    {hiddenStudiosCount} Hidden {hiddenStudiosCount === 1 ? 'Project' : 'Projects'} Excluded
                  </button>
                )}
                {!user && sessionSolvedIds.size > 0 && (
                  <button
                    type="button"
                    className="btn btn-teal btn-sm"
                    disabled={syncingProgress}
                    onClick={handleSyncAllSolvedToAccount}
                  >
                    <LogIn size={13} />
                    Sign In &amp; Save {sessionSolvedIds.size} Solved Chambers
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Right-Side Portal Threshold Inspector */}
          <aside className="panel game-inspector-panel">
            {inspectedStudio && inspectedQuest && inspectedNode ? (
              <>
                <div className="panel-header">
                  <div>
                    <div className="game-kicker" style={{ marginBottom: 4 }}>
                      <span>
                        {nearbyPortalSlug === inspectedStudio.slug
                          ? 'STANDING AT PORTAL THRESHOLD'
                          : 'SELECTED PORTAL PREVIEW'}
                      </span>
                    </div>
                    <h3 className="game-inspector-title">{inspectedStudio.title}</h3>
                  </div>
                </div>

                <div className="panel-body game-inspector-body">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <span className="mono-tag">Glyph: {inspectedQuest.portalGlyph}</span>
                    <span className="mono-tag">{inspectedStudio.domainTag}</span>
                    {inspectedStudio.colabUrl && (
                      <span className="colab-pill">Google Colab</span>
                    )}
                  </div>

                  <p className="game-inspector-desc">{inspectedStudio.goalStatement}</p>

                  <div className="game-chamber-preview-list">
                    {inspectedQuest.chambers.map((ch) => {
                      const done = solvedChamberIdSet.has(ch.id);
                      return (
                        <div
                          key={ch.id}
                          className={`game-chamber-preview-item ${done ? 'done' : ''}`}
                        >
                          <span className="chamber-roman">
                            {done ? '✓' : `0${ch.chamberNumber}`}
                          </span>
                          <div>
                            <div className="chamber-preview-name">{ch.chamberTitle}</div>
                            <div className="chamber-preview-dim">{ch.dimensionLabel}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="game-inspector-actions">
                    <button
                      id="btn-enter-inspected-portal"
                      type="button"
                      className="btn btn-primary"
                      style={{ width: '100%' }}
                      onClick={() => enterPortal(inspectedStudio.slug)}
                    >
                      <Sparkles size={15} />
                      Step Into {inspectedQuest.portalShortName} Portal →
                    </button>

                    {nearbyPortalSlug !== inspectedStudio.slug && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%' }}
                        onClick={() => walkCharacterToPortal(inspectedStudio.slug, false)}
                      >
                        Walk Scholar to Threshold
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="panel-body">
                <p className="panel-desc">No visible project portals configured.</p>
              </div>
            )}
          </aside>
        </div>

        {/* Accessible Quick-Select Directory of All Non-Hidden Project Portals */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                <Layers size={16} />
                Active Project Portals in Waiting Lobby ({portalNodes.length} Visible)
              </h3>
              <p className="panel-desc">
                Every non-hidden project appears as a live portal above. Click a card to walk
                your scholar over or step straight inside.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onOpenManageVisibility}
            >
              <Eye size={13} />
              Curate Visible Portals
            </button>
          </div>

          <div className="panel-body game-portal-cards-grid">
            {portalNodes.map((node) => {
              const q = PROJECT_GAME_QUESTS[node.slug];
              const isSelected = node.slug === inspectedStudio?.slug;
              const isDone = node.solvedCount >= node.totalChambers;
              return (
                <div
                  key={node.slug}
                  className={`game-portal-card ${isSelected ? 'selected' : ''} ${
                    isDone ? 'completed' : ''
                  }`}
                >
                  <div className="audit-header">
                    <span className="mono-tag">{node.glyph}</span>
                    <span
                      className="mono-tag"
                      style={{
                        color: isDone ? 'var(--accent-emerald)' : 'var(--text-secondary)',
                      }}
                    >
                      {isDone
                        ? '★ Portal Sealed (4/4)'
                        : `${node.solvedCount}/${node.totalChambers} Chambers`}
                    </span>
                  </div>

                  <div className="game-portal-card-title">{node.shortName}</div>
                  <div className="game-portal-card-sub">
                    {q?.realmSubtitle || node.domainTag}
                  </div>

                  <div className="game-portal-card-btns">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => walkCharacterToPortal(node.slug, false)}
                    >
                      Walk Here
                    </button>
                    <button
                      id={`btn-portal-enter-${node.slug}`}
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => enterPortal(node.slug)}
                    >
                      Enter Portal →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // ============================================================================
  // RENDER VIEW B: INSIDE A PROJECT PORTAL (CHAMBERS + INTERACTIVE CODEX + QUIZ)
  // ============================================================================
  const isCurrentChamberSolved = solvedChamberIdSet.has(activeChamber.id);
  const wrongIndicesForCurrent = wrongAttemptsByChamber[activeChamber.id] || [];
  const clueOpen = Boolean(revealedClues[activeChamber.id]);
  const allPortalChambersSolved = activeQuest.chambers.every((c) =>
    solvedChamberIdSet.has(c.id)
  );
  const portalSolvedCount = activeQuest.chambers.filter((c) =>
    solvedChamberIdSet.has(c.id)
  ).length;

  const nextUnsolvedPortal = portalNodes.find(
    (n) => n.slug !== activePortalStudio.slug && n.solvedCount < n.totalChambers
  );

  const selectChamberIndex = (idx: number) => {
    setChamberIdx(idx);
    setCodexTab(activeQuest.chambers[idx].recommendedCodexTab);
    setShowSynthesisModal(false);
  };

  return (
    <div className={`game-shell ${portalWarpFlash ? 'warp-flash' : ''}`}>
      {/* Top Portal Sanctum Navigation & 4-Chamber Stepping-Stone Map */}
      <section className="panel game-sanctum-header">
        <div className="game-sanctum-top-row">
          <button
            id="btn-return-lobby"
            type="button"
            className="btn btn-sm"
            onClick={returnToLobbyFromPortal}
          >
            <ArrowLeft size={14} />
            Return to Portal Lobby
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className="mono-tag">
              Portal Progress: {portalSolvedCount} / {activeQuest.chambers.length} Chambers
            </span>

            {activePortalStudio.colabUrl && (
              <a
                href={activePortalStudio.colabUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-teal btn-sm"
              >
                Google Colab
                <ExternalLink size={12} />
              </a>
            )}
            <a
              href={activePortalStudio.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              <FolderGit2 size={13} />
              Repository
              <ExternalLink size={12} />
            </a>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenFullStudio(activePortalStudio.slug, 'learning')}
            >
              Open Full Studio View →
            </button>
          </div>
        </div>

        <div className="game-sanctum-title-block">
          <div className="game-kicker">
            <span>PORTAL SANCTUM · {activePortalStudio.domainTag.toUpperCase()}</span>
          </div>
          <h2 className="hero-title" style={{ marginTop: 3 }}>
            {activePortalStudio.title}
          </h2>
          <p className="panel-desc">{activeQuest.realmSubtitle}</p>
        </div>

        {/* 4-Chamber Stepping-Stone Expedition Track */}
        <div className="chamber-stepper" role="tablist" aria-label="Portal Learning Chambers">
          {activeQuest.chambers.map((ch, idx) => {
            const solved = solvedChamberIdSet.has(ch.id);
            const isCurrent = idx === chamberIdx && !showSynthesisModal;
            return (
              <button
                key={ch.id}
                id={`btn-chamber-step-${ch.chamberNumber}`}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                className={`chamber-step-btn ${isCurrent ? 'current' : ''} ${
                  solved ? 'solved' : ''
                }`}
                onClick={() => selectChamberIndex(idx)}
              >
                <span className="chamber-step-badge">
                  {solved ? '✓' : `0${ch.chamberNumber}`}
                </span>
                <span className="chamber-step-text">
                  <strong>Chamber {ch.chamberNumber}</strong>
                  <span>{ch.chamberTitle}</span>
                </span>
              </button>
            );
          })}

          <button
            id="btn-chamber-synthesis"
            type="button"
            className={`chamber-step-btn ${showSynthesisModal ? 'current' : ''} ${
              allPortalChambersSolved ? 'solved' : ''
            }`}
            onClick={() => setShowSynthesisModal(true)}
          >
            <span className="chamber-step-badge">★</span>
            <span className="chamber-step-text">
              <strong>Portal Seal</strong>
              <span>{allPortalChambersSolved ? 'Unlocked!' : 'Synthesis'}</span>
            </span>
          </button>
        </div>
      </section>

      {/* Portal Synthesis Summary Screen (when viewing Portal Seal) */}
      {showSynthesisModal ? (
        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="game-kicker">
                <Award size={14} />
                <span>
                  {allPortalChambersSolved
                    ? 'PORTAL MASTERY COMPLETE · ALL 4 CHAMBERS ILLUMINATED'
                    : `PORTAL SYNTHESIS OVERVIEW (${portalSolvedCount}/4 SOLVED)`}
                </span>
              </div>
              <h3 className="hero-title" style={{ fontSize: '1.45rem', marginTop: 4 }}>
                How {activeQuest.portalShortName} Fits Together From First Principles
              </h3>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowSynthesisModal(false)}
            >
              Back to Chambers
            </button>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="game-synthesis-banner">
              <p style={{ margin: 0, fontSize: '0.95rem', lineHeight: 1.65 }}>
                {activeQuest.architectSynthesis}
              </p>
            </div>

            <div className="game-synthesis-grid">
              {activeQuest.chambers.map((ch, idx) => {
                const solved = solvedChamberIdSet.has(ch.id);
                return (
                  <div key={ch.id} className="audit-row" style={{ gap: 8 }}>
                    <div className="audit-header">
                      <span className="mono-tag">
                        Chamber {ch.chamberNumber} · {ch.dimensionLabel}
                      </span>
                      <span
                        className={`badge-pill ${
                          solved ? 'badge-strength' : 'badge-pitfall'
                        }`}
                      >
                        {solved ? 'Illuminated ✓' : 'Unsolved'}
                      </span>
                    </div>
                    <strong style={{ fontSize: '0.94rem' }}>{ch.chamberTitle}</strong>
                    {solved ? (
                      <>
                        <MathTex tex={ch.proofEquationLatex} display />
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                          <RichMathText text={ch.takeawayLatex} />
                        </div>
                      </>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                        <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                          Solve this chamber to unlock its first-principles proof card.
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => selectChamberIndex(idx)}
                        >
                          Open Chamber {ch.chamberNumber} →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                paddingTop: 6,
              }}
            >
              <button
                type="button"
                className="btn"
                onClick={returnToLobbyFromPortal}
              >
                <ArrowLeft size={14} />
                Return to Waiting Lobby
              </button>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {!user && sessionSolvedIds.size > 0 && (
                  <button
                    type="button"
                    className="btn btn-teal"
                    disabled={syncingProgress}
                    onClick={handleSyncAllSolvedToAccount}
                  >
                    <LogIn size={14} />
                    Sign In &amp; Save Portal Mastery
                  </button>
                )}

                {nextUnsolvedPortal && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => enterPortal(nextUnsolvedPortal.slug)}
                  >
                    Warp to Next Portal: {nextUnsolvedPortal.shortName}
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : (
        /* Main Inside-Portal Two-Column Split: Left Interactive Codex | Right Chamber Quiz */
        <div className="game-sanctum-grid">
          {/* LEFT WORKBENCH: INTERACTIVE TECHNIQUE, MATH & LIVE SIMULATOR CODEX */}
          <section className="panel game-codex-panel" aria-label="Interactive Project Codex">
            <div className="panel-header" style={{ paddingBottom: 12 }}>
              <div>
                <h3 className="panel-title">
                  <BookOpen size={16} />
                  Interactive Project Codex — How It Was Put Together
                </h3>
                <p className="panel-desc">
                  Explore the problem framing, upgraded solutions, derivations, and live
                  simulator to reason through each chamber question.
                </p>
              </div>
            </div>

            <div className="codex-tabs-bar" role="tablist">
              <button
                id="codex-tab-blueprint"
                type="button"
                role="tab"
                aria-selected={codexTab === 'blueprint'}
                className={`codex-tab-btn ${codexTab === 'blueprint' ? 'active' : ''}`}
                onClick={() => setCodexTab('blueprint')}
              >
                <Layers size={13} />
                1. Purpose &amp; Audit
              </button>
              <button
                id="codex-tab-techniques"
                type="button"
                role="tab"
                aria-selected={codexTab === 'techniques'}
                className={`codex-tab-btn ${codexTab === 'techniques' ? 'active' : ''}`}
                onClick={() => setCodexTab('techniques')}
              >
                <Sparkles size={13} />
                2. Techniques &amp; Params
              </button>
              <button
                id="codex-tab-math"
                type="button"
                role="tab"
                aria-selected={codexTab === 'math'}
                className={`codex-tab-btn ${codexTab === 'math' ? 'active' : ''}`}
                onClick={() => setCodexTab('math')}
              >
                <Sigma size={13} />
                3. Math Derivations
              </button>
              <button
                id="codex-tab-lab"
                type="button"
                role="tab"
                aria-selected={codexTab === 'lab'}
                className={`codex-tab-btn ${codexTab === 'lab' ? 'active' : ''}`}
                onClick={() => setCodexTab('lab')}
              >
                <Sliders size={13} />
                4. Live Lab &amp; Code
              </button>
            </div>

            <div className="panel-body game-codex-body">
              {codexTab === 'blueprint' && (
                <div className="audit-list">
                  <div className="audit-row">
                    <span className="mono-tag">Problem Statement &amp; Decision Goal</span>
                    <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                      {activePortalStudio.goalStatement}
                    </p>
                    <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      {activePortalStudio.executivePitch}
                    </p>
                  </div>

                  <div className="metrics-comparison-grid">
                    {activePortalStudio.metrics.map((m) => (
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

                  {activePortalStudio.pastAudit.map((item, idx) => (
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
                            ? 'Original Strength'
                            : 'Diagnostic Pitfall'}
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                        {item.whatYouDid}
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                        {item.technicalDiagnosis}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {codexTab === 'techniques' && (
                <div className="audit-list">
                  {activePortalStudio.upgradedTechniques.map((tech) => (
                    <div key={tech.name} className="audit-row">
                      <div className="audit-header">
                        <strong style={{ color: 'var(--text-primary)', fontSize: '0.91rem' }}>
                          {tech.name}
                        </strong>
                        <span className="mono-tag">Replaces: {tech.replaces}</span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--accent-emerald)' }}>Why It Solves It:</strong>{' '}
                        {tech.whyItImprovesGoal}
                      </div>
                      <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                        <strong style={{ color: 'var(--text-secondary)' }}>Mechanism:</strong>{' '}
                        {tech.mathematicalMechanism}
                      </div>
                    </div>
                  ))}

                  {activePortalStudio.parameterDecisions.map((row, idx) => (
                    <div key={idx} className="audit-row">
                      <div className="audit-header">
                        <strong>{row.algorithm}</strong>
                        <span className="mono-tag">
                          <MathTex tex={row.parameterLatex} />
                        </span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        <span style={{ color: 'var(--text-muted)' }}>
                          Original: {row.originalSetting}
                        </span>{' '}
                        →{' '}
                        <strong style={{ color: 'var(--accent-emerald)' }}>
                          Revamped: {row.revampedSetting}
                        </strong>
                      </div>
                      <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                        <RichMathText text={row.mathematicalRole} /> ·{' '}
                        <RichMathText text={row.biasVarianceTradeoff} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {codexTab === 'math' && (
                <div>
                  {activePortalStudio.derivations.map((deriv) => (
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
              )}

              {codexTab === 'lab' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="audit-header">
                    <span className="lab-caption">
                      Test Parameters Live While Solving Chamber Questions
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowPythonInLab((v) => !v)}
                    >
                      <Code2 size={13} />
                      {showPythonInLab ? 'Hide Python Implementation' : 'Inspect Python Code'}
                    </button>
                  </div>

                  <InteractiveProjectLab labKind={activePortalStudio.labKind} />

                  {showPythonInLab && (
                    <div className="code-box" style={{ marginTop: 4 }}>
                      <pre>{activePortalStudio.upgradedPythonSnippet}</pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT STAGE: INTERACTIVE CHAMBER TEACHING QUIZ */}
          <section className="panel game-quiz-panel" aria-label="Chamber Quiz Challenge">
            <div className="panel-header">
              <div>
                <div className="game-kicker">
                  <span>
                    CHAMBER 0{activeChamber.chamberNumber} OF 04 ·{' '}
                    {activeChamber.dimensionLabel.toUpperCase()}
                  </span>
                </div>
                <h3 className="panel-title" style={{ marginTop: 4, fontSize: '1.16rem' }}>
                  {activeChamber.chamberTitle}
                </h3>
              </div>

              {isCurrentChamberSolved && (
                <span className="badge-pill badge-strength">
                  <CheckCircle2 size={12} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                  Chamber Illuminated
                </span>
              )}
            </div>

            <div className="panel-body game-quiz-body">
              {/* Project Context Vignette */}
              <div className="game-context-card">
                <div className="game-context-header">
                  <span className="mono-tag">Project Context</span>
                  {codexTab !== activeChamber.recommendedCodexTab && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setCodexTab(activeChamber.recommendedCodexTab)}
                    >
                      <BookOpen size={12} />
                      Inspect Relevant Codex Tab
                    </button>
                  )}
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.87rem', color: 'var(--text-secondary)' }}>
                  <RichMathText text={activeChamber.contextSetup} />
                </p>
              </div>

              {/* Core Mathematical / Algorithmic Question */}
              <div className="game-question-prompt">
                <RichMathText text={activeChamber.questionLatex} />
              </div>

              {/* Optional First-Principles Hint / Clue */}
              <div>
                <button
                  id="btn-toggle-clue"
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    setRevealedClues((prev) => ({
                      ...prev,
                      [activeChamber.id]: !prev[activeChamber.id],
                    }))
                  }
                >
                  <HelpCircle size={13} />
                  {clueOpen ? 'Hide Mathematical Clue' : 'Consult First-Principles Clue'}
                </button>

                {clueOpen && (
                  <div className="game-clue-box">
                    <strong style={{ color: 'var(--accent-primary)' }}>Clue: </strong>
                    <RichMathText text={activeChamber.clueLatex} />
                  </div>
                )}
              </div>

              {/* 4 Balanced Interactive Answer Choices */}
              <div className="game-options-stack" role="group" aria-label="Answer choices">
                {balancedOptions.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const wasTriedWrong = wrongIndicesForCurrent.includes(opt.originalIndex);
                  const showAsCorrect = isCurrentChamberSolved && opt.isCorrect;

                  let cls = 'game-choice-btn';
                  if (showAsCorrect) cls += ' choice-correct';
                  else if (wasTriedWrong) cls += ' choice-wrong';

                  return (
                    <div key={opt.originalIndex} className="game-choice-wrap">
                      <button
                        id={`btn-game-choice-${idx}`}
                        type="button"
                        className={cls}
                        onClick={() => handleSelectChamberOption(opt)}
                      >
                        <span className="choice-letter">{letter}</span>
                        <span className="choice-content">
                          <RichMathText text={opt.labelLatex} />
                        </span>
                      </button>

                      {wasTriedWrong && !opt.isCorrect && (
                        <div className="choice-diagnostic-note">
                          <strong style={{ color: 'hsl(346, 86%, 78%)' }}>
                            Not quite — why:{' '}
                          </strong>
                          <RichMathText text={opt.diagnosticLatex} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Unlocked First-Principles Proof & Progression Card */}
              {isCurrentChamberSolved && (
                <div className="game-proof-unlock" role="status">
                  <div className="audit-header">
                    <strong style={{ color: 'var(--accent-emerald)', fontSize: '0.94rem' }}>
                      ✓ First-Principles Deduction Unlocked
                    </strong>
                    <span className="mono-tag">
                      {firstTryIds.has(activeChamber.id)
                        ? '+100 XP · First-Sight Deduction'
                        : '+80 XP · Guided Discovery'}
                    </span>
                  </div>

                  <MathTex tex={activeChamber.proofEquationLatex} display />

                  <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.62 }}>
                    <RichMathText text={activeChamber.takeawayLatex} />
                  </p>

                  <div className="game-next-row">
                    {wrongIndicesForCurrent.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setSessionSolvedIds((prev) => {
                            const next = new Set(prev);
                            next.delete(activeChamber.id);
                            return next;
                          });
                          setWrongAttemptsByChamber((prev) => ({
                            ...prev,
                            [activeChamber.id]: [],
                          }));
                        }}
                      >
                        <RotateCcw size={13} />
                        Replay Chamber
                      </button>
                    )}

                    {chamberIdx < activeQuest.chambers.length - 1 ? (
                      <button
                        id="btn-next-chamber"
                        type="button"
                        className="btn btn-primary"
                        onClick={() => selectChamberIndex(chamberIdx + 1)}
                      >
                        Advance to Chamber 0{chamberIdx + 2}:{' '}
                        {activeQuest.chambers[chamberIdx + 1].chamberTitle}
                        <ArrowRight size={15} />
                      </button>
                    ) : (
                      <button
                        id="btn-open-portal-seal"
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setShowSynthesisModal(true)}
                      >
                        <Award size={15} />
                        Complete Portal &amp; View Synthesis Seal →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
