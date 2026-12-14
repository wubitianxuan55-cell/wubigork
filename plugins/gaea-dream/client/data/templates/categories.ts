// 由 scripts/gen-herdsman-templates.mjs 生成（模板类别表），勿手改。
// 来源：herdsman.exe embedded template library（.tmp/herdsman_templates.json）
// 瘦身 P3：类别表自 data/herdsmanTemplates.ts 分片至此，主文件 re-export 聚合。
import type { TemplateCategory } from '../imageTemplates'

export const HERDSMAN_CATEGORIES: TemplateCategory[] = [
  { id: "portrait", label: "人像摄影", icon: "📷" },
  { id: "poster", label: "海报视觉", icon: "📰" },
  { id: "product", label: "产品与静物", icon: "🧴" },
  { id: "hm-scene", label: "场景氛围", icon: "🏞" },
  { id: "creative", label: "创意实验", icon: "✨" },
  { id: "illustration", label: "插画艺术", icon: "🎨" },
  { id: "anime", label: "动漫二次元", icon: "🌸" },
  { id: "food", label: "美食摄影", icon: "🍜" },
  { id: "architecture", label: "建筑空间", icon: "🏛️" },
  { id: "fashion", label: "时尚潮流", icon: "👗" },
  { id: "game", label: "游戏美术", icon: "🎮" },
  { id: "ui", label: "UI 界面", icon: "🧩" },
]
