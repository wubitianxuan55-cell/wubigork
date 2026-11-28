// OfficeDocsPanel.test.tsx — 办公记忆库「文档」页的行为守卫。
// mock 方式沿用原 OfficeMemoryLibrary.test.tsx：外层包 LocaleProvider（共享 DocEditor 的
// 编辑 / 保存 / 取消走 useT）。本组件纯展示、不碰 bridge，所以这里不需要 mock app。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { OfficeDocsPanel, type HubDocEntry, type OfficeDocsPanelProps } from "./OfficeDocsPanel";
import { LocaleProvider } from "../../gaea/lib/i18n";

const wrap = (node: ReactNode) => <LocaleProvider>{node}</LocaleProvider>;

const DOCS: HubDocEntry[] = [
  { id: "REASONIX.md", title: "REASONIX.md", scope: "project", body: "# gaea project memory\n\n- prefers concise replies" },
  { id: "~/.config/gaea/REASONIX.md", title: "REASONIX.md", scope: "user", body: "# User memory\n\nAlways respond in 中文." },
];
// 第一个作用域（local）的路径不在 DOCS 里：默认目标与「保存至」提示才不会被文档卡片头挡住。
const SCOPES = [
  { scope: "local", path: "REASONIX.local.md" },
  { scope: "user", path: "~/.config/gaea/REASONIX.md" },
  { scope: "project", path: "REASONIX.md" },
];

function mount(over: Partial<OfficeDocsPanelProps> = {}) {
  const onSaveDoc = vi.fn(async (_path: string, _body: string) => {});
  const onRemember = vi.fn(async (_scope: string, _note: string) => {});
  const props: OfficeDocsPanelProps = { docs: DOCS, loading: false, scopes: SCOPES, onSaveDoc, onRemember, ...over };
  const view = render(wrap(<OfficeDocsPanel {...props} />));
  return { ...view, onSaveDoc, onRemember };
}

/** DocEditor 的一张文档卡：按路径（卡片头的 title 属性）定位。 */
function cardOf(path: string): HTMLElement {
  return screen.getByTitle(path).closest(".rounded-lg") as HTMLElement;
}

function noteInput(): HTMLInputElement {
  return screen.getByRole("textbox", { name: "记住…" }) as HTMLInputElement;
}

function addButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: /添加/ }) as HTMLButtonElement;
}

