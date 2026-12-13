import { useEffect, useState } from 'react'

const BLOOM_TRIGGER_SELECTOR = '.dsh-bloom-trigger'
const SETTINGS_LAUNCHER_SELECTOR = '[data-slot="settings.launcher"] button[aria-haspopup="menu"]'

function isVisible(element: Element | null): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== 'hidden'
}

function findVisibleControl(pattern: RegExp): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(
    '[role="menuitem"], [role="tab"], button, [role="button"]',
  )
  for (const candidate of candidates) {
    if (!isVisible(candidate)) continue
    if (candidate.closest('.gbf-bloom-trigger')) continue
    if (pattern.test((candidate.textContent || '').trim())) return candidate
  }
  return null
}

async function waitForControl(pattern: RegExp, timeoutMs = 1600): Promise<HTMLElement | null> {
  const deadline = performance.now() + timeoutMs
  while (performance.now() < deadline) {
    const control = findVisibleControl(pattern)
    if (control) return control
    await new Promise((resolve) => window.setTimeout(resolve, 50))
  }
  return null
}

async function openBloomAppearance(): Promise<void> {
  const bloomSection = findVisibleControl(/^Bloom$/)
  if (bloomSection) {
    bloomSection.click()
    return
  }

  const launcher = document.querySelector<HTMLElement>(SETTINGS_LAUNCHER_SELECTOR)
  if (!launcher) return
  if (launcher.getAttribute('aria-expanded') !== 'true') launcher.click()

  const settingsEntry = await waitForControl(/^(设置|Settings)(?:$|Ctrl|Control|⌘)/)
  if (!settingsEntry) return
  settingsEntry.click()

  ;(await waitForControl(/^Bloom$/))?.click()
}

function BloomGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <ellipse cx="12" cy="7.4" rx="2.6" ry="4.6" />
      <ellipse cx="12" cy="7.4" rx="2.6" ry="4.6" transform="rotate(72 12 12)" />
      <ellipse cx="12" cy="7.4" rx="2.6" ry="4.6" transform="rotate(144 12 12)" />
      <ellipse cx="12" cy="7.4" rx="2.6" ry="4.6" transform="rotate(216 12 12)" />
      <ellipse cx="12" cy="7.4" rx="2.6" ry="4.6" transform="rotate(288 12 12)" />
      <circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function BloomFallbackButton() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const sync = () => {
      const nativeTrigger = document.querySelector(BLOOM_TRIGGER_SELECTOR)
      const bloomReady = Boolean(document.body.dataset.bloomVariant)
      const gaeaReady = Boolean(document.querySelector('[data-gaea-rail]'))
      setVisible(bloomReady && gaeaReady && !isVisible(nativeTrigger))
    }

    const observer = new MutationObserver(sync)
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'data-bloom-variant'],
    })
    window.addEventListener('resize', sync)
    sync()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', sync)
    }
  }, [])

  if (!visible) return null

  return (
    <>
      <style>{BLOOM_FALLBACK_CSS}</style>
      <button
        type="button"
        className="gbf-bloom-trigger"
        aria-label="Bloom 主题"
        title="Bloom 主题"
        onClick={() => void openBloomAppearance()}
      >
        <span className="gbf-bloom-mark" aria-hidden="true"><BloomGlyph /></span>
        <span>Bloom</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 4l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4"
            strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </>
  )
}

const BLOOM_FALLBACK_CSS = `
.gbf-bloom-trigger {
  position: fixed;
  z-index: 9000;
  top: 10px;
  right: max(84px, calc(env(safe-area-inset-right, 0px) + 84px));
  height: 32px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #f4f6f8) 88%, transparent);
  box-shadow:
    inset 0 0 0 .5px var(--dsw-alias-border-l2, rgb(0 0 0 / 12%)),
    0 7px 22px color-mix(in srgb, var(--dsw-alias-label-primary, #111) 8%, transparent);
  color: var(--dsw-alias-label-secondary, #5d646e);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
  font-size: 12px;
  font-weight: 520;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  backdrop-filter: blur(14px) saturate(118%);
  -webkit-backdrop-filter: blur(14px) saturate(118%);
  transition: color 160ms ease, background-color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
}
.gbf-bloom-trigger:hover {
  color: var(--dsw-alias-label-primary, #111);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #f4f6f8) 96%, transparent);
  box-shadow:
    inset 0 0 0 .5px color-mix(in srgb, var(--dsw-alias-state-business-primary, #2c7771) 32%, var(--dsw-alias-border-l2, rgb(0 0 0 / 12%))),
    0 9px 26px color-mix(in srgb, var(--dsw-alias-label-primary, #111) 11%, transparent);
  transform: translateY(-1px);
}
.gbf-bloom-trigger:active { transform: translateY(0) scale(.98); }
.gbf-bloom-trigger:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2c7771));
  outline-offset: 2px;
}
.gbf-bloom-mark {
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--dsw-alias-state-business-primary, #2c7771);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2c7771) 11%, transparent);
}
@media (max-width: 640px) {
  .gbf-bloom-trigger { right: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .gbf-bloom-trigger { transition: none; }
}
`
