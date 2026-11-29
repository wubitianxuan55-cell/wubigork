package app

// nonnil.go — 绑定面无 error 出口的列表返回值构造即非 nil：Wails 把 nil 切片序列化
// 成 JSON null，前端裸读 .length/.map 即崩（v4.467.1 造价清单弹窗、v4.469.2 知识库
// 面板两次真机发作后的造价族按契约扫收敛）。
//
// 这两个小工具原先定义在 whisper_memory_hub.go（旧记忆中枢的只读面），那个文件
// 2026-11-29 随记忆体系重建删除；造价 / 技能结晶 / 工作成本仍在用，挪到这里。

func nonNilStrings(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

// nonNilSlice 是 nonNilStrings 的泛型版。
func nonNilSlice[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}
