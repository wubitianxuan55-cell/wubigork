/** 单次 UI 操作允许随消息回传的字符预算（不是 token 预算）。 */
export const GENUI_ACTION_MAX_CHARS = 16_000;

export interface GenuiActionEnvelope {
  readonly ok: true;
  readonly raw: string;
  readonly display: string;
}

export interface GenuiActionEnvelopeError {
  readonly ok: false;
  readonly error: string;
  readonly size: number;
}

/** 构造动作消息；超限时诚实拒绝，绝不截断 JSON 造成半截表单。 */
export function buildGenuiActionEnvelope(
  action: string,
  payload: Record<string, unknown>,
): GenuiActionEnvelope | GenuiActionEnvelopeError {
  let raw: string;
  try {
    raw = `[genui-action] ${JSON.stringify({ action, payload })}`;
  } catch (error) {
    return {
      ok: false,
      error: `UI 操作数据无法序列化：${error instanceof Error ? error.message : String(error)}`,
      size: 0,
    };
  }
  if (raw.length > GENUI_ACTION_MAX_CHARS) {
    return {
      ok: false,
      error: `UI 操作数据过大（${raw.length} 字，上限 ${GENUI_ACTION_MAX_CHARS}），未发送；请拆分表单或减少附件内容。`,
      size: raw.length,
    };
  }
  return {
    ok: true,
    raw,
    display: `（UI 操作）${action}`.slice(0, 80),
  };
}
