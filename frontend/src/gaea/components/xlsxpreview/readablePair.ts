// 表格单元格「文件自带色」的可读性调和（深色模式根修 2026-12-03）。
//
// Why：xlsx 单元格与条件格式常只给 fill 不给 fontColor（表头底色、斑马纹、
// 高亮列），或只给 fontColor 不给 fill（红字负数、批注强调）。此前未给的一侧
// 直接继承主题（text-fg / 透明底）：浅色主题下恰好可读；深色主题下 text-fg
// 是浅色——浅字落文件的浅底上（或文件深字落深底上）整格隐形。
//
// How：按 sRGB 亮度补齐缺失一侧，补出的颜色用主题无关的中性常量，使「底↔字」
// 对比与主题解耦（背景来自文件时文字必须对比文件底色，而不是对比主题）。
// 成对给定视为文件完整意图，原样透传不调和。

const DARK_TEXT = "#111111"; // hex-exempt 主题无关对比常量（落浅底上的字）
const LIGHT_TEXT = "#f5f5f5"; // hex-exempt 主题无关对比常量（落深底上的字）
const LIGHT_BG = "#ffffff"; // hex-exempt 主题无关对比常量（给深字配的底）
const DARK_BG = "#1e1e1e"; // hex-exempt 主题无关对比常量（给浅字配的底）

const HEX6 = /^[0-9a-fA-F]{6}$/;

// sRGB 快速感知亮度（0~1）：伽马未展开的加权近似，只用于阈值判定足够。
export function srgbLuminance(hex6: string): number {
  const m = HEX6.exec(hex6);
  if (!m) return 0.5;
  const r = parseInt(hex6.slice(0, 2), 16) / 255;
  const g = parseInt(hex6.slice(2, 4), 16) / 255;
  const b = parseInt(hex6.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface ReadablePair {
  background?: string;
  color?: string;
}

// readablePair 调和文件自带的 (fill, fontColor)：
//   - 两者都给 → 原样透传（文件自配对）；
//   - 只给 fill → 底用文件色，字按底亮度取黑/白中性；
//   - 只给 fontColor → 字用文件色，底按字亮度取白/黑中性；
//   - 都没有 → 空对象（回退主题 text-fg / 透明底，行为不变）。
// 非法 hex（非 6 位）按缺省处理，不透传脏值。
export function readablePair(fill?: string, fontColor?: string): ReadablePair {
  const f = fill && HEX6.test(fill) ? fill : undefined;
  const c = fontColor && HEX6.test(fontColor) ? fontColor : undefined;
  if (f && c) return { background: `#${f}`, color: `#${c}` };
  if (f) {
    return srgbLuminance(f) >= 0.5
      ? { background: `#${f}`, color: DARK_TEXT }
      : { background: `#${f}`, color: LIGHT_TEXT };
  }
  if (c) {
    return srgbLuminance(c) >= 0.5
      ? { color: `#${c}`, background: DARK_BG }
      : { color: `#${c}`, background: LIGHT_BG };
  }
  return {};
}
