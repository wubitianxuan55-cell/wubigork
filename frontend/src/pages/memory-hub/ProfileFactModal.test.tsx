// ProfileFactModal.test.tsx — 画像「新建 / 编辑」弹窗的行为守卫：初值回填、保存载荷、
// 必填校验、保存失败不关窗、重开 / 换条目时复位。组件不碰 bridge：mock 方式沿用
// gaea/components/memoryhub/ProfileLibrary.test.tsx（只 mock bridge 的 app），并断言
// app.* 全程零调用——存盘只经 onSave。
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { ProfileFactModal } from "./ProfileFactModal";
import type { ProfileFactView } from "../../gaea/lib/types";

const { appMock } = vi.hoisted(() => ({
  appMock: {
    ProfileList: vi.fn(async () => []),
    ProfileConflicts: vi.fn(async () => []),
    ProfileSave: vi.fn(async () => {}),
    ProfileDelete: vi.fn(async () => {}),
    ProfileResolveConflict: vi.fn(async () => {}),
  },
}));

vi.mock("../../gaea/lib/bridge", () => ({ app: appMock }));

const NAME = "名称（kebab-case，如 prefers-tabs）";
const TITLE = "标题";
const DESC = "描述（一行摘要）";
const BODY = "正文";
const TYPE = "类型";
const TAGS = "标签（逗号分隔）";

const FACT: ProfileFactView = {
  name: "prefers-tabs",
  title: "用户偏好",
  description: "喜欢先给大纲再展开",
  type: "user",
  kind: "semantic",
  tags: ["办公", "写作风格"],
  body: "- 先给大纲\n- 再展开",
};

const OTHER: ProfileFactView = {
  name: "tone-concise",
  title: "",
  description: "回复要短",
  type: "feedback",
  kind: "semantic",
  tags: [],
  body: "能一句话说完就不写三句。",
};

type Field = HTMLInputElement | HTMLTextAreaElement;
const field = (label: string): Field => screen.getByLabelText(label) as Field;
const saveButton = (): HTMLButtonElement => screen.getByRole("button", { name: /保\s*存/ });
const cancelButton = (): HTMLButtonElement => screen.getByRole("button", { name: /取\s*消/ });
/** 弹窗里输入控件的 DOM 顺序（即字段顺序）。 */
const inputOrder = (): string[] =>
  Array.from(document.querySelectorAll(".ant-modal input, .ant-modal textarea")).map((el) => el.id);
const noops = { onSave: async () => {}, onClose: () => {} };

describe("ProfileFactModal · 回填", () => {
  it("编辑：按 initial 回填全部字段（标签拼成逗号串），名称不可改", () => {
    render(<ProfileFactModal open initial={FACT} {...noops} />);
    expect(screen.getByText("编辑画像")).toBeTruthy();
    expect(field(TITLE).value).toBe("用户偏好");
    expect(field(DESC).value).toBe("喜欢先给大纲再展开");
    expect(field(BODY).value).toBe(FACT.body);
    expect(field(TYPE).value).toBe("user");
    expect(field(TAGS).value).toBe("办公,写作风格");
    expect(screen.queryByLabelText(NAME)).toBeNull();
    expect(inputOrder()).toEqual(["title", "description", "body", "type", "tags"]);
  });

  it("新建：名称在首位、其余留空、类型默认 user；占位符是旧库原文", () => {
    render(<ProfileFactModal open initial={null} {...noops} />);
    expect(screen.getByText("新建画像")).toBeTruthy();
    expect(inputOrder()).toEqual(["name", "title", "description", "body", "type", "tags"]);
    for (const label of [NAME, TITLE, DESC, BODY, TAGS]) expect(field(label).value).toBe("");
    expect(field(TYPE).value).toBe("user");
    expect(field(NAME).placeholder).toBe("prefers-tabs");
    expect(field(TITLE).placeholder).toBe("用户偏好（可选）");
    expect(field(DESC).placeholder).toBe("如：用户喜欢先给大纲再展开");
    expect(field(BODY).placeholder).toBe("事实细节（Markdown）");
    expect(field(TAGS).placeholder).toBe("办公, 写作风格");
  });

  it("线格式里的 null（旧库回归点：tags 为 null）不崩：标题、标签按空处理，照常能存", async () => {
    const wireNull = { ...FACT, title: null, tags: null } as unknown as ProfileFactView;
    const onSave = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<ProfileFactModal open initial={wireNull} onSave={onSave} onClose={onClose} />);
    expect(field(TITLE).value).toBe("");
    expect(field(TAGS).value).toBe("");
    fireEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({ ...FACT, title: "", tags: [] });
  });
});

