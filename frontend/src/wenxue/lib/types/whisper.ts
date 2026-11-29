// whisper.ts — 轻语（Whisper）仍由前端手写的线格式（文学树副本，与办公树同形）。
//
// 2026-11-29 记忆体系从零重建：旧人格记忆（事实 / 情节 / 时间锚点 / 图谱子图及
// 其回放）连同 Go 绑定一起退役，对应的视图类型随之删除——聊天人格的长期记忆就是
// 记忆系统的板块 chat（线格式见办公树 gaea/lib/types/memory.ts）。这里只剩主动
// 关心的两个视图与 TTS 参数；人格状态 / 对话追踪 / 人格预设（whisper 命名空间）
// 直接取 wails 生成物，不经本文件。
// WhisperProactiveNow 返回：主动关心评估结果（shouldSend=false 时不发）。
export interface WhisperProactiveResult {
  shouldSend: boolean;
  messageType?: string; // check_in/miss_you/time_aware/playful_nudge/birthday/...
  promptHint?: string;
}
// WhisperProactiveConfig 返回：主动关心定时推送配置（v4.3c 后续小步）。
export interface WhisperProactiveConfigView {
  enabled: boolean; // 定时推送总开关
  limitPerHour: number; // 每小时主动消息上限（AttentionManager 频控）
  intervalMin: number; // 评估间隔分钟（10-120）
  quietStartHour: number; // 免打扰时窗开始小时（-1=未启用）
  quietEndHour: number; // 免打扰时窗结束小时（-1=未启用）
}
// TTS 风格/情绪参数（tts.TTSParams，零值=引擎默认）。
export interface TTSParams {
  speed: number; // 倍速 0.5-2.0
  pitch: number; // 音高偏移半音 -12..12
  style: string;
  emotion: string;
}
