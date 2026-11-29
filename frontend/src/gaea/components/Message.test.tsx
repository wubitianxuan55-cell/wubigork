// v4.26 子代理答复徽标：带 subagentRef 的 assistant 消息加「子代理」小徽标；
// 字段缺省（undefined）行为与现状完全一致（契约：store 稍后为 assistant item
// 追加可选字段 subagentRef?: string，渲染层已提前承接）。
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "./Toast";
import { render, fireEvent } from "@testing-library/react";
import { AssistantMessage } from "./Message";
import { LocaleProvider } from "../lib/i18n";
import type { Item } from "../lib/store";

const wrap = (node: React.ReactNode) => {
  // Message 走 useT；钉住 zh 让徽标断言用中文文案
  localStorage.setItem("gaea-lang", "zh");
  return <LocaleProvider>{node}</LocaleProvider>;
};

type AssistantItem = Extract<Item, { kind: "assistant" }>;

const assistant = (patch: Partial<AssistantItem> & { subagentRef?: string } = {}): AssistantItem =>
  ({ kind: "assistant", id: "a1", text: "子代理干完了", reasoning: "", streaming: false, ...patch });

describe("AssistantMessage subagentRef 徽标", () => {
  it("带 subagentRef：渲染「子代理」徽标，ref 全文进 title", () => {
    const view = render(wrap(<AssistantMessage item={assistant({ subagentRef: "sa_20260901_01" })} />));
    const badge = view.container.querySelector('[data-testid="subagent-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain("子代理");
    expect(badge?.getAttribute("title")).toContain("sa_20260901_01");
  });

  it("字段缺省：不渲染徽标，正文照常（现状不变）", () => {
    const view = render(wrap(<AssistantMessage item={assistant()} />));
    expect(view.container.querySelector('[data-testid="subagent-badge"]')).toBeNull();
    expect(view.container.textContent).toContain("子代理干完了");
  });

  it("正文不再渲染复制与沉淀技能按钮", () => {
    const view = render(wrap(<AssistantMessage item={assistant({ text: "普通回答" })} onRate={vi.fn(async () => undefined)} />));
    expect(view.queryByRole("button", { name: /copy|复制/i })).toBeNull();
    expect(view.queryByRole("button", { name: /save as skill|沉淀|技能/i })).toBeNull();
  });

  it("剩余消息操作使用零高度浮层，不制造正文下方空行", () => {
    const view = render(wrap(<AssistantMessage item={assistant({ text: "普通回答" })} onRate={vi.fn(async () => undefined)} />));
    const actions = view.getByTestId("assistant-message-actions");
    expect(actions.className).toContain("h-0");
    expect(actions.querySelector(".absolute")).not.toBeNull();
  });

  it("流式中不渲染消息操作（正文未定型）", () => {
    const view = render(wrap(<AssistantMessage item={assistant({ text: "进行中…", streaming: true })} />));
    expect(view.queryByTestId("assistant-message-actions")).toBeNull();
  });
});

describe("AssistantMessage 重新生成按钮（v4.232）", () => {
  it("canRegenerate：渲染按钮，点击按轮号回调", () => {
    const onRegenerateTurn = vi.fn();
    const view = render(wrap(
      <AssistantMessage item={assistant({ text: "可重发的回答" })} turnNo={2} canRegenerate onRegenerateTurn={onRegenerateTurn} />,
    ));
    const btn = view.getByRole("button", { name: /regenerate|重新生成/i });
    fireEvent.click(btn);
    expect(onRegenerateTurn).toHaveBeenCalledWith(2);
  });

  it("无资格（canRegenerate 缺省）：不渲染按钮", () => {
    const view = render(wrap(
      <AssistantMessage item={assistant({ text: "历史回答" })} turnNo={0} onRegenerateTurn={vi.fn()} />,
    ));
    expect(view.queryByRole("button", { name: /regenerate|重新生成/i })).toBeNull();
  });

  it("流式中不渲染（与消息操作同闸）", () => {
    const view = render(wrap(
      <AssistantMessage item={assistant({ text: "进行中…", streaming: true })} turnNo={0} canRegenerate onRegenerateTurn={vi.fn()} />,
    ));
    expect(view.queryByRole("button", { name: /regenerate|重新生成/i })).toBeNull();
  });
});

describe("AssistantMessage 回答反馈（v4.238 能力层；2026-11-29 起落库走注入回调）", () => {
  // 旧的 GaeaMemoryFeedback 事件绑定随记忆体系重建删除：组件只负责一次有效的
  // 乐观锁钮，落库由挂载方经 onRate 注入（包 1b「点踩 → 标记该记忆有问题」安家）。
  function rateSpy(ok: boolean) {
    return vi.fn(
      ok
        ? async () => undefined
        : async () => { throw new Error("库不可用"); },
    );
  }

  it("点 👍：按（up, 消息id, 正文）交给注入回调，按钮进已反馈态", async () => {
    const spy = rateSpy(true);
    const view = render(wrap(
      <AssistantMessage item={assistant({ id: "a9", text: "值得点赞的回答" })} onRate={spy} />,
    ));
    fireEvent.click(view.getByRole("button", { name: "有用" }));
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy).toHaveBeenCalledWith("up", "a9", "值得点赞的回答");
    // 已反馈：双钮禁用（一次有效）
    expect((view.getByRole("button", { name: "有用" }) as HTMLButtonElement).disabled).toBe(true);
    expect((view.getByRole("button", { name: "需改进" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("落库失败：回退可重试 + toast 可见", async () => {
    const spy = rateSpy(false);
    const view = render(wrap(
      <ToastProvider>
        <AssistantMessage item={assistant({ id: "a10", text: "回答" })} onRate={spy} />
      </ToastProvider>
    ));
    fireEvent.click(view.getByRole("button", { name: "需改进" }));
    await vi.waitFor(() => expect(view.getByText(/反馈失败/)).toBeTruthy());
    // 回退：按钮恢复可点
    expect((view.getByRole("button", { name: "需改进" }) as HTMLButtonElement).disabled).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("未传 onRate：不渲染反馈钮（挂载方没安家时入口不显示）", () => {
    const view = render(wrap(<AssistantMessage item={assistant({ text: "回答" })} />));
    expect(view.queryByRole("button", { name: "有用" })).toBeNull();
  });
});