describe("ProfileFactModal · 保存", () => {
  it("编辑保存：onSave 收到改动后的值，名称沿用原条目、没动的标签原样带回；存成功才 onClose", async () => {
    const onSave = vi.fn(async (_f: ProfileFactView) => {});
    const onClose = vi.fn();
    render(<ProfileFactModal open initial={FACT} onSave={onSave} onClose={onClose} />);
    fireEvent.change(field(TITLE), { target: { value: "" } });
    fireEvent.change(field(BODY), { target: { value: "改过的正文" } });
    fireEvent.change(field(TYPE), { target: { value: "feedback" } });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ ...FACT, title: "", type: "feedback", body: "改过的正文" });
    // 不直调 bridge：存盘只经 onSave
    expect(appMock.ProfileSave).not.toHaveBeenCalled();
  });

  it("新建保存：名称取自输入，标签按逗号拆开去空白，空标题存成空串", async () => {
    const onSave = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<ProfileFactModal open onSave={onSave} onClose={onClose} />);
    fireEvent.change(field(NAME), { target: { value: "prefers-tabs" } });
    fireEvent.change(field(DESC), { target: { value: "描述" } });
    fireEvent.change(field(BODY), { target: { value: "正文" } });
    fireEvent.change(field(TAGS), { target: { value: " 办公 , 写作风格 ,, " } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({
      name: "prefers-tabs",
      title: "",
      description: "描述",
      type: "user",
      kind: "semantic",
      tags: ["办公", "写作风格"],
      body: "正文",
    });
  });

  it("缺必填：就地提示旧库文案，不调 onSave、不关窗；补齐后能存", async () => {
    const onSave = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<ProfileFactModal open onSave={onSave} onClose={onClose} />);
    fireEvent.click(saveButton());
    expect(await screen.findByText("请输入名称")).toBeTruthy();
    expect(screen.getByText("请输入描述")).toBeTruthy();
    expect(screen.getByText("请输入正文")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("新建画像")).toBeTruthy();

    fireEvent.change(field(NAME), { target: { value: "prefers-tabs" } });
    fireEvent.change(field(DESC), { target: { value: "描述" } });
    fireEvent.change(field(BODY), { target: { value: "正文" } });
    await waitFor(() => expect(screen.queryByText("请输入名称")).toBeNull());
    fireEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("保存被拒：弹窗保持打开、不触发 onClose、按钮退出忙碌，可以再存；错误不外抛", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onSave = vi
      .fn()
      .mockRejectedValueOnce(new Error("profile store unavailable"))
      .mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<ProfileFactModal open initial={FACT} onSave={onSave} onClose={onClose} />);
    fireEvent.click(saveButton());
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton().className).not.toContain("ant-btn-loading"));
    expect(screen.getByText("编辑画像")).toBeTruthy();
    expect(field(BODY).value).toBe(FACT.body); // 输入还在，可以直接再存
    expect(onClose).not.toHaveBeenCalled();
    // 没有静默吞掉：留了控制台痕迹
    expect(errorSpy).toHaveBeenCalledWith("[ProfileFactModal] 保存失败", expect.any(Error));
    errorSpy.mockRestore();

    fireEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it("保存进行中：保存钮忙碌，存完才关窗", async () => {
    let finish: () => void = () => {};
    const onSave = vi.fn(() => new Promise<void>((resolve) => {
      finish = resolve;
    }));
    const onClose = vi.fn();
    render(<ProfileFactModal open initial={FACT} onSave={onSave} onClose={onClose} />);
    fireEvent.click(saveButton());
    // 一点下去就进入忙碌（校验 + 存盘全程）
    expect(saveButton().className).toContain("ant-btn-loading");
    // 校验是异步的：等它过了、真正开始存
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(saveButton().className).toContain("ant-btn-loading");
    expect(onClose).not.toHaveBeenCalled();
    // 忙碌中再点不算，不会重复存
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("取消：只触发 onClose，不保存", () => {
    const onSave = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<ProfileFactModal open initial={FACT} onSave={onSave} onClose={onClose} />);
    fireEvent.click(cancelButton());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    expect(appMock.ProfileSave).not.toHaveBeenCalled();
  });
});

