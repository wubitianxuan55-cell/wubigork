/**
 * BootSplash — clean launch film plus a resolution-independent HUD.
 *
 * The MP4 contains scene motion only. Logo, brand copy, status and progress are DOM/CSS,
 * so they stay crisp at the window's native resolution instead of being compressed into
 * the video and rescaled. Assets resolve through the boot-pack plugin (/boot/* route):
 * the manifest names the active pack's files and the HUD clock (--bs-run) follows the
 * film's own duration, so any pack plays correctly.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { app } from '../gaea/lib/bridge'
import { useT } from '../gaea/lib/i18n'
import type { BootPackManifestView } from '../gaea/lib/types'
import { applyHudFrame } from './bootHud'
import './boot-splash.css'

const STATIC_SPLASH_ID = 'boot-splash'
const STATIC_HANDOFF_MS = 300
// Rewind lead before the baked voice line (manifest voiceAt) when autoplay was
// blocked, so the ritual always plays whole instead of starting mid-word.
const VOICE_LEAD_S = 0.15
const VIDEO_GUARD_MS = 7000
const EXIT_MS = 440
const SKIP_EXIT_MS = 240
// 注：不读 prefers-reduced-motion——开机成片是用户选定的品牌仪式，系统「关闭
// 动画」的辅助选项吞不掉它（本机实测关着动画，曾因此永远只出静态帧）。
// 想跳过的用户有 ESC / 跳过按钮；想静音的有声音开关。

// Builtin pack defaults; /boot/manifest.json refines these for the active pack.
const DEFAULT_ASSETS: BootPackManifestView = {
  video: '/boot/video.mp4',
  poster: '/boot/poster.jpg',
  mark: '/boot/mark.png',
  score: '/boot/score.wav',
  voiceAt: 2.0,
}

type AudioState = 'starting' | 'live' | 'blocked' | 'muted' | 'unavailable'

// 成片失败对用户表现为「开机动画被跳过」，必须可在 gaea.log 里取证
// （video onError / play 拒绝 / manifest 失败都落一条；非壳环境静默）。
const logBootDiag = (message: string): void => {
  try {
    void app.LogFrontendError(message).catch(() => {})
  } catch {
    /* 非壳环境（浏览器 dev/测试）无绑定 */
  }
}

