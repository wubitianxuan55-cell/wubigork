package workcost

// projectapply.go —— 把解析出的项目 bundle 落库（资源库 + 消耗定额库 + 清单层）。
//
// 这是「最近项目录入」的执行端：一份五表产物 → 工料机资源 + 每清单项一条消耗
// 定额（定额子目 = 清单项/工序）+ 分部分项清单。综合单价是核算输出，由
// ComposeQuota 现算，不落库（避免把派生值当输入存下来又和资源价漂移）。
//
// 文件向库的规矩靠（2026-11-25 用户拍板「数据库要定规矩，不是比着几个文件去
// 适配」，规矩见 rules.go）：
//   - 项目专业/地区/计价期是调用方给的规范值，文件里没有就不猜（空=待整理）；
//     新定额的专业 = 项目专业——定额专业随来源定，跨专业不并成一条；
//   - 工料机按地区分行：同身份不同地区是两行，一个地区的价不顶掉另一个地区的；
//     每条有价的工料机记一条价格事实（期 + 地区 + 来源），同簿重导幂等；
//   - 文件里不合规矩的行（类别不在四类内）拒收并点名，不冒充合格数据。
//
// 幂等：资源按身份 UPSERT；定额按编码解析规则复用；清单按（项目,编码）更新。
// 重复导入同一份文件不会制造重复数据。

import (
	"fmt"
	"sort"
	"strings"
)

// ApplyProjectResult 一次项目落库的结果。
type ApplyProjectResult struct {
	Project     string `json:"project"`
	ResourceNew int    `json:"resourceNew"`
	ResourceUpd int    `json:"resourceUpd"`
	QuotaNew    int    `json:"quotaNew"`
	QuotaUpd    int    `json:"quotaUpd"`
	Lines       int    `json:"lines"`
	// ResourceRenamed 工料机编码被别的资源占用、消歧成「码-N」的条数（含量行已
	// 按别名落到消歧码上，不会悬空）。两份价格表各写各的 L01 时会发生。
	ResourceRenamed int `json:"resourceRenamed"`
	// RegionMerged 身份四要素同的既有行被并入的明细（铜陵反馈 #18；并入面见
	// regionMergeDecision：本次没给地区、原行没标地区、或原行地区不是字典值），
	// 形如 "L01 普工（地区 未标注→安徽省/铜陵市）"。
	RegionMerged []string `json:"regionMerged,omitempty"`
	// RegionRows 同身份在别的地区已有规范行、本次按地区分行新建的明细
	// （百锦路反馈 #3：原行地区不再被改写），形如 "KWH-2 施工用电（id=2009）：同身份已有 四川省/遂宁市 的行 KWH，按地区分行新建"。
	RegionRows []string `json:"regionRows,omitempty"`
	// Renames 消歧明细（工作簿码 → 库内码 + 落库 id），回执给模型做后续
	// dedupe/classify 引用（反馈 #18：只给计数时模型拿不到数字 id，链路卡死）。
	Renames []string `json:"renames,omitempty"`
	// QuotaDerived 跨专业另立（借鉴外专业同码定额）的定额条数。
	QuotaDerived int `json:"quotaDerived"`
	// QuotaMerged 同名归并的定额块数（簿里的码库里没有，但库内已有同工序同规格的
	// 定额——挂过去不另建，2026-11-30）；QuotaMerges 是明细（簿内码 → 库内码）。
	QuotaMerged int      `json:"quotaMerged"`
	QuotaMerges []string `json:"quotaMerges,omitempty"`
	// QuotaRevised 这次导入改写了既有定额（头字段或含量行变了）、留了修订快照的条数；
	// QuotaRevisions 是明细（定额码 + 改了什么）。旧版存在 gf_quota_revisions，
	// cost_library action=quota_history 可查（2026-12-01 025B 反馈 A7）。
	QuotaRevised   int      `json:"quotaRevised"`
	QuotaRevisions []string `json:"quotaRevisions,omitempty"`
	// PriceFacts 写入的价格事实条数。
	PriceFacts int `json:"priceFacts"`
	// Intake 入库体检（只读显形，2026-11-30）：三层分解细度的错位与同工序候选。
	// 落库**之前**算——库里此时还没有本次新建的定额，与演练回执看到的是同一份库。
	Intake *IntakeReport `json:"intake,omitempty"`
	Errors []string      `json:"errors"`
}

// clRegionOrNone 回执里的地区显示：空=未标注。
func clRegionOrNone(region string) string {
	if strings.TrimSpace(region) == "" {
		return "未标注"
	}
	return region
}

// truncateRunes 截到 n 个字符（回执里引用文件原文用，避免整段说明刷屏）。
func truncateRunes(s string, n int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= n {
		return string(r)
	}
	return string(r[:n]) + "…"
}

