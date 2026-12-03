// vendored 上游 GenuiBlock 的 gaea 宿主桥（adapter 层，唯一可改处）。
// - action：gaea GenuiActionContext → steer/send 通道（上游 300ms 防抖内置）；
// - 持久化：native host 模式——gaea interaction.ts 自管 localStorage
//   （键沿用 gaea.genui.interaction，切换升级前已存交互状态不丢）；
// - 重资产：setGenuiAssetBase 指向 public/genui-assets/（sync 脚本拷入，
//   缺文件时上游自身出加载失败态）。
import "../adapter/dswTokens.css";
import "./genui-seam.css";
import { setGenuiAssetBase } from "../vendor/client/asset-loader.ts";
import {
  GenuiActionContext as VendorActionContext,
  GenuiBlock as VendorGenuiBlock,
  type BlockInteractionState,
} from "../vendor/client/embed.ts";
import type { GenuiSpec } from "../vendor/client/spec.ts";
import { useGenuiAction } from "../GenuiActionContext";
import { loadBlockState, saveBlockState } from "../interaction";

// 重资产 lazy bundle 基址；jsdom（vitest logic 项目）无 document 时跳过。
if (typeof document !== "undefined") {
  setGenuiAssetBase("/genui-assets/");
}

export type { BlockInteractionState };

export interface UpstreamBlockProps {
  spec: GenuiSpec;
  /** 有值启用持久化（会话+消息槽+指纹）；无值 = 流式 volatile 实例。 */
  stateKey?: string;
}

export function UpstreamBlock({ spec, stateKey }: UpstreamBlockProps) {
  const onAction = useGenuiAction();
  return (
    // vendor GenuiBlock 实现只读自家 GenuiActionContext（embed 导出的
    // props.onAction 字面是死参数，实现不消费）——gaea 的 handler 经
    // vendor context 注入，缺省时上游自身按纯展示态禁用交互件。
    <VendorActionContext.Provider value={onAction}>
      <VendorGenuiBlock
        spec={spec}
        stateKey={stateKey}
        animateEntrance={false}
        initialState={stateKey === undefined ? undefined : (loadBlockState(stateKey) ?? undefined)}
        onStateChange={
          stateKey === undefined ? undefined : (state: BlockInteractionState) => saveBlockState(stateKey, state)
        }
      />
    </VendorActionContext.Provider>
  );
}