const BootSplashSequence: React.FC<{ onGone: () => void }> = ({ onGone }) => {
  const t = useT()
  const [leaving, setLeaving] = useState(false)
  const [running, setRunning] = useState(false)
  const [runId, setRunId] = useState(0)
  const [audioState, setAudioState] = useState<AudioState>('starting')
  const [assets, setAssets] = useState<BootPackManifestView>(DEFAULT_ASSETS)

  const splashRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const scoreRef = useRef<HTMLAudioElement>(null)
  const soundRef = useRef<HTMLButtonElement>(null)
  const skipRef = useRef<HTMLButtonElement>(null)
  const started = useRef(false)
  const ending = useRef(false)
  const staticReleased = useRef(false)
  const exitTimer = useRef<number | null>(null)
  const guardTimer = useRef<number | null>(null)
  const staticTimer = useRef<number | null>(null)

  // Resolve the active boot pack before the film loads; failure keeps builtin.
  useEffect(() => {
    let alive = true
    fetch('/boot/manifest.json')
      .then((res) => {
        if (!res.ok) return Promise.reject(new Error(String(res.status)))
        return res.json() as Promise<BootPackManifestView>
      })
      .then((data) => {
        if (alive && data && typeof data.video === 'string') setAssets(data)
      })
      .catch((err: unknown) => {
        if (alive) logBootDiag(`[boot] manifest fetch failed: ${err instanceof Error ? err.message : String(err)}`)
      })
    return () => {
      alive = false
    }
  }, [])

  // 起播前先刮一帧 0% 态（logo/进度条按曲线应隐形），避免 JS 兜底可见态抢在
  // 成片之前出现——「先 logo 后动画」的抢跑序就是这里没刮干净。
  useEffect(() => {
    const splash = splashRef.current
    if (splash) applyHudFrame(splash, 0)
  }, [])

  // HUD 时长口径：成片自身的 duration（任意包长都用同一套曲线按比例刮扫）。
  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return
    splashRef.current?.style.setProperty('--bs-run', `${Math.round(video.duration * 1000)}ms`)
  }, [])

  // HUD 与成片构造上同源：rAF 逐帧 + timeupdate 兜底，把成片时间喂给
  // bootHud.applyHudFrame 直写内联样式。媒体钟与合成器钟在锁屏/遮挡节流下会
  // 分叉（CSS 动画曾整体冻在 0% 隐形），同源刮扫后任何环境都不再可能错拍。
  useEffect(() => {
    if (!running) return
    const video = videoRef.current
    const splash = splashRef.current
    if (!video || !splash) return
    const scrub = (): void => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 6.041667
      applyHudFrame(splash, video.currentTime / duration)
    }
    scrub()
    let raf = 0
    const loop = (): void => {
      scrub()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    video.addEventListener('timeupdate', scrub)
    return () => {
      cancelAnimationFrame(raf)
      video.removeEventListener('timeupdate', scrub)
    }
  }, [running])

  const releaseStatic = useCallback(() => {
    if (staticReleased.current) return
    staticReleased.current = true
    const staticSplash = document.getElementById(STATIC_SPLASH_ID)
    if (!staticSplash) return
    staticSplash.classList.add('is-handing-off')
    staticTimer.current = window.setTimeout(() => staticSplash.remove(), STATIC_HANDOFF_MS)
  }, [])

  const clearTimers = useCallback(() => {
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current)
    if (guardTimer.current !== null) window.clearTimeout(guardTimer.current)
    exitTimer.current = null
    guardTimer.current = null
  }, [])

  const finish = useCallback(
    (skipped: boolean) => {
      if (ending.current) return
      ending.current = true
      clearTimers()
      videoRef.current?.pause()
      const score = scoreRef.current
      if (score) {
        score.pause()
        score.currentTime = 0
      }
      releaseStatic()
      setLeaving(true)
      const delay = skipped ? SKIP_EXIT_MS : EXIT_MS
      exitTimer.current = window.setTimeout(onGone, delay)
    },
    [clearTimers, onGone, releaseStatic],
  )

  // The score is cut against the picture, so it always follows the video clock.
  // Resuming after an autoplay block rewinds to just before the pack's voice
  // anchor (if it declares one) instead of landing mid-word.
  const playScore = useCallback(async () => {
    const score = scoreRef.current
    const video = videoRef.current
    if (!score || ending.current) return
    const videoTime = video?.currentTime ?? 0
    const voiceAt = assets.voiceAt
    const resumeAt = voiceAt != null ? Math.max(0, voiceAt - VOICE_LEAD_S) : videoTime
    score.currentTime = Math.min(videoTime, resumeAt)
    score.muted = false
    score.volume = 1
    setAudioState('starting')
    try {
      await score.play()
      setAudioState('live')
    } catch {
      logBootDiag('[boot] score.play() rejected (autoplay blocked)')
      setAudioState('blocked')
    }
  }, [assets.voiceAt])

  const beginSequence = useCallback(() => {
    const video = videoRef.current
    if (!video || started.current || ending.current) return
    started.current = true
    setAudioState('starting')
    setRunId((id) => id + 1)
    setRunning(false)
    // Guard = the film's own length plus slack; metadata is already available
    // at canplay, unknown durations keep the fixed fallback.
    const durationMs = Number.isFinite(video.duration) ? video.duration * 1000 : 0
    const guardMs = Math.max(VIDEO_GUARD_MS, Math.round(durationMs) + 1200)
    guardTimer.current = window.setTimeout(() => finish(false), guardMs)
    video.currentTime = 0
    video.muted = true
    void video
      .play()
      .then(() => {
        if (ending.current) return
        setRunning(true)
        void playScore()
      })
      .catch((err: unknown) => {
        logBootDiag(`[boot] video.play() rejected: ${err instanceof Error ? err.message : String(err)}`)
        setAudioState('unavailable')
        finish(true)
      })
  }, [finish, playScore])

  const handleCanPlay = useCallback(() => {
    releaseStatic()
    beginSequence()
  }, [beginSequence, releaseStatic])

  const toggleSound = useCallback(() => {
    const score = scoreRef.current
    if (!score || ending.current || audioState === 'unavailable') return

    if (audioState === 'blocked' || audioState === 'starting') {
      void playScore()
      return
    }

    if (score.muted) {
      score.muted = false
      setAudioState('live')
      return
    }

    score.muted = true
    setAudioState('muted')
  }, [audioState, playScore])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        finish(true)
        return
      }
      if (event.key !== 'Tab') return

      const controls = [soundRef.current, skipRef.current].filter(
        (node): node is HTMLButtonElement => Boolean(node),
      )
      if (controls.length === 0) return
      event.preventDefault()
      event.stopPropagation()
      const current = controls.indexOf(document.activeElement as HTMLButtonElement)
      const direction = event.shiftKey ? -1 : 1
      const next =
        current < 0 ? controls[0] : controls[(current + direction + controls.length) % controls.length]
      next.focus({ preventScroll: true })
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [finish])

  useEffect(() => () => clearTimers(), [clearTimers])

  const audioText =
    audioState === 'live'
      ? 'AUDIO'
      : audioState === 'muted'
        ? 'MUTED'
        : audioState === 'blocked' || audioState === 'starting'
          ? 'PLAY'
          : 'SILENT'
  const soundLabel = audioState === 'live' ? t('boot.soundOn') : t('boot.soundOff')

  return (
    <div
      ref={splashRef}
      className={`bs-splash${leaving ? ' is-leaving' : ''}`}
      data-audio-state={audioState}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bs-brand"
      aria-describedby="bs-status"
      aria-label={t('boot.loading')}
      data-testid="boot-splash"
    >
      <video
        ref={videoRef}
        className="bs-film"
        src={assets.video}
        poster={assets.poster}
        preload="auto"
        muted
        playsInline
        aria-hidden="true"
        tabIndex={-1}
        data-testid="boot-video"
        onCanPlay={handleCanPlay}
        onLoadedMetadata={handleLoadedMetadata}
        onPlaying={releaseStatic}
        onEnded={() => finish(false)}
        onError={() => {
          const el = videoRef.current
          logBootDiag(
            `[boot] video error: readyState=${el?.readyState} networkState=${el?.networkState} src=${el?.src}`,
          )
          setAudioState('unavailable')
          finish(true)
        }}
      />
      <audio
        ref={scoreRef}
        className="bs-score"
        src={assets.score}
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="boot-score"
      />

      <div
        key={runId}
        className={`bs-overlay${running ? ' is-running' : ''}`}
        aria-hidden="true"
        data-testid="boot-overlay"
      >
        <div className="bs-shade bs-shade--top" />
        <div className="bs-shade bs-shade--bottom" />
        <div className="bs-brand-glow" />

        <div className="bs-lock">
          <img src={assets.mark} alt="" draggable={false} />
          <i />
          <span>GAEA</span>
        </div>

        <div className="bs-emblem">
          <span className="bs-orbit" />
          <img src={assets.mark} alt="" draggable={false} data-testid="boot-mark" />
        </div>
        <div className="bs-word">GAEA</div>

        <div className="bs-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100}>
          <div className="bs-progress-track">
            <div className="bs-progress-fill" />
            <span className="bs-progress-head" />
          </div>
        </div>
        <div className="bs-status">{t('boot.stepCore')}</div>
      </div>

      <h1 id="bs-brand" className="bs-sr-only">
        GAEA
      </h1>
      <div id="bs-status" className="bs-sr-only" role="status" aria-live="polite">
        {t('boot.stepCore')}
      </div>

      <div className="bs-utility">
        <button
          ref={soundRef}
          type="button"
          className={`bs-audio is-${audioState}`}
          onClick={toggleSound}
          aria-pressed={audioState === 'live'}
          aria-label={soundLabel}
          disabled={audioState === 'unavailable'}
        >
          <span className="bs-audio-bars" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>{audioText}</span>
        </button>
        <button
          ref={skipRef}
          type="button"
          className="bs-skip"
          onClick={() => finish(true)}
          aria-label={`${t('boot.skip')} (ESC)`}
        >
          <kbd>ESC</kbd>
          <span>{t('boot.skip')}</span>
        </button>
      </div>
    </div>
  )
}

const BootSplash: React.FC = () => {
  const [gone, setGone] = useState(false)
  const onGone = useCallback(() => setGone(true), [])
  return gone ? null : <BootSplashSequence onGone={onGone} />
}

export default BootSplash
