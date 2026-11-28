// pages/memory-hub/ProfileConflictBanner.tsx — 「画像与办公事实冲突」提示横幅 + 裁决入口。
// 自 gaea/components/memoryhub/ProfileLibrary.tsx 拆出（2026-11-28 记忆中枢重构）：
// 文案与两种裁决的含义不变（以画像为准 = 删办公同名事实；以 facts 为准 = 删画像）；
// 样式从调色板类改成主题令牌，裁决失败把原因摆出来而不是只进控制台。
// 裁决走 onResolve（页面负责二次确认、调 app.ProfileResolveConflict 并重读），成功后
// 通知 onChanged；本组件不碰 bridge。
import { useState } from "react";
import { AlertCircle } from "../../gaea/icons";

export interface ProfileConflictBannerProps {
  /** 冲突条目（来自 app.ProfileConflicts，每条形如「name: 画像「A」 vs facts「B」」） */
  conflicts: string[];
  onResolve: (name: string, prefer: "profile" | "facts") => Promise<void>;
  onChanged?: () => void;
}

// 返回类型比 Modal 那边多一个 null：没有冲突时什么都不渲染；@types/react 18 的
// JSX.Element 不含 null，照写 JSX.Element 过不了 strict。
export function ProfileConflictBanner({ conflicts, onResolve, onChanged }: ProfileConflictBannerProps): JSX.Element | null {
  // 裁决进行中：整条横幅的裁决钮都置灰，免得同一行连点出两种裁决。
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 后端空结果可能序列化为 null（nil 切片），统一兜底为空数组。
  const conflictItems = conflicts ?? [];
  if (conflictItems.length === 0) return null;

  // 冲突裁决：prefer=profile 删 facts（以画像为准）；prefer=facts 删画像。
  const handleResolve = async (name: string, prefer: "profile" | "facts") => {
    setResolving(true);
    setError(null);
    try {
      await onResolve(name, prefer);
    } catch (err) {
      // 裁决失败：横幅原样留着、可以再点；原因摆出来。
      const reason = err instanceof Error ? err.message : String(err);
      setError(reason);
      console.error("[ProfileConflictBanner] 冲突裁决失败", err);
      return;
    } finally {
      setResolving(false);
    }
    onChanged?.();
  };

  return (
    <section className="mh-conflicts" role="status" aria-label="画像与办公事实冲突">
      <AlertCircle size={14} className="mh-conflicts-icon" aria-hidden="true" />
      <div className="mh-conflicts-body">
        <div className="mh-conflicts-title">画像与遗留 facts 冲突（{conflictItems.length}）</div>
        {conflictItems.map((c, i) => {
          const name = c.split(":")[0].trim();
          return (
            <div key={i} className="mh-conflict">
              <span className="mh-conflict-text">{c}</span>
              <span className="mh-conflict-actions">
                <button
                  className="mh-btn mh-btn--ghost"
                  onClick={() => handleResolve(name, "profile")}
                  disabled={resolving}
                  title="删除办公 facts 中的同名事实，以画像为准"
                >
                  以画像为准
                </button>
                <button
                  className="mh-btn mh-btn--ghost"
                  onClick={() => handleResolve(name, "facts")}
                  disabled={resolving}
                  title="删除画像，以办公 facts 为准"
                >
                  以 facts 为准
                </button>
              </span>
            </div>
          );
        })}
        {error && <p className="mh-error" role="alert">裁决失败：{error}</p>}
      </div>
    </section>
  );
}