// QuotaCodeForItem 清单项编码 → 定额编码。
// 模版里清单编码本身已是稳定工序码（WP01/SF02/BJ03），直接用；缺失时按标题
// 兜底生成（保证每条清单项都有可引用锚点）。
func QuotaCodeForItem(it ProjectItem) string {
	if c := strings.TrimSpace(it.Code); c != "" {
		return c
	}
	if slug := SlugFromTitle(it.Title); slug != "" {
		return "AUTO-" + slug
	}
	return ""
}

// SlugFromTitle 标题 → 稳定 slug（仅保留 ASCII 字母数字与汉字，压缩连字符）。
func SlugFromTitle(title string) string {
	var b strings.Builder
	lastDash := false
	for _, r := range strings.ToLower(strings.TrimSpace(title)) {
		switch {
		case r >= 'a' && r <= 'z' || r >= '0' && r <= '9' || r >= 0x4e00 && r <= 0x9fff:
			b.WriteRune(r)
			lastDash = false
		default:
			if !lastDash && b.Len() > 0 {
				b.WriteRune('-')
				lastDash = true
			}
		}
		if b.Len() >= 48 {
			break
		}
	}
	return strings.Trim(b.String(), "-")
}

// ApplyProjectBundle 把项目 bundle 落库：先资源、后定额（定额引用资源编码）、
// 最后清单层。
//
// 资源清单以「工料机价格」为准；若消耗行引用了资源表里没有的编码，按零价
// 核算并记入 Errors——不静默丢弃，因为丢一条资源等于让某条工序的综合单价
// 偏低而无人知晓。
func (s *Store) ApplyProjectBundle(b *ProjectBundle) ApplyProjectResult {
	// Errors 构造即非 nil：nil 切片经 Wails JSON 序列化成 null，前端 res.errors.length 会崩。
	res := ApplyProjectResult{Project: b.Project, Lines: len(b.Lines), Errors: []string{}}
	if err := s.requireDB(); err != nil {
		res.Errors = append(res.Errors, err.Error())
		return res
	}

	// ⓪ 导入口径过规矩（ImportScope）：不过规矩整份拒收——带病入库比不入更糟。
	specialty, region, period, err := s.ImportScope(b)
	if err != nil {
		res.Errors = append(res.Errors, err.Error())
		return res
	}

	// ① 资源：文档编码优先保留（它是消耗量表 VLOOKUP 的锚点）。
	idx, err := s.ResourceIndex()
	if err != nil {
		res.Errors = append(res.Errors, "读取资源索引失败: "+err.Error())
		return res
	}
	// alias 工作簿编码 → 库内规范编码：同身份的既有行保留原码、撞码行消歧成「码-N」，
	// 本次的含量行一律按别名落到规范编码上（此前换码后含量行会悬空或错指）。
	alias := map[string]string{}
	canonical := func(code string) string {
		if c, ok := alias[code]; ok {
			return c
		}
		return code
	}
	for _, pr := range b.Resources {
		r := Resource{
			Code:         strings.TrimSpace(pr.Code),
			Kind:         normalizeKind(pr.Kind),
			Title:        strings.TrimSpace(pr.Title),
			Spec:         strings.TrimSpace(pr.Spec),
			Unit:         strings.TrimSpace(pr.Unit),
			BasePrice:    pr.Price,
			CurrentPrice: pr.Price,
			Region:       region,
			Source:       strings.TrimSpace(pr.Source),
			Note:         strings.TrimSpace(pr.Note),
			Status:       "现行",
		}
		if r.Code == "" && r.Title == "" {
			continue
		}
		if r.Code == "" {
			res.Errors = append(res.Errors, fmt.Sprintf("资源「%s」无编码，已跳过", r.Title))
			continue
		}
		if r.Title == "" {
			res.Errors = append(res.Errors, fmt.Sprintf("资源 %s 无名称，已跳过", r.Code))
			continue
		}
		// 编码得像编码：整格同一段说明文字的「行」不是工料机（规矩见 rules.go）。
		if ok, why := CodeWellFormed(r.Code); !ok {
			res.Errors = append(res.Errors, fmt.Sprintf("工料机价格表里有一行不是工料机（%s），已拒收——若是说明文字请挪出数据区或留空编码列：%s", why, truncateRunes(r.Code, 24)))
			continue
		}
		if !isKnownKind(r.Kind) {
			res.Errors = append(res.Errors, fmt.Sprintf("资源 %s（%s）的类别「%s」不在 人工/材料/机械/外委 之内，已拒收——把文件里这一行的类别改成四类之一再导入",
				r.Code, r.Title, pr.Kind))
			continue
		}
		prev, err := s.findResourceByIdentity(r)
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("资源 %s（%s）身份回查失败: %v", r.Code, r.Title, err))
			continue
		}
		var splitFrom *Resource // 同身份、别的地区的那一行（按地区分行新建时回执点名）
		if prev == nil {
			// 第二跳：四要素同、恰好一行的既有行，并不并由 regionMergeDecision
			// 裁决（铜陵 #18 的并入面收窄到「地区缺失 / 未规范」；百锦路 #3：
			// 地区不同的既有行不再被改写地区，改走按地区分行新建）。
			// SaveResource 的身份回查含地区，并入时必须显式继承原行 id/code/
			// 地区它才会走 UPDATE（code 是库里消耗行的引用锚点，不换码）。
			if p2, e2 := s.ResolveResourcePrev(r); e2 != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("资源 %s（%s）身份回查失败: %v", r.Code, r.Title, e2))
				continue
			} else if p2 != nil {
				existingInDict := false
				if strings.TrimSpace(p2.Region) != "" {
					ok, e3 := s.DictHas(DictRegion, p2.Region)
					if e3 != nil {
						res.Errors = append(res.Errors, fmt.Sprintf("资源 %s（%s）地区字典查询失败: %v", r.Code, r.Title, e3))
						continue
					}
					existingInDict = ok
				}
				if merge, region := regionMergeDecision(r.Region, p2.Region, existingInDict); merge {
					prev = p2
					r.ID = p2.ID
					r.Code = p2.Code
					r.Region = region
					res.RegionMerged = append(res.RegionMerged, fmt.Sprintf("%s %s（地区 %s→%s）",
						p2.Code, r.Title, clRegionOrNone(p2.Region), clRegionOrNone(region)))
				} else {
					splitFrom = p2
				}
			}
		}
		if prev != nil {
			// 同身份既有行：改价不改身份。这次导入没带的分类/来源/备注不被清空，
			// 价格读成 0（公式无缓存值）也不顶掉已有价。
			r.CategoryPath = prev.CategoryPath
			if r.Source == "" {
				r.Source = prev.Source
			}
			if r.Note == "" {
				r.Note = prev.Note
			}
			if pr.Price <= 0 {
				r.BasePrice, r.CurrentPrice, r.PriceDate = prev.BasePrice, prev.CurrentPrice, prev.PriceDate
			} else {
				r.PriceDate = period
			}
		} else if pr.Price > 0 {
			r.PriceDate = period
		}
		renamed := false
		if prev == nil {
			// 新行但编码已被别的工料机占用：消歧成「码-N」，不靠 UNIQUE 约束报错了事。
			if _, taken := idx[r.Code]; taken {
				free, e := s.FreeResourceCode(r.Code)
				if e != nil {
					res.Errors = append(res.Errors, fmt.Sprintf("资源编码 %s 消歧失败: %v", r.Code, e))
					continue
				}
				r.Code = free
				res.ResourceRenamed++
				renamed = true
			}
		}
		saved, err := s.SaveResource(r)
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("资源 %s（%s）落库失败: %v", pr.Code, r.Title, err))
			continue
		}
		if splitFrom != nil {
			res.RegionRows = append(res.RegionRows, fmt.Sprintf("%s %s（id=%d）：同身份已有 %s 的行 %s，按地区分行新建",
				saved.Code, saved.Title, saved.ID, clRegionOrNone(splitFrom.Region), splitFrom.Code))
		}
		if renamed {
			res.Renames = append(res.Renames, fmt.Sprintf("%s → %s (id=%d)", pr.Code, saved.Code, saved.ID))
		}
		alias[strings.TrimSpace(pr.Code)] = saved.Code
		if prev != nil {
			res.ResourceUpd++
		} else {
			res.ResourceNew++
		}
		if pr.Price > 0 && period != "" {
			if err := s.RecordPriceFact(saved.ID, pr.Price, period, saved.Region, "",
				"项目导入："+b.FileName, ""); err != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("资源 %s（%s）价格事实落库失败: %v", saved.Code, saved.Title, err))
			} else {
				res.PriceFacts++
			}
		}
		idx[saved.Code] = *saved
	}

	// ② 消耗行按（清单项, 定额块）分组（资源码一律落到库内规范编码上）。
	type qkey struct{ item, quota string }
	grouped := map[qkey][]QuotaItem{}
	order := []string{}
	seenItem := map[string]bool{}
	itemTitle := map[string]string{}
	itemUnit := map[string]string{}
	for _, l := range b.Lines {
		k := qkey{l.ItemCode, strings.TrimSpace(l.QuotaCode)}
		if !seenItem[l.ItemCode] {
			seenItem[l.ItemCode] = true
			order = append(order, l.ItemCode)
		}
		rc := canonical(strings.TrimSpace(l.ResourceCode))
		it := QuotaItem{
			ResourceCode: rc,
			Kind:         l.Kind,
			Title:        l.ResourceTitle,
			Unit:         l.Unit,
			Quantity:     l.Quantity,
			// ResourcePrice 刻意留 0：核算时按资源**现行价**取值，避免把文档里
			// 的旧价当快照钉死（快照只在资源缺失时兜底）。
			ResourcePrice: 0,
		}
		if r, ok := idx[rc]; ok {
			it.Kind = r.Kind
			it.Title = r.Title
			it.Unit = r.Unit
		} else {
			res.Errors = append(res.Errors,
				fmt.Sprintf("消耗行引用了未定义的资源编码 %s（清单项 %s），按零价核算", l.ResourceCode, l.ItemCode))
		}
		grouped[k] = append(grouped[k], it)
		itemTitle[l.ItemCode] = l.ItemTitle
		itemUnit[l.ItemCode] = l.ItemUnit
	}

	// ③ 定额：以解析出的清单项为骨架（保证即使无消耗行的项也留下痕迹），
	// 再并入只在消耗行/定额块里出现的编码。
	items := append([]ProjectItem(nil), b.Items...)
	known := map[string]bool{}
	for _, it := range items {
		known[it.Code] = true
	}
	for _, code := range order {
		if !known[code] {
			items = append(items, ProjectItem{Code: code, Title: itemTitle[code], Unit: itemUnit[code]})
			known[code] = true
		}
	}
	// 三级行组：定额块所属清单必须存在（用户只在汇总行填码，块随行携带码）。
	for _, blk := range b.QuotaBlocks {
		if !known[blk.ItemCode] {
			res.Errors = append(res.Errors, fmt.Sprintf("定额块 %s 挂在不存在的清单项 %s 上，已跳过", blk.Code, blk.ItemCode))
		}
	}

	// 每个清单项的定额块：三级行组按块走；旧 1:1 形态合成单块（码=清单码）。
	// lineKey 是该块消耗行在 grouped 里的分组键——显式块的行自带定额码，合成块
	// 的行不带（空串）。查错键=定额丢全部含量行（2026-11-25 实测踩到）。
	type applyBlock struct {
		ProjectQuotaBlock
		lineKey string
	}
	blocksByItem := map[string][]applyBlock{}
	seenBlock := map[string]bool{}
	for _, blk := range b.QuotaBlocks {
		if blk.Code == "" || !known[blk.ItemCode] {
			continue
		}
		// 同一清单重复挂同一条定额：只留首个（挂接表按 清单+定额 唯一，重复块
		// 只会让含量行重复落、合价翻倍）。
		dupKey := blk.ItemCode + "\x00" + strings.TrimSpace(blk.Code)
		if seenBlock[dupKey] {
			res.Errors = append(res.Errors, fmt.Sprintf("清单项 %s 重复挂了定额 %s，只取第一个", blk.ItemCode, blk.Code))
			continue
		}
		seenBlock[dupKey] = true
		blocksByItem[blk.ItemCode] = append(blocksByItem[blk.ItemCode],
			applyBlock{ProjectQuotaBlock: blk, lineKey: strings.TrimSpace(blk.Code)})
	}

	// 入库体检（只读显形）：同工序已在库 / 疑似同工序 / 带项目参数 / 整件定额 /
	// 包价工料机 / 清单未走定额。只进回执，不影响下面的落库。
	if inq, noQuota := IntakeFromBundle(b); len(inq) > 0 || len(noQuota) > 0 {
		for i := range inq {
			inq[i].Specialty = specialty
		}
		if rep, e := s.AuditIntake(inq, noQuota); e == nil {
			res.Intake = rep
		} else {
			res.Errors = append(res.Errors, "入库体检失败: "+e.Error())
		}
	}

	// 定额编码解析：原码 → 全局唯一定额编码。清单层的 quota_code 引用主定额
	// （第一块）的解析码；挂接全量走 billLinks（1:N，块系数随行）。
	resolved := map[string]string{}
	billLinks := map[string][]ProjectQuotaBlock{}
	src := fmt.Sprintf("项目导入：%s", b.FileName)
	for _, it := range items {
		blocks := blocksByItem[it.Code]
		if len(blocks) == 0 {
			// 清单只能挂定额（2026-11-30 用户红线「口子不能开」）：没有定额块的清单行
			// 不再拿清单编码凭空造一条定额——那是假走定额。清单行照落、不挂定额，
			// 回执点名，cost_audit 的「无计价路径」接着报；补上定额块重导即可。
			res.Errors = append(res.Errors, fmt.Sprintf("清单项「%s」没有定额块——清单只能挂定额（单资源的活也建一条单资源定额）；补定额块后重导", it.Title))
			continue
		}
		for bi, blk := range blocks {
			origCode := blk.Code
			title := firstNonEmpty(blk.Title, strings.TrimSpace(it.Title), itemTitle[it.Code])
			unit := firstNonEmpty(blk.Unit, strings.TrimSpace(it.Unit), itemUnit[it.Code])
			rr, err := s.ResolveQuota(origCode, title, unit, it.Feature, src, specialty)
			if err != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("定额编码解析失败 %s（%s）: %v", origCode, title, err))
				continue
			}
			if rr.SameIdentity {
				res.QuotaMerged++
				res.QuotaMerges = append(res.QuotaMerges, fmt.Sprintf("%s「%s」→ %s", origCode, title, rr.Code))
			}
			if bi == 0 {
				resolved[it.Code] = rr.Code
			}
			billLinks[it.Code] = append(billLinks[it.Code], ProjectQuotaBlock{
				ItemCode: it.Code, Code: rr.Code, Factor: blk.Factor,
			})
			if rr.Reuse {
				res.QuotaUpd++
			} else {
				res.QuotaNew++
			}
			if rr.Derived != "" {
				res.QuotaDerived++
			}
			var existing *Quota
			if rr.Reuse {
				var err error
				if existing, err = s.GetQuota(rr.Code); err != nil {
					existing = nil
				}
			}
			q := Quota{
				Code:      rr.Code,
				OrigCode:  origCode,
				Title:     title,
				Specialty: specialty,
				Region:    region,
				Unit:      unit,
				// 备注与分类是定额自己的，不再抄清单的特征与分部——那是「定额不是定额」
				// 在表结构上的来源（2026-11-30）。备注取定额行「备注」列（工序说明 /
				// 含量算式 / 「单资源定额」声明）；此前它不进库，算式只活在脚本里。
				CategoryPath: "",
				Source:       src,
				Note:         strings.TrimSpace(blk.Note),
				DerivedFrom:  rr.Derived,
				Items:        grouped[qkey{it.Code, blk.lineKey}],
			}
			if existing != nil {
				// 既有定额的分类不因这次导入没带而被清空；备注随定额行刷新，没带才保留。
				q.Note = firstNonEmpty(strings.TrimSpace(blk.Note), existing.Note)
				q.CategoryPath = existing.CategoryPath
				// 专业随来源定：同项目重导入时项目专业改了，它的定额跟着改；尚未标注
				// 专业的既有定额被复用时顺手标上。其余情况专业不动（定额专业固定）。
				if specialty != "" && existing.Specialty != specialty &&
					(existing.Source == src || existing.Specialty == "") {
					if err := s.setQuotaSpecialty(rr.Code, specialty); err == nil {
						existing.Specialty = specialty
					}
				}
				// 地区与上游项目挂钩（同专业跟随纪律的同款）：同项目重导入时项目地区
				// 改了跟着改；未标地区的既有定额被复用时顺手补标；已标地区的跨项目
				// 复用不动——首标纪律，不因别的项目改写。跨项目复用（同码同内容）可
				// 以地区不同，这里必须默认保持既有值，不能被 q 字面量带的项目地区覆写。
				q.Region = existing.Region
				if region != "" && existing.Region != region &&
					(existing.Source == src || existing.Region == "") {
					if err := s.setQuotaRegion(rr.Code, region); err == nil {
						q.Region = region
					}
				}
			// 既有定额的头字段不因这次导入没带而被清空。
			q.Specialty = firstNonEmpty(specialty, existing.Specialty)
			// 分部回填（fbmy9b5ji3-0，2026-12-30 白天裁决同意=按反馈方向）：定额
			// chapter 此前整批空着（11-30 拍板不抄清单字段是对的——不许**覆写**；
			// 现口径=定额自己已有分部的保留，空着才继承本次所属清单行的分部——
			// 4,509 条导入后 chapter 全空的缺口就是这条继承）。
			q.Chapter = firstNonEmpty(existing.Chapter, it.Division)
				q.DerivedFrom = firstNonEmpty(rr.Derived, existing.DerivedFrom)
				if existing.OrigCode != "" {
					q.OrigCode = existing.OrigCode
				}
				switch {
				case !rr.SameSource && len(existing.Items) > 0:
					// 同专业同内容复用（别的项目）：既有定额是本专业的标准，已有
					// 消耗行**保持不动**（不因新项目的同名项覆盖标准）；空定额则
					// 采用本项目的消耗行补齐。
					continue
				case len(q.Items) == 0:
					// 同项目重导入但本次工作簿没给消耗行：保留既有消耗行，不清空。
					q.Items = existing.Items
				}
			}
			_, rev, err := s.SaveQuotaWithRevision(q, idx, src)
			if err != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("定额 %s（%s）落库失败: %v", rr.Code, title, err))
			} else if rev != nil {
				res.QuotaRevised++
				res.QuotaRevisions = append(res.QuotaRevisions, fmt.Sprintf("%s「%s」第 %d 版被替换（旧版落库 %s）：%s",
					rev.QuotaCode, rev.Title, rev.Rev, rev.ChangedAt, rev.Diff))
			}
		}
	}

	// ④ 清单层落库（SchemaV28）：分部分项清单（编码/名称/单位/**工程量**）
	// 是工程实体的一等数据——此前只活在 xlsx 里，费用汇总面板只能空手试算。
	// 工程量优先取综合单价表的 Items.Quantity，为 0 时回退工程量计算表。
	s.applyBillItems(b, items, resolved, billLinks, &res)
	return res
}

