package app

import (
	"fmt"

	"github.com/gaea/gaea/internal/gaea/bootpack"
)

// 开机动画插件的绑定半：存储与 /boot/* 路由实现在 internal/gaea/bootpack，
// 这里只做 picked-file 契约校验与转发。管理面在设置中枢「开机动画」分类。

// BootPackList 列出全部包（内置在前，用户包按创建时间倒序）。
func (a *App) BootPackList() []bootpack.Meta {
	return a.bootPackStore().List()
}

// BootPackImport 从本机文件导入新包（视频必需，音轨/海报/标可选）。
// 路径必须是系统文件对话框选过的（registerPickedFile 契约，防注入读任意路径）。
func (a *App) BootPackImport(name, videoPath, audioPath, posterPath, markPath string) (bootpack.Meta, error) {
	for slot, p := range map[string]string{
		"video": videoPath, "score": audioPath, "poster": posterPath, "mark": markPath,
	} {
		if p != "" && !isPickedFile(p) {
			return bootpack.Meta{}, fmt.Errorf("%s 槽只能导入经系统对话框选择的文件", slot)
		}
	}
	return a.bootPackStore().Import(name, videoPath, audioPath, posterPath, markPath)
}

// BootPackSetActive 启用一个包（boot_pack_active 配置键，下次开机动画生效）。
func (a *App) BootPackSetActive(id string) error {
	return a.bootPackStore().SetActive(id)
}

// BootPackDelete 删除一个用户包（内置与当前激活包拒绝）。
func (a *App) BootPackDelete(id string) error {
	return a.bootPackStore().Delete(id)
}