describe("OfficeDocsPanel 文档", () => {
  beforeEach(() => {
    // LocaleProvider 默认跟随 localStorage（gaea-lang）；en 字典是异步 chunk，不钉成 zh
    // 的话 DocEditor 的按钮文案会中途从中文翻成英文（仓内既有机检踩过的同一坑）。
    localStorage.setItem("gaea-lang", "zh");
  });
  afterEach(() => {
    localStorage.removeItem("gaea-lang");
  });

  it("四态互斥：加载中 / 失败（原因 + 重试）/ 空（提示 + 可快捷添加）", () => {
    // 加载中：只有「加载中…」，不带旧数据也不带错误
    const loading = mount({ loading: true, error: "上一轮的错误" });
    expect(screen.getByText("加载中…")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("REASONIX.md")).toBeNull();
    loading.unmount();

    // 失败：显示挂载方给的 error 原文 + 重试；重试只是把 onRetry 交给挂载方
    const onRetry = vi.fn();
    const failed = mount({ docs: [], error: "读取文档失败：磁盘不可读", onRetry });
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("读取文档失败：磁盘不可读");
    expect(screen.queryByText(/暂无文档/)).toBeNull();
    expect(screen.queryByPlaceholderText("记住…")).toBeNull();
    fireEvent.click(within(alert).getByRole("button", { name: /重试/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    failed.unmount();

    // 没给 onRetry：重试钮仍在但禁用（不摆一个点了没反应的钮）
    const bare = mount({ docs: [], error: "读取文档失败" });
    expect((within(screen.getByRole("alert")).getByRole("button", { name: /重试/ }) as HTMLButtonElement).disabled).toBe(true);
    bare.unmount();

    // 空：给一句有用的提示，快捷添加照样可用，且不算错误
    const empty = mount({ docs: [] });
    expect(screen.getByText(/暂无文档 — 上方快速添加一条/)).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "保存到哪里" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    empty.unmount();
  });

  it("渲染文档列表：作用域徽标 + 路径 + 正文（沿用共享 DocEditor）", () => {
    mount();
    const project = cardOf("REASONIX.md");
    expect(within(project).getByText("REASONIX.md")).toBeTruthy();
    expect(within(project).getByText("project")).toBeTruthy();
    expect(within(project).getByText(/prefers concise replies/)).toBeTruthy();
    const user = cardOf("~/.config/gaea/REASONIX.md");
    expect(within(user).getByText("user")).toBeTruthy();
    expect(within(user).getByText(/Always respond in 中文\./)).toBeTruthy();
  });

  it("编辑并保存：onSaveDoc(路径, 改后的正文) → 成功后收起编辑器并 onChanged", async () => {
    const onChanged = vi.fn();
    const { onSaveDoc } = mount({ onChanged });
    const card = cardOf("REASONIX.md");
    fireEvent.click(within(card).getByRole("button", { name: /编辑/ }));
    const editor = within(card).getByRole("textbox") as HTMLTextAreaElement;
    expect(editor.value).toBe(DOCS[0].body);
    const next = "# gaea project memory\n\n- prefers tables";
    fireEvent.change(editor, { target: { value: next } });
    fireEvent.click(within(card).getByRole("button", { name: /^保存$/ }));
    await waitFor(() => expect(onSaveDoc).toHaveBeenCalledWith("REASONIX.md", next));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(card).queryByRole("textbox")).toBeNull());
  });

  it("写操作期间 busy：文档保存与快捷添加互相禁用（两者写同一批文档），结束后恢复", async () => {
    let finish: () => void = () => {};
    const onSaveDoc = vi.fn(
      (_path: string, _body: string) => new Promise<void>((resolve) => { finish = resolve; }),
    );
    const onRemember = vi.fn(async (_scope: string, _note: string) => {});
    mount({ onSaveDoc, onRemember });
    const card = cardOf("REASONIX.md");
    fireEvent.click(within(card).getByRole("button", { name: /编辑/ }));
    fireEvent.change(noteInput(), { target: { value: "一条备注" } });
    expect(addButton().disabled).toBe(false);
    fireEvent.click(within(card).getByRole("button", { name: /^保存$/ }));
    expect(onSaveDoc).toHaveBeenCalledTimes(1);
    // 保存 / 取消禁用
    expect((within(card).getByRole("button", { name: /^保存$/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(card).getByRole("button", { name: /^取消$/ }) as HTMLButtonElement).disabled).toBe(true);
    // 快捷添加同时禁用；Enter 也不提交
    expect(addButton().disabled).toBe(true);
    fireEvent.keyDown(noteInput(), { key: "Enter" });
    expect(onRemember).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(within(card).queryByRole("textbox")).toBeNull());
    await waitFor(() => expect(addButton().disabled).toBe(false));
  });

  it("快捷添加期间 busy：「添加」禁用、Enter 不重复提交，文档编辑器的保存 / 取消禁用", async () => {
    let finish: () => void = () => {};
    const onRemember = vi.fn(
      (_scope: string, _note: string) => new Promise<void>((resolve) => { finish = resolve; }),
    );
    mount({ onRemember });
    const card = cardOf("REASONIX.md");
    fireEvent.click(within(card).getByRole("button", { name: /编辑/ }));
    fireEvent.change(noteInput(), { target: { value: "一条备注" } });
    fireEvent.click(addButton());
    expect(onRemember).toHaveBeenCalledTimes(1);
    expect(addButton().disabled).toBe(true);
    fireEvent.keyDown(noteInput(), { key: "Enter" });
    expect(onRemember).toHaveBeenCalledTimes(1);
    expect((within(card).getByRole("button", { name: /^保存$/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(card).getByRole("button", { name: /^取消$/ }) as HTMLButtonElement).disabled).toBe(true);
    finish();
    await waitFor(() => expect(noteInput().value).toBe(""));
    await waitFor(() => expect((within(card).getByRole("button", { name: /^保存$/ }) as HTMLButtonElement).disabled).toBe(false));
  });

  it("保存失败：草稿留在编辑器里、失败原因可见、busy 复位、不报 onChanged", async () => {
    const onSaveDoc = vi.fn(async (_path: string, _body: string) => {
      throw new Error("磁盘只读");
    });
    const onChanged = vi.fn();
    const { container } = mount({ onSaveDoc, onChanged });
    const card = cardOf("REASONIX.md");
    fireEvent.click(within(card).getByRole("button", { name: /编辑/ }));
    fireEvent.change(within(card).getByRole("textbox"), { target: { value: "改过的正文" } });
    fireEvent.click(within(card).getByRole("button", { name: /^保存$/ }));
    const alert = await within(container).findByRole("alert");
    expect(alert.textContent).toContain("保存文档失败：磁盘只读");
    expect((within(card).getByRole("textbox") as HTMLTextAreaElement).value).toBe("改过的正文");
    expect((within(card).getByRole("button", { name: /^保存$/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("快捷添加：选作用域 → onRemember(作用域, 去首尾空白的备注) → 清空输入并 onChanged", async () => {
    const onChanged = vi.fn();
    const { onRemember } = mount({ onChanged });
    fireEvent.change(screen.getByRole("combobox", { name: "保存到哪里" }), { target: { value: "project" } });
    fireEvent.change(noteInput(), { target: { value: "  用表格回复  " } });
    fireEvent.click(addButton());
    await waitFor(() => expect(onRemember).toHaveBeenCalledWith("project", "用表格回复"));
    await waitFor(() => expect(noteInput().value).toBe(""));
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("快捷添加：不选作用域时落到第一个可写目标；Enter 等同点「添加」；纯空白不提交", async () => {
    const { onRemember } = mount();
    expect((screen.getByRole("combobox", { name: "保存到哪里" }) as HTMLSelectElement).value).toBe("local");
    fireEvent.change(noteInput(), { target: { value: "   " } });
    expect(addButton().disabled).toBe(true);
    fireEvent.keyDown(noteInput(), { key: "Enter" });
    expect(onRemember).not.toHaveBeenCalled();
    fireEvent.change(noteInput(), { target: { value: "喜欢简洁" } });
    fireEvent.keyDown(noteInput(), { key: "Enter" });
    await waitFor(() => expect(onRemember).toHaveBeenCalledWith("local", "喜欢简洁"));
  });

  it("「保存至」提示跟随所选作用域的路径", () => {
    mount();
    const hint = () => within(screen.getByText("保存至:").parentElement as HTMLElement);
    expect(hint().getByText("REASONIX.local.md")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "保存到哪里" }), { target: { value: "project" } });
    expect(hint().getByText("REASONIX.md")).toBeTruthy();
  });

  it("快捷添加失败：输入保留、失败原因可见、不报 onChanged", async () => {
    const onRemember = vi.fn(async (_scope: string, _note: string) => {
      throw new Error("scope not writable");
    });
    const onChanged = vi.fn();
    const { container } = mount({ onRemember, onChanged });
    fireEvent.change(noteInput(), { target: { value: "一条备注" } });
    fireEvent.click(addButton());
    const alert = await within(container).findByRole("alert");
    expect(alert.textContent).toContain("保存记忆失败：scope not writable");
    expect(noteInput().value).toBe("一条备注");
    expect(addButton().disabled).toBe(false);
    expect(onChanged).not.toHaveBeenCalled();
  });
});
