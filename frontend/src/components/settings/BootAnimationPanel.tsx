import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Image, Input, Modal, Popconfirm, Space, Tag, Typography, message } from 'antd'
import {
  DeleteOutlined, EyeOutlined, CheckOutlined, PlaySquareOutlined, UploadOutlined,
} from '@ant-design/icons'
import SettingsSection from './SettingsSection'
import { app } from '../../gaea/lib/bridge'
import { useT } from '../../gaea/lib/i18n'
import type { BootPackMetaView } from '../../gaea/lib/types'

/**
 * BootAnimationPanel — 开机动画插件管理面（设置中枢「开机动画」分类）。
 *
 * 包列表 + 导入 + 预览 + 启用/删除。包数据与资产全在 Go 侧（internal/gaea/
 * bootpack）：列表走 BootPack* 绑定，缩略图/预览直连 /boot/pack/<id>/<槽>
 * 同源路由（激活包优先、缺槽回落内置由路由半负责）。
 */

type SlotPick = { path: string; name: string } | null

// PickFiles filters 与 Go 侧槽位扩展名白名单一致（bootpack/store.go slotSpecs）。
const SLOT_FILTERS: Record<string, string> = {
  video: 'mp4,webm',
  score: 'wav,mp3',
  poster: 'jpg,jpeg,png,webp',
  mark: 'png',
}

const SLOT_KEYS = ['video', 'score', 'poster', 'mark'] as const
type SlotKey = (typeof SLOT_KEYS)[number]

// 槽位 → i18n 键（键名带槽词缀而非点分层，DictKey 是扁平联合）。
const SLOT_LABEL_KEYS: Record<SlotKey, 'bootPack.slotVideo' | 'bootPack.slotScore' | 'bootPack.slotPoster' | 'bootPack.slotMark'> = {
  video: 'bootPack.slotVideo',
  score: 'bootPack.slotScore',
  poster: 'bootPack.slotPoster',
  mark: 'bootPack.slotMark',
}
const SLOT_PICK_KEYS: Record<SlotKey, 'bootPack.pickVideo' | 'bootPack.pickScore' | 'bootPack.pickPoster' | 'bootPack.pickMark'> = {
  video: 'bootPack.pickVideo',
  score: 'bootPack.pickScore',
  poster: 'bootPack.pickPoster',
  mark: 'bootPack.pickMark',
}

const packAsset = (id: string, slot: SlotKey): string => `/boot/pack/${id}/${slot}`