// applyBillItems 落项目封面+费率+分部分项清单（幂等：同项目同编码走更新）。
// 费率来自模版「费用汇总」取费区（录入数据落库，不做任何加总）。
func (s *Store) applyBillItems(b *ProjectBundle, items []ProjectItem, resolved map[string]string,
	billLinks map[string][]ProjectQuotaBlock, res *ApplyProjectResult) {
	projectName := strings.TrimSpace(b.Project)
	if projectName == "" {
		projectName = strings.TrimSuffix(b.FileName, ".xlsx")
	}
	if projectName == "" {
		res.Errors = append(res.Errors, "清单落库跳过：工作簿无项目名（封面未解析到）")
		return
	}
	rates := RateSet{
		ManagementRate: b.Fee.ManagementRate,
		RegulatoryRate: b.Fee.RegulatoryRate,
		ProfitRate:     b.Fee.ProfitRate,
		TaxRate:        b.Fee.TaxRate,
	}
	projID, err := s.UpsertBillProject(projectName, b.FileName, b.Path, b.Location, b.Duration, b.Pricing,
		&rates, false, b.Fee.ControlPrice)
	if err != nil {
		res.Errors = append(res.Errors, fmt.Sprintf("项目 %q 落库失败: %v", projectName, err))
		return
	}
	// 项目的专业/地区/计价期随导入口径（已过规矩）；空值保持原值。
	if err := s.UpdateBillProjectProfile(projID, b.Specialty, b.Region, b.Period); err != nil {
		res.Errors = append(res.Errors, fmt.Sprintf("项目 %q 的专业/地区/计价期落库失败: %v", projectName, err))
	}
	qtyByCode := map[string]float64{}
	for _, q := range b.Quantities {
		if q.Code != "" && q.Value > 0 {
			qtyByCode[q.Code] = q.Value
		}
	}
	// 预检跑正式同款契约，但不再一条不合格就整批拒收（2026-12-09 反馈
	// fb1796212782773660900-4 / fb1796220944974395900-11 / fb1796212687681409900-2）：
	// 此前首条失败即 return，只点名第一条编码、其余 55 条静默，项目已落成清单 0 行的
	// 空壳而资源/定额段已入库。现改聚合：能落的落、拒的按原因归类点名（每类给样例
	// 编码），回执置顶可见。
	rejected := make([]int, 0, len(items))
	rejByReason := map[string][]string{}
	for i, it := range items {
		probe := BillItem{
			ProjectID: projID, Code: strings.TrimSpace(it.Code),
			MeasureCode: it.MeasureCode, MeasureBorrowed: it.MeasureBorrowed,
			Title: firstNonEmpty(it.Title, "（未命名清单项）"), Unit: it.Unit,
		}
		if err := s.PrepareBillMeasure(&probe); err != nil {
			rejected = append(rejected, i)
			rejByReason[err.Error()] = append(rejByReason[err.Error()], strings.TrimSpace(it.Code))
		}
	}
	if len(rejected) > 0 {
		for _, reason := range rejReasonOrder(rejByReason) {
			codes := rejByReason[reason]
			shown := codes
			if len(shown) > 5 {
				shown = shown[:5]
			}
			res.Errors = append(res.Errors, fmt.Sprintf("清单 %d 条未落库（编码契约不合规）：%s——编码：%s%s",
				len(codes), reason, strings.Join(shown, "、"),
				map[bool]string{true: fmt.Sprintf(" …共 %d 条", len(codes)), false: ""}[len(codes) > 5]))
		}
	}
	for i, it := range items {
		if rejSkip(rejected, i) {
			continue // 契约不合格的行不落库；其余照常（部分落库优于整批拒绝：空壳最难察觉）
		}
		qty := it.Quantity
		if qty == 0 {
			qty = qtyByCode[it.Code]
		}
		bill := BillItem{
			ProjectID:       projID,
			Code:            it.Code,
			MeasureCode:     it.MeasureCode,
			MeasureBorrowed: it.MeasureBorrowed,
			Title:           firstNonEmpty(it.Title, "（未命名清单项）"),
			Unit:            it.Unit,
			Division:        it.Division,
			Quantity:        qty,
			QuantityExpr:    it.QuantityExpr,
			// 主定额 = 解析出来的库内码。没有定额块的清单行留空（不再兜底成清单编码：
			// 那会让清单挂着一个不存在的定额，看着像走了定额）。
			QuotaCode: resolved[it.Code],
			Feature:   it.Feature,
			ListPrice: it.ListPrice, // 原表综合单价快照（重导入随工作簿刷新）
			Sort:      i + 1,
			// 专业留空=跟随项目默认专业（整理归类时可逐行覆盖，重导入不冲掉）。
		}
		saved, err := s.SaveBillItem(bill)
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("清单项 %s（%s）落库失败: %v", it.Code, it.Title, err))
			continue
		}
		// 计价路径整体替换（2026-12-09 反馈 fb1796220944972324000-10）：挂接表此前
		// 只增不删——定额改名后重导，新码挂接加上了、旧码 link 原样留着，清单双挂、
		// 单价相加（配管 27.77→48.75，按量差 17.8 万）。与 save_items 的
		// SaveBillItemLinks 同口径：工作簿是唯一事实源，簿里没有的挂接就是解除了。
		if _, err := s.db.Exec(`DELETE FROM gf_bill_quota_links WHERE bill_item_id=?`, saved.ID); err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("清单项 %s 旧挂接清理失败: %v", it.Code, err))
		}
		// 1:N 引用表双写（SchemaV30）：单值 quota_code 仍是主定额锚点，link 表
		// 是引用事实全量——挂接编辑/多定额组合以此为准。quantity=清单工程量×
		// 块系数（三级行组；系数 0=跟随清单工程量，与挂接面语义一致）。
		for _, lk := range billLinks[it.Code] {
			qty := saved.Quantity
			if lk.Factor > 0 && saved.Quantity > 0 {
				qty = saved.Quantity * lk.Factor
			}
			if _, err := s.AttachBillQuotaLink(saved.ID, lk.Code, qty); err != nil {
				res.Errors = append(res.Errors, fmt.Sprintf("清单项 %s 挂接定额 %s 失败: %v", it.Code, lk.Code, err))
			}
		}
	}
}

