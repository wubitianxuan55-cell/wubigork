# 发布包自检（首导 / 重导之后跑；只读）。2027-01-02 自 work/mem-eval 移入仓库，与 make-release.py 同目录。
#   python -I -X utf8 scripts/release/release-zip-check.py [<仓库>] <V版本> <发布记录文件名> [发布记录里必须出现的片段 | @片段文件...]
#   仓库省略 = 本文件所在仓库（或 $GAEA_ROOT）。片段文件 = UTF-8、一行一个（中文片段走文件，别经 shell 参数——Git Bash 会弄坏中文）。
# 查九条：档案注释=HEAD / testzip / 单层前缀 / 无禁忌目录 / 必含文件 / 发布记录含指定片段 /
#         package.json 版本 / 包内主补丁=HEAD 版 / 主补丁零 dsh-ops 真行。
# 任一条不过 = RESULT: FAIL …、退出码 1。
# 「dsh-ops 真行」只认行首的 `- id: dsh-ops`：主补丁里的墓碑注释（# … id: dsh-ops …）不算——
# 2026-12-26 V5.0.16 补修批用字节级子串查过一次，注释行误报 FAIL；权威判定仍是 scripts/check-patch-yaml.mjs。
import json
import os
import re
import subprocess
import sys
import zipfile

DASHES = "-" * 60
FORBIDDEN = ["node_modules", "/.gaea/renders/", "/releases/", "/work/", "/.zcode/"]
DEFAULT_REPO = os.environ.get("GAEA_ROOT") or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def needles_from(args):
    out = []
    for arg in args:
        if arg.startswith("@"):
            with open(arg[1:], "r", encoding="utf-8") as fh:
                out += [line.strip() for line in fh if line.strip() and not line.startswith("#")]
        else:
            out.append(arg)
    return out


def git(repo, *args):
    return subprocess.run(["git", *args], cwd=repo, capture_output=True, check=True).stdout


def main():
    args = sys.argv[1:]
    if args and not re.match(r"^[Vv]\d", args[0]):
        repo = args.pop(0)
    else:
        repo = DEFAULT_REPO
    if len(args) < 2:
        sys.exit(__doc__)
    version, notes, needles = args[0], args[1], needles_from(args[2:])
    prefix = "Gaea-%s/" % version
    path = "%s/releases/%s/gaea-%s-source.zip" % (repo, version, version.lower())
    head = git(repo, "rev-parse", "HEAD").decode().strip()
    bad = []
    with zipfile.ZipFile(path, "r") as z:
        names = z.namelist()
        comment = z.comment.decode("ascii", "replace")
        if comment != head:
            bad.append("comment %r != HEAD %s" % (comment, head))
        if z.testzip() is not None:
            bad.append("testzip failed")
        outside = [n for n in names if not n.startswith(prefix)]
        if outside:
            bad.append("entries outside %s: %d (%s)" % (prefix, len(outside), outside[0]))
        for forbid in FORBIDDEN:
            hit = [n for n in names if forbid in n]
            if hit:
                bad.append("forbidden entries %s: %d (%s)" % (forbid, len(hit), hit[0]))
        for must in [prefix + "AGENTS.md", prefix + "package.json", prefix + "docs/" + notes,
                     prefix + "home/profiles/web/cordis.patch.yml"]:
            if must not in names:
                bad.append("missing " + must)
        if prefix + "docs/" + notes in names:
            notes_text = z.read(prefix + "docs/" + notes).decode("utf-8")
            for needle in needles:
                if needle not in notes_text:
                    bad.append("notes lack %r" % needle)
        pkg = json.loads(z.read(prefix + "package.json").decode("utf-8"))
        if pkg.get("version") != version.lstrip("Vv"):
            bad.append("package.json version %r is not %s" % (pkg.get("version"), version.lstrip("Vv")))
        # 包内主补丁 = HEAD 版（插件页 / 市场的回写没混进包）
        zpatch = z.read(prefix + "home/profiles/web/cordis.patch.yml")
        if zpatch != git(repo, "show", "HEAD:home/profiles/web/cordis.patch.yml"):
            bad.append("profile patch differs from HEAD")
        rows = re.findall(br"(?m)^\s*-?\s*id:\s*dsh-ops\s*$", zpatch)
        if rows:
            bad.append("dsh-ops row present: %d" % len(rows))
    print(DASHES)
    print("zip     : %s" % path)
    print("entries : %d" % len(names))
    print("comment : %s" % comment)
    print("needles : %d checked" % len(needles))
    print("RESULT  : %s" % ("FAIL " + "; ".join(bad) if bad else "OK"))
    print(DASHES)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
