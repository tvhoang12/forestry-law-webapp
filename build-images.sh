#!/usr/bin/env bash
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
for service in "${SERVICES[@]}"; do
  echo "[INFO] docker compose build $service"
  docker compose build "$service"
done

mkdir -p "$OUTPUT_DIR"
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