// rejReasonOrder 聚合拒绝原因的稳定顺序（按原因文本排序，同因相邻成段）。
func rejReasonOrder(byReason map[string][]string) []string {
	order := make([]string, 0, len(byReason))
	for r := range byReason {
		order = append(order, r)
	}
	sort.Strings(order)
	return order
}

// rejSkip i 是否在被拒清单里（rejected 是升序追加的，线性扫足够）。
func rejSkip(rejected []int, i int) bool {
	for _, r := range rejected {
		if r == i {
			return true
		}
	}
	return false
}

// ImportScope 导入口径过规矩：专业在字典里（空=待整理，放行），地区只到省
// （门口归一成省级全称，不能下分），计价期归一成 YYYY-MM（空=不记期）。返回归一后
// 的三个值；不过规矩返回的 error 道出该怎么改。导入的演练与正式落库都先过它——
// 口径不对就整份拒收，不带病入库。
func (s *Store) ImportScope(b *ProjectBundle) (specialty, region, period string, err error) {
	specialty = strings.TrimSpace(b.Specialty)
	if err = s.checkDict(DictSpecialty, specialty, "项目专业"); err != nil {
		return "", "", "", err
	}
	if region, err = s.checkRegion(b.Region, "项目地区"); err != nil {
		return "", "", "", err
	}
	period, ok := NormalizePeriod(b.Period)
	if !ok {
		return "", "", "", fmt.Errorf("计价期「%s」不是年月写法——统一写成 YYYY-MM，如 2026-06", strings.TrimSpace(b.Period))
	}
	return specialty, region, period, nil
}

