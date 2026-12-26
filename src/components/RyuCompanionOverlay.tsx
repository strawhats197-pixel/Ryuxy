import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {useVault} from '../context/VaultContext';
import {computeLifetimeLevel} from '../services/appMeta';
import {RyuSpiritAvatar} from './RyuSpiritAvatar';
import {
  clampRyuSizePx,
  getContextualBaselinePose,
  isRyuRoamingEnabled,
  mapAppEventToRyuPose,
  pickAutonomousRyuAntic,
  pickNextRyuPerchCorner,
  readStoredRyuSizePx,
  resolveEquippedRyuStage,
  resolveRyuPerchBottomOffsetPx,
  RYU_COMPOSER_EXTRA_PX,
  RYU_DEFAULT_FLIGHT_MODE,
  RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX,
  RYU_DESKTOP_BOTTOM_PX,
  RYU_FLIGHT_SPRING,
  RYU_MOBILE_NAV_GAP_PX,
  RYU_MOBILE_NAV_TOP_PAD_PX,
  RYU_SIZE_CHANGE_EVENT,
  RYU_SIZE_STORAGE_KEY,
  RYU_STAGES,
  RyuEvolutionStage,
  RyuFlightMode,
  RyuPerchCorner,
  RyuSpringState2D,
  RyuSpritePose,
  stepRyuSpring2D,
} from '../services/ryuLogic';
import {hasBlockingOverlayInDom} from '../services/ryuVisibility';
import {prefetchAllCoreRyuSprites} from '../services/ryuSpriteEngine';

export interface RyuCompanionOverlayProps {
  enabled: boolean;
  hidden?: boolean;
  navVisible?: boolean;
  perchBottomOffsetPx?: number;
  activeTab: string;
  level: number;
  name?: string;
  flightMode?: RyuFlightMode;
  anticsEnabled?: boolean;
  preferredStage?: RyuEvolutionStage | null;
  isMusicPlaying?: boolean;
  onOpenSanctuary: () => void;
}

type WarpPhase = 'idle' | 'warp-out' | 'warp-gap' | 'warp-in';

const IDLE_SLEEP_MS = 90000;
const LOW_PRIORITY_REACTION_COOLDOWN_MS = 8000;
const DOUBLE_TAP_WINDOW_MS = 340;
const HOLD_TO_DRAG_MS = 180;
const SANCTUARY_LONG_PRESS_MS = 720;
const MANUAL_STAY_MS = 6000;
const RIGHT_PERCH_INSET_PX = 21;
const LEFT_PERCH_INSET_PX = 14;

const STAGE_TAP_CYCLE: Record<RyuEvolutionStage, readonly {pose: RyuSpritePose; quip: string}[]> = {
  1: [
    {pose: 'cheeky_wink', quip: 'Hehe! ;)'},
    {pose: 'smug_proud', quip: 'Peak taste!'},
    {pose: 'shy_blush', quip: 'Aww~'},
    {pose: 'excited_sparkle', quip: 'Starlight! ✦'},
  ],
  2: [
    {pose: 'cheeky_wink', quip: 'Hehe! ;)'},
    {pose: 'smug_proud', quip: 'Nebula pride!'},
    {pose: 'excited_sparkle', quip: 'Starlight! ✦'},
    {pose: 'dj_singing', quip: 'Encore! ♪'},
    {pose: 'love_heart_eyes', quip: 'Peak!'},
    {pose: 'blue_aura_surge', quip: 'Azure Surge!'},
  ],
  3: [
    {pose: 'victory_peace', quip: 'Victory! ✦'},
    {pose: 'smug_proud', quip: 'Sovereign!'},
    {pose: 'salute_claw', quip: 'Ready!'},
    {pose: 'laughing_joy', quip: 'Haha!'},
    {pose: 'flame_breath', quip: 'Starfire!'},
    {pose: 'royal_bow', quip: 'At your service.'},
    {pose: 'overdrive_flame', quip: 'Dragon Flame!'},
  ],
};

const RIFT_SPARKS = [
  {tx: '-32px', ty: '-26px', color: '#FB7185', delay: '0ms'},
  {tx: '34px', ty: '-22px', color: '#38BDF8', delay: '22ms'},
  {tx: '-36px', ty: '18px', color: '#22D3EE', delay: '38ms'},
  {tx: '32px', ty: '24px', color: '#F43F5E', delay: '14ms'},
  {tx: '0px', ty: '-38px', color: '#FDE68A', delay: '28ms'},
  {tx: '0px', ty: '36px', color: '#7DD3FC', delay: '46ms'},
] as const;

const RIFT_ORBIT_PARTICLES = [
  {angleDeg: 0, radiusPct: 48, sizePx: 5, color: '#FB7185'},
  {angleDeg: 60, radiusPct: 45, sizePx: 4, color: '#38BDF8'},
  {angleDeg: 120, radiusPct: 49, sizePx: 4.5, color: '#FDE68A'},
  {angleDeg: 180, radiusPct: 46, sizePx: 5, color: '#22D3EE'},
  {angleDeg: 240, radiusPct: 48, sizePx: 4, color: '#F43F5E'},
  {angleDeg: 300, radiusPct: 44, sizePx: 3.5, color: '#7DD3FC'},
] as const;

const PARACHUTE_PUFF_WISPS = [
  {tx: '-26px', ty: '-18px', size: 14, color: 'rgba(226, 232, 240, 0.72)', delay: '0ms'},
  {tx: '26px', ty: '-16px', size: 13, color: 'rgba(251, 113, 133, 0.62)', delay: '18ms'},
  {tx: '-16px', ty: '-28px', size: 10, color: 'rgba(253, 224, 71, 0.68)', delay: '32ms'},
  {tx: '18px', ty: '-26px', size: 11, color: 'rgba(148, 163, 184, 0.65)', delay: '12ms'},
  {tx: '0px', ty: '-32px', size: 15, color: 'rgba(241, 245, 249, 0.75)', delay: '24ms'},
  {tx: '-32px', ty: '-4px', size: 9, color: 'rgba(251, 191, 36, 0.6)', delay: '40ms'},
  {tx: '32px', ty: '-4px', size: 9, color: 'rgba(244, 63, 94, 0.58)', delay: '28ms'},
] as const;

function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (document.documentElement.getAttribute('data-data-saver') === 'true') return true;
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}

function readNavHeightPx(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX;
  }
  const mobileNav = document.querySelector<HTMLElement>('nav[aria-label="Mobile Navigation"]');
  if (mobileNav) {
    const rect = mobileNav.getBoundingClientRect();
    if (rect.height > 0) {
      return Math.round(rect.height);
    }
  }
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue('--nav-height')
    .trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX;
}

function getViewportBounds(sizePx: number): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  if (typeof window === 'undefined') {
    return {minX: 10, maxX: 300, minY: 64, maxY: 640};
  }
  const marginX = 10;
  const minX = marginX;
  const maxX = Math.max(minX, window.innerWidth - sizePx - marginX);
  const minY = 56;
  const maxY = Math.max(minY, window.innerHeight - sizePx - 16);
  return {minX, maxX, minY, maxY};
}

function detectBottomComposerOpen(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const vh = window.innerHeight || 0;
  if (vh <= 0) return false;

  const markedComposers = document.querySelectorAll<HTMLElement>('[data-ryu-composer="true"]');
  for (const el of markedComposers) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.bottom > vh * 0.5) {
      return true;
    }
  }

  const raphaelDialog = document.querySelector<HTMLElement>(
    '[role="dialog"][aria-label="Raphael Page"]'
  );
  if (raphaelDialog) {
    const rect = raphaelDialog.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return true;
    }
  }

  const forms = document.querySelectorAll<HTMLFormElement>('form');
  for (const form of forms) {
    const rect = form.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.height > 200) continue;
    if (rect.bottom < vh - 190 || rect.top > vh) continue;
    const hasTextInput = Boolean(
      form.querySelector('input[type="text"], input:not([type]), textarea')
    );
    const hasSubmitBtn = Boolean(
      form.querySelector('button[type="submit"], button[aria-label*="Send" i]')
    );
    if (hasTextInput && hasSubmitBtn) {
      return true;
    }
  }

  return false;
}

