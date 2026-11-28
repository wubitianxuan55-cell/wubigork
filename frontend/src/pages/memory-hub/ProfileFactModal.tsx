// pages/memory-hub/ProfileFactModal.tsx — 画像事实的「新建 / 编辑」弹窗：自
// gaea/components/memoryhub/ProfileLibrary.tsx 原样拆出（2026-11-28 记忆中枢重构）。
// 字段、顺序、校验、文案、占位符都不变。只管表单：存盘走 onSave、关闭走 onClose，
// 本组件不碰 bridge。
import { useLayoutEffect, useRef, useState } from "react";
import { Form, Input, Modal } from "antd";
import type { ProfileFactView } from "../../gaea/lib/types";

export interface ProfileFactModalProps {
  open: boolean;
  /** 编辑时传原条目；新建时传 null/undefined */
  initial?: ProfileFactView | null;
  onSave: (f: ProfileFactView) => Promise<void>;
  onClose: () => void;
}

/** 灌进表单的初值：新建 = 旧库 openCreate 的默认 type/kind；编辑 = 该条目的全部字段。 */
function seedOf(initial: ProfileFactView | null | undefined): Record<string, unknown> {
  if (!initial) return { type: "user", kind: "semantic" };
  // 「标签」在表单里是逗号分隔的单行输入，线格式却是数组：先拼成输入框本来就显示的那一串
  // （"a,b"）。旧库把数组直接灌给 Input，显示相同，但保存时 (v.tags ?? "").split(",") 会抛
  // TypeError——后端 GaeaProfileList 恒返回数组（nonNilStrings），旧库的编辑保存因此存不进去。
  return { ...initial, tags: (initial.tags ?? []).join(",") };
}

export function ProfileFactModal({ open, initial = null, onSave, onClose }: ProfileFactModalProps): JSX.Element {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  // 打开时（或开着时换了条目）按 initial 复位表单。destroyOnHidden 只卸载字段、不清 form
  // store，所以每次都先 resetFields 再灌值——同旧库 openCreate；旧库 openEdit 是全量覆盖、
  // 不 reset，这里统一成一种写法，回填结果一致。
  // 认的是条目名，不是 initial 的对象引用：页面常在 render 里现拼 initial（引用每次渲染都
  // 变），不能因此把用户正在输入的内容冲掉。用 layout effect 是赶在首帧绘制前灌完值。
  const entryName = initial?.name ?? "";
  const seededRef = useRef<{ open: boolean; name: string } | null>(null);
  useLayoutEffect(() => {
    const prev = seededRef.current;
    seededRef.current = { open, name: entryName };
    // 已经开着、且还是同一条（或同为新建）：不动表单。
    if (!open || (prev?.open && prev.name === entryName)) return;
    form.resetFields();
    form.setFieldsValue(seedOf(initial));
  }, [open, initial, entryName, form]);

  const handleOk = async () => {
    setSaving(true);
    try {
      // 必填缺失：Form 已在字段下就地提示（旧库文案），到此为止。旧库这里会把 validateFields
      // 的 rejection 漏成未处理异常，这里不外抛。
      const v = await form.validateFields().catch(() => null);
      if (!v) return;
      // 与旧库 handleSubmit 一致，除一处：表单里没有 kind 输入项，validateFields 只回
      // 注册过的字段——旧库因此把每条编辑过的画像的 kind 都重置成 "semantic"。现在
      // 编辑保留原条目的 kind（2026-11-28 记忆中枢重构）。
      const fact: ProfileFactView = {
        name: initial?.name ?? v.name,
        title: v.title ?? "",
        description: v.description,
        type: v.type ?? "user",
        kind: initial?.kind ?? "semantic",
        tags: (v.tags ?? "").split(",").map((s: string) => s.trim()).filter(Boolean),
        body: v.body,
      };
      try {
        await onSave(fact);
      } catch (err) {
        // 存不进去：弹窗保持打开、可以改了再存；原因就地显示（正文栏下方），不只进控制台。
        const reason = err instanceof Error ? err.message : String(err);
        console.error("[ProfileFactModal] 保存失败", err);
        form.setFields([{ name: "body", errors: [`保存失败：${reason}`] }]);
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={initial ? "编辑画像" : "新建画像"}
      open={open}
      onCancel={onClose}
      onOk={handleOk}
      okText="保存"
      destroyOnHidden
      transitionName=""
      maskTransitionName=""
      cancelText="取消"
      width={560}
      okButtonProps={{ loading: saving }}
    >
      <Form form={form} layout="vertical" size="small">
        {!initial && (
          <Form.Item label="名称（kebab-case，如 prefers-tabs）" name="name" rules={[{ required: true, message: "请输入名称" }]}>
            <Input placeholder="prefers-tabs" />
          </Form.Item>
        )}
        <Form.Item label="标题" name="title">
          <Input placeholder="用户偏好（可选）" />
        </Form.Item>
        <Form.Item label="描述（一行摘要）" name="description" rules={[{ required: true, message: "请输入描述" }]}>
          <Input placeholder="如：用户喜欢先给大纲再展开" />
        </Form.Item>
        <Form.Item label="正文" name="body" rules={[{ required: true, message: "请输入正文" }]}>
          <Input.TextArea rows={4} placeholder="事实细节（Markdown）" />
        </Form.Item>
        <div className="grid grid-cols-2 gap-3">
          <Form.Item label="类型" name="type">
            <Input />
          </Form.Item>
          <Form.Item label="标签（逗号分隔）" name="tags">
            <Input placeholder="办公, 写作风格" />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
}