// QuotaResolution 导入链定额编码的解析结果。
type QuotaResolution struct {
	// Code 落库用的全局唯一定额编码。
	Code string
	// Reuse 复用既有定额（同项目重导入，或同专业同内容）。
	Reuse bool
	// SameSource 复用的是本项目自己的定额（同项目重导入）——头字段与消耗行随
	// 工作簿刷新；别的项目的同专业同内容定额则保持不动。
	SameSource bool
	// SameIdentity 原码在库里没有，但库内已有同工序同规格的定额（同专业、归一
	// 名称与单位全等）——挂过去，不另建（2026-11-30「同工序同规格只能有一条」）。
	// 含量以库内为准。
	SameIdentity bool
	// Derived 另立时的溯源说明（「借鉴 <专业> <原码>」）。
	Derived string
}

// ResolveQuota 定额块 → 库内定额编码。规则按序：
//  1. 原码在库里没有 → 先按身份键找：同专业、归一名称与单位全等的库内定额就是同一道
//     工序同一种规格，复用它（SameIdentity）；也没有才用原码新建；
//  2. 原码被同源占用（orig_code 与源文件都相同 = 同项目重导入）→ 复用（幂等）；
//  3. 原码被他项目占用，标题+单位（归一后）全等，且专业相同（或任一方未标注）→
//     复用同一条（同专业内真统一：同内容共享一条定额，多项目引用同一锚点）；
//  4. 原码被他项目占用、内容全等但**专业不同** → 不并：另立本专业新定额（原码-N），
//     Derived 记「借鉴 <既有专业> <原码>」——同样一件事各专业各有定额；
//  5. 其余冲突 → 原码-N 消歧（N 从 2 起），orig_code 保留原码可溯源。
func (s *Store) ResolveQuota(origCode, title, unit, feature, source, specialty string) (QuotaResolution, error) {
	_ = feature // 清单特征不再参与定额身份（它是清单的，不是定额的）；参数保留给调用方。
	var (
		id                          int64
		orig, src, et, eu, esp, edf string
	)
	err := s.db.QueryRow(`SELECT id, COALESCE(orig_code,''), source, title, unit, COALESCE(specialty,''), COALESCE(derived_from,'')
FROM gf_quotas WHERE code=?`, origCode).Scan(&id, &orig, &src, &et, &eu, &esp, &edf)
	if err == nil {
		if orig == origCode && src == source {
			return QuotaResolution{Code: origCode, Reuse: true, SameSource: true}, nil // 同项目重导入
		}
		sameContent := IntakeQuotaIdentity(et, eu) == IntakeQuotaIdentity(title, unit)
		sameSpecialty := esp == "" || specialty == "" || esp == specialty
		switch {
		case sameContent && sameSpecialty:
			return QuotaResolution{Code: origCode, Reuse: true}, nil // 同专业同内容 → 统一复用
		case sameContent:
			// 跨专业同内容：另立本专业新定额，溯源记借鉴。
			code, err := s.freeQuotaCode(origCode)
			if err != nil {
				return QuotaResolution{}, err
			}
			return QuotaResolution{Code: code, Derived: "借鉴 " + esp + " " + origCode}, nil
		}
		code, err := s.freeQuotaCode(origCode)
		if err != nil {
			return QuotaResolution{}, err
		}
		return QuotaResolution{Code: code}, nil
	}
	if strings.Contains(err.Error(), "no rows") {
		// 原码在库里没有：先按身份键找同工序同规格的那一条，有就挂过去、不另建。
		if code, ok, e := s.ResolveQuotaIdentity(specialty, title, unit, ""); e == nil && ok {
			return QuotaResolution{Code: code, Reuse: true, SameIdentity: true}, nil
		}
		return QuotaResolution{Code: origCode}, nil
	}
	return QuotaResolution{}, err
}

