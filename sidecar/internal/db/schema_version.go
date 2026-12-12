package db

// schema_version.go — sidecar 新增（非 V4 原文件，2026-12-12）。
// 只读打开的旁车不能跑 runMigrations（会写 schema_meta），改用本函数把
// 库内 user_version 与迁移链长度对表：不一致即拒绝服务，让 V4 应用负责迁移。

// SchemaVersionCount 返回迁移链长度（= 当前 schema 版本）。
func SchemaVersionCount() int { return len(migrations) }
