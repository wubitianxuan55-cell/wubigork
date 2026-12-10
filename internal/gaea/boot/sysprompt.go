package boot

import (
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/gaea/gaea/internal/gaea/cache"
	"github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/genui"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/outputstyle"
	"github.com/gaea/gaea/internal/gaea/pins"
	"github.com/gaea/gaea/internal/gaea/skill"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
	"github.com/gaea/gaea/internal/gaea/vision"
)

// syspromptOut contains the artifacts produced by building the system prompt.
type syspromptOut struct {
	prompt     string
	skills     []skill.Skill
	compiler   *cache.Compiler
	runtimeCtx *cache.RuntimeLayer
	store      *skill.Store
	// readSkill 是实例化 read_skill 的解析闭包（刀2）：filter 收口 + 统计。
	readSkill func(name string) (string, error)
}

// openMemorySession 为本引擎打开记忆会话（2026-11-29 记忆体系重建）。
//
// 返回 nil（own=false）= 记忆总开关关闭。没注入记忆库时按 [retrieval] 配置自开
// 一个（own=true，调用方负责关闭）；记忆检索的模型固定 bge-m3 + bge-reranker-v2-m3
// （阈值按它们校准，见 mnemo.NewLocal）。板块键取 opts.MemoryBoard（空 = 办公），
// 可见范围 = 该板块的板块级目录 ∪ 本工作区目录，再按运行模式收窄。
func openMemorySession(ctx context.Context, cfg *config.Config, opts Options, memUserDir, cwd string) (*mnemo.Session, bool, error) {
	if cfg == nil || !cfg.Memory.Enabled {
		return nil, false, nil
	}
	st := opts.MemoryStore
	own := false
	if st == nil {
		s, err := mnemo.NewLocal(mnemo.LocalOptions{
			Root:          mnemo.RootUnder(memUserDir),
			EmbedBaseURL:  orDefault(cfg.Retrieval.EmbedBaseURL, "http://localhost:8080"),
			EmbedModel:    cfg.Retrieval.EmbedModel,
			RerankBaseURL: orDefault(cfg.Retrieval.RerankBaseURL, "http://localhost:8080"),
		})
		if err != nil {
			return nil, false, fmt.Errorf("记忆库打不开：%w", err)
		}
		st, own = s, true
	}
	board := strings.ToLower(strings.TrimSpace(opts.MemoryBoard))
	if board == "" {
		board = mnemo.BoardOffice
	}
	se, err := st.Session(ctx, mnemo.SessionOptions{
		Scope:      mnemo.Scope{Board: board, Workspace: cwd, Mode: opts.MemoryMode},
		DocUserDir: memUserDir,
	})
	if err != nil {
		if own {
			_ = st.Close()
		}
		return nil, false, fmt.Errorf("记忆会话装配失败（板块 %s）：%w", board, err)
	}
	return se, own, nil
}

