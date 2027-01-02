# make-release.py -- Gaea V5 source release, the fixed way (2026-12-17 first cut; 2027-01-02 moved into the repo).
#   git archive --prefix=Gaea-<ver>/ HEAD -> rewrite archive comment = full commit hash
#   -> self-check (comment roundtrip, testzip, entry count, single top prefix, must-have entries)
#   -> assemble releases/<ver>/ four pieces + SHA256SUMS.
# Usage (any cwd, repo found from this file's location or $GAEA_ROOT):
#   python scripts/release/make-release.py <V版本> <发布记录文件名>
#   e.g. python scripts/release/make-release.py V5.0.23 gaea-v5.0.23-release-notes-2027-01-02.md
#   * 版本参必须带 V 前缀（裸 5.0.23 会按 releases/5.0.23 + 错前缀出包）。
#   * 发布记录 = docs/<文件名> 的文件名，带 .md。
#   * 已跟踪文件有未提交改动时拒跑：包从 HEAD 导出，会与眼前的工作树悄悄不一致
#     （未跟踪文件本来就不进 git archive）。
#   * 重导会用模板覆写 releases/<版本>/PACKAGE-INFO.md——手写行要补回，再重算 SHA256SUMS。
#   * 基座升级后改下面的 BASELINE（上游 tag + 提交号）。
# Full procedure: docs/gaea-v5-release-process.md
import hashlib
import os
import subprocess
import sys
import zipfile

ROOT = os.environ.get("GAEA_ROOT") or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASELINE = "DSH dsh-v0.4.0-rc.1（a27af8b27）"


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def main():
    version = sys.argv[1] if len(sys.argv) > 1 else ""
    notes = sys.argv[2] if len(sys.argv) > 2 else ""
    if not version or not notes:
        print(__doc__)
        return 2
    if not version.startswith("V") or not notes.endswith(".md"):
        print("version must carry the V prefix and notes must be a docs/ basename ending in .md")
        return 2
    dirty = [line for line in git("status", "--porcelain", "--untracked-files=no").splitlines() if line.strip()]
    if dirty:
        print("tracked files have uncommitted changes -- commit or stash them first:")
        for line in dirty[:20]:
            print("  " + line)
        return 2
    commit = git("rev-parse", "HEAD").strip()
    rel_dir = os.path.join(ROOT, "releases", version)
    os.makedirs(rel_dir, exist_ok=True)
    raw = os.path.join(rel_dir, "gaearc-raw.zip")
    subprocess.run(["git", "archive", "--format=zip",
                    "--prefix=Gaea-%s/" % version, "-o", raw, "HEAD"],
                   cwd=ROOT, check=True)

    # Rewrite the archive comment = full commit hash; zipfile cannot set a
    # comment in place, so copy entry by entry into the final zip.
    final = os.path.join(rel_dir, "gaea-%s-source.zip" % version.lower())
    prefix = "Gaea-%s/" % version
    with zipfile.ZipFile(raw, "r") as src, \
         zipfile.ZipFile(final, "w", zipfile.ZIP_DEFLATED) as dst:
        for info in src.infolist():
            dst.writestr(info, src.read(info.filename))
        dst.comment = commit.encode("ascii")

    # Self-check: comment roundtrip, integrity, count, single-level prefix.
    with zipfile.ZipFile(final, "r") as z:
        assert z.comment.decode("ascii") == commit, "comment roundtrip failed"
        assert z.testzip() is None, "zip integrity check failed"
        names = z.namelist()
        assert len(names) > 600, "suspiciously few entries: %d" % len(names)
        bad = [n for n in names if not n.startswith(prefix)]
        assert not bad, "entries outside single top prefix: %r" % bad[:5]
        for must in [prefix + "AGENTS.md", prefix + "package.json",
                     prefix + "plugins/gaea-memory/lib/index.js",
                     prefix + "plugins/gaea-pantheon/lib/index.js",
                     prefix + "docs/gaea-%s-release-notes" % version.lower(),
                     prefix + "scripts/release/make-release.py"]:
            hit = [n for n in names if n.startswith(must)]
            assert hit, "expected entry missing: %s" % must
    os.remove(raw)

    # Assemble the four pieces: zip + notes copy + PACKAGE-INFO + SHA256SUMS.
    notes_src = os.path.join(ROOT, "docs", notes)
    notes_dst = os.path.join(rel_dir, notes)
    with open(notes_src, "rb") as s, open(notes_dst, "wb") as d:
        d.write(s.read())

    pkg = os.path.join(rel_dir, "PACKAGE-INFO.md")
    with open(pkg, "w", encoding="utf-8", newline="\n") as f:
        f.write("# Gaea %s 源码包\n\n" % version)
        f.write("- 来源：git archive HEAD（导包点提交，含 docs 发布记录提交；发版时推到远端 `main`）\n")
        f.write("- 完整提交号：%s（同 zip 档案注释，已自检往返一致）\n" % commit)
        f.write("- 顶层前缀：%s\n" % prefix)
        f.write("- 内容：全仓库源码（不含 node_modules、releases、用户数据、work 证据目录）\n")
        f.write("- 装机清单随包：`home/profiles/web/{package.json,cordis.patch.yml,pnpm-lock.yaml,pnpm-workspace.yaml,compatibility.json}` + `home/cordis.patch.yml`（板块模型绑定覆盖块，不含密钥）\n")
        f.write("- 发布说明：%s（同目录副本；包内 docs/ 同文）\n" % notes)
        f.write("- 校验：SHA256SUMS\n")
        f.write("- 基线：%s\n" % BASELINE)

    sums = os.path.join(rel_dir, "SHA256SUMS")
    with open(sums, "w", encoding="utf-8", newline="\n") as f:
        for name in ["gaea-%s-source.zip" % version.lower(), notes, "PACKAGE-INFO.md"]:
            h = hashlib.sha256()
            with open(os.path.join(rel_dir, name), "rb") as fh:
                for chunk in iter(lambda: fh.read(1 << 20), b""):
                    h.update(chunk)
            f.write("%s *%s\n" % (h.hexdigest(), name))
    print("release built: %s (commit %s, %d entries)" % (final, commit[:12], len(names)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
