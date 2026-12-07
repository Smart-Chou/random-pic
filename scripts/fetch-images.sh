#!/usr/bin/env bash
# ============================================================
# 从 R2 拉取图片清单，生成 worker/src/data/images.json
#
# 这里只写「事实数据」（id/name/hash/url/category）；
# enabled / weight / tags 属于人工调整，写在 worker/src/data/overrides.json，
# 由 worker/src/data/index.ts 在构建时合并，重新生成清单不会覆盖。
# ============================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

[[ -f "$ROOT_DIR/.env" ]] && { set -a; source "$ROOT_DIR/.env"; set +a; }

R2_BUCKET="${R2_BUCKET:-blog-all}"
PREFIXES="${R2_PREFIXES:-meitu,travel}"
ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
OUTPUT_FILE="$ROOT_DIR/worker/src/data/images.json"

[[ -z "${R2_ACCOUNT_ID:-}" ]] && { echo "❌ R2_ACCOUNT_ID required"; exit 1; }
[[ -z "${AWS_ACCESS_KEY_ID:-}" ]] && { echo "❌ AWS_ACCESS_KEY_ID required"; exit 1; }
[[ -z "${AWS_SECRET_ACCESS_KEY:-}" ]] && { echo "❌ AWS_SECRET_ACCESS_KEY required"; exit 1; }

# 每次运行使用独立临时目录，避免读到上次或并行进程的残留文件
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "📥 Fetching objects from R2 (${R2_BUCKET})..."

IFS=',' read -ra PREFIX_LIST <<< "$PREFIXES"
for prefix in "${PREFIX_LIST[@]}"; do
  prefix="${prefix// /}"
  [[ -z "$prefix" ]] && continue
  aws s3api list-objects-v2 \
    --bucket "$R2_BUCKET" \
    --endpoint-url "$ENDPOINT" \
    --prefix "${prefix%/}/" \
    --output json > "$WORK_DIR/${prefix}.json"
done

python3 - "$WORK_DIR" "$OUTPUT_FILE" <<'PYEOF'
import json
import os
import re
import sys

work_dir, output_file = sys.argv[1], sys.argv[2]

groups = {}

for name in sorted(os.listdir(work_dir)):
    with open(os.path.join(work_dir, name)) as f:
        data = json.load(f)

    for obj in data.get('Contents', []):
        key = obj.get('Key', '')
        if not re.match(r'.*\.(jpg|webp|avif)$', key):
            continue

        parts = key.split('/')
        prefix = parts[0]
        folder = parts[1] if len(parts) > 1 else ''
        basename = parts[-1]

        match = re.match(r'^(.+)-([0-9a-zA-Z]{8})\.(jpg|webp|avif)$', basename)
        if match:
            image_name, file_hash = match.group(1), match.group(2)
        else:
            image_name = re.sub(r'\.(jpg|webp|avif)$', '', basename)
            file_hash = ''

        group_key = f"{prefix}/{folder}/{image_name}"
        group = groups.setdefault(group_key, {
            'name': image_name,
            'hash': file_hash,
            'url': f"/{group_key}-{file_hash}",
            'category': folder,
        })
        # 同名同图的不同格式里任取一个 hash（文件名都是 name-hash.ext）
        if not group['hash'] and file_hash:
            group['hash'] = file_hash
            group['url'] = f"/{group_key}-{file_hash}"

images = [
    {
        'id': i,
        'name': group['name'],
        'hash': group['hash'],
        'url': group['url'],
        'category': group['category'],
    }
    for i, group in enumerate((groups[key] for key in sorted(groups)), 1)
]

with open(output_file, 'w', encoding='utf-8') as f:
    json.dump(images, f, ensure_ascii=False, indent=2)
    f.write('\n')

print(f"✅ Generated: {output_file} ({len(images)} images)")
PYEOF