function computeCornerPositionPx(
  corner: RyuPerchCorner,
  sizePx: number,
  navVisible: boolean,
  perchBottomOffsetPx?: number,
  hasBottomComposer = false
): {x: number; y: number} {
  if (typeof window === 'undefined') return {x: 240, y: 520};
  const isDesktop = window.innerWidth >= 1024;
  const effectiveMobileOffset =
    !isDesktop && navVisible && !hasBottomComposer
      ? Math.max(78, typeof perchBottomOffsetPx === 'number' ? perchBottomOffsetPx : 0)
      : perchBottomOffsetPx;
  const bottomOffset = resolveRyuPerchBottomOffsetPx({
    navHeightPx: readNavHeightPx(),
    navVisible,
    isDesktop,
    perchBottomOffsetPx: effectiveMobileOffset,
    hasBottomComposer,
  });
  const bounds = getViewportBounds(sizePx);

  if (corner === 'bottom-left') {
    return {
      x: Math.min(bounds.maxX, Math.max(bounds.minX, LEFT_PERCH_INSET_PX)),
      y: Math.min(bounds.maxY, Math.max(bounds.minY, window.innerHeight - sizePx - bottomOffset)),
    };
  }
  return {
    x: Math.min(
      bounds.maxX,
      Math.max(bounds.minX, window.innerWidth - sizePx - RIGHT_PERCH_INSET_PX)
    ),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, window.innerHeight - sizePx - bottomOffset)),
  };
}

