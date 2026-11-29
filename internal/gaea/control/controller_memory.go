package control

// controller_memory.go — 控制器的记忆接缝（2026-11-29 记忆体系从零重建）。
//
// c.mem 是本引擎的记忆会话视图（*mnemo.Session；nil = 记忆关闭）。会话可见集、
// 前缀与召回都在 mnemo 里，控制器只做三件事：
//
//   - 逐轮召回与引用触达（Compose / touchMemoryCitations）；
//   - 规则文档的两个写入口：`#<note>` 快捷记、面板的文档编辑器保存；
//   - 尾部提示排队：会话中途的记忆改动（remember 工具、面板编辑、快记）随
//     下一轮用户消息发给模型（<memory-update> 块），缓存稳定的系统前缀不动，
//     下一场会话才并入。
//
// 旧体系在这里还有：记忆快照重载（代号守卫）、会话临时记忆与转正、批量存事实
// 与蒸馏合并、dream 审计——全部随旧功能退役删除；记忆的读写单点收在 mnemo。

import (
	"fmt"
	"strings"

	"github.com/gaea/gaea/internal/gaea/mnemo"
)

// errMemoryDisabled 是记忆总开关关闭（或引擎没装配记忆）时的统一答复。
var errMemoryDisabled = fmt.Errorf("记忆未启用")

// memorySession 返回控制器的记忆会话视图；nil = 记忆关闭。
func (c *Controller) memorySession() *mnemo.Session {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.mem
}

// QuickAdd 把一行笔记追加到项目级规则文档（工作区已有的 AGENTS.md 等）——
// 输入框 "#<note>" 的写侧。不启动模型回合；改动排一条尾部提示，下一轮生效。
func (c *Controller) QuickAdd(note string) (string, error) {
	se := c.memorySession()
	if se == nil {
		return "", errMemoryDisabled
	}
	docs := se.Docs()
	path := docs.Path(mnemo.DocScopeProject)
	if path == "" {
		return "", fmt.Errorf("没有可写的项目级规则文档")
	}
	written, err := docs.Append(path, note)
	if err != nil {
		return "", err
	}
	c.QueueMemory("Project memory file " + written + " was just appended with this note: " + strings.Join(strings.Fields(note), " "))
	return written, nil
}

// SaveDoc 用 body 覆盖一份规则文档——面板文档编辑器的保存侧。前缀仍是装配时
// 的旧版本，所以把新正文排进尾部提示，本会话不至于按旧指引办事。
func (c *Controller) SaveDoc(path, body string) (string, error) {
	se := c.memorySession()
	if se == nil {
		return "", errMemoryDisabled
	}
	written, err := se.Docs().Write(path, body)
	if err != nil {
		return "", err
	}
	c.QueueMemory("Memory file " + written + " was just edited. Its current contents:\n" + strings.TrimSpace(body))
	return written, nil
}

// QueueMemory 实现 mnemo.Queue：把一条记忆改动提示排给下一轮。remember 工具
// 写入后经它通知；宿主在会话中途改了记忆也可以直接调。
func (c *Controller) QueueMemory(note string) {
	if strings.TrimSpace(note) == "" {
		return
	}
	c.mu.Lock()
	c.pendingMemory = append(c.pendingMemory, note)
	c.mu.Unlock()
}

// RefreshMemory 重读会话可见集（宿主在面板里增删改了记忆之后调用：下一轮
// 召回与按名读立刻看得到）。前缀不动。
func (c *Controller) RefreshMemory() {
	if se := c.memorySession(); se != nil {
		_ = se.Refresh()
	}
}

// Memory 返回控制器的记忆会话视图（nil = 记忆关闭），供宿主取板块、工作区
// 键、规则文档清单与记忆库句柄。返回的会话视图只读——改动走 mnemo 的写入口
// 之后调 RefreshMemory。
func (c *Controller) Memory() *mnemo.Session {
	return c.memorySession()
}
