// Package whisper — id.go
// 进程内小工具：随机 id 与星期情绪偏差。原先散在人格记忆的文件里，记忆退役
// （2026-11-29 记忆体系重建）后由习惯库、确认服务、离线思绪继续使用，挪到这里。

package whisper

import (
	"crypto/rand"
	"encoding/hex"
)

// genHexID 生成 16 位十六进制随机 id。
func genHexID() string {
	b := make([]byte, 8)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// ComputeWeekdayMoodBias 计算星期情绪偏差：周一偏低，周五周六偏高。
func ComputeWeekdayMoodBias(weekday int) float64 {
	switch weekday {
	case 1: // 周一
		return -2
	case 5, 6: // 周五、周六
		return 2
	default:
		return 0
	}
}
