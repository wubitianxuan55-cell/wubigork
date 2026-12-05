// 右栏面板启用集的持久化：办公与文学分开存。
// 此前两个板块共用一个键、各自的 store 各写各的，后写的把先写的整份覆盖。
import { beforeEach, describe, expect, it } from "vitest";
import { loadEnabledTabs as loadOffice, saveEnabledTabs as saveOffice } from "../../gaea/lib/workspaceTabs";
import { loadEnabledTabs as loadWenxue, saveEnabledTabs as saveWenxue } from "./workspaceTabs";

/** workbenchKey 把 gaea.<x> 空间分键成 gaea.work.<x>（见 workbenchStorage）。 */
const WENXUE_KEY = "gaea.work.wenxue.rightPanel.v1:tabsEnabled";
const OFFICE_KEY = "gaea.work.rightPanel.v1:tabsEnabled";

const stored = (key: string): unknown => JSON.parse(localStorage.getItem(key) ?? "null");

describe("右栏启用集：办公与文学分开存", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("文学自己还没写过时，沿用旧共享键里的覆盖集（只认文学自己的面板 id）", () => {
    localStorage.setItem(OFFICE_KEY, JSON.stringify({ gallery: false, browser: false, cad: true }));
    expect(loadWenxue()).toEqual({ gallery: false, browser: false });
  });

  it("各写各的键：文学的开关不再抹掉办公的 CAD 卡，办公的开关也不改文学的插图", () => {
    saveOffice({ cad: true });
    saveWenxue({ gallery: false });
    expect(stored(OFFICE_KEY)).toEqual({ cad: true });
    expect(stored(WENXUE_KEY)).toEqual({ gallery: false });
    // 重启后各自读回：运行期看到的与落盘的一致。
    expect(loadOffice()).toEqual({ cad: true });
    expect(loadWenxue()).toEqual({ gallery: false });
  });

  it("文学写过之后就不再看旧共享键", () => {
    saveWenxue({ gallery: false });
    localStorage.setItem(OFFICE_KEY, JSON.stringify({ browser: false }));
    expect(loadWenxue()).toEqual({ gallery: false });
  });
});
