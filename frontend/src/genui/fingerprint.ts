// 内容指纹与状态 key。
import type { GenuiSpec } from "./vendor/client/spec.ts";

/** djb2 指纹（非安全哈希，仅用于状态/幂等键）。 */
export function fingerprint(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

/**
 * 构造交互状态 key：板块作用域 + 会话 + 消息/面板槽位 + 内容指纹。
 * 同一内容重放 → 同 key → 恢复状态；换内容 → 新 key → 干净起点。
 */
export function genuiStateKey(
  scope: "chat" | "office" | "wenxue",
  sessionKey: string,
  slot: string,
  content: string,
): string {
  return `genui:${scope}:${sessionKey}:${slot}:${fingerprint(content)}`;
}

/** 办公面板内容/交互 key（不绑定具体消息，面板原地更新）。 */
export function genuiPanelKey(scope: "office" | "wenxue", sessionKey: string, panelKey = "main"): string {
  return `genui:${scope}:panel:${sessionKey}:${panelKey}`;
}

const SCHEMA_IDENTITY_KEYS = new Set([
  "type", "id", "group", "name", "action", "groups", "field", "when", "enableWhen",
]);

/**
 * 交互结构签名：只记录组件类型、字段身份与条件/动作关系，不记录表格数据、图表值或
 * 文案。数据刷新沿用同一份表单状态；结构或字段变化则换 key，避免旧答案串到新表单。
 */
export function genuiInteractionSchemaKey(spec: GenuiSpec): string {
  const tokens: string[] = [];
  const walk = (value: unknown, depth: number): void => {
    if (depth > 12 || value === null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    const row = value as Record<string, unknown>;
    for (const [key, item] of Object.entries(row)) {
      if (SCHEMA_IDENTITY_KEYS.has(key)) {
        if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
          tokens.push(`${key}:${String(item)}`);
        } else if (Array.isArray(item)) {
          tokens.push(`${key}:[${item.filter((part) => typeof part === "string").join(",")}]`);
        }
      }
      if (item !== null && typeof item === "object") walk(item, depth + 1);
    }
  };
  walk(spec, 0);
  return fingerprint(tokens.sort().join("|"));
}

/** 面板交互状态 key：同一交互骨架内原地更新，结构变化时自动开新状态。 */
export function genuiPanelStateKey(
  scope: "office" | "wenxue",
  sessionKey: string,
  spec: GenuiSpec,
): string {
  return `${genuiPanelKey(scope, sessionKey)}:${genuiInteractionSchemaKey(spec)}`;
}
