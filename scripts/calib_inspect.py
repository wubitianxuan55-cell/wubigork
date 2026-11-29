# calib_inspect.py — 看校准明细 JSONL 的辅助脚本（配合 go test -tags calib）。
#
#	python scripts/calib_inspect.py <probes.jsonl>
#
# 只读：对 MNEMO_CALIB_OUT 落下的明细做分布统计，回答「精排分那簇 0 是什么」。
import collections
import json
import sys

rows = [json.loads(l) for l in open(sys.argv[1], encoding="utf-8") if l.strip()]
pos = [r for r in rows if r["Expect"]]
neg = [r for r in rows if not r["Expect"]]


def accepted(r):
    return [h for h in r["Hits"] if h["name"] == r["Expect"]]


print("== 正例：期望条目的精排分（按分值排序）")
for s in sorted((accepted(r)[0]["rerank"], r["Ws"], r["Q"][:22], r["Expect"][:34]) for r in pos if accepted(r)):
    print("  %8.3f  %-22s %s -> %s" % s)
for r in pos:
    if not accepted(r):
        print("  不在池里:", r["Q"], r["Expect"])

print("== 精排分直方图（进入精排池的全部候选，1 分一格）")
hist = collections.Counter(int(h["rerank"] // 1) for r in rows for h in (r["Hits"] or []) if h["reranked"])
for k in sorted(hist):
    print("  [%3d,%3d) %-60s %d" % (k, k + 1, "#" * min(hist[k], 60), hist[k]))
total = sum(1 for r in rows for h in (r["Hits"] or []) if h["reranked"])
zeros = sum(1 for r in rows for h in r["Hits"] if h["reranked"] and h["rerank"] == 0.0)
print("== 恰等于 0 的候选：%d / %d" % (zeros, total))

print("== 负例：候选及分数")
for r in neg:
    print("  [%s|%s] %s" % (r["Ws"], r["Mode"], r["Q"]))
    for h in r["Hits"][:6]:
        print("      %-40s 精排 %7.3f 稠密 %.3f 字面名次 %d 命中率 %.2f %s" % (
            h["name"][:40], h["rerank"], h["dense"], h["sparseRank"], h["coverage"], "经精排" if h["reranked"] else "未精排"))

print("== 正例里期望条目的稠密余弦 / 字面名次 / 命中率（找最难的几道）")
hard = sorted(((accepted(r)[0]["dense"], accepted(r)[0]["sparseRank"], accepted(r)[0]["coverage"], r["Q"][:26], r["Expect"][:30]) for r in pos if accepted(r)))
for d, sr, cov, q, e in hard[:8]:
    print("      稠密 %.3f 字面名次 %d 命中率 %.2f  %s -> %s" % (d, sr, cov, q, e))
