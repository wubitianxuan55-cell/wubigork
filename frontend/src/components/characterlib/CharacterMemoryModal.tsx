// CharacterMemoryModal.tsx — 角色库：查看角色的状态 / 记忆 / 追踪
// 聊天面板不再展示角色状态，统一归集到这里（只读查看 + 记忆管理）。
// 2026-11-29 记忆体系从零重建：旧的人格事实那一套退役，「记忆」页换成共享记忆面板
//（与中枢、办公 / 文学 / 绘梦面板同一件）。聊天以角色为工作区——按角色键
//（workspacePath）只看这个角色名下的记忆，新建的条目也落在这个角色下。
// 情绪 / 欲望 / 轨迹是人格状态与对话痕迹，不是记忆，原样保留。
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Modal, Tabs } from 'antd'
import { HeartOutlined, InboxOutlined, RadarChartOutlined } from '@ant-design/icons'
import { app } from '../../gaea/lib/bridge'
import type { characterlib, whisper } from '../../../wailsjs/go/models'
import { C } from '../../utils/theme'
import { WhisperEmotionPanel } from '../WhisperEmotionPanel'
import WhisperDesirePanel from '../WhisperDesirePanel'
import WhisperTracePanel from '../WhisperTracePanel'
import { BoardMemoryPanel } from '../memory/BoardMemoryPanel'

interface Props {
  open: boolean
  character: characterlib.Character | null
  onClose: () => void
}

const CharacterMemoryModal: React.FC<Props> = ({ open, character, onClose }) => {
  const [state, setState] = useState<Record<string, unknown>>({})
  const [traces, setTraces] = useState<whisper.TurnTrace[]>([])
  // v4.351：载入失败可见化——此前状态 / 追踪两路读取全部吞错，弹窗打开即全空白，
  // 与「该角色还没有任何数据」不可区分。（记忆页自取自存，失败在面板里如实显示。）
  const [loadFailed, setLoadFailed] = useState(false)

  const load = useCallback(async () => {
    if (!character) return
    setState({}); setTraces([]); setLoadFailed(false)
    let failed = 0
    try {
      const s = await app.WhisperGetState(character.id)
      setState((s as Record<string, unknown>) || {})
    } catch (_) { failed++ }
    try {
      const t = await app.WhisperGetTraces(character.id)
      setTraces((Array.isArray(t) ? t : []) as unknown as whisper.TurnTrace[])
    } catch (_) { failed++ }
    setLoadFailed(failed > 0)
  }, [character])

  useEffect(() => {
    if (open && character) load()
  }, [open, character, load])

  if (!character) return null

  const rel = (state?.relationship || {}) as { stage: string; trust: number; rifts: number }
  const emo = (state?.emotion || {}) as { label: string; aff: number; sec: number; aro: number; dom: number }
  const personality = (state?.personality || {}) as { T: number; I: number; S: number; O: number; R: number }
  const desireSlots = ((state?.desireStack as { slots?: Array<{ id: string; topic: string; category: string; urgency: number; status: string } | null> } | undefined)?.slots) || []
  const totalTurns = (state?.totalTurns as number) || 0

  return (
    <Modal open={open} onCancel={onClose} footer={null} width={680}
      destroyOnHidden transitionName="" maskTransitionName=""
      title={
        <span style={{ color: C('color-text') }}>
          <HeartOutlined style={{ color: 'var(--gaea-glow)', marginRight: 8 }} />
          {character.name} · 状态 / 记忆 / 追踪
        </span>
      }
      styles={{ body: { maxHeight: '68vh', overflowY: 'auto' } }}
    >
      {loadFailed && (
        <Alert
          type="warning"
          showIcon
          message="状态与追踪载入失败"
          description="部分或全部数据读取失败，当前内容可能不完整。可关闭后重试。"
          style={{ marginBottom: 12 }}
        />
      )}
      <Tabs
        size="small"
        items={[
          {
            key: 'status',
            label: <span><RadarChartOutlined /> 状态</span>,
            children: (
              <div style={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
                <WhisperEmotionPanel
                  // 状态还没读到 / 角色还没有状态时给空串：面板按「等待连接」空态渲染。
                  // 直接传 undefined 会被当成「有数据」（hasData = emotion !== ''），
                  // 信任光柱对 undefined 调 toFixed 当场抛错——首帧必崩。
                  emotion={emo.label ?? ''} stage={rel.stage} trust={rel.trust} rifts={rel.rifts}
                  aff={emo.aff} sec={emo.sec} aro={emo.aro} dom={emo.dom}
                  T={personality.T ?? character.dims?.T ?? 50}
                  I={personality.I ?? character.dims?.I ?? 50}
                  S={personality.S ?? character.dims?.S ?? 50}
                  O={personality.O ?? character.dims?.O ?? 50}
                  R={personality.R ?? character.dims?.R ?? 50}
                  totalTurns={totalTurns}
                  personalityLabel={character.name}
                />
                <WhisperDesirePanel desireStack={{ slots: desireSlots }} sharedEventsCount={0} />
              </div>
            ),
          },
          {
            key: 'memory',
            label: <span><InboxOutlined /> 记忆</span>,
            // 共享面板靠有界的纵向 flex 容器定高：页眉不动，念卡流与笔记卡在面板内滚动。
            // key = 角色键：弹窗不关就换角色时整块重挂载，不把上一个角色的选中 / 筛选带过来。
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', height: '52vh', minHeight: 360 }}>
                <BoardMemoryPanel
                  key={character.id}
                  bridge={app}
                  source="chat"
                  workspacePath={character.id}
                  docs={false}
                  hideTitle
                />
              </div>
            ),
          },
          {
            key: 'trace',
            label: <span><RadarChartOutlined /> 追踪</span>,
            children: <WhisperTracePanel traces={traces} currentTurn={totalTurns} />,
          },
        ]}
      />
    </Modal>
  )
}

export default CharacterMemoryModal
