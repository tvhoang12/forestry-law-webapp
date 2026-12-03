#!/usr/bin/env bash
# ==============================================================================
# Forestry Law Web App — Build Docker images và lưu ra thư mục cố định
# ==============================================================================
# Build 3 image của dự án (ai-service, backend, frontend) bằng docker compose rồi lưu
# mỗi image thành một file nén trong thư mục cố định:
#
#   docker-images/<TAG>/forestry-law-<service>.tar.gz
#   docker-images/<TAG>/SHA256SUMS
#
# TAG mặc định là mã commit rút gọn (git rev-parse --short HEAD). Script dừng nếu cây
# làm việc còn thay đổi chưa commit, để image luôn khớp đúng một commit.
# Mỗi image được gắn hai tag: <TAG> và latest.
#
# Cách dùng (trên máy build, cần Docker và file .env ở thư mục gốc):
#   ./build-images.sh            # TAG = commit hiện tại
#   ./build-images.sh v1.2.0     # TAG tự đặt (chữ, số, dấu chấm, gạch ngang, gạch dưới)
#
# Đưa lên server và chạy (không build lại trên server):
#   scp -r docker-images/<TAG> user@server:/path/forrestry_law_webapp/docker-images/
#   cd /path/forrestry_law_webapp/docker-images/<TAG> && sha256sum -c SHA256SUMS
#   for f in *.tar.gz; do docker load -i "$f"; done
#   cd ../.. && IMAGE_TAG=<TAG> docker compose up -d --no-build
#
# Image chỉ chứa mã chương trình. Lược đồ MySQL vẫn do database/init.sql và
# database/migrations/ tạo khi volume MySQL còn trống (xem docker-compose.yml).
# Các image dùng sẵn (mysql, redis, milvus, neo4j...) không nằm trong thư mục này;
# server tự kéo về khi chạy docker compose up.
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

OUTPUT_ROOT="$SCRIPT_DIR/docker-images"
SERVICES=(frontend backend ai-service)

fail() { echo "[ERROR] $1" >&2; exit 1; }

command -v docker > /dev/null || fail "Chưa cài Docker."
docker compose version > /dev/null 2>&1 || fail "Chưa có Docker Compose v2 (lệnh 'docker compose')."
docker info > /dev/null 2>&1 || fail "Docker daemon chưa chạy."
[ -f .env ] || fail "Thiếu file .env ở thư mục gốc (docker compose cần để đọc cấu hình). Sao chép từ .env.example rồi điền giá trị."
[ -f backend/.env ] || fail "Thiếu file backend/.env (docker-compose.yml khai báo env_file này)."

if [ "$#" -gt 1 ]; then
  fail "Chỉ nhận tối đa một tham số là TAG."
fi

if [ "$#" -eq 1 ]; then
  TAG="$1"
else
  command -v git > /dev/null || fail "Không có git để lấy mã commit; hãy truyền TAG: ./build-images.sh <TAG>"
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    fail "Còn thay đổi chưa commit. Commit trước, hoặc truyền TAG tự đặt nếu cố ý build từ bản chưa commit."
  fi
  TAG="$(git rev-parse --short HEAD)"
fi

[[ "$TAG" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]] || fail "TAG '$TAG' không hợp lệ (chỉ chữ, số, '.', '-', '_')."

OUTPUT_DIR="$OUTPUT_ROOT/$TAG"
if [ -e "$OUTPUT_DIR" ]; then
  fail "Thư mục $OUTPUT_DIR đã tồn tại. Xóa nó hoặc dùng TAG khác để không ghi đè bản đã lưu."
fi

export IMAGE_TAG="$TAG"
export DOCKER_BUILDKIT=1

echo "[INFO] Build image với TAG=$TAG"
# Build tuần tự để không dồn RAM/CPU khi biên dịch (giống deploy.sh).
for service in "${SERVICES[@]}"; do
  echo "[INFO] docker compose build $service"
  docker compose build "$service"
done

mkdir -p "$OUTPUT_DIR"
# Lưu dở dang thì xóa thư mục, để không để lại bản lưu thiếu image.
SAVE_COMPLETED=0
cleanup_partial() {
  if [ "$SAVE_COMPLETED" -ne 1 ]; then
    echo "[ERROR] Lưu image chưa hoàn tất, xóa $OUTPUT_DIR" >&2
    rm -rf "$OUTPUT_DIR"
  fi
}
trap cleanup_partial EXIT

for service in "${SERVICES[@]}"; do
  image="forestry-law-$service"
  docker image inspect "$image:$TAG" > /dev/null 2>&1 || fail "Không tìm thấy image $image:$TAG sau khi build."
  docker tag "$image:$TAG" "$image:latest"
  archive="$OUTPUT_DIR/$image.tar.gz"
  echo "[INFO] Lưu $image:$TAG -> $archive"
  docker save "$image:$TAG" "$image:latest" | gzip -c > "$archive"
done

(
  cd "$OUTPUT_DIR"
  sha256sum ./*.tar.gz > SHA256SUMS
)
SAVE_COMPLETED=1

echo "[OK] Đã lưu image vào $OUTPUT_DIR:"
ls -lh "$OUTPUT_DIR"
