import React, { useCallback, useEffect, useState } from 'react'
import { Switch, message, Modal } from 'antd'
import { DatabaseOutlined, ReloadOutlined } from '@ant-design/icons'
import { app } from '../../gaea/lib/bridge'
import SettingsSection from './SettingsSection'

/**
 * OfficeMemorySection — 记忆总开关 + 检索后端（设置中枢批 4 从办公记忆面板胶囊
 * 收编）。与各板块面板的胶囊同键同源（GaeaSetMemoryEnabled），双入口单源。
 * 2026-11-29 记忆体系从零重建：开关的生效值改读 GaeaMemoryStatus；下面带一行
 * 检索后端的真实状态（本地向量 / 精排是否可用、索引与向量条数）和「重建索引」
 * ——派生索引删掉可随时重建，向量按当前模型重算，使用计数保留。
 */
const OfficeMemorySection: React.FC = () => {
  const [memoryEnabled, setMemoryEnabled] = useState(true)
  const [health, setHealth] = useState<{ embedModel: string; embedAvailable: boolean; rerankModel: string; rerankAvailable: boolean; indexed: number; vectorized: number } | null>(null)
  const [rebuilding, setRebuilding] = useState(false)

  const load = useCallback(() => {
    app.MemoryStatus()
      .then((st) => {
        setMemoryEnabled(st?.enabled ?? true)
        setHealth(st?.health ?? null)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const patch = useCallback((next: boolean, okMsg: string, rollback: () => void) => {
    app.SetMemoryEnabled(next)
      .then(() => message.success(okMsg))
      .catch(() => {
        rollback()
        message.warning('设置失败，已还原')
      })
  }, [])

  const rowStyle: React.CSSProperties = {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    padding: '8px 0',
  }
  const titleStyle: React.CSSProperties = { fontSize: 13, color: 'var(--md-sys-color-text)' }
  const descStyle: React.CSSProperties = { fontSize: 11, color: 'var(--md-sys-color-text-secondary)' }

  const backend = health
    ? `向量 ${health.embedAvailable ? '可用' : '未起'}（${health.embedModel || '未配置'}） · 精排 ${health.rerankAvailable ? '可用' : '未起'}（${health.rerankModel || '未配置'}） · 索引 ${health.indexed} 条 / 向量 ${health.vectorized} 条`
    : '正在读取…'

  return (
    <SettingsSection
      icon={<span style={{ fontSize: 15 }}><DatabaseOutlined /></span>}
      title="记忆"
      desc="规则文档、固化正文与索引带入会话并按需召回；聊天、办公、文学、绘梦各记各的，互不可见"
    >
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={rowStyle}>
          <div>
            <div style={titleStyle}>记忆注入</div>
            <div style={descStyle}>关闭后不注入也不召回（磁盘上的记忆保留）</div>
          </div>
          <Switch
            size="small"
            checked={memoryEnabled}
            onChange={(v) => {
              const prev = memoryEnabled
              setMemoryEnabled(v)
              patch(v, v ? '记忆已开启' : '记忆已关闭', () => setMemoryEnabled(prev))
            }}
          />
        </div>
        <div style={rowStyle}>
          <div>
            <div style={titleStyle}>检索后端</div>
            <div style={descStyle} data-testid="memory-backend-line">{backend}</div>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-1 px-2 py-1 border border-border-soft rounded-md bg-transparent text-fg-dim text-[12px] cursor-pointer hover:text-fg hover:border-accent disabled:opacity-40"
            disabled={!health || rebuilding}
            title="清空派生索引后全量重建：向量按当前模型重算，使用计数保留"
            onClick={() => {
              Modal.confirm({
                title: '重建记忆索引？',
                content: '清空派生索引（文件指纹、向量）后全量重建；记忆文件与使用计数不动。条目多时向量要重算一会儿，期间语义检索短暂不可用。',
                okText: '重建',
                cancelText: '取消',
                onOk: async () => {
                  setRebuilding(true)
                  try {
                    const st = await app.MemoryRebuild()
                    message.success(`索引已重建：扫描 ${st.scanned} 条，重算向量 ${st.embedded} 条`)
                    load()
                  } catch (e) {
                    message.warning(`重建失败：${e instanceof Error ? e.message : String(e)}`)
                  } finally {
                    setRebuilding(false)
                  }
                },
              })
            }}
          >
            <ReloadOutlined spin={rebuilding} aria-hidden="true" />
            重建索引
          </button>
        </div>
      </div>
    </SettingsSection>
  )
}

export default OfficeMemorySection