// freeQuotaCode 原码-N 消歧码（N 从 2 起，取最小空位）。
func (s *Store) freeQuotaCode(origCode string) (string, error) {
	for n := 2; ; n++ {
		cand := fmt.Sprintf("%s-%d", origCode, n)
		var dummy int64
		if err := s.db.QueryRow(`SELECT id FROM gf_quotas WHERE code=?`, cand).Scan(&dummy); err != nil {
			return cand, nil // 空位 → 消歧码
		}
	}
}

// setQuotaSpecialty 只改定额的专业（导入链内用：随来源项目纠正或补标）。
func (s *Store) setQuotaSpecialty(code, specialty string) error {
	if err := s.checkDict(DictSpecialty, specialty, "定额专业"); err != nil {
		return err
	}
	_, err := s.db.Exec(`UPDATE gf_quotas SET specialty=?, updated_at=? WHERE code=?`, specialty, nowText(), code)
	return err
}

// setQuotaRegion 只改定额的地区（导入链内用：与上游项目地区挂钩或顺手补标）。
// 地区只到省：门口再归一一次，落省级全称。
func (s *Store) setQuotaRegion(code, region string) error {
	p, err := s.checkRegion(region, "定额地区")
	if err != nil {
		return err
	}
	if p == "" {
		return nil
	}
	_, err = s.db.Exec(`UPDATE gf_quotas SET region=?, updated_at=? WHERE code=?`, p, nowText(), code)
	return err
}
