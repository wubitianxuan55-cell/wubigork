// DrawioPanel — 右栏「图面」面板：vendored drawio viewer 渲染 .drawio 文件。
//
// 2026-11-29 用户令「右侧面板加入 drawio viewer，生成后可以打开流程图」：
// diagram_gen/site_plan 的 .drawio 产物（mxGraphModel XML）在文件树/交付卡/
// chat 链点开后落本面板渲染——正交布线、样式、缩放全由 drawio viewer 承担
// （viewer.min.js 为 vendored 上游资产，public/vendor/drawio/，Apache 2.0，
// 只读不改；布局几何由 gaea diagram_gen 的 Sugiyama 管线写入 XML）。
//
// 数据面：lib/drawioOpen 请求总线按 nonce 消费（cadOpen 同款）；文件内容经
// app.ReadFileB64 读回 base64 解 UTF-8。渲染：GraphViewer(container, xml,
// config) 直构（viewer 自带缩放工具条），文件切换/卸载时销毁旧实例防泄漏。

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Spin, Tag } from "antd";
import { app } from "../../lib/bridge";
import { useDrawioOpenBus } from "../../lib/drawioOpen";

interface GraphViewerInstance {
  graph?: { destroy?: () => void };
}

interface GraphViewerCtor {
  // xmlInput 实为解析后的 XML Document/Element 节点（viewer 内部直接
  // serializeToString）；字符串入参会炸 "not of type Node"。
  new (container: HTMLElement, xmlInput: Node, config: Record<string, unknown>): GraphViewerInstance;
}

let viewerPromise: Promise<void> | null = null;

/** 懒加载 vendored viewer（首开才拉 3.7MB 脚本；失败清缓存可重试）。 */
function loadDrawioViewer(): Promise<void> {
  if (viewerPromise) return viewerPromise;
  viewerPromise = new Promise<void>((resolve, reject) => {
    const w = window as unknown as { GraphViewer?: GraphViewerCtor };
    if (w.GraphViewer) {
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.src = "vendor/drawio/viewer.min.js";
    s.async = true;
    s.onload = () => {
      if ((window as unknown as { GraphViewer?: GraphViewerCtor }).GraphViewer) {
        resolve();
      } else {
        viewerPromise = null;
        reject(new Error("viewer.min.js 加载完成但 GraphViewer 未就绪"));
      }
    };
    s.onerror = () => {
      viewerPromise = null;
      reject(new Error("vendor/drawio/viewer.min.js 加载失败（产物缺失或被策略拦截）"));
    };
    document.head.appendChild(s);
  });
  return viewerPromise;
}

export function DrawioPanel() {
  const drawioRequest = useDrawioOpenBus((s) => s.request);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<GraphViewerInstance | null>(null);
  const lastAttemptRef = useRef<{ path: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState<{ path: string; name: string } | null>(null);

  const renderInto = useCallback(async (path: string, name: string, mount: HTMLDivElement) => {
    lastAttemptRef.current = { path, name };
    setBusy(true);
    setError("");
    mount.innerHTML = "";
    try {
      const b64 = await app.ReadFileB64(path);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      const xml = new TextDecoder("utf-8").decode(bytes);
      await loadDrawioViewer();
      // 旧实例销毁（graph.destroy 释放 DOM/事件），容器清空防双渲染
      try {
        viewerRef.current?.graph?.destroy?.();
      } catch {
        // 旧实例已失效（容器被换）时静默
      }
      mount.innerHTML = "";
      const w = window as unknown as { GraphViewer?: GraphViewerCtor };
      if (!w.GraphViewer) throw new Error("GraphViewer 未就绪");
      const holder = document.createElement("div");
      holder.className = "drawio-viewer-frame";
      mount.appendChild(holder);
      // GraphViewer 构造器吃解析后的 XML Document 节点（viewer.getXml 直接
      // serializeToString，字符串会炸 "not of type Node"——2026-11-29 实弹探针）
      const doc = new DOMParser().parseFromString(xml, "text/xml");
      viewerRef.current = new w.GraphViewer(holder, doc.documentElement, {
        toolbar: "zoom",
        nav: true,
        border: 0,
        page: 0,
      });
      setLoaded({ path, name });
    } catch (e) {
      setLoaded(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  // 外部打开链：文件树/交付卡/chat 链点 .drawio → lib/drawioOpen.openDrawioPaneFile
  // 开本视图 tab 并投递请求总线，这里按一次性消费装载（消费即清请求，卸载重挂
  // 不重放旧请求）。busy 在途时请求暂存总线，忙态翻转后本 effect 重跑再消费。
  useEffect(() => {
    const mount = mountRef.current;
    if (!drawioRequest || busy || !mount) return;
    useDrawioOpenBus.setState({ request: null });
    void renderInto(drawioRequest.path, drawioRequest.name, mount);
  }, [drawioRequest, busy, renderInto]);

  useEffect(() => {
    return () => {
      // 卸载兜底：销毁 viewer 实例（bus 请求到达前面板可能先被关掉）
      try {
        viewerRef.current?.graph?.destroy?.();
      } catch {
        // 卸载期销毁失败静默
      }
      viewerRef.current = null;
    };
  }, []);

  return (
    <div className="flex flex-col h-full min-h-0" data-testid="drawio-panel">
      <div className="flex items-center justify-between px-2 py-1 border-b border-border-subtle">
        <span className="text-[12px] text-fg-dim truncate">
          {loaded ? loaded.name : "图面（drawio viewer）"}
        </span>
        {loaded ? (
          <Tag color="default" data-testid="drawio-loaded-tag">
            .drawio
          </Tag>
        ) : null}
      </div>
      {busy ? (
        <div className="flex-1 flex items-center justify-center" data-testid="drawio-busy">
          <Spin tip="正在渲染图面…" />
        </div>
      ) : null}
      {!busy && error ? (
        <div className="p-2" data-testid="drawio-error">
          <Alert type="error" showIcon message="图面渲染失败" description={error} />
          <Button
            size="small"
            className="mt-2"
            data-testid="drawio-retry"
            onClick={() => {
              const last = lastAttemptRef.current;
              if (last && mountRef.current) {
                void renderInto(last.path, last.name, mountRef.current);
              }
            }}
          >
            重试
          </Button>
        </div>
      ) : null}
      {!busy && !error && !loaded ? (
        <div className="flex-1 flex items-center justify-center text-[12px] text-fg-dim" data-testid="drawio-empty">
          打开 .drawio 文件（diagram_gen / site_plan 产物）在此渲染
        </div>
      ) : null}
      <div ref={mountRef} className="flex-1 min-h-0 overflow-auto drawio-viewer-mount" data-testid="drawio-mount" />
    </div>
  );
}
