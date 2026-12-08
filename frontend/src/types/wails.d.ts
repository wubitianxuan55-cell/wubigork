/**
 * Wails 运行时类型声明
 * 为 window.go.app.App.* 与 window.runtime.* 提供类型安全，
 * 消除全站的 @ts-ignore 和 any 类型（T6-10.2「any 清零」）。
 *
 * 说明：Go 侧大量绑定返回 map[string]interface{}，无法穷举字段；
 * 动态载荷一律以 unknown 表达，由调用方用类型守卫/最小接口收窄。
 */
