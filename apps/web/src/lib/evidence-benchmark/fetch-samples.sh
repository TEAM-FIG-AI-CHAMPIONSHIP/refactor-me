#!/usr/bin/env bash
# 표본 저장소의 파일 트리를 받아 samples/{slug}.json 으로 저장합니다.
#
# GitHub REST API 를 쓰지 않습니다 — shallow 클론(`--depth 1`)으로 받아
# `git ls-tree` 로 경로·크기를 뽑습니다. REST API 는 익명 호출이 시간당 60회라
# 표본을 늘릴 때마다 걸리는데, git 프로토콜에는 그 제한이 없습니다.
#
#   ./fetch-samples.sh <roleId> <owner/repo> [slug]
set -euo pipefail

role="$1"; repo="$2"; slug="${3:-$(basename "$repo" | tr '[:upper:]' '[:lower:]')}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

git clone --depth 1 --single-branch --quiet "https://github.com/${repo}.git" "$work/r"
cd "$work/r"
sha="$(git rev-parse HEAD)"

git ls-tree -r --long HEAD | python3 -c "
import json, sys
files = []
for line in sys.stdin:
    meta, path = line.rstrip('\n').split('\t', 1)
    mode, kind, blob, size = meta.split()
    entry = {'path': path, 'type': kind, 'sha': blob}
    if size != '-':
        entry['size'] = int(size)
    files.append(entry)
json.dump({
    'roleId': '$role',
    'url': 'https://github.com/$repo',
    'commitSha': '$sha',
    'treeTruncated': False,
    'languages': {},
    'fetchedAt': '$(date +%Y-%m-%d)',
    'files': files,
}, sys.stdout, indent=2, ensure_ascii=False)
print()
" > "$here/samples/$slug.json"

echo "$slug: $(python3 -c "import json;print(len(json.load(open('$here/samples/$slug.json'))['files']))")개 파일"