// buildSystemPrompt assembles the L1 identity block: base system prompt +
// output style + language policy + persistent memory + skills index. It also
// scans the project profile and initialises the runtime context layer.
//
// mem 是本引擎的记忆会话（2026-11-29 记忆体系重建；nil = 记忆关闭、零注入）：
// 前缀块（规则文档 + 固化正文 + 索引行）由会话在开会话时装配并冻结，这里只是
// 拼上去——按名称排序、不含时间戳，所以召回与触达都不会翻动它。可见范围
// （板块 / 工作区 / 运行模式）在 openMemorySession 里定。
// 晨报预载与项目本体注入两块早已停注——它们与记忆索引逐条重复；系统提示词里
// 只留记忆前缀一处，正文另由逐轮召回按相关度注入。
// skillFilter/skillExtras（2026-11-15 刀2，图文板块技能子集）：filter 非空时
// 索引/slash/run_skill/ctrl.Skills 面只留放行名单；extras 追加宿主内嵌技能
// （appended before filter——extras 必须自证通过 filter）。read_skill 解析器
// 同步收口（同 filter），经 syspromptOut.readSkill 交 boot 注册实例化工具
// （替换全局 builtin 同名件——双引擎下全局注入（原 WireReadSkillResolver，已删）后建者覆盖
// 会跨引擎串仓，实例化是刀2 的结构性修复）。
// modeLine（2026-11-21 办公运行模式，众神殿 pan_1795202763988 终案）：非空时
// 在技能索引之后追加固定文本「当前模式 + 本档未载入能力组 + 切档指引」
// （DSH-r5 裁决：ToolHide 与模式提示必须同批上线，防能力无声消失）。空 =
// 零注入、现状逐字节。
func buildSystemPrompt(cfg *config.Config, cwd string, mem *mnemo.Session, stderrPath io.Writer, onSkillUse func(name string, ok bool), skillFilter func(name string) bool, skillExtras []skill.Skill, systemPromptOverride string, modeLine string, execBoard string) (*syspromptOut, error) {
	// 板块身份覆写（2026-11-16 图文身份分板）：非空顶替全局配置解析——图文
	// 引擎传自己的身份，不再吃办公 system_prompt。空 = 现状逐字节。
	var sysPrompt string
	if s := strings.TrimSpace(systemPromptOverride); s != "" {
		sysPrompt = s
	} else {
		var err error
		sysPrompt, err = cfg.ResolveSystemPrompt()
		if err != nil {
			return nil, err
		}
	}
	// 部署级提示词首拼接（刀14，dsh-context promptPrefix 蒸馏）：非空时置于
	// 所有会话系统提示词最前（outputstyle/语言策略/记忆/技能索引之前）。
	if prefix := strings.TrimSpace(cfg.Agent.PromptPrefix); prefix != "" {
		sysPrompt = prefix + "\n\n" + sysPrompt
	}
	if cwd == "" {
		cwd, _ = os.Getwd()
	}
	if st, ok := outputstyle.Resolve(cfg.Agent.OutputStyle, outputstyle.Dirs()); ok {
		sysPrompt = outputstyle.Apply(sysPrompt, st)
	}
	sysPrompt += "\n\n" + config.LanguagePolicy
	// GenUI 指针板块缝（fb-wenxue-1210 #13）：文学板纯写作会话 genui 实测零
	// 使用，指针+词汇手册指引是死重（词汇手册在 run_skill genui 内，指针在让
	// 模型自取）——ExecBoard=="wenxue" 不拼，genui 同时从文学技能放行名单摘除
	//（app.wenxueAllowedSkills），五面同源收口。办公/通用（空板）不变。
	if execBoard != "wenxue" {
		sysPrompt += "\n\n" + genui.OfficePointer
	}

	// 记忆前缀（2026-11-29 记忆体系重建）：规则文档 + 固化条目正文 + 索引行，
	// 由会话视图在开会话时装配并冻结。没有记忆也没有规则文档时是空串、零注入。
	if mem != nil {
		if block := mem.Prefix(); block != "" {
			sysPrompt = strings.TrimRight(sysPrompt, "\n") + "\n\n" + block
		}
	}
	// 常用资料（已固定）：工作区 .gaea/pinned.json 清单自动带入新会话，
	// 文本类附正文摘要、办公文档列名按需读取（装配而非灌输）。
	if block := pins.Block(cwd); block != "" {
		sysPrompt = strings.TrimRight(sysPrompt, "\n") + "\n\n" + block
	}
	builtin.SetSearchConfig(cfg.Search)
	builtin.SetSearchProxy(cfg.NetworkProxySpec())
	// 3.0 Step 3d Provider Seam：搜索/检索/视觉/文档转换后端由 gaea.toml 配置驱动，
	// 零值回落各自默认（本地 herdsman 兼容端点），切换后端只改配置、代码零改动。
	builtin.SetSearchEngineOrder(cfg.Search.EngineOrder)
	builtin.SetRetrievalRuntime(builtin.RetrievalRuntime{
		EmbedKind:     cfg.Retrieval.EmbedKind,
		EmbedBaseURL:  cfg.Retrieval.EmbedBaseURL,
		EmbedModel:    cfg.Retrieval.EmbedModel,
		RerankKind:    cfg.Retrieval.RerankKind,
		RerankBaseURL: cfg.Retrieval.RerankBaseURL,
		RerankModel:   cfg.Retrieval.RerankModel,
	})
	vision.SetVisionRuntime(vision.VisionRuntime{
		Kind:    cfg.Vision.Kind,
		BaseURL: cfg.Vision.BaseURL,
		Model:   cfg.Vision.Model,
	})
	builtin.SetMarkdownConverterRuntime(builtin.MarkdownConverterRuntime{
		Kind: cfg.MarkdownConverter.Kind,
	})

	skillStore := skill.New(skill.Options{ProjectRoot: cwd, CustomPaths: cfg.SkillCustomPaths(), Stderr: stderrPath})
	// 可见集合唯一装配点（2026-11-15 众神殿首刀）：合并+同名去重（store-first）
	// + filter 收口一次完成——技能索引/read_skill/run_skill 三面共享同一可见
	// 集合（run_skill 经 Options 分流取 sp.skills，见 Build 内 run_skill 构造位）。
	skills := skill.VisibleSkills(skillStore.List(), skillExtras, skillFilter)
	sysPrompt = skill.ApplyIndex(sysPrompt, skills)
	// 运行模式行（2026-11-21 终案）：紧随技能索引——模式告知在能力清单旁边
	// 语义最顺（本档未载入的能力组与切档指引同段）；PromptSuffix 之前，不碰
	// 部署级「最后」语义。空串零注入（standard 缺省配置不传）。
	if line := strings.TrimSpace(modeLine); line != "" {
		sysPrompt = strings.TrimRight(sysPrompt, "\n") + "\n\n" + line
	}

	// read_skill 解析器（实例化，经 syspromptOut.readSkill 交 boot 注册；
	// 2026-11-15 刀2 起不再走全局注入（原 WireReadSkillResolver，已删）——双引擎串仓缝）。
	readSkillResolve := func(name string) (string, error) {
		if !toolAllowed(skillFilter, name) {
			if onSkillUse != nil {
				onSkillUse(name, false)
			}
			return "", fmt.Errorf("skill %q not found", name)
		}
		for _, sk := range skills {
			if sk.Name == name {
				if onSkillUse != nil {
					onSkillUse(name, true)
				}
				return sk.Body, nil
			}
		}
		if onSkillUse != nil {
			onSkillUse(name, false)
		}
		return "", fmt.Errorf("skill %q not found", name)
	}

	// 部署级提示词尾拼接（刀14）：非空时置于全部装配块（记忆/晨报/项目/
	// 固化/固定资料/技能索引）之后，保证「最后」语义；空串零注入。
	if suffix := strings.TrimSpace(cfg.Agent.PromptSuffix); suffix != "" {
		sysPrompt = strings.TrimRight(sysPrompt, "\n") + "\n\n" + suffix
	}

	projectProfile := &cache.Profile{}
	projectProfile.Scan(cwd)
	compiler := cache.New(sysPrompt, nil)

	runtimeCtx := cache.NewRuntimeLayer()
	runtimeCtx.SetProject(cache.ProjectState{
		Language:     projectProfile.Language,
		Module:       projectProfile.Module,
		EntryPoints:  projectProfile.EntryPoints,
		TopDirs:      projectProfile.TopDirs,
		TotalFiles:   projectProfile.TotalFiles,
		Dependencies: projectProfile.Dependencies,
		RootPath:     filepath.Base(cwd),
	})
	runtimeCtx.SetCompactL2(true)

	return &syspromptOut{
		prompt:     sysPrompt,
		skills:     skills,
		compiler:   compiler,
		runtimeCtx: runtimeCtx,
		store:      skillStore,
		readSkill:  readSkillResolve,
	}, nil
}
