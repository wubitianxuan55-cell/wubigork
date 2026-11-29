// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DocsPanel, type DocsBridge } from "./DocsPanel";
import type { MemDocs } from "./types";

const docs: MemDocs = {
  board: "office",
  docs: [
    {
      path: "C:\\Users\\me\\AppData\\Roaming\\gaea\\AGENTS.md",
      scope: "user",
      body: "# 用户约定\n\n- 先核对事实。\n",
      bytes: 32,
      writable: true,
    },
    {
      path: "D:\\项目\\AGENTS.md",
      scope: "project",
      body: "# 工作区约定\n\n- 表格不手搓。\n",
      bytes: 35,
      writable: true,
    },
  ],
  scopes: [
    { scope: "user", path: "C:\\Users\\me\\AppData\\Roaming\\gaea\\AGENTS.md" },
    { scope: "project", path: "D:\\项目\\AGENTS.md" },
  ],
};

function bridgeStub() {
  return {
    MemoryDocs: vi.fn(async () => docs),
    MemoryDocAppend: vi.fn(async () => "ok"),
    MemoryDocWrite: vi.fn(async () => "ok"),
  } as unknown as DocsBridge;
}

describe("DocsPanel", () => {
  it("规则文件用索引切换，正文在单一编辑面中修改并保存", async () => {
    const bridge = bridgeStub();
    render(<DocsPanel bridge={bridge} board="office" />);

    const project = within((await screen.findAllByTestId("mem-doc"))[1]).getByRole("button");
    fireEvent.click(project);
    const body = screen.getByLabelText("D:\\项目\\AGENTS.md") as HTMLTextAreaElement;
    expect(body.value).toContain("# 工作区约定");

    fireEvent.change(body, { target: { value: "# 工作区约定\n\n- 新增规则。\n" } });
    expect(screen.getByText("有未保存修改")).toBeTruthy();
    expect((screen.getByRole("button", { name: "追加" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(bridge.MemoryDocWrite).toHaveBeenCalledWith("office", "D:\\项目\\AGENTS.md", "# 工作区约定\n\n- 新增规则。\n"),
    );
    expect(await screen.findByText("已保存")).toBeTruthy();
  });

  it("追加一行仍走当前归属，并重新读取文档", async () => {
    const bridge = bridgeStub();
    render(<DocsPanel bridge={bridge} board="office" />);

    await screen.findAllByTestId("mem-doc");
    fireEvent.change(screen.getByLabelText("追加一行笔记，回车提交"), { target: { value: "新增一条" } });
    fireEvent.click(screen.getByRole("button", { name: "追加" }));

    await waitFor(() =>
      expect(bridge.MemoryDocAppend).toHaveBeenCalledWith("office", "D:\\项目\\AGENTS.md", "新增一条"),
    );
    await waitFor(() => expect(bridge.MemoryDocs).toHaveBeenCalledTimes(2));
  });
});
