import React, {useMemo} from 'react';
import {LuxuryFrameKey} from './SovereignRoleBadge';
import {RyuSpiritAvatar} from './RyuSpiritAvatar';
import {
  getRyuStageMeta,
  RyuEvolutionStage,
  RyuPose,
} from '../services/ryuLogic';

export type RyuMood = 'idle' | 'happy' | 'curious' | 'excited' | 'sleep';

export type {RyuEvolutionStage};

export function getRyuEvolutionStage(level: number): {
  stage: RyuEvolutionStage;
  title: string;
  spriteSrc: string;
  badgeTone: string;
} {
  const meta = getRyuStageMeta(level);
  const badgeTone =
    meta.stage === 3
      ? 'border-amber-300/45 bg-amber-500/15 text-amber-200'
      : meta.stage === 2
      ? 'border-sky-300/45 bg-sky-500/15 text-sky-200'
      : 'border-indigo-300/45 bg-indigo-500/15 text-indigo-200';
  return {
    stage: meta.stage,
    title: meta.title,
    spriteSrc: '',
    badgeTone,
  };
}

interface RyuCompanionProps {
  activeNavIndex?: number;
  navCount?: number;
  activeCoatKey?: LuxuryFrameKey | null;
  rank?: string;
  level: number;
  name?: string;
  enabled?: boolean;
  pose?: RyuPose;
  size?: number;
}

export const RyuCompanion: React.FC<RyuCompanionProps> = ({
  level,
  enabled = true,
  pose = 'idle_happy',
  size = 52,
}) => {
  const stage = useMemo(() => getRyuStageMeta(level).stage, [level]);

  if (!enabled) return null;

  return <RyuSpiritAvatar pose={pose} stage={stage} size={size} />;
};

export default RyuCompanion;