function Harness() {
  const [state, setState] = useState<{ open: boolean; fact: ProfileFactView | null }>({ open: false, fact: null });
  const close = () => setState((s) => ({ ...s, open: false }));
  return (
    <>
      <button onClick={() => setState({ open: true, fact: FACT })}>edit-fact</button>
      <button onClick={() => setState({ open: true, fact: OTHER })}>edit-other</button>
      <button onClick={() => setState({ open: true, fact: null })}>create</button>
      <ProfileFactModal open={state.open} initial={state.fact} onSave={async () => {}} onClose={close} />
    </>
  );
}

function ChurnyParent() {
  const [, bump] = useState(0);
  const [which, setWhich] = useState<"fact" | "other">("fact");
  // 页面在 render 里现拼 initial：每次渲染都是新对象（同 memory-hub/actions.tsx 的 hubRenderEditor）。
  const initial: ProfileFactView = which === "fact" ? { ...FACT, tags: [...FACT.tags] } : { ...OTHER };
  return (
    <>
      <button onClick={() => bump((n) => n + 1)}>rerender</button>
      <button onClick={() => setWhich("other")}>switch</button>
      <ProfileFactModal open initial={initial} onSave={async () => {}} onClose={() => {}} />
    </>
  );
}

describe("ProfileFactModal · 重开与复位", () => {
  it("关着时不渲染表单；关掉后换一条重开：复位到新条目，上次没存的输入不残留；再开新建是空白", async () => {
    render(<Harness />);
    expect(screen.queryByText("编辑画像")).toBeNull();
    expect(screen.queryByText("新建画像")).toBeNull();

    fireEvent.click(screen.getByText("edit-fact"));
    expect(await screen.findByText("编辑画像")).toBeTruthy();
    fireEvent.change(field(BODY), { target: { value: "没存就关掉" } });
    fireEvent.change(field(TAGS), { target: { value: "半截" } });
    fireEvent.click(cancelButton());
    await waitFor(() => expect(screen.queryByText("编辑画像")).toBeNull());

    fireEvent.click(screen.getByText("edit-other"));
    expect(await screen.findByText("编辑画像")).toBeTruthy();
    expect(field(TITLE).value).toBe("");
    expect(field(DESC).value).toBe("回复要短");
    expect(field(BODY).value).toBe(OTHER.body);
    expect(field(TYPE).value).toBe("feedback");
    expect(field(TAGS).value).toBe("");
    fireEvent.click(cancelButton());
    await waitFor(() => expect(screen.queryByText("编辑画像")).toBeNull());

    fireEvent.click(screen.getByText("create"));
    expect(await screen.findByText("新建画像")).toBeTruthy();
    expect(inputOrder()).toEqual(["name", "title", "description", "body", "type", "tags"]);
    for (const label of [NAME, TITLE, DESC, BODY, TAGS]) expect(field(label).value).toBe("");
    expect(field(TYPE).value).toBe("user");
  });

  it("页面重渲染带来的新 initial 引用（同一条）不冲掉正在输入的内容；开着时换了条目才复位", () => {
    render(<ChurnyParent />);
    fireEvent.change(field(BODY), { target: { value: "正在改" } });
    fireEvent.click(screen.getByText("rerender"));
    fireEvent.click(screen.getByText("rerender"));
    expect(field(BODY).value).toBe("正在改");
    expect(field(TAGS).value).toBe("办公,写作风格");

    fireEvent.click(screen.getByText("switch"));
    expect(field(BODY).value).toBe(OTHER.body);
    expect(field(TYPE).value).toBe("feedback");
    expect(field(TAGS).value).toBe("");
  });
});

describe("ProfileFactModal · StrictMode（main.tsx 开着：开发态挂载时 effect 双跑）", () => {
  it("挂着就打开（行内编辑器的用法）：初值照样回填，不会被第二轮 effect 清掉", () => {
    render(
      <StrictMode>
        <ProfileFactModal open initial={FACT} onSave={async () => {}} onClose={() => {}} />
      </StrictMode>,
    );
    expect(screen.getByText("编辑画像")).toBeTruthy();
    expect(field(TITLE).value).toBe("用户偏好");
    expect(field(BODY).value).toBe(FACT.body);
    expect(field(TAGS).value).toBe("办公,写作风格");
  });

  it("关着再打开：重开时按条目回填", async () => {
    render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    );
    fireEvent.click(screen.getByText("edit-other"));
    expect(await screen.findByText("编辑画像")).toBeTruthy();
    expect(field(DESC).value).toBe("回复要短");
    expect(field(BODY).value).toBe(OTHER.body);
    expect(field(TYPE).value).toBe("feedback");
  });
});
