// ProfileConflictBanner.test.tsx — 「画像与遗留 facts 冲突」横幅的行为守卫：无冲突不渲染、
// 逐条列出、两种裁决各传什么、忙闲与失败。组件不碰 bridge：mock 方式沿用
// gaea/components/memoryhub/ProfileLibrary.test.tsx（只 mock bridge 的 app），并断言
// app.* 全程零调用——裁决只经 onResolve。
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProfileConflictBanner } from "./ProfileConflictBanner";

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

// 冲突串形如「名字: 画像说法 …」：裁决取冒号前、去首尾空白的名字。
const CONFLICTS = [" prefers-tabs : 画像说 A / facts 说 B", "tone-concise: 画像说 C / facts 说 D"];

const resolveButtons = (): HTMLButtonElement[] => screen.getAllByRole("button", { name: /^以(画像| facts )为准$/ });
const everyDisabled = (): boolean => resolveButtons().every((b) => b.disabled);

describe("ProfileConflictBanner · 渲染", () => {
  it("没有冲突时不渲染（后端空结果序列化成 null 也一样）", () => {
    const empty = render(<ProfileConflictBanner conflicts={[]} onResolve={async () => {}} />);
    expect(empty.container.firstChild).toBeNull();
    // 旧库回归点：nil 切片到前端是 null
    const nulled = render(<ProfileConflictBanner conflicts={null as unknown as string[]} onResolve={async () => {}} />);
    expect(nulled.container.firstChild).toBeNull();
  });

  it("逐条列出冲突，标题带条数，每条有两个裁决钮", () => {
    render(<ProfileConflictBanner conflicts={CONFLICTS} onResolve={async () => {}} />);
    expect(screen.getByText("画像与遗留 facts 冲突（2）")).toBeTruthy();
    // 冲突串原样显示（不 trim）：查询关掉默认的空白归一化才能逐字对上
    const verbatim = { normalizer: (text: string) => text };
    expect(screen.getByText(CONFLICTS[0], verbatim)).toBeTruthy();
    expect(screen.getByText(CONFLICTS[1], verbatim)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "以画像为准" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "以 facts 为准" })).toHaveLength(2);
    // 悬停说明是旧库原文（每条一组）
    expect(screen.getAllByTitle("删除办公 facts 中的同名事实，以画像为准")).toHaveLength(2);
    expect(screen.getAllByTitle("删除画像，以办公 facts 为准")).toHaveLength(2);
  });
});

describe("ProfileConflictBanner · 一键裁决", () => {
  it("点「以画像为准」：onResolve(冒号前、去空白的名字, 'profile')，成功后 onChanged；没有二次确认", async () => {
    const onResolve = vi.fn(async () => {});
    const onChanged = vi.fn();
    render(<ProfileConflictBanner conflicts={CONFLICTS} onResolve={onResolve} onChanged={onChanged} />);
    fireEvent.click(screen.getAllByRole("button", { name: "以画像为准" })[0]);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(onResolve).toHaveBeenCalledWith("prefers-tabs", "profile");
    // 不直调 bridge：裁决只经 onResolve
    expect(appMock.ProfileResolveConflict).not.toHaveBeenCalled();
  });

  it("点「以 facts 为准」：onResolve(name, 'facts')", async () => {
    const onResolve = vi.fn(async () => {});
    const onChanged = vi.fn();
    render(<ProfileConflictBanner conflicts={CONFLICTS} onResolve={onResolve} onChanged={onChanged} />);
    fireEvent.click(screen.getAllByRole("button", { name: "以 facts 为准" })[1]);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onResolve).toHaveBeenCalledWith("tone-concise", "facts");
  });

  it("onChanged 可不传：只裁决，不报错", async () => {
    const onResolve = vi.fn(async () => {});
    render(<ProfileConflictBanner conflicts={CONFLICTS} onResolve={onResolve} />);
    fireEvent.click(resolveButtons()[0]);
    await waitFor(() => expect(resolveButtons()[0].disabled).toBe(false));
    expect(onResolve).toHaveBeenCalledTimes(1);
  });

  it("裁决进行中：裁决钮置灰不可连点，结束后恢复", async () => {
    let finish: () => void = () => {};
    const onResolve = vi.fn(() => new Promise<void>((resolve) => {
      finish = resolve;
    }));
    const onChanged = vi.fn();
    render(<ProfileConflictBanner conflicts={CONFLICTS} onResolve={onResolve} onChanged={onChanged} />);
    fireEvent.click(resolveButtons()[0]);
    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(everyDisabled()).toBe(true);
    // 同一行另一种裁决 / 别的行：忙时点了不算
    fireEvent.click(resolveButtons()[1]);
    fireEvent.click(resolveButtons()[2]);
    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(onChanged).not.toHaveBeenCalled();

    await act(async () => {
      finish();
    });
    await waitFor(() => expect(everyDisabled()).toBe(false));
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("裁决被拒：横幅保留、不通知 onChanged、按钮恢复可重试；错误不外抛", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onResolve = vi.fn()
      .mockRejectedValueOnce(new Error("profile store unavailable"))
      .mockResolvedValue(undefined);
    const onChanged = vi.fn();
    render(<ProfileConflictBanner conflicts={CONFLICTS} onResolve={onResolve} onChanged={onChanged} />);
    fireEvent.click(resolveButtons()[0]);
    await waitFor(() => expect(everyDisabled()).toBe(false));
    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByText("画像与遗留 facts 冲突（2）")).toBeTruthy();
    // 没有静默吞掉：留了控制台痕迹
    expect(errorSpy).toHaveBeenCalledWith("[ProfileConflictBanner] 冲突裁决失败", expect.any(Error));
    errorSpy.mockRestore();

    fireEvent.click(resolveButtons()[0]);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onResolve).toHaveBeenCalledTimes(2);
  });
});
