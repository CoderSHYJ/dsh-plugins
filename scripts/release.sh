#!/usr/bin/env bash
#
# release.sh —— 从 main 生成某个插件的专用发布分支，并打 tag。
#
# 用法：
#   ./scripts/release.sh <插件目录名>
#   ./scripts/release.sh shyj-mermaid
#
# 版本号取自 <插件目录>/package.json，脚本不自己猜。
#
# 做什么：
#   1. 检查工作区干净、在 main 上、package.json 里的版本号还没发过
#   2. 从 main 取该插件目录，生成 release/<目录名> 分支（orphan，只含该插件）
#   3. 在该分支上打 tag <目录名>@v<版本号>
#   4. 推送到 origin
#
# release/* 分支由本脚本维护，不要手动改。

set -euo pipefail

PLUGIN="${1:-}"

if [[ -z "$PLUGIN" ]]; then
  echo "用法: $0 <插件目录名>"
  echo "例:   $0 shyj-mermaid"
  echo
  echo "现有插件:"
  cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  git ls-tree -d --name-only HEAD | sed 's/^/  /'
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BRANCH="release/$PLUGIN"

# --- 1. 前置检查 ---------------------------------------------------------

if [[ -n "$(git status --porcelain)" ]]; then
  echo "❌ 工作区有未提交的改动，先提交再发布"
  git status --short
  exit 1
fi

if [[ "$(git rev-parse --abbrev-ref HEAD)" != "main" ]]; then
  echo "❌ 当前不在 main 分支，发布必须从 main 进行"
  exit 1
fi

if [[ ! -f "$PLUGIN/package.json" ]]; then
  echo "❌ $PLUGIN/package.json 不存在"
  echo
  echo "现有插件:"
  git ls-tree -d --name-only HEAD | sed 's/^/  /'
  exit 1
fi

VERSION="$(python3 -c "import json;print(json.load(open('$PLUGIN/package.json'))['version'])")"
TAG="$PLUGIN@v$VERSION"

if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  echo "❌ tag 已存在: $TAG"
  echo "   要重新发布，先在 main 上把 $PLUGIN/package.json 的 version 改高"
  exit 1
fi

echo "▶ 发布 $PLUGIN@v$VERSION"
echo "  来源提交: $(git rev-parse --short HEAD)"
echo

# --- 2. 生成发布分支（在临时工作树里做，不影响当前目录）-------------------

TMP="$(mktemp -d)"
trap 'cd "$ROOT"; git worktree remove --force "$TMP" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT

git worktree add -q --detach "$TMP" HEAD
cd "$TMP"

git checkout -q --orphan "$BRANCH"
git rm -rq --cached . >/dev/null 2>&1 || true

# 只保留该插件目录，其余全部删掉
find . -mindepth 1 -maxdepth 1 ! -name "$PLUGIN" ! -name ".git" -exec rm -rf {} +

git add -A
git -c user.name="CoderSHYJ" -c user.email="CoderSHYJ@users.noreply.github.com" \
  commit -qm "release: $PLUGIN v$VERSION"
git tag -f "$TAG" >/dev/null

echo "✅ 分支 $BRANCH 内容:"
git ls-tree -r --name-only HEAD | sed 's/^/     /'
echo

# --- 3. 推送 -------------------------------------------------------------

cd "$ROOT"
git push -f origin "$BRANCH" >/dev/null 2>&1
git push -f origin "refs/tags/$TAG" >/dev/null 2>&1

echo "✅ 已推送到 origin"
echo
echo "安装（跟随分支）："
echo "  git+https://github.com/CoderSHYJ/dsh-plugins#$BRANCH&path:/$PLUGIN"
echo "安装（固定此版本）："
echo "  git+https://github.com/CoderSHYJ/dsh-plugins#$TAG&path:/$PLUGIN"
