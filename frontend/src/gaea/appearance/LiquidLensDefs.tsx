import React from 'react'

function lensChannelMap(channel: 'r' | 'g'): string {
  const vertical = channel === 'g'
  const color = (value: number) => vertical ? `rgb(0,${value},0)` : `rgb(${value},0,0)` // hex-exempt: 上游液态透镜位移映射表，主题无关
  const stops: [number, number][] = [
    [0, 232],
    [0.035, 160],
    [0.08, 128],
    [0.92, 128],
    [0.965, 96],
    [1, 24],
  ]
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><defs>',
    `<linearGradient id="r" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">`,
    stops.map(([offset, value]) => `<stop offset="${offset}" stop-color="${color(value)}"/>`).join(''),
    '</linearGradient></defs><rect width="128" height="128" fill="url(#r)"/></svg>',
  ].join('')
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const LENS_RED_MAP = lensChannelMap('r')
const LENS_GREEN_MAP = lensChannelMap('g')

/**
 * 液态玻璃透镜滤镜（SurfacePanel「液态玻璃」档的 --gaea-material-filter 消费
 * url("#gaea-liquid-lens")）。原 BloomSvgDefs 的雾光 mask 段已随氛围装饰层退役
 * （氛围归上游 dsh-bloom-theme 的 shell.overlay Decorations），透镜属 gaea 表面
 * 材质消费层自留。折射实现来自上游 bloom（MIT），色值映射表原样保留。
 */
const LiquidLensDefs: React.FC = () => (
  <svg
    width="0"
    height="0"
    aria-hidden="true"
    focusable="false"
    style={{ position: 'fixed', pointerEvents: 'none' }}
  >
    <defs>
      <filter
        id="gaea-liquid-lens"
        x="0%"
        y="0%"
        width="100%"
        height="100%"
        colorInterpolationFilters="sRGB"
        primitiveUnits="objectBoundingBox"
      >
        <feImage
          href={LENS_RED_MAP}
          xlinkHref={LENS_RED_MAP}
          width="1"
          height="1"
          preserveAspectRatio="none"
          result="r"
        />
        <feImage
          href={LENS_GREEN_MAP}
          xlinkHref={LENS_GREEN_MAP}
          width="1"
          height="1"
          preserveAspectRatio="none"
          result="g"
        />
        <feComposite in="r" in2="g" operator="arithmetic" k2="1" k3="1" result="lens" />
        <feComponentTransfer in="lens" result="neutral">
          <feFuncR type="linear" slope="1" intercept={String(0.5 - 128 / 255)} />
          <feFuncG type="linear" slope="1" intercept={String(0.5 - 128 / 255)} />
        </feComponentTransfer>
        <feDisplacementMap
          in="SourceGraphic"
          in2="neutral"
          scale="0.016"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
)

export default LiquidLensDefs