const RyuNeonParachute: React.FC<{sizePx: number; landingPuff?: boolean}> = ({
  sizePx,
  landingPuff = false,
}) => {
  const canopyWidth = Math.round(Math.max(76, sizePx * 1.14));
  const canopyHeight = Math.round(canopyWidth * 0.78);
  return (
    <div
      data-testid="ryu-parachute"
      data-parachute-state={landingPuff ? 'puff-dissolve' : 'gliding'}
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 z-0 ${
        landingPuff ? 'rx-ryu-parachute-puff' : 'rx-ryu-parachute-pop'
      }`}
      style={{
        width: canopyWidth,
        height: canopyHeight,
        top: -Math.round(canopyHeight * 0.66),
      }}
    >
      <svg
        viewBox="0 0 112 88"
        width={canopyWidth}
        height={canopyHeight}
        fill="none"
        className="overflow-visible drop-shadow-[0_6px_14px_rgba(6,8,20,0.68)]"
      >
        <defs>
          {/* Layered obsidian-indigo anime dome fill */}
          <linearGradient id="rxParaDome" x1="16" y1="8" x2="96" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1B254B" />
            <stop offset="32%" stopColor="#0F1733" />
            <stop offset="72%" stopColor="#080D1E" />
            <stop offset="100%" stopColor="#050711" />
          </linearGradient>
          {/* Inner concave underside depth shadow */}
          <linearGradient id="rxParaUnderside" x1="56" y1="30" x2="56" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#04060F" stopOpacity="0.96" />
            <stop offset="65%" stopColor="#1E1028" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#4C0E24" stopOpacity="0.58" />
          </linearGradient>
          {/* Crimson & gold metallic trim gradient */}
          <linearGradient id="rxParaTrim" x1="10" y1="42" x2="102" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E11D48" />
            <stop offset="22%" stopColor="#FB7185" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="78%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#E11D48" />
          </linearGradient>
          {/* Gold-crimson rib sheen */}
          <linearGradient id="rxParaRib" x1="56" y1="11" x2="56" y2="45" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="48%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#FB7185" />
          </linearGradient>
          {/* Soft anime specular dome highlight */}
          <linearGradient id="rxParaSpecular" x1="22" y1="12" x2="62" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
            <stop offset="55%" stopColor="#C7D2FE" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          {/* Suspension cord subtle metallic gradient */}
          <linearGradient id="rxParaCord" x1="56" y1="42" x2="56" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.82" />
            <stop offset="60%" stopColor="#CBD5E1" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#FB7185" stopOpacity="0.72" />
          </linearGradient>
        </defs>

        {/* Clean suspension cords converging onto Ryu's left & right shoulders */}
        <g stroke="url(#rxParaCord)" strokeLinecap="round">
          <line x1="14" y1="44" x2="39" y2="78" strokeWidth="1.25" />
          <line x1="33" y1="43" x2="41" y2="78" strokeWidth="1.15" />
          <line x1="56" y1="42" x2="43" y2="78" strokeWidth="1.05" strokeOpacity="0.72" />
          <line x1="56" y1="42" x2="69" y2="78" strokeWidth="1.05" strokeOpacity="0.72" />
          <line x1="79" y1="43" x2="71" y2="78" strokeWidth="1.15" />
          <line x1="98" y1="44" x2="73" y2="78" strokeWidth="1.25" />
        </g>

        {/* Tiny gold harness clasps resting at Ryu's shoulders */}
        <circle cx="40.5" cy="78.5" r="2.2" fill="#0B0F19" stroke="#FBBF24" strokeWidth="1.25" />
        <circle cx="71.5" cy="78.5" r="2.2" fill="#0B0F19" stroke="#FBBF24" strokeWidth="1.25" />

        {/* Inner canopy shadow rim (concave underside depth) */}
        <ellipse cx="56" cy="43.5" rx="41" ry="6.5" fill="url(#rxParaUnderside)" />

        {/* Main layered obsidian-indigo anime dome canopy */}
        <path
          d="M11 44 C13 13, 99 13, 101 44 C94 39.5, 86 40.5, 79 44.5 C71 39.5, 63 39.5, 56 44 C49 39.5, 41 39.5, 33 44.5 C26 40.5, 18 39.5, 11 44 Z"
          fill="url(#rxParaDome)"
          stroke="url(#rxParaTrim)"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />

        {/* Secondary deep indigo inner panel shading */}
        <path
          d="M33 44 C35 22, 46 14, 56 13.5 C66 14, 77 22, 79 44 C71 39.5, 63 39.5, 56 43.8 C49 39.5, 41 39.5, 33 44 Z"
          fill="rgba(30, 41, 82, 0.44)"
        />

        {/* Soft specular dome highlight crescent */}
        <path
          d="M20 35 C22 19, 40 14, 54 14.5 C40 18.5, 29 25.5, 24 36 Z"
          fill="url(#rxParaSpecular)"
        />
        <path
          d="M66 16.5 C77 18.5, 87 24.5, 92 34 C86 27.5, 77 22.5, 66 18.5 Z"
          fill="rgba(251, 113, 133, 0.14)"
        />

        {/* Crimson & gold structural trim ribs */}
        <path d="M33 44 C35 23, 45 14.5, 56 13" stroke="url(#rxParaRib)" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M79 44 C77 23, 67 14.5, 56 13" stroke="url(#rxParaRib)" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M56 13 L56 43.5" stroke="rgba(253, 230, 138, 0.78)" strokeWidth="1.35" strokeLinecap="round" />

        {/* Subtle golden hem accent line */}
        <path
          d="M15 41.5 C22 38.2, 28 38.8, 33 41.8 C41 37.8, 49 37.8, 56 41.4 C63 37.8, 71 37.8, 79 41.8 C84 38.8, 90 38.2, 97 41.5"
          stroke="rgba(253, 224, 71, 0.42)"
          strokeWidth="0.95"
          strokeLinecap="round"
        />

        {/* Crown apex jewel finial */}
        <circle cx="56" cy="12" r="5.2" fill="rgba(245, 158, 11, 0.24)" />
        <path d="M56 7.5 L59.6 12 L56 15.8 L52.4 12 Z" fill="#FDE68A" stroke="#E11D48" strokeWidth="1.1" />
      </svg>

      {/* Crisp puff-dissolve wisps on perch touchdown */}
      {landingPuff && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
          {PARACHUTE_PUFF_WISPS.map((wisp, idx) => (
            <span
              key={idx}
              className="rx-ryu-puff-wisp absolute rounded-full"
              style={
                {
                  width: wisp.size,
                  height: wisp.size,
                  background: `radial-gradient(circle, ${wisp.color} 0%, transparent 72%)`,
                  animationDelay: wisp.delay,
                  '--rx-px': wisp.tx,
                  '--rx-py': wisp.ty,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};

const RyuRiftPortalVortex: React.FC<{riftKey: number; phase: 'warp-out' | 'warp-in'}> = ({
  riftKey,
  phase,
}) => (
  <div
    key={`rift-${riftKey}-${phase}`}
    data-testid="ryu-rift-portal"
    data-rift-phase={phase}
    aria-hidden="true"
    className={`pointer-events-none absolute -inset-3 flex items-center justify-center overflow-visible ${
      phase === 'warp-in' ? 'rx-ryu-rift-portal-exit' : 'rx-ryu-rift-portal-enter'
    }`}
  >
    {/* Expanding arrival shockwave ring when Ryu pops out of exit rift */}
    {phase === 'warp-in' && (
      <span
        className="rx-ryu-rift-shockwave pointer-events-none absolute inset-1 rounded-full border-2 border-cyan-300/90"
        style={{
          boxShadow: '0 0 14px rgba(56, 189, 248, 0.6), inset 0 0 10px rgba(244, 63, 94, 0.5)',
        }}
      />
    )}

    <svg
      viewBox="0 0 128 128"
      className="w-full h-full overflow-visible drop-shadow-[0_0_20px_rgba(244,63,94,0.52)]"
      fill="none"
    >
      <defs>
        <radialGradient id="rxRiftCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#020309" stopOpacity="0.98" />
          <stop offset="44%" stopColor="#0D0720" stopOpacity="0.94" />
          <stop offset="72%" stopColor="#9F1239" stopOpacity="0.56" />
          <stop offset="90%" stopColor="#0284C7" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="rxRiftHorizon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" stopOpacity="1" />
          <stop offset="68%" stopColor="#120926" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#E11D48" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="rxRiftOuter" x1="12" y1="12" x2="116" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="35%" stopColor="#38BDF8" />
          <stop offset="68%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id="rxRiftInner" x1="104" y1="22" x2="24" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="50%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id="rxRiftVortexArm" x1="30" y1="30" x2="98" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.8" />
          <stop offset="50%" stopColor="#E11D48" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#050711" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Swirling dark void core & pulsing singularity horizon */}
      <circle cx="64" cy="64" r="52" fill="url(#rxRiftCore)" />
      <g className="rx-ryu-rift-void-pulse">
        <circle cx="64" cy="64" r="30" fill="url(#rxRiftHorizon)" />
      </g>

      {/* Inner dimensional vortex spiral arms */}
      <g className="rx-ryu-rift-spin-fast">
        <path
          d="M64 34 C80 34, 92 46, 92 62 C92 72, 85 80, 76 83"
          stroke="url(#rxRiftVortexArm)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M64 94 C48 94, 36 82, 36 66 C36 56, 43 48, 52 45"
          stroke="url(#rxRiftVortexArm)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>

      {/* Outer clockwise crimson/cyan glowing energy ring */}
      <g className="rx-ryu-rift-spin-cw">
        <circle
          cx="64"
          cy="64"
          r="50"
          stroke="url(#rxRiftOuter)"
          strokeWidth="3.2"
          strokeDasharray="52 14 28 14"
          strokeLinecap="round"
        />
        <path
          d="M64 10 A54 54 0 0 1 114 54"
          stroke="#FB7185"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M64 118 A54 54 0 0 1 14 74"
          stroke="#38BDF8"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>

      {/* Mid counter-clockwise plasma ring */}
      <g className="rx-ryu-rift-spin-ccw">
        <circle
          cx="64"
          cy="64"
          r="38"
          stroke="url(#rxRiftInner)"
          strokeWidth="2.4"
          strokeDasharray="30 12 18 12"
          strokeLinecap="round"
        />
        <circle
          cx="64"
          cy="64"
          r="24"
          stroke="#BAE6FD"
          strokeOpacity="0.82"
          strokeWidth="1.6"
          strokeDasharray="14 10"
          strokeLinecap="round"
        />
      </g>
    </svg>

    {/* Orbiting glowing spark particles around the rift perimeter */}
    <div className="rx-ryu-rift-orbit pointer-events-none absolute inset-0">
      {RIFT_ORBIT_PARTICLES.map((p, idx) => {
        const rad = (p.angleDeg * Math.PI) / 180;
        const leftPct = 50 + Math.cos(rad) * p.radiusPct;
        const topPct = 50 + Math.sin(rad) * p.radiusPct;
        return (
          <span
            key={idx}
            className="absolute rounded-full"
            style={{
              width: p.sizePx,
              height: p.sizePx,
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
              backgroundColor: p.color,
              boxShadow: `0 0 8px ${p.color}`,
            }}
          />
        );
      })}
    </div>

    {/* Radial dimensional burst glints */}
    {RIFT_SPARKS.map((sp, i) => (
      <span
        key={i}
        className="rx-ryu-rift-spark absolute text-[11px] leading-none font-bold"
        style={
          {
            color: sp.color,
            animationDelay: sp.delay,
            '--rx-sx': sp.tx,
            '--rx-sy': sp.ty,
          } as React.CSSProperties
        }
      >
        ✦
      </span>
    ))}
  </div>
);

export const RyuCompanionOverlay: React.FC<RyuCompanionOverlayProps> = ({
  enabled,
  hidden = false,
  navVisible = true,
  perchBottomOffsetPx,
  activeTab,
  level: propLevel,
  flightMode = RYU_DEFAULT_FLIGHT_MODE,
  anticsEnabled = true,
  preferredStage = null,
  isMusicPlaying = false,
  onOpenSanctuary,
}) => {
  const {xpStats} = useVault();

  const syncedLevel = useMemo(() => {
    const liveLevel = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0).level;
    return Math.max(1, Number.isFinite(propLevel) ? propLevel : 1, liveLevel);
  }, [propLevel, xpStats?.lifetimeXP]);

  const equippedStage = useMemo(
    () => resolveEquippedRyuStage(syncedLevel, preferredStage),
    [syncedLevel, preferredStage]
  );
  const stageMeta = useMemo(
    () => RYU_STAGES[equippedStage - 1] ?? RYU_STAGES[0],
    [equippedStage]
  );

  const baselinePose = useMemo(
    () => getContextualBaselinePose(activeTab, isMusicPlaying, stageMeta.stage),
    [activeTab, isMusicPlaying, stageMeta.stage]
  );

  const roamingEnabled = isRyuRoamingEnabled(flightMode);

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const [sizePx, setSizePx] = useState<number>(() => readStoredRyuSizePx());
  const [pose, setPose] = useState<RyuSpritePose>(baselinePose);
  const [quip, setQuip] = useState<string>('');
  const [facingLeft, setFacingLeft] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const [hopKey, setHopKey] = useState(0);
  const [perchCorner, setPerchCorner] = useState<RyuPerchCorner>('bottom-right');
  const [profilePopoverOpen, setProfilePopoverOpen] = useState(false);
  const [warpPhase, setWarpPhase] = useState<WarpPhase>('idle');
  const [riftKey, setRiftKey] = useState(0);
  const [isDragArmed, setIsDragArmed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [manualDisplaced, setManualDisplaced] = useState(false);
  const [isParachuting, setIsParachuting] = useState(false);
  const [parachutePuffing, setParachutePuffing] = useState(false);
  const [hasBottomComposer, setHasBottomComposer] = useState<boolean>(() =>
    detectBottomComposerOpen()
  );
  const [hasBlockingOverlay, setHasBlockingOverlay] = useState<boolean>(() =>
    typeof document !== 'undefined' ? hasBlockingOverlayInDom(document.body) : false
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    let rafId: number | null = null;
    const syncOverlayState = () => {
      rafId = null;
      const blocked = hasBlockingOverlayInDom(document.body);
      setHasBlockingOverlay((prev) => (prev === blocked ? prev : blocked));
    };
    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncOverlayState);
    };
    syncOverlayState();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal', 'aria-hidden', 'data-ryu-hide', 'hidden'],
    });
    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const sizePxRef = useRef(sizePx);
  sizePxRef.current = sizePx;
  const navVisibleRef = useRef(navVisible);
  navVisibleRef.current = navVisible;
  const perchOffsetRef = useRef(perchBottomOffsetPx);
  perchOffsetRef.current = perchBottomOffsetPx;
  const hasBottomComposerRef = useRef(hasBottomComposer);
  hasBottomComposerRef.current = hasBottomComposer;
  const baselineRef = useRef(baselinePose);
  baselineRef.current = baselinePose;
  const roamingEnabledRef = useRef(roamingEnabled);
  const lastLowPriorityReactionRef = useRef(0);
  roamingEnabledRef.current = roamingEnabled;
  const cornerRef = useRef<RyuPerchCorner>(perchCorner);
  cornerRef.current = perchCorner;
  const stageRef = useRef<RyuEvolutionStage>(stageMeta.stage);
  stageRef.current = stageMeta.stage;
  const poseRef = useRef<RyuSpritePose>(pose);
  poseRef.current = pose;
  const lastScrollWakeRef = useRef<number>(0);
  const warpPhaseRef = useRef<WarpPhase>(warpPhase);
  warpPhaseRef.current = warpPhase;
  const manualDisplacedRef = useRef(manualDisplaced);
  manualDisplacedRef.current = manualDisplaced;
  const isParachutingRef = useRef(isParachuting);
  isParachutingRef.current = isParachuting;
  const isDraggingRef = useRef(isDragging);
  isDraggingRef.current = isDragging;
  const prevActiveTabRef = useRef(activeTab);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const parachuteTiltRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<RyuSpringState2D>({
    ...computeCornerPositionPx(
      'bottom-right',
      sizePx,
      navVisible,
      perchBottomOffsetPx,
      hasBottomComposer
    ),
    vx: 0,
    vy: 0,
  });
  const targetRef = useRef<{x: number; y: number}>({
    x: springRef.current.x,
    y: springRef.current.y,
  });

  const reactionTimerRef = useRef<number | null>(null);
  const quipTimerRef = useRef<number | null>(null);
  const anticTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const parachuteDelayTimerRef = useRef<number | null>(null);
  const parachutePuffTimerRef = useRef<number | null>(null);
  const warpTimersRef = useRef<number[]>([]);
  const springRafRef = useRef<number | null>(null);
  const parachuteRafRef = useRef<number | null>(null);
  const onSpringArriveRef = useRef<(() => void) | null>(null);

  const tapIndexRef = useRef(0);
  const sleepToggleRef = useRef(0);
  const lastInteractionRef = useRef<number>(Date.now());
  const isInteractingRef = useRef(false);
  const reactionPriorityRef = useRef(0);
  const lastTapTsRef = useRef(0);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    dragArmed: boolean;
    longPressFired: boolean;
    holdDragTimer: number | null;
    longPressTimer: number | null;
  } | null>(null);

  const clearTimer = (ref: React.MutableRefObject<number | null>) => {
    if (ref.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const clearWarpTimers = useCallback(() => {
    if (typeof window !== 'undefined') {
      warpTimersRef.current.forEach((id) => window.clearTimeout(id));
    }
    warpTimersRef.current = [];
  }, []);

  const applyTransformDom = useCallback((x: number, y: number) => {
    if (
      wrapperRef.current &&
      (roamingEnabledRef.current ||
        manualDisplacedRef.current ||
        isDraggingRef.current ||
        isParachutingRef.current)
    ) {
      wrapperRef.current.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    }
  }, []);

  const stopPhysics = useCallback(() => {
    if (springRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
    if (parachuteRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(parachuteRafRef.current);
      parachuteRafRef.current = null;
    }
    onSpringArriveRef.current = null;
  }, []);

  const showTimedQuip = useCallback((text?: string, ms = 2200) => {
    clearTimer(quipTimerRef);
    if (!text) {
      setQuip('');
      return;
    }
    setQuip(text);
    quipTimerRef.current = window.setTimeout(() => {
      setQuip('');
    }, ms);
  }, []);

  const triggerPoseReaction = useCallback(
    (
      nextPose: RyuSpritePose,
      options?: {
        quip?: string;
        durationMs?: number;
        priority?: number;
        bounce?: boolean;
        celebrateHop?: boolean;
      }
    ) => {
      const nextPriority = options?.priority ?? 1;
      if (nextPriority < reactionPriorityRef.current) return;

      clearTimer(reactionTimerRef);
      reactionPriorityRef.current = nextPriority;
      setPose(nextPose);
      if (options?.bounce !== false) {
        setPulseKey((k) => k + 1);
      }
      if (options?.celebrateHop) {
        setHopKey((k) => k + 1);
      }
      if (options?.quip) {
        showTimedQuip(options.quip, Math.min(options.durationMs ?? 2400, 2600));
      }

      const duration = options?.durationMs ?? 2400;
      reactionTimerRef.current = window.setTimeout(() => {
        reactionPriorityRef.current = 0;
        setPose(baselineRef.current);
      }, duration);
    },
    [showTimedQuip]
  );

  // Autonomous Crimson/Cyan Swirling Rift Portal Travel (used ONLY for autonomous roaming / teleport / auto-return)
  const triggerRiftPortalTravel = useCallback(
    (targetCorner?: RyuPerchCorner) => {
      if (typeof window === 'undefined') return;
      if (warpPhaseRef.current !== 'idle') return;
      if (isDraggingRef.current || isParachutingRef.current) return;

      clearWarpTimers();
      stopPhysics();
      clearTimer(parachuteDelayTimerRef);
      const rawNextCorner = targetCorner ?? pickNextRyuPerchCorner(cornerRef.current);
      const nextCorner: RyuPerchCorner =
        rawNextCorner === 'bottom-left' ? 'bottom-left' : 'bottom-right';
      const reduced = shouldReduceMotion();

      const applyDestination = () => {
        setPerchCorner(nextCorner);
        cornerRef.current = nextCorner;
        setManualDisplaced(false);
        manualDisplacedRef.current = false;
        setFacingLeft(nextCorner === 'bottom-left');
        const nextCoords = computeCornerPositionPx(
          nextCorner,
          sizePxRef.current,
          navVisibleRef.current,
          perchOffsetRef.current,
          hasBottomComposerRef.current
        );
        springRef.current = {x: nextCoords.x, y: nextCoords.y, vx: 0, vy: 0};
        targetRef.current = nextCoords;
        if (roamingEnabledRef.current) {
          applyTransformDom(nextCoords.x, nextCoords.y);
        } else if (wrapperRef.current) {
          wrapperRef.current.style.transform = '';
        }
      };

      if (reduced) {
        applyDestination();
        const arrivalPose: RyuSpritePose =
          stageRef.current === 3
            ? 'overdrive_flame'
            : stageRef.current === 2
            ? 'excited_sparkle'
            : 'cheeky_wink';
        triggerPoseReaction(arrivalPose, {
          quip: '✦ Rift!',
          durationMs: 1400,
          priority: 3,
          bounce: false,
        });
        return;
      }

      setWarpPhase('warp-out');
      warpPhaseRef.current = 'warp-out';
      setRiftKey((k) => k + 1);
      showTimedQuip('✦ Rift!', 950);

      const t1 = window.setTimeout(() => {
        setWarpPhase('warp-gap');
        warpPhaseRef.current = 'warp-gap';
        applyDestination();
      }, 270);

      const t2 = window.setTimeout(() => {
        setWarpPhase('warp-in');
        warpPhaseRef.current = 'warp-in';
        setRiftKey((k) => k + 1);
        const arrivalPose: RyuSpritePose =
          stageRef.current === 3
            ? 'overdrive_flame'
            : stageRef.current === 2
            ? 'excited_sparkle'
            : 'cheeky_wink';
        triggerPoseReaction(arrivalPose, {
          quip: '✦ Here!',
          durationMs: 1700,
          priority: 3,
          bounce: false,
        });
      }, 390);

      const t3 = window.setTimeout(() => {
        setWarpPhase('idle');
        warpPhaseRef.current = 'idle';
      }, 840);

      warpTimersRef.current = [t1, t2, t3];
    },
    [applyTransformDom, clearWarpTimers, showTimedQuip, stopPhysics, triggerPoseReaction]
  );

  // Parachute Return (used ONLY after a manual user drag!)
  const startParachuteReturn = useCallback(() => {
    clearTimer(parachuteDelayTimerRef);
    clearTimer(parachutePuffTimerRef);
    setParachutePuffing(false);
    if (!manualDisplacedRef.current || isDraggingRef.current) return;

    stopPhysics();
    const target = computeCornerPositionPx(
      cornerRef.current,
      sizePxRef.current,
      navVisibleRef.current,
      perchOffsetRef.current,
      hasBottomComposerRef.current
    );

    const startX = springRef.current.x;
    const startY = springRef.current.y;
    const dist = Math.hypot(target.x - startX, target.y - startY);

    const finishLanding = (withPuffDissolve: boolean) => {
      parachuteRafRef.current = null;
      if (parachuteTiltRef.current) {
        parachuteTiltRef.current.style.transform = '';
      }
      setIsParachuting(false);
      isParachutingRef.current = false;
      setManualDisplaced(false);
      manualDisplacedRef.current = false;
      setFacingLeft(cornerRef.current === 'bottom-left');
      springRef.current = {x: target.x, y: target.y, vx: 0, vy: 0};
      targetRef.current = target;
      if (roamingEnabledRef.current) {
        applyTransformDom(target.x, target.y);
      } else if (wrapperRef.current) {
        wrapperRef.current.style.transform = '';
      }
      reactionPriorityRef.current = 0;
      setPose(baselineRef.current);
      setPulseKey((k) => k + 1);
      if (withPuffDissolve && !shouldReduceMotion()) {
        setParachutePuffing(true);
        parachutePuffTimerRef.current = window.setTimeout(() => {
          setParachutePuffing(false);
        }, 380);
      }
    };

    if (dist < 14 || shouldReduceMotion()) {
      finishLanding(false);
      return;
    }

    setIsParachuting(true);
    isParachutingRef.current = true;
    setPose('curious_tilt');
    showTimedQuip('Floating home~', 1800);

    const durationMs = Math.min(3200, Math.max(2050, Math.round(1480 + dist * 3.1)));
    const swayAmplitude = Math.min(28, Math.max(13, dist * 0.085));
    const startTime = performance.now();
    const bounds = getViewportBounds(sizePxRef.current);
    let smoothedTiltDeg = 0;

    const stepParachute = (now: number) => {
      if (isDraggingRef.current) {
        parachuteRafRef.current = null;
        if (parachuteTiltRef.current) {
          parachuteTiltRef.current.style.transform = '';
        }
        return;
      }
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth sine ease-in-out
      const ease = -(Math.cos(Math.PI * t) - 1) / 2;
      // Realistic pendulum lateral sway fading cleanly to 0 at touchdown
      const swayPhase = t * Math.PI * 3.5;
      const sway = Math.sin(swayPhase) * swayAmplitude * (1 - t);
      // Slight buoyant arc lift at canopy deploy
      const canopyLift = -Math.sin(t * Math.PI) * Math.min(24, dist * 0.09);

      const rawX = startX + (target.x - startX) * ease + sway;
      const rawY = startY + (target.y - startY) * ease + canopyLift;
      const nextX = Math.min(bounds.maxX, Math.max(bounds.minX, rawX));
      const nextY = Math.min(bounds.maxY, Math.max(bounds.minY, rawY));

      const velX = nextX - springRef.current.x;
      if (Math.abs(velX) > 0.6) {
        setFacingLeft(velX < 0);
      }

      // Matching gentle pendulum tilt coupled to sway derivative & glide direction
      const targetTiltDeg = Math.max(
        -9.5,
        Math.min(9.5, (-Math.cos(swayPhase) * 6.5 - velX * 1.15) * (1 - t * 0.75))
      );
      smoothedTiltDeg += (targetTiltDeg - smoothedTiltDeg) * 0.16;
      if (parachuteTiltRef.current) {
        parachuteTiltRef.current.style.transform = `rotate(${smoothedTiltDeg.toFixed(2)}deg)`;
      }

      springRef.current = {x: nextX, y: nextY, vx: 0, vy: 0};
      targetRef.current = target;
      applyTransformDom(nextX, nextY);

      if (t >= 1) {
        finishLanding(true);
      } else {
        parachuteRafRef.current = requestAnimationFrame(stepParachute);
      }
    };

    parachuteRafRef.current = requestAnimationFrame(stepParachute);
  }, [applyTransformDom, showTimedQuip, stopPhysics]);

  const flySpringTo = useCallback(
    (
      nextTarget: {x: number; y: number},
      opts?: {
        poseDuringFlight?: RyuSpritePose;
        onArrive?: () => void;
        faceDirection?: boolean;
      }
    ) => {
      if (parachuteRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(parachuteRafRef.current);
        parachuteRafRef.current = null;
      }

      const bounds = getViewportBounds(sizePxRef.current);
      const clampedTarget = {
        x: Math.min(bounds.maxX, Math.max(bounds.minX, nextTarget.x)),
        y: Math.min(bounds.maxY, Math.max(bounds.minY, nextTarget.y)),
      };
      targetRef.current = clampedTarget;
      onSpringArriveRef.current = opts?.onArrive ?? null;

      const dx = clampedTarget.x - springRef.current.x;
      const dy = clampedTarget.y - springRef.current.y;
      if (Math.hypot(dx, dy) < 2) {
        springRef.current = {x: clampedTarget.x, y: clampedTarget.y, vx: 0, vy: 0};
        applyTransformDom(clampedTarget.x, clampedTarget.y);
        opts?.onArrive?.();
        onSpringArriveRef.current = null;
        return;
      }

      if (opts?.faceDirection !== false && Math.abs(dx) > 6) {
        setFacingLeft(dx < 0);
      }
      if (opts?.poseDuringFlight) {
        setPose(opts.poseDuringFlight);
      }

      if (springRafRef.current !== null) return;

      let lastTick = performance.now();
      const step = (now: number) => {
        const dtSec = Math.min(0.033, Math.max(0.004, (now - lastTick) / 1000));
        lastTick = now;

        const {state, settled} = stepRyuSpring2D(
          springRef.current,
          targetRef.current,
          dtSec,
          RYU_FLIGHT_SPRING
        );
        springRef.current = state;
        applyTransformDom(state.x, state.y);

        if (settled) {
          springRafRef.current = null;
          const arrive = onSpringArriveRef.current;
          onSpringArriveRef.current = null;
          arrive?.();
        } else {
          springRafRef.current = requestAnimationFrame(step);
        }
      };

      springRafRef.current = requestAnimationFrame(step);
    },
    [applyTransformDom]
  );

  const scheduleSleepCheck = useCallback(() => {
    clearTimer(sleepTimerRef);
    if (!enabled || hidden || !anticsEnabled) return;
    sleepTimerRef.current = window.setTimeout(() => {
      if (
        isInteractingRef.current ||
        isParachutingRef.current ||
        reactionPriorityRef.current > 0
      ) {
        return;
      }
      if (Date.now() - lastInteractionRef.current < IDLE_SLEEP_MS - 400) return;
      const nextSleep: RyuSpritePose =
        sleepToggleRef.current % 2 === 1 ? 'dreaming_food' : 'cozy_sleep';
      sleepToggleRef.current += 1;
      setPose(nextSleep);
    }, IDLE_SLEEP_MS);
  }, [anticsEnabled, enabled, hidden]);

  // Switching tabs/screens while Ryu is manually displaced immediately deploys his parachute home
  useEffect(() => {
    if (prevActiveTabRef.current !== activeTab) {
      prevActiveTabRef.current = activeTab;
      if (manualDisplacedRef.current && !isDraggingRef.current && !isParachutingRef.current) {
        startParachuteReturn();
      }
    }
  }, [activeTab, startParachuteReturn]);

  // Listen for live size updates from RyuSanctuaryView or localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSizeEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{sizePx?: number}>).detail;
      const next =
        typeof detail?.sizePx === 'number'
          ? clampRyuSizePx(detail.sizePx)
          : readStoredRyuSizePx();
      setSizePx(next);
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === RYU_SIZE_STORAGE_KEY) {
        setSizePx(readStoredRyuSizePx());
      }
    };
    window.addEventListener(RYU_SIZE_CHANGE_EVENT, onSizeEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RYU_SIZE_CHANGE_EVENT, onSizeEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Fade Ryu smoothly out whenever the right-side Liquid-Glass Profile popover is open
  useEffect(() => {
    const onPopover = (ev: Event) => {
      const detail = (ev as CustomEvent<{open?: boolean}>).detail;
      setProfilePopoverOpen(Boolean(detail?.open));
    };
    window.addEventListener('ryuxy:profile-popover', onPopover);
    return () => window.removeEventListener('ryuxy:profile-popover', onPopover);
  }, []);

  // Automatically detect when a bottom chat composer bar (Squad Chat, Raphael AI) is mounted
  useEffect(() => {
    if (!enabled || hidden || typeof document === 'undefined' || typeof window === 'undefined') {
      setHasBottomComposer(false);
      return;
    }
    let rafId: number | null = null;
    const scheduleScan = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const next = detectBottomComposerOpen();
        setHasBottomComposer((prev) => (prev === next ? prev : next));
      });
    };

    scheduleScan();

    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-ryu-composer', 'role', 'aria-label'],
    });
    window.addEventListener('resize', scheduleScan, {passive: true});
    window.addEventListener('focusin', scheduleScan, {passive: true});

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', scheduleScan);
      window.removeEventListener('focusin', scheduleScan);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [activeTab, enabled, hidden]);

  // Sync roaming vs anchored Corner Perch mode cleanly (without disrupting active manual placement/parachute)
  useEffect(() => {
    if (!enabled || hidden) return;
    if (manualDisplacedRef.current || isDraggingRef.current || isParachutingRef.current) return;

    const perch = computeCornerPositionPx(
      cornerRef.current,
      sizePx,
      navVisible,
      perchBottomOffsetPx,
      hasBottomComposer
    );
    if (!roamingEnabled) {
      stopPhysics();
      setFacingLeft(cornerRef.current === 'bottom-left');
      springRef.current = {x: perch.x, y: perch.y, vx: 0, vy: 0};
      targetRef.current = perch;
      if (wrapperRef.current) {
        wrapperRef.current.style.transform = '';
      }
      return;
    }
    if (!isInteractingRef.current) {
      applyTransformDom(springRef.current.x, springRef.current.y);
      flySpringTo(perch, {faceDirection: false});
    }
  }, [
    applyTransformDom,
    enabled,
    flySpringTo,
    hasBottomComposer,
    hidden,
    navVisible,
    perchBottomOffsetPx,
    roamingEnabled,
    sizePx,
    stopPhysics,
  ]);

  // Defer sprite prefetching until after first paint so initial startup stays snappy
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => {
        prefetchAllCoreRyuSprites(stageMeta.stage);
      }, {timeout: 2400});
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timer = globalThis.setTimeout(() => {
      prefetchAllCoreRyuSprites(stageMeta.stage);
    }, 1200);
    return () => globalThis.clearTimeout(timer);
  }, [enabled, stageMeta.stage]);

  // Sync baseline pose when active tab, stage, or music playback changes
  useEffect(() => {
    if (
      reactionPriorityRef.current === 0 &&
      !isInteractingRef.current &&
      !isParachutingRef.current
    ) {
      setPose(baselinePose);
      setPulseKey((k) => k + 1);
    }
  }, [baselinePose]);

  // Keep perch aligned & clamped on viewport resize
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setIsDesktop(window.innerWidth >= 1024);
      if (isInteractingRef.current || isParachutingRef.current) return;
      if (manualDisplacedRef.current) {
        const bounds = getViewportBounds(sizePxRef.current);
        const clampedX = Math.min(bounds.maxX, Math.max(bounds.minX, springRef.current.x));
        const clampedY = Math.min(bounds.maxY, Math.max(bounds.minY, springRef.current.y));
        springRef.current = {x: clampedX, y: clampedY, vx: 0, vy: 0};
        applyTransformDom(clampedX, clampedY);
        return;
      }
      stopPhysics();
      const target = computeCornerPositionPx(
        cornerRef.current,
        sizePxRef.current,
        navVisibleRef.current,
        perchOffsetRef.current,
        hasBottomComposerRef.current
      );
      springRef.current = {x: target.x, y: target.y, vx: 0, vy: 0};
      targetRef.current = target;
      if (roamingEnabledRef.current) {
        applyTransformDom(target.x, target.y);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [applyTransformDom, stopPhysics]);

  // Wake Ryu from cozy nap on user scroll/touch (calmly throttled so minor scrolls never cause rapid flips)
  useEffect(() => {
    if (!enabled || hidden || typeof window === 'undefined') return;
    const onWake = () => {
      const now = Date.now();
      lastInteractionRef.current = now;
      if (now - lastScrollWakeRef.current >= 2500) {
        lastScrollWakeRef.current = now;
        scheduleSleepCheck();
        const currPose = poseRef.current;
        if (currPose === 'cozy_sleep' || currPose === 'dreaming_food' || currPose === 'dj_sleep') {
          setPose(baselineRef.current);
        }
      }
    };
    window.addEventListener('scroll', onWake, {passive: true});
    window.addEventListener('pointerdown', onWake, {passive: true});
    return () => {
      window.removeEventListener('scroll', onWake);
      window.removeEventListener('pointerdown', onWake);
    };
  }, [enabled, hidden, scheduleSleepCheck]);

  // App context event listeners (XP, Level Up, Ratings, Music, Manga, Search, Raphael)
  useEffect(() => {
    if (!enabled || hidden || typeof window === 'undefined') return;

    const handleContextualEvent = (eventName: string, ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, unknown>>).detail;
      const reaction = mapAppEventToRyuPose(eventName, detail, stageMeta.stage);
      if (!reaction) {
        if (eventName === 'ryuxy:music-state' && detail && !detail.isPlaying) {
          setPose((curr) =>
            curr === 'music_headphones' || curr === 'dj_singing' || curr === 'dj_note_orb'
              ? baselineRef.current
              : curr
          );
        }
        return;
      }
      const now = Date.now();
      lastInteractionRef.current = now;
      scheduleSleepCheck();
      if (
        (eventName === 'ryuxy:search-active' || (reaction.priority ?? 1) <= 1) &&
        now - lastLowPriorityReactionRef.current < LOW_PRIORITY_REACTION_COOLDOWN_MS
      ) {
        return;
      }
      if (eventName === 'ryuxy:search-active' || (reaction.priority ?? 1) <= 1) {
        lastLowPriorityReactionRef.current = now;
      }
      triggerPoseReaction(reaction.pose, {
        quip: reaction.quip,
        durationMs: Math.max(reaction.durationMs ?? 3600, 3600),
        priority: reaction.priority,
        celebrateHop: reaction.celebrateHop,
      });
    };

    const events = [
      'ryuxy:xp-earned',
      'ryuxy:level-up',
      'ryuxy:raphael-summon',
      'ryuxy:media-rated',
      'ryuxy:music-state',
      'ryuxy:manga-reading',
      'ryuxy:search-active',
    ];

    const listeners = events.map((eventName) => {
      const fn = (ev: Event) => handleContextualEvent(eventName, ev);
      window.addEventListener(eventName, fn);
      return {eventName, fn};
    });

    return () => {
      listeners.forEach(({eventName, fn}) => window.removeEventListener(eventName, fn));
    };
  }, [enabled, hidden, scheduleSleepCheck, stageMeta.stage, triggerPoseReaction]);

  // Autonomous antics + Crimson/Cyan Rift Portal travel during idle moments (calm 35-60s cadence)
  useEffect(() => {
    clearTimer(anticTimerRef);
    if (!enabled || hidden || !anticsEnabled || typeof window === 'undefined') {
      return;
    }

    scheduleSleepCheck();

    const queueNext = () => {
      const delay = 35000 + Math.round(Math.random() * 25000);
      anticTimerRef.current = window.setTimeout(() => {
        if (
          !isInteractingRef.current &&
          !manualDisplacedRef.current &&
          !isParachutingRef.current &&
          reactionPriorityRef.current === 0 &&
          warpPhaseRef.current === 'idle' &&
          Date.now() - lastInteractionRef.current < IDLE_SLEEP_MS - 1000
        ) {
          const antic = pickAutonomousRyuAntic({
            flightMode: roamingEnabled ? 'roam' : 'perch',
            activeTab,
            isMusicPlaying,
            stage: stageMeta.stage,
          });
          if (antic.shouldTeleport) {
            triggerRiftPortalTravel();
          } else {
            triggerPoseReaction(antic.pose, {
              durationMs: 4200,
              priority: 1,
            });
          }
        }
        queueNext();
      }, delay);
    };

    queueNext();
    return () => {
      clearTimer(anticTimerRef);
      clearTimer(sleepTimerRef);
    };
  }, [
    activeTab,
    anticsEnabled,
    enabled,
    hidden,
    isMusicPlaying,
    roamingEnabled,
    scheduleSleepCheck,
    stageMeta.stage,
    triggerPoseReaction,
    triggerRiftPortalTravel,
  ]);

  useEffect(() => {
    return () => {
      if (dragRef.current?.holdDragTimer != null) {
        window.clearTimeout(dragRef.current.holdDragTimer);
      }
      if (dragRef.current?.longPressTimer != null) {
        window.clearTimeout(dragRef.current.longPressTimer);
      }
      dragRef.current = null;
      clearTimer(reactionTimerRef);
      clearTimer(quipTimerRef);
      clearTimer(anticTimerRef);
      clearTimer(sleepTimerRef);
      clearTimer(parachuteDelayTimerRef);
      clearTimer(parachutePuffTimerRef);
      clearWarpTimers();
      stopPhysics();
    };
  }, [clearWarpTimers, stopPhysics]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    stopPhysics();
    clearTimer(parachuteDelayTimerRef);
    clearTimer(parachutePuffTimerRef);
    setIsParachuting(false);
    setParachutePuffing(false);
    isParachutingRef.current = false;
    if (parachuteTiltRef.current) {
      parachuteTiltRef.current.style.transform = '';
    }
    isInteractingRef.current = true;
    lastInteractionRef.current = Date.now();
    scheduleSleepCheck();

    // Measure actual screen coordinates so picking Ryu up from corner anchor never jumps
    const rect = wrapperRef.current?.getBoundingClientRect();
    const originX = rect ? rect.left : springRef.current.x;
    const originY = rect ? rect.top : springRef.current.y;
    springRef.current = {x: originX, y: originY, vx: 0, vy: 0};

    const holdDragTimer = window.setTimeout(() => {
      if (dragRef.current && !dragRef.current.longPressFired) {
        dragRef.current.dragArmed = true;
        setIsDragArmed(true);
      }
    }, HOLD_TO_DRAG_MS);

    const longPressTimer = window.setTimeout(() => {
      if (dragRef.current && !dragRef.current.moved) {
        dragRef.current.longPressFired = true;
        setIsDragArmed(false);
        isInteractingRef.current = false;
        onOpenSanctuary();
      }
    }, SANCTUARY_LONG_PRESS_MS);

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX,
      originY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      dragArmed: false,
      longPressFired: false,
      holdDragTimer,
      longPressTimer,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || drag.longPressFired) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const dist = Math.hypot(dx, dy);

    // Require ~180ms press-and-hold before dragging (or immediate drag once armed and moved > 6px)
    if (!drag.moved) {
      if (!drag.dragArmed || dist <= 6) {
        // If finger slides far before hold timer completes, cancel Sanctuary long-press
        if (dist > 14 && drag.longPressTimer != null) {
          window.clearTimeout(drag.longPressTimer);
          drag.longPressTimer = null;
        }
        return;
      }
      drag.moved = true;
      if (drag.longPressTimer != null) {
        window.clearTimeout(drag.longPressTimer);
        drag.longPressTimer = null;
      }
      setIsDragging(true);
      isDraggingRef.current = true;
      setManualDisplaced(true);
      manualDisplacedRef.current = true;
      setPose(stageRef.current === 3 ? 'alert_gaze' : 'shocked_exclaim');
      setQuip('Wheee!!');
    }

    const stepDx = e.clientX - drag.lastX;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    if (Math.abs(stepDx) > 1.5) {
      setFacingLeft(stepDx < 0);
    }

    const bounds = getViewportBounds(sizePxRef.current);
    const nextX = Math.min(bounds.maxX, Math.max(bounds.minX, drag.originX + dx));
    const nextY = Math.min(bounds.maxY, Math.max(bounds.minY, drag.originY + dy));
    springRef.current = {x: nextX, y: nextY, vx: 0, vy: 0};
    targetRef.current = {x: nextX, y: nextY};
    applyTransformDom(nextX, nextY);
  };

  const scheduleManualParachuteAfterDrop = useCallback(() => {
    clearTimer(parachuteDelayTimerRef);
    triggerPoseReaction('curious_tilt', {
      quip: 'Comfy spot!',
      durationMs: 1800,
      priority: 3,
    });
    parachuteDelayTimerRef.current = window.setTimeout(() => {
      startParachuteReturn();
    }, MANUAL_STAY_MS);
  }, [startParachuteReturn, triggerPoseReaction]);

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.holdDragTimer != null) window.clearTimeout(drag.holdDragTimer);
    if (drag.longPressTimer != null) window.clearTimeout(drag.longPressTimer);
    dragRef.current = null;
    setIsDragArmed(false);
    setIsDragging(false);
    isDraggingRef.current = false;
    isInteractingRef.current = false;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (drag.moved) {
      scheduleManualParachuteAfterDrop();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.holdDragTimer != null) window.clearTimeout(drag.holdDragTimer);
    if (drag.longPressTimer != null) window.clearTimeout(drag.longPressTimer);
    dragRef.current = null;
    setIsDragArmed(false);
    setIsDragging(false);
    isDraggingRef.current = false;
    isInteractingRef.current = false;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (drag.longPressFired) {
      return;
    }

    if (!drag.moved) {
      const now = Date.now();
      if (now - lastTapTsRef.current < DOUBLE_TAP_WINDOW_MS) {
        lastTapTsRef.current = 0;
        triggerRiftPortalTravel();
        return;
      }
      lastTapTsRef.current = now;
      const cycle = STAGE_TAP_CYCLE[stageRef.current] ?? STAGE_TAP_CYCLE[1];
      const item = cycle[tapIndexRef.current % cycle.length];
      tapIndexRef.current += 1;
      triggerPoseReaction(item.pose, {
        quip: item.quip,
        durationMs: 5000,
        priority: 3,
      });
      return;
    }

    // Manual drag release: keep Ryu where user placed him for ~6s, then parachute glide home
    scheduleManualParachuteAfterDrop();
  };

  if (!enabled || hidden || hasBlockingOverlay || typeof document === 'undefined') return null;

  const useTransformPosition =
    roamingEnabled || manualDisplaced || isDragging || isParachuting;

  const clampedCorner: RyuPerchCorner =
    perchCorner === 'bottom-left' ? 'bottom-left' : 'bottom-right';

  const anchoredBottomCss = hasBottomComposer
    ? `calc(var(--nav-height, ${RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX}px) + ${RYU_COMPOSER_EXTRA_PX}px + env(safe-area-inset-bottom, 0px))`
    : typeof perchBottomOffsetPx === 'number'
    ? `${perchBottomOffsetPx}px`
    : !isDesktop && navVisible
    ? `calc(78px + env(safe-area-inset-bottom, 0px))`
    : `${RYU_DESKTOP_BOTTOM_PX}px`;

  const cornerAnchorStyle: React.CSSProperties =
    clampedCorner === 'bottom-left'
      ? {
          width: sizePx,
          height: sizePx,
          left: `${LEFT_PERCH_INSET_PX}px`,
          bottom: anchoredBottomCss,
          transition: 'bottom 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : {
          width: sizePx,
          height: sizePx,
          right: `${RIGHT_PERCH_INSET_PX}px`,
          bottom: anchoredBottomCss,
          transition: 'bottom 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        };

  const bubbleAlignClass =
    useTransformPosition
      ? 'left-1/2 -translate-x-1/2 -top-7'
      : clampedCorner === 'bottom-left'
      ? 'left-0 -top-7'
      : 'right-0 -top-7';

  const warpClass =
    warpPhase === 'warp-out'
      ? 'rx-ryu-rift-zip-in'
      : warpPhase === 'warp-in'
      ? 'rx-ryu-rift-pop-out'
      : warpPhase === 'warp-gap'
      ? 'opacity-0 scale-0 pointer-events-none'
      : '';

  return createPortal(
    <div
      data-testid="ryu-companion-overlay"
      data-ryu-mode={roamingEnabled ? 'roam' : 'perch'}
      data-ryu-corner={perchCorner}
      data-ryu-warp={warpPhase}
      data-ryu-parachuting={String(isParachuting)}
      data-ryu-dragging={String(isDragging)}
      data-ryu-pose={pose}
      data-ryu-size={sizePx}
      data-ryu-stage={stageMeta.stage}
      data-ryu-nav-visible={String(navVisible)}
      data-ryu-composer-raised={String(hasBottomComposer)}
      data-ryu-popover-hidden={String(profilePopoverOpen)}
      className={`fixed inset-0 pointer-events-none z-[9999] overflow-hidden transition-opacity duration-200 ${profilePopoverOpen ? 'opacity-0' : 'opacity-100'}`}
    >
      <div
        ref={wrapperRef}
        className={
          useTransformPosition
            ? 'absolute top-0 left-0 will-change-transform'
            : 'absolute will-change-transform'
        }
        style={
          useTransformPosition
            ? {
                width: sizePx,
                height: sizePx,
                transform: `translate3d(${Math.round(springRef.current.x)}px, ${Math.round(
                  springRef.current.y
                )}px, 0)`,
              }
            : cornerAnchorStyle
        }
      >
        {quip && warpPhase !== 'warp-gap' && (
          <div
            data-testid="ryu-speech-bubble"
            className={`pointer-events-none absolute whitespace-nowrap px-2.5 py-0.5 rounded-full bg-[#090D18]/95 border border-white/20 text-[10px] font-bold text-white shadow-lg z-20 ${
              isParachuting ? 'left-1/2 -translate-x-1/2 -bottom-6' : bubbleAlignClass
            }`}
          >
            {quip}
          </div>
        )}

        {/* Crimson/Cyan Swirling Dimensional Rift Portal during autonomous travel & teleport */}
        {(warpPhase === 'warp-out' || warpPhase === 'warp-in') && (
          <RyuRiftPortalVortex riftKey={riftKey} phase={warpPhase} />
        )}

        <div
          key={`hop-${hopKey}`}
          className={`relative w-full h-full ${hopKey > 0 ? 'rx-ryu-celebrate-hop' : ''}`}
        >
          <div
            className={`relative w-full h-full ${isParachuting ? 'rx-ryu-parachute-sway' : ''}`}
          >
            <div
              ref={parachuteTiltRef}
              className="relative w-full h-full"
              style={{transformOrigin: '50% -25%'}}
            >
              {/* Layered Obsidian-Indigo Parachute with Crimson/Gold Trim (ONLY during manual-drag return glide & puff-dissolve) */}
              {(isParachuting || parachutePuffing) && (
                <RyuNeonParachute sizePx={sizePx} landingPuff={parachutePuffing && !isParachuting} />
              )}

              <div
                className={`relative z-10 w-full h-full transition-transform duration-150 ${warpClass} ${
                  isDragging
                    ? 'scale-105'
                    : isDragArmed
                    ? 'scale-[1.03]'
                    : 'scale-100'
                }`}
              >
                <button
                  type="button"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerCancel}
                  aria-label="Interact with Ryu Companion (tap for reaction, press and hold to drag, double-tap for Rift Portal, long-press for Sanctuary)"
                  className={`${profilePopoverOpen ? 'pointer-events-none' : 'pointer-events-auto'} relative w-full h-full flex items-center justify-center touch-none select-none focus:outline-none ${
                    isDragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                  style={{WebkitTapHighlightColor: 'transparent', touchAction: 'none'}}
                >
                  <RyuSpiritAvatar
                    pose={pose}
                    stage={stageMeta.stage}
                    size={sizePx}
                    facingLeft={useTransformPosition ? facingLeft : perchCorner === 'bottom-left'}
                    pulseKey={pulseKey}
                    showParticles
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
