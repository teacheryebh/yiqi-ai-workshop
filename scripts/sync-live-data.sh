#!/bin/bash
# 发布前数据同步：从线上拉回最新 data.json，避免发布覆盖用户手动修改
# 用法：bash scripts/sync-live-data.sh
set -e
cd "$(dirname "$0")/.."
URL="https://yiqi-ai-workshop.app.workbuddy.host/data.json?sharecode=NJHFSTIGYX"
cp data.json data.json.bak
curl -s "$URL" -o /tmp/live-data.json
python3 - <<'EOF'
import json
live = json.load(open('/tmp/live-data.json'))
if not isinstance(live, dict) or 'courses' not in live:
    raise SystemExit('线上返回的不是有效数据，放弃同步')
# 仅当线上数据"更多"时才同步（防止线上被清空后反向覆盖本地）
live_n = len(live.get('boards', [])) + len(live.get('submissions', [])) + len(live.get('courses', []))
local = json.load(open('data.json'))
local_n = len(local.get('boards', [])) + len(local.get('submissions', [])) + len(local.get('courses', []))
if live_n < local_n:
    print(f'线上条目数({live_n})少于本地({local_n})，保持本地不动（可能线上刚被重置）')
else:
    json.dump(live, open('data.json', 'w'), ensure_ascii=False)
    print(f'已用线上数据同步本地 data.json（{live_n} 条）')
EOF
echo "完成。备份在 data.json.bak"
