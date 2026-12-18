# 众神殿后端梳理完善（2026-12-18）

本次只收紧后端不变量，不改前端、席位身份或议事协议。

## 持久化

- 原子写改成每写者独占临时名并在 finally 清理，避免并发写共用 `.tmp`。
- `remove` 取消该场节流 flush，定时闭包核对 cache 身份，删除后不会写复活。
- `inventory` 不再 `flushAll`；只读轮询不重写档案、不刷新 `updatedAt`。
- 新场 ID 防碰撞；`list` 将读入的档案回填 cache。
- Verdict 哈希剔除 `verdictSha256` 元字段，签注前后保持一致。

## 状态机与收口

- `completed` 不可重复覆盖 verdict，也不可被 cancel 改成 cancelled。
- 收口前先把 open 台账转 dissent，再由 store 一次写 session 与 results Markdown。
- 手动/工具收口成功会 abort 在途循环；`runSeat` 在 abort 后丢弃晚到结果。
- 循环退出 finally 窗口收到新点火会排队补点，cancel 后立即 resume 不再丢循环。
- 所有 await 后检查 abort，旧循环不会在续跑开始后继续写 failed/running。

## 重启、停车与兼容

- 启动恢复把 running 改 interrupted，并清空旧进程 `live`；旧 interrupted+live 同样自愈。
- cancel 清 pendingQuestion / gatePending / gateReason，resume 对旧 cancelled 残留标记自愈。
- answer/gate 必须有真实停车点，ask 必须属于本场名册，completed 禁止追加输入。
- 父场续议同时承接 open 与 dissent（保留异议）；非法 parentId 在建档前失败。
- seatId 进入文件名前拒绝路径分隔符与 `..`；围栏代码块（``` / ~~~）内 NEEDS INPUT 不误停车。

## 执行器

- 进程关闭后 flush 没有末尾换行的最后一条 JSON。
- 非零退出与 `turn.failed` 即使带部分文本也返回失败，不写正式陈词。
- 超时/abort 终止整棵进程树并移除监听，流式回调不重复触发。
- Grok 与 DeepSeek 的 OpenAI 兼容回落错误正确标注提供方。

## 验证

- `pantheon.test.mjs`：131 passed，0 failed（本轮从 112 增加 19 项）。
- `host-smoke/all.mjs`：9 份全绿。
- `verify-all.mjs --checks`：6 步全绿。
- 3094 重启后：旧 interrupted 场 `LiveSeats=0`；连续 inventory 的 `updatedAt` 稳定；ZCode 原生 ACP / GLM-5.3-Flash 探针不变。
