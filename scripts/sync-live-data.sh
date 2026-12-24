#!/bin/bash
# 发布前数据同步：从线上 API 拉回最新数据（courses/boards/submissions），写回本地 data.json
# 避免「发布 = 用本地旧种子覆盖线上数据」，保住用户在网页上的手动修改
# 用法：bash scripts/sync-live-data.sh
set -e
cd "$(dirname "$0")/.."
BASE="https://yiqi-ai-workshop.app.workbuddy.host"
Q="sharecode=NJHFSTIGYX"
cp data.json data.json.bak

python3 - "$BASE" "$Q" <<'EOF'
import json, sys, urllib.request
base, q = sys.argv[1], sys.argv[2]
def get(path):
    with urllib.request.urlopen(f'{base}{path}{"&" if "?" in path else "?"}{q}') as r:
        return json.load(r)

courses = get('/courses')
out = {'courses': courses, 'boards': [], 'submissions': [], 'likes': {}, 'works': []}
for c in courses:
    out['boards'] += get(f'/boards?course_id={c["id"]}')
for b in out['boards']:
    out['submissions'] += get(f'/submissions?board_id={b["id"]}')
try:
    out['likes'] = get('/likes')
except Exception:
    pass
try:
    out['works'] = get('/works')
except Exception:
    # 线上还没有 works 接口时，保留本地已有的 works
    local0 = json.load(open('data.json'))
    out['works'] = local0.get('works', [])

n_live = len(out['boards']) + len(out['submissions']) + len(out['courses'])
local = json.load(open('data.json'))
n_local = len(local.get('boards', [])) + len(local.get('submissions', [])) + len(local.get('courses', []))
if n_live < n_local:
    print(f'线上条目数({n_live})少于本地({n_local})，保持本地不动（可能线上刚被重置）')
else:
    json.dump(out, open('data.json', 'w'), ensure_ascii=False)
    print(f'已用线上数据同步本地 data.json：courses={len(out["courses"])} boards={len(out["boards"])} submissions={len(out["submissions"])} likes={len(out["likes"])} works={len(out["works"])}')
EOF
echo "完成。备份在 data.json.bak"
