import React from "react";
import { MemoryAtlasStage } from "../../gaea/components/memoryhub/MemoryAtlasStage";
// 舞台样式（.atlas-stage / .atlas-canvas）自 2026-11-29 起由本文件带入：记忆中枢
// 不再挂这个舞台，语音脑球不能再指望中枢页面的全局 CSS 先加载。
import "../../gaea/components/memoryhub/atlas.css";
import type { VoiceSessionState } from "../session/voiceSession";

export interface VoiceMemoryBrainLayerProps {
  phase: VoiceSessionState["phase"];
  connected: boolean;
  micLevelRef?: { current: number };
  playLevelRef?: { current: number };
  onReady?: () => void;
}

/**
 * Voice-specialised adapter around the brain stage. It keeps the exact cortical
 * mesh and fiber layers and drives a phase/audio pulse channel.
 */
const VoiceMemoryBrainLayer: React.FC<VoiceMemoryBrainLayerProps> = ({
  phase,
  connected,
  micLevelRef,
  playLevelRef,
  onReady,
}) => (
  <MemoryAtlasStage
    paused={false}
    autoRotate
    showRings
    showDust
    voicePhase={phase}
    voiceConnected={connected}
    voiceLevelRef={micLevelRef}
    voicePlayLevelRef={playLevelRef}
    onReady={onReady}
  />
);

export default VoiceMemoryBrainLayer;
