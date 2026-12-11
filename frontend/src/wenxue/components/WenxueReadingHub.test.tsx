import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { WenxueReadingHub } from "./WenxueReadingHub";
import { saveExportBlob } from "../lib/saveFile";

// 数据面 mock：定稿目录两章（序号排序 + 0 号无序章），验目录导航/阅读窗/翻章。
const finals: Record<string, string> = {
  "定稿/001-雨夜.md": "# 第一章 雨夜\n\n雨夜。巷口的路灯忽明忽暗。",
  "定稿/002-追查.md": "# 第二章 追查\n\n清晨，废料站的证物。",
  "定稿/序章.md": "# 序章\n\n一切开始之前。",
};

vi.mock("../lib/bridge", () => ({
  app: {
    ListDir: vi.fn(async (rel: string) => {
      if (rel === "") return [{ name: "定稿", isDir: true, size: 0 }];
      return Object.keys(finals).map((p) => ({ name: p.split("/")[1], isDir: false, size: finals[p].length }));
    }),
    GaeaReadTextFile: vi.fn(async (rel: string) => ({
      path: rel, text: finals[rel], size: finals[rel].length,
      mtimeMs: 1000, encoding: "utf-8", eol: "LF",
    })),
    // LAN 手机阅读（2026-12-11）：静态应答即可——组件启停吃 Start/Stop 返回
    // 值，不复查 Status。
    WenxueLanReaderStatus: vi.fn(async () => ({
      running: false, book: "", port: "", token: "", urls: [], qr: "",
    })),
    WenxueLanReaderStart: vi.fn(async () => ({
      running: true, book: "测试书", port: "18130", token: "tok",
      urls: ["http://192.168.1.5:18130/r/tok/"], qr: "data:image/png;base64,QQ==",
    })),
    WenxueLanReaderStop: vi.fn(async () => {}),
  },
}));

vi.mock("../lib/saveFile", () => ({
  saveExportBlob: vi.fn(async () => true),
}));

