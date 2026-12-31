import React, {useMemo} from 'react';
import {useVault} from '../context/VaultContext';
import {getSequenceByNumber, SequenceNumber} from '../services/xpConstants';
import {SequenceAscensionCeremony} from './SequenceAscensionCeremony';

interface LevelMilestoneModalProps {
  onShareMilestone?: () => void;
}

/**
 * Sequential Multi-Rank Ascension Queue presenter.
 * Pulls directly from VaultContext's pending Ascension Queue and renders each
 * crossed Sequence's bespoke full-screen 60fps ceremony in strict ascending order.
 */
export const LevelMilestoneModal: React.FC<LevelMilestoneModalProps> = ({
  onShareMilestone,
}) => {
  const {
    pendingLevelMilestone,
    ascensionQueue,
    dismissLevelMilestone,
    skipAllAscensions,
    preferences,
  } = useVault();

  const reducedMotion = useMemo(() => {
    if (preferences.dataSaver || preferences.premiumAnimations === false) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [preferences.dataSaver, preferences.premiumAnimations]);

  if (!pendingLevelMilestone) return null;

  const seqNum: SequenceNumber =
    typeof pendingLevelMilestone.sequenceNumber === 'number'
      ? (Math.max(0, Math.min(9, pendingLevelMilestone.sequenceNumber)) as SequenceNumber)
      : getSequenceByNumber(10 - Math.max(1, Math.min(10, pendingLevelMilestone.level))).sequenceNumber;

  const queueRemaining = pendingLevelMilestone.isPreview
    ? 1
    : Math.max(1, ascensionQueue.length || 1);

  return (
    <SequenceAscensionCeremony
      sequenceNumber={seqNum}
      totalXp={pendingLevelMilestone.totalXp}
      queueRemaining={queueRemaining}
      isReplay={Boolean(pendingLevelMilestone.isPreview)}
      soundEnabled={preferences.soundEffectsEnabled !== false}
      hapticsEnabled={preferences.hapticsEnabled !== false}
      reducedMotion={reducedMotion}
      onNext={dismissLevelMilestone}
      onSkipAll={skipAllAscensions}
      onShare={onShareMilestone}
    />
  );
};
