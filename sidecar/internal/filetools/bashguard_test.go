package filetools

import (
	"strings"
	"testing"
)

// TestGuardRecursiveDeleteCdPrefix（fbmyab7wd1-0 回归）：`cd X && rm -rf 相对` 的
// 相对目标按 X 解析——此前恒按起始 cwd 拼接，报出 C:\AI\Gaea\草稿\_x 这种假路径。
// 拦截面不变（稚龙-1211 拍板：会话工作区内递归删除一律拦；cd 进去的目标就在
// 真实工作区内）——修的是解析与报错诚实性：reason 必须点名解析后的真实路径。
func TestGuardRecursiveDeleteCdPrefix(t *testing.T) {
	workspace := `C:\AI\Gaea`
	cmd := `cd "D:/新工作/bangong/黄甲/方案/编制" && rm -rf "草稿/_ch3_only"`
	if v := guardRecursiveDelete(cmd, workspace, false); !v.reject {
		t.Fatal("cd 进真实工作区后的相对删除应拦（稚龙-1211 拍板）")
	} else if !strings.Contains(v.reason, `D:\新工作`) {
		t.Errorf("reason 必须点名解析后的真实路径（不再拼启动根）: %+v", v)
	}
	// cd 到别处再删其子目录 → 也拦（cd 链把进入的目录当工作区锚，fail-closed：
	// 没带 cwd 参数时守卫分不清「真临时目录」与「模型工作区」——稚龙-1211 的
	// 灾难形态就是删进自己工作区；出路=显式带 cwd 参数或逐文件删）。
	cmd = `cd "D:/tmp-probe/cleanme" && rm -rf "sub"`
	if v := guardRecursiveDelete(cmd, workspace, false); !v.reject {
		t.Fatal("cd 链进入目录下的递归删除应拦（fail-closed）")
	} else if !strings.Contains(v.reason, `D:\tmp-probe\cleanme\sub`) {
		t.Errorf("reason 必须点名解析后的真实路径: %+v", v)
	}
	// 无 cd 前缀的相对删除按 workDir 解析（既有行为不回潮）。
	if v := guardRecursiveDelete(`rm -rf "草稿/_x"`, workspace, false); !v.reject {
		t.Fatal("无 cd 的相对删除按 workDir 解析应拒")
	}
}