const BootAnimationPanel: React.FC = () => {
  const t = useT()
  const [packs, setPacks] = useState<BootPackMetaView[]>([])
  const [preview, setPreview] = useState<BootPackMetaView | null>(null)
  const [name, setName] = useState('')
  const [picks, setPicks] = useState<Record<SlotKey, SlotPick>>({
    video: null, score: null, poster: null, mark: null,
  })
  const [importing, setImporting] = useState(false)

  const load = useCallback(async () => {
    try {
      const list = await app.BootPackList()
      if (Array.isArray(list)) setPacks(list)
    } catch { /* 后端未就绪 */ }
  }, [])

  useEffect(() => { void load() }, [load])

  const pickSlot = useCallback(async (slot: SlotKey) => {
    try {
      const files = await app.PickFiles(SLOT_FILTERS[slot])
      if (!files || files.length === 0) return
      const f = files[0]
      setPicks((prev) => ({ ...prev, [slot]: { path: f.path, name: f.name } }))
    } catch { /* 用户取消 */ }
  }, [])

  const canImport = Boolean(picks.video) && !importing

  const handleImport = useCallback(async () => {
    if (!picks.video) return
    setImporting(true)
    try {
      await app.BootPackImport(
        name.trim(),
        picks.video.path,
        picks.score?.path ?? '',
        picks.poster?.path ?? '',
        picks.mark?.path ?? '',
      )
      message.success(t('bootPack.imported'))
      setName('')
      setPicks({ video: null, score: null, poster: null, mark: null })
      await load()
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : String(err ?? ''))
    } finally {
      setImporting(false)
    }
  }, [load, name, picks, t])

  const handleUse = useCallback(async (id: string) => {
    try {
      await app.BootPackSetActive(id)
      message.success(t('bootPack.activated'))
      await load()
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : String(err ?? ''))
    }
  }, [load, t])

  const handleDelete = useCallback(async (id: string) => {
    try {
      await app.BootPackDelete(id)
      message.success(t('bootPack.deleted'))
      await load()
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : String(err ?? ''))
    }
  }, [load, t])

  const slotTags = useMemo(
    () => (p: BootPackMetaView) =>
      SLOT_KEYS.filter((s) => p.slots?.[s]).map((s) => (
        <Tag key={s}>{t(SLOT_LABEL_KEYS[s])}</Tag>
      )),
    [t],
  )

  return (
    <div className="settings-stack">
      <SettingsSection title={t('bootPack.title')} desc={t('bootPack.desc')} icon={<PlaySquareOutlined />}>
        <div className="ba-pack-grid" role="list">
          {packs.map((p) => (
            <div key={p.id} className="ba-pack-card" role="listitem" data-pack-id={p.id}>
              <div className="ba-pack-thumb">
                {p.slots?.poster ? (
                  <Image
                    src={packAsset(p.id, 'poster')}
                    alt=""
                    width={168}
                    height={96}
                    style={{ objectFit: 'cover' }}
                    preview={false}
                  />
                ) : (
                  <span className="ba-pack-thumb-empty">{t('bootPack.noPoster')}</span>
                )}
              </div>
              <div className="ba-pack-info">
                <div className="ba-pack-name">
                  <strong>{p.id === 'builtin' ? t('bootPack.builtin') : p.name}</strong>
                  {p.active && <Tag color="processing">{t('bootPack.inUse')}</Tag>}
                </div>
                <div className="ba-pack-slots">{slotTags(p)}</div>
                {p.id === 'builtin' && (
                  <Typography.Text type="secondary" className="ba-pack-desc">
                    {t('bootPack.builtinDesc')}
                  </Typography.Text>
                )}
                <Space className="ba-pack-actions" wrap>
                  {!p.active && (
                    <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => void handleUse(p.id)}>
                      {t('bootPack.use')}
                    </Button>
                  )}
                  <Button size="small" icon={<EyeOutlined />} onClick={() => setPreview(p)}>
                    {t('bootPack.preview')}
                  </Button>
                  {!p.builtin && (
                    <Popconfirm
                      title={t('bootPack.deleteConfirm')}
                      okText={t('common.confirm')}
                      cancelText={t('common.cancel')}
                      onConfirm={() => void handleDelete(p.id)}
                      disabled={p.active}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} disabled={p.active}>
                        {t('bootPack.delete')}
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              </div>
            </div>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection title={t('bootPack.importTitle')} desc={t('bootPack.importDesc')} icon={<UploadOutlined />}>
        <Space direction="vertical" className="ba-import-form" style={{ width: '100%' }} size="small">
          <label className="ba-import-row">
            <span className="ba-import-label">{t('bootPack.nameLabel')}</span>
            <Input
              value={name}
              maxLength={64}
              placeholder={t('bootPack.namePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {SLOT_KEYS.map((slot) => (
            <div key={slot} className="ba-import-row">
              <span className="ba-import-label">{t(SLOT_PICK_KEYS[slot])}</span>
              <Button size="small" onClick={() => void pickSlot(slot)}>
                {picks[slot]?.name ?? t('bootPack.notPicked')}
              </Button>
            </div>
          ))}
          <div>
            <Button
              type="primary"
              icon={<UploadOutlined />}
              loading={importing}
              disabled={!canImport}
              onClick={() => void handleImport()}
            >
              {t('bootPack.import')}
            </Button>
          </div>
        </Space>
      </SettingsSection>

      <Modal
        open={preview != null}
        title={preview ? t('bootPack.previewTitle', { name: preview.id === 'builtin' ? t('bootPack.builtin') : preview.name }) : ''}
        footer={null}
        onCancel={() => setPreview(null)}
        destroyOnHidden
        width={640}
      >
        {preview && (
          <Space direction="vertical" style={{ width: '100%' }} size="small">
            <video
              controls
              playsInline
              preload="metadata"
              style={{ width: '100%', aspectRatio: '16 / 9', background: 'transparent' }}
              src={packAsset(preview.id, 'video')}
              data-testid="boot-preview-video"
            />
            {preview.slots?.score && (
              <audio controls preload="metadata" style={{ width: '100%' }} src={packAsset(preview.id, 'score')} />
            )}
          </Space>
        )}
      </Modal>
    </div>
  )
}

export default BootAnimationPanel
