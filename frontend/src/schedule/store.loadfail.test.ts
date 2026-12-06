import { afterEach, describe, expect, it } from "vitest";
import { initScheduleSync, normalizeProject, retryScheduleLoad, useScheduleStore } from "./store";
import { makeSampleProject } from "./sample";
import type { SchedProject } from "./types";

// store.loadfail.test.ts — 2026-12-06 审计 FE9-01：装载失败后必须只读。
// 修前：Load 抛错只置 sync='error'，内存里仍是 persist 缓存或内置示例、currentPath
// 仍是缺省路径；随后编辑照常触发防抖保存，缓存/示例内容被整量写进缺省工程文件，
// 状态栏从「保存失败」翻成「已保存」——指针指向的工程文件读不出来时，用户随手
// 一改就丢掉另一个工程的内容。
// 绑定面走 window.go stub（与 store.sync.test.ts 同款真壳命名）。

const OLD = "进度计划/当前计划.gsched.json";

function stubSurface(load: () => Promise<{ path: string; exists: boolean; project: string }>, save: (projectJSON: string, rel: string) => Promise<{ path: string; savedAt: string; duration: number; critical: number }>): void {
  const ns = { GaeaScheduleLoad: load, ScheduleLoad: load, GaeaScheduleSave: save, ScheduleSave: save };
  (window as unknown as { go?: unknown }).go = { app: { ScheduleTestB: ns } };
}

describe("装载失败=只读（FE9-01）", () => {
  afterEach(() => {
    delete (window as unknown as { go?: unknown }).go; // 还原 bridge mock 通道
  });

  it("Load 抛错后编辑不落盘；重新装载成功后恢复保存", async () => {
    const saves: Array<{ rel: string; name: string }> = [];
    let broken = true;
    const fileProject: SchedProject = { ...makeSampleProject(), name: "工程A" };
    stubSurface(
      async () => {
        if (broken) throw new Error("读取计划文件失败：文件被占用");
        return { path: OLD, exists: true, project: JSON.stringify(fileProject) };
      },
      async (projectJSON, rel) => {
        saves.push({ rel, name: (JSON.parse(projectJSON) as SchedProject).name });
        return { path: rel, savedAt: "10:00", duration: 3, critical: 0 };
      },
    );
    useScheduleStore.setState({
      project: normalizeProject(makeSampleProject()),
      hydrated: false,
      sync: "idle",
      savedAt: null,
      syncError: null,
      currentPath: "sentinel/未水合.gsched.json",
    });

    // 首装：装载失败 → 只读（currentPath 清空、错误落指示器、不落盘）
    await initScheduleSync();
    let st = useScheduleStore.getState();
    expect(st.hydrated).toBe(true);
    expect(st.sync).toBe("error");
    expect(st.currentPath).toBe("");
    expect(st.syncError).toContain("工程未装载");
    expect(st.syncError).toContain("文件被占用");
    expect(saves).toHaveLength(0);

    // 编辑：内存可改，但绝不落盘（修前这里会把示例内容写进缺省工程文件）
    useScheduleStore.getState().renameProject("随手一改");
    await new Promise((r) => setTimeout(r, 1200)); // 过防抖窗口
    expect(saves).toHaveLength(0);
    expect(useScheduleStore.getState().sync).toBe("error");

    // 重新装载仍失败：保持只读
    await retryScheduleLoad();
    expect(useScheduleStore.getState().currentPath).toBe("");
    expect(useScheduleStore.getState().sync).toBe("error");

    // 文件能读出来了：重新装载落位文件内容，解除只读，编辑恢复自动保存
    broken = false;
    await retryScheduleLoad();
    st = useScheduleStore.getState();
    expect(st.currentPath).toBe(OLD);
    expect(st.project.name).toBe("工程A"); // 文件内容落位，缓存/示例被替换
    expect(st.sync).toBe("saved");
    expect(st.syncError).toBeNull();

    useScheduleStore.getState().renameProject("装载后的改动");
    await new Promise((r) => setTimeout(r, 1200));
    expect(saves).toHaveLength(1);
    expect(saves[0].rel).toBe(OLD);
    expect(saves[0].name).toBe("装载后的改动");
  });
});
