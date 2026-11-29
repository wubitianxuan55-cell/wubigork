// atlasTypes.ts — 3D 脑舞台（MemoryAtlasStage）的节点 / 连线形状。
//
// 2026-11-29 记忆体系从零重建后，记忆中枢不再用这个舞台（改用神经网络视图，
// 数据是 MemGraphNodeView / MemGraphLinkView）；只剩语音板块的脑球
// （voice/components/VoiceMemoryBrainLayer）把它当视觉底座，且不传任何记忆节点。
// 舞台的 props 保持旧形状，类型在这里就地定义，不再挂在记忆类型上。

export interface GraphNode {
  id: string;
  name: string;
  type: string;
  desc: string;
  val: number;
}

export interface GraphLink {
  source: string;
  target: string;
  type?: string;
}
