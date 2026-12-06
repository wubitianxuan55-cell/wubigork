package tts

// 情绪标签 → 结构化 TTS 参数预设表。
//
// 原在 internal/voice 根包（情感→TTS 语音参数映射）。那个包的其余面——描述型
// 参数映射（voice_description / Edge rate-pitch 字符串）、人格修饰词、朗读配置
// 形状、WAV 封装——2026-11-05 V1 语音系统退役后只剩测试在用，2026-12-06 审计
// AI1-11 一并删除；这张表是唯一的消费面，随之下沉到 tts 包（它本来就是本包
// TTSParams 的预设表）。

// EmotionTTSParamsMap 情绪标签 → 结构化 TTS 参数默认值（v4.3d 立 2 条，
// 11.6 补齐全 9 标签）。
//
// 映射依据：结构化 Speed/Pitch 从同标签的 EdgeRate/EdgePitch 方向派生
// （±5% ≈ Speed ±0.05；5Hz ≈ 1 半音，不足半音取整），保证「离散标签静态
// 预设」与「结构化参数」两条路径情感方向一致；Emotion 词只在有把握的
// angry/calm 给出（宁缺勿误——透传不支持的情绪词可能被引擎拒或噪声化），
// 其余标签 Emotion/Style 留空；未知/空标签返回零值。
//   - ANGRY_ATTACK（+10%/+10Hz）：Speed 1.1、Pitch +2、Emotion "angry"；
//   - CALM_RATIONAL（0%/-5Hz）：Speed 0.9、Pitch -1、Emotion "calm"；
//   - SWEET_ATTACHMENT（-10%/+5Hz）：Speed 0.9、Pitch +1；
//   - SHY_HEARTBEAT（-5%/+3Hz）：Speed 0.95、Pitch +1（0.6 半音取整）；
//   - QUIET_FOND（-15%/-2Hz）：Speed 0.85、Pitch 0（0.4 半音不标记）；
//   - TSUNDERE（+5%/+5Hz）：Speed 1.05、Pitch +1；
//   - COLD_DETACHED（0%/-5Hz）：Speed 0（不指定）、Pitch -1；
//   - HURT_GRIEVANCE（-10%/-5Hz）：Speed 0.9、Pitch -1；
//   - FEARFUL_OBEDIENT（-5%/-3Hz）：Speed 0.95、Pitch -1（0.6 半音取整）。
var EmotionTTSParamsMap = map[string]TTSParams{
	"ANGRY_ATTACK":     {Speed: 1.1, Pitch: 2, Emotion: "angry"},
	"CALM_RATIONAL":    {Speed: 0.9, Pitch: -1, Emotion: "calm"},
	"SWEET_ATTACHMENT": {Speed: 0.9, Pitch: 1},
	"SHY_HEARTBEAT":    {Speed: 0.95, Pitch: 1},
	"QUIET_FOND":       {Speed: 0.85},
	"TSUNDERE":         {Speed: 1.05, Pitch: 1},
	"COLD_DETACHED":    {Pitch: -1},
	"HURT_GRIEVANCE":   {Speed: 0.9, Pitch: -1},
	"FEARFUL_OBEDIENT": {Speed: 0.95, Pitch: -1},
}

// GetEmotionVoiceParams 获取情绪标签对应的结构化 TTS 参数（v4.3d）。
// emotion 为空或未知（不在 EmotionTTSParamsMap）→ 零值 TTSParams
// （Speed/Pitch=0 表示引擎默认，Style/Emotion 为空串，语义即「中性默认」）。
func GetEmotionVoiceParams(emotion string) TTSParams {
	return EmotionTTSParamsMap[emotion]
}