describe("WenxueReadingHub", () => {
  // 排版偏好走 localStorage，先清防用例间串味。
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(saveExportBlob).mockClear();
  });

  it("依据定稿目录生成导航（序章在前，章号升序）并渲染首章阅读窗", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => expect(screen.getByTestId("wenxue-reading-item-1")).toBeTruthy());
    // 导航序：序章（无编号=0 在前）→ 1 → 2
    const container = document.querySelector('[data-testid="wenxue-reading-hub"]')!;
    const order = Array.from(container.querySelectorAll("[data-testid^='wenxue-reading-item-']"))
      .map((n) => n.getAttribute("data-testid"));
    expect(order).toEqual(["wenxue-reading-item-序章.md", "wenxue-reading-item-1", "wenxue-reading-item-2"]);
    // 首章（序章）自动选中的阅读窗（Markdown 异步渲染）
    await waitFor(() => expect(screen.getByText("一切开始之前。")).toBeTruthy());
    expect(screen.getByText(/定稿 · 3 章/)).toBeTruthy();
  });

  it("点目录条目切换章节，翻章按钮按序移动", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => expect(screen.getByTestId("wenxue-reading-item-2")).toBeTruthy());
    fireEvent.click(screen.getByTestId("wenxue-reading-item-2"));
    await waitFor(() => expect(screen.getByText("清晨，废料站的证物。")).toBeTruthy());
    // 第二章「下一章」禁用（末章）
    const nextBtn = screen.getByLabelText("下一章") as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("上一章") as HTMLButtonElement);
    await waitFor(() => expect(screen.getByText("雨夜。巷口的路灯忽明忽暗。")).toBeTruthy());
  });

  it("字号、行距滑动与字体切换生效（排版偏好）", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    fireEvent.click(screen.getByLabelText("阅读设置"));
    expect(screen.getByRole("dialog", { name: "阅读设置" })).toBeTruthy();
    // 字号滑动：14–24 步进 1，数值即时展示。
    const slider = screen.getByLabelText("正文字号") as HTMLInputElement;
    expect(slider.min).toBe("14");
    expect(slider.max).toBe("24");
    fireEvent.change(slider, { target: { value: "19" } });
    expect(screen.getByTitle("当前 19px")).toBeTruthy();
    const prose = document.querySelector<HTMLElement>(".wx-reading-prose")!;
    expect(prose.style.getPropertyValue("--wx-reading-size")).toBe("19px");
    // 行距独立可调，正文立即应用。
    const leading = screen.getByLabelText("正文行距") as HTMLInputElement;
    fireEvent.change(leading, { target: { value: "2.04" } });
    expect(screen.getByTitle("当前行距 2.04")).toBeTruthy();
    expect(prose.style.getPropertyValue("--wx-reading-leading")).toBe("2.04");
    // 版心宽度独立控制正文行长。
    fireEvent.change(screen.getByLabelText("正文版心宽度"), { target: { value: "36" } });
    expect(screen.getByTitle("当前版心 36em")).toBeTruthy();
    expect(prose.style.getPropertyValue("--wx-reading-measure")).toBe("36em");
    // 字体切换：选中楷体后 prose 注入对应字体栈。
    fireEvent.change(screen.getByLabelText("正文字体"), { target: { value: "kai" } });
    expect(prose.style.getPropertyValue("--wx-reading-font")).toContain("KaiTi");
    // 偏好持久化进 localStorage（跨重启保留）。
    const saved = JSON.parse(localStorage.getItem("gaea.wenxue.reading.prefs") ?? "{}");
    expect(saved.fontSize).toBe(19);
    expect(saved.fontKey).toBe("kai");
    expect(saved.lineHeight).toBe(2.04);
    expect(saved.lineWidth).toBe(36);
  });

  it("章内导航放在按需展开的阅读侧栏，不长期占用正文宽度", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    expect(screen.queryByRole("complementary", { name: "阅读辅助" })).toBeNull();
    fireEvent.click(screen.getByLabelText("章内导航"));
    expect(screen.getByRole("complementary", { name: "阅读辅助" })).toBeTruthy();
    fireEvent.click(screen.getByLabelText("关闭阅读导航"));
    expect(screen.queryByRole("complementary", { name: "阅读辅助" })).toBeNull();
  });

  it("桌面目录可隐藏，并把状态写入阅读偏好", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    const hub = screen.getByTestId("wenxue-reading-hub");
    expect(hub.className).not.toContain("is-toc-collapsed");

    fireEvent.click(screen.getByLabelText("显示或隐藏目录"));
    expect(hub.className).toContain("is-toc-collapsed");
    expect(JSON.parse(localStorage.getItem("gaea.wenxue.reading.prefs") ?? "{}").hideToc).toBe(true);

    fireEvent.click(screen.getByLabelText("显示或隐藏目录"));
    expect(hub.className).not.toContain("is-toc-collapsed");
  });

  it("阅读背景可切换并持久化", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    fireEvent.click(screen.getByLabelText("阅读设置"));
    fireEvent.click(screen.getByRole("radio", { name: "纸白" }));
    const hub = screen.getByTestId("wenxue-reading-hub");
    expect(hub.getAttribute("data-reading-surface")).toBe("paper");
    expect(JSON.parse(localStorage.getItem("gaea.wenxue.reading.prefs") ?? "{}").background).toBe("paper");
  });

  it("批量选择章节后按目录顺序合并导出 TXT", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    fireEvent.click(screen.getByText("批量导出"));
    fireEvent.click(screen.getByTestId("wenxue-reading-item-序章.md"));
    fireEvent.click(screen.getByTestId("wenxue-reading-item-1"));
    expect(screen.getByTestId("wenxue-reading-item-序章.md").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("wenxue-reading-item-1").getAttribute("aria-selected")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: /TXT/ }));
    await waitFor(() => expect(saveExportBlob).toHaveBeenCalledTimes(1));
    const [blob, name] = vi.mocked(saveExportBlob).mock.calls[0];
    expect(name).toBe("当前作品-2章.txt");
    const text = await (blob as Blob).text();
    expect(text).toContain("一切开始之前。");
    expect(text).toContain("雨夜。巷口的路灯忽明忽暗。");
    expect(text.indexOf("一切开始之前。")).toBeLessThan(text.indexOf("雨夜。巷口的路灯忽明忽暗。"));
    await waitFor(() => expect(screen.getByText(/已按章节顺序导出 2 章/)).toBeTruthy());
  });

  it("记住最后阅读章节，重开阅读页自动续读", async () => {
    const first = render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-2"));
    fireEvent.click(screen.getByTestId("wenxue-reading-item-2"));
    await waitFor(() => expect(screen.getByText("清晨，废料站的证物。")).toBeTruthy());
    first.unmount();

    render(<WenxueReadingHub />);
    await waitFor(() => expect(screen.getByTestId("wenxue-reading-item-2").getAttribute("aria-selected")).toBe("true"));
    await waitFor(() => expect(screen.getByText("清晨，废料站的证物。")).toBeTruthy());
  });

  it("沉浸专注模式开关", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    fireEvent.click(screen.getByRole("button", { name: /专注阅读/ }));
    expect(screen.getByRole("button", { name: /退出专注/ })).toBeTruthy();
    expect(document.querySelector('[data-testid="wenxue-reading-hub"]')?.className).toContain("is-focus");
  });

  it("Alt+左右方向键按章节顺序翻篇", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => expect(screen.getByText("一切开始之前。")).toBeTruthy());
    fireEvent.keyDown(window, { key: "ArrowRight", altKey: true });
    await waitFor(() => expect(screen.getByText("雨夜。巷口的路灯忽明忽暗。")).toBeTruthy());
    fireEvent.keyDown(window, { key: "ArrowLeft", altKey: true });
    await waitFor(() => expect(screen.getByText("一切开始之前。")).toBeTruthy());
  });

  it("[ 与 ] 分别切换目录和阅读导航", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    fireEvent.keyDown(window, { key: "[" });
    expect(screen.getByTestId("wenxue-reading-hub").className).toContain("is-toc-collapsed");
    fireEvent.keyDown(window, { key: "]" });
    expect(screen.getByRole("complementary", { name: "阅读辅助" })).toBeTruthy();
  });

  it("Ctrl+滚轮不再改字号，窗口级缩放由阅读面统一放行", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => expect(screen.getByText("一切开始之前。")).toBeTruthy());
    const scroll = document.querySelector(".wx-reading__scroll")!;
    // Ctrl+滚轮留给窗口缩放；组件内字号必须保持 18px，不劫持为字体缩放。
    fireEvent.wheel(scroll, { deltaY: -120, ctrlKey: true });
    fireEvent.click(screen.getByLabelText("阅读设置"));
    expect(screen.getByTitle("当前 18px")).toBeTruthy();
    expect(screen.getByText(/Ctrl \+ 滚轮缩放窗口/)).toBeTruthy();
    // 普通滚轮（无 Ctrl）保持原生滚动语义，不改变字号。
    fireEvent.wheel(scroll, { deltaY: 120 });
    expect(screen.getByTitle("当前 18px")).toBeTruthy();
  });

  it("手机阅读面板：开启显示二维码与地址，停止后回到待开启", async () => {
    render(<WenxueReadingHub />);
    await waitFor(() => screen.getByTestId("wenxue-reading-item-1"));
    fireEvent.click(screen.getByLabelText("手机阅读"));
    expect(screen.getByTestId("wenxue-lan-reader-panel")).toBeTruthy();
    fireEvent.click(screen.getByTestId("wenxue-lan-reader-start"));
    await waitFor(() => expect(screen.getByAltText("手机扫码阅读")).toBeTruthy());
    expect(screen.getByText("http://192.168.1.5:18130/r/tok/")).toBeTruthy();
    expect(screen.getByLabelText("手机阅读中")).toBeTruthy();
    fireEvent.click(screen.getByTestId("wenxue-lan-reader-stop"));
    await waitFor(() => expect(screen.getByTestId("wenxue-lan-reader-start")).toBeTruthy());
    expect(screen.getByLabelText("手机阅读")).toBeTruthy();
  });
});
