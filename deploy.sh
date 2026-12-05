#!/usr/bin/env bash
# ==============================================================================
# Forestry Law Web App — Production Deployment Script (Ubuntu/Debian)
#
# Build tuần tự 3 image (frontend, backend, ai-service) rồi khởi động các dịch vụ theo tầng.
# Bộ nhớ: tổng mem_limit trong docker-compose.yml của 9 dịch vụ thường trực là 10.912 MB
# (khoảng 10,7 GiB); chạy thêm rag-ingest là 13.984 MB. Script tạo swap 8 GB (4 GB nếu ổ đĩa
# còn dưới 12 GB) khi swap hiện có dưới 4 GB. Cấu hình máy chủ thật: xem README.md, mục
# "Dịch vụ, cổng và giới hạn tài nguyên".
#
# Script KHÔNG nạp dữ liệu RAG. Lần cài đầu, ai-service chỉ healthy sau khi chạy
#   docker compose --profile ingest run --rm rag-ingest ingest
# (cần image ai-service đã build, Milvus và Neo4j đang chạy); backend chờ ai-service healthy,
# nên nạp xong thì chạy "docker compose up -d" để khởi động nốt ai-service, backend, frontend.
# ==============================================================================
set -eo pipefail

# Color Codes
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }
log_step() { echo -e "\n${CYAN}================================================================${NC}"; echo -e "${CYAN}>>> $1${NC}"; echo -e "${CYAN}================================================================${NC}"; }

# Check working directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${GREEN}"
cat << "EOF"
  ______                _                  _                     
 |  ____|              | |                | |                    
 | |__ ___  _ __ ___  ___| |_ _ __ _   _    | |     __ ___      __ 
 |  __/ _ \| '__/ _ \/ __| __| '__| | | |   | |    / _` \ \ /\ / / 
 | | | (_) | | |  __/\__ \ |_| |  | |_| |   | |___| (_| |\ V  V /  
 |_|  \___/|_|  \___||___/\__|_|   \__, |   |______\__,_| \_/\_/   
                                    __/ |                          
                                   |___/                           
  Production Deployment Script (Sequential Build + Staged Startup)
EOF
echo -e "${NC}"

# ==============================================================================
# 1. PREREQUISITE & ENVIRONMENT CHECKS
# ==============================================================================
log_step "1. Kiểm tra môi trường và tệp cấu hình .env"

if ! command -v docker &> /dev/null; then
    log_error "Docker chưa được cài đặt trên server. Vui lòng cài đặt Docker trước!"
    exit 1
fi

if ! docker compose version &> /dev/null; then
    log_error "Docker Compose (v2) chưa được cài đặt hoặc không khả dụng!"
    exit 1
fi

# Ensure root .env exists
if [ ! -f ".env" ]; then
    if [ -f ".env.example" ]; then
        log_warn "Chưa tìm thấy .env tại thư mục gốc. Tự động sao chép từ .env.example..."
        cp .env.example .env
        log_warn "HÃY ĐIỀN GIÁ TRỊ THẬT TRONG FILE .env: DB_PASSWORD, REDIS_PASSWORD, NEO4J_PASSWORD, FRONTEND_URL, CORS_ORIGINS, TUNNEL_API_URL (máy chủ Qwen), MILVUS_COLLECTION, EMBEDDING_MODEL_NAME!"
    else
        log_error "Thiếu file .env hoặc .env.example tại thư mục gốc!"
        exit 1
    fi
fi

# Ensure backend/.env exists
if [ ! -f "backend/.env" ]; then
    if [ -f "backend/.env.example" ]; then
        log_warn "Chưa tìm thấy backend/.env. Tự động sao chép từ backend/.env.example..."
        cp backend/.env.example backend/.env
        log_warn "HÃY ĐIỀN GIÁ TRỊ THẬT TRONG backend/.env: DB_PASSWORD (trùng .env gốc), JWT_SECRET, ADMIN_USER_ID, SMTP_*, SEPAY_*!"
    else
        log_error "Thiếu file backend/.env hoặc backend/.env.example!"
        exit 1
    fi
fi

# Ensure frontend/.env exists if template is present
if [ ! -f "frontend/.env" ] && [ -f "frontend/.env.example" ]; then
    log_info "Tự động tạo frontend/.env từ frontend/.env.example..."
    cp frontend/.env.example frontend/.env
fi

log_success "Kiểm tra tệp môi trường hoàn tất."

# ==============================================================================
# 2. CONFIGURE 8GB SWAP MEMORY
# ==============================================================================
log_step "2. Kiểm tra và thiết lập 8GB Swap Memory (Tránh đơ máy khi quá tải)"

TOTAL_SWAP_MB=$(free -m | awk '/Swap:/ {print $2}')
log_info "Tổng Swap hiện tại của hệ thống: ${TOTAL_SWAP_MB:-0} MB"

if [ "${TOTAL_SWAP_MB:-0}" -lt 4096 ]; then
    log_warn "Swap hiện tại < 4GB. Bắt đầu tạo Swap file trên ổ đĩa của server (8GB, hoặc 4GB nếu ổ đĩa còn dưới 12GB)..."
    
    if [ "$(id -u)" -ne 0 ]; then
        SUDO_CMD="sudo"
    else
        SUDO_CMD=""
    fi

    # Check available disk space in MB
    AVAIL_DISK_MB=$(df -m / | awk 'NR==2 {print $4}')
    if [ "$AVAIL_DISK_MB" -lt 12000 ]; then
        log_warn "Dung lượng ổ đĩa còn lại ít hơn 12GB ($AVAIL_DISK_MB MB). Giảm Swap xuống 4GB..."
        SWAP_SIZE_GB=4
    else
        SWAP_SIZE_GB=8
    fi

    if [ ! -f "/swapfile" ]; then
        log_info "Đang cấp phát /swapfile (${SWAP_SIZE_GB}GB)..."
        if ! $SUDO_CMD fallocate -l "${SWAP_SIZE_GB}G" /swapfile 2>/dev/null; then
            log_warn "fallocate thất bại, chuyển sang phương thức dd..."
            $SUDO_CMD dd if=/dev/zero of=/swapfile bs=1M count=$((SWAP_SIZE_GB * 1024)) status=progress
        fi
        $SUDO_CMD chmod 600 /swapfile
        $SUDO_CMD mkswap /swapfile
        $SUDO_CMD swapon /swapfile
        
        # Add to /etc/fstab for persistence
        if ! grep -q '/swapfile' /etc/fstab; then
            echo '/swapfile none swap sw 0 0' | $SUDO_CMD tee -a /etc/fstab > /dev/null
            log_success "Đã lưu /swapfile vào /etc/fstab để tự động kích hoạt sau reboot."
        fi
    else
        log_info "/swapfile đã tồn tại. Đang kích hoạt swapon..."
        $SUDO_CMD swapon /swapfile 2>/dev/null || true
    fi

    # Optimize Linux VM settings for low memory
    log_info "Tối ưu thông số hạt nhân sysctl (swappiness=10, cache_pressure=50)..."
    $SUDO_CMD sysctl vm.swappiness=10 > /dev/null || true
    $SUDO_CMD sysctl vm.vfs_cache_pressure=50 > /dev/null || true

    # Persist sysctl configuration
    if [ -d "/etc/sysctl.d" ]; then
        echo -e "vm.swappiness=10\nvm.vfs_cache_pressure=50" | $SUDO_CMD tee /etc/sysctl.d/99-forestry-lowram.conf > /dev/null
    fi
    log_success "Đã kích hoạt Swap Memory: $(free -h | awk '/Swap:/ {print $2}')"
else
    log_success "Hệ thống đã có đủ Swap Memory (${TOTAL_SWAP_MB} MB). Bỏ qua bước tạo Swap."
fi

# ==============================================================================
# 3. CLEANUP & PRE-BUILD MEMORY FREEING
# ==============================================================================
log_step "3. Dọn dẹp tài nguyên thừa trước khi build"

log_info "Bộ nhớ hiện tại trước dọn dẹp:"
free -h

log_info "Dọn dẹp build cache và dangling images..."
docker builder prune -f --filter "until=24h" > /dev/null 2>&1 || true
docker image prune -f > /dev/null 2>&1 || true

# ==============================================================================
# 4. SEQUENTIAL BUILD (TRÁNH NGHẼN RAM/CPU KHI BIÊN DỊCH)
# ==============================================================================
log_step "4. Biên dịch Docker Images tuần tự (Sequential Build)"
# Export DOCKER_BUILDKIT for efficient layer caching
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

# 4.1 Build Frontend
log_info "[1/3] Đang biên dịch Frontend (React + Vite + Nginx)..."
docker compose build frontend
log_success "Frontend image đã biên dịch xong!"

# 4.2 Build Backend
log_info "[2/3] Đang biên dịch Backend (NestJS + TypeScript)..."
docker compose build backend
log_success "Backend image đã biên dịch xong!"

# 4.3 Build AI Service
log_info "[3/3] Đang biên dịch AI Microservice (Python FastAPI + PyTorch CPU)..."
docker compose build ai-service
log_success "AI Microservice image đã biên dịch xong!"

# ==============================================================================
# 5. STAGED STARTUP (KHỞI ĐỘNG PHÂN TẦNG THEO THỨ TỰ PHỤ THUỘC)
# ==============================================================================
log_step "5. Khởi động các dịch vụ theo tầng (Staged Container Startup)"

# Hàm chờ container healthy
wait_for_healthy() {
    local container_name="$1"
    local max_wait="${2:-120}"
    local waited=0
    log_info "Đang đợi container '$container_name' đạt trạng thái healthy (tối đa ${max_wait}s)..."
    
    while [ "$waited" -lt "$max_wait" ]; do
        local status
        status=$(docker inspect --format='{{json .State.Health.Status}}' "$container_name" 2>/dev/null || echo "not_found")
        if [ "$status" = '"healthy"' ]; then
            log_success "Container '$container_name' đã HEALTHY sau ${waited}s!"
            return 0
        fi
        sleep 5
        waited=$((waited + 5))
    done

    log_warn "Container '$container_name' chưa báo healthy sau ${max_wait}s. Tiếp tục kiểm tra bước kế tiếp..."
    return 0
}

# --- Giai đoạn 1: Core Storage (MySQL, Redis, etcd, MinIO) ---
log_info ">>> Giai đoạn 1/4: Khởi chạy Core Storage & Cache (MySQL, Redis, etcd, MinIO)..."
docker compose up -d mysql redis etcd minio

wait_for_healthy "forestry-mysql" 90
wait_for_healthy "forestry-redis" 30
wait_for_healthy "milvus-etcd" 60
wait_for_healthy "milvus-minio" 60

# --- Giai đoạn 2: Heavy Databases (Milvus Standalone & Neo4j) ---
log_info ">>> Giai đoạn 2/4: Khởi chạy Vector & Graph Databases (Milvus, Neo4j)..."
docker compose up -d neo4j milvus

wait_for_healthy "forestry-neo4j" 90
wait_for_healthy "milvus-standalone" 120

# --- Giai đoạn 3: AI Engine ---
log_info ">>> Giai đoạn 3/4: Khởi chạy AI Microservice..."
log_info "ai-service chỉ healthy khi collection Milvus (MILVUS_COLLECTION) đã được nạp; backend chờ ai-service healthy."
log_info "Lần cài đầu: chạy 'docker compose --profile ingest run --rm rag-ingest ingest' rồi 'docker compose up -d'."
docker compose up -d ai-service

wait_for_healthy "forestry-ai-service" 150

# --- Giai đoạn 4: Application Layer (Backend & Frontend) ---
log_info ">>> Giai đoạn 4/4: Khởi chạy Application API (NestJS) và Web UI (Nginx)..."
docker compose up -d backend frontend

log_info "Chờ 10 giây để toàn bộ routing mạng nội bộ ổn định..."
sleep 10

# ==============================================================================
# 6. STATUS REPORT & SUMMARY
# ==============================================================================
log_step "6. Báo cáo trạng thái tài nguyên sau khi triển khai"

echo -e "\n${YELLOW}Danh sách containers đang hoạt động:${NC}"
docker compose ps

echo -e "\n${YELLOW}Thống kê sử dụng RAM của các Containers (docker stats):${NC}"
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.PIDs}}"

echo -e "\n${YELLOW}Trạng thái bộ nhớ của Server (free -h):${NC}"
free -h

log_step "TRIỂN KHAI HOÀN TẤT THÀNH CÔNG!"
echo -e "${GREEN}Các container đã được khởi động. Kiểm tra trạng thái healthy ở bảng trên.${NC}"
echo -e "Các cổng truy cập:"
echo -e "  - Trang công khai:      ${CYAN}http://<IP-SERVER>:8080${NC} (hoặc qua domain)"
echo -e "  - Trang quản trị:       ${CYAN}http://localhost:8081/admin${NC} sau khi mở SSH tunnel: ssh -L 8081:127.0.0.1:8081 <server>"
echo -e "  - Swagger (backend):    ${CYAN}http://localhost:8081/api-docs${NC} qua cùng SSH tunnel (cần SWAGGER_ENABLED=true)"
echo -e "  - AI Microservice:      ${CYAN}http://127.0.0.1:8001/docs${NC} (chỉ trên server, hoặc SSH tunnel cổng 8001)"
echo -e "  - Neo4j Browser:        ${CYAN}http://127.0.0.1:7474${NC} (chỉ trên server, hoặc SSH tunnel cổng 7474)"
echo -e "MySQL, Redis, Milvus, Neo4j, ai-service và backend chỉ nghe trên 127.0.0.1 của server."
echo -e "Tạo tài khoản quản trị:        ${YELLOW}./create-admin.sh${NC}"
echo -e ""
echo -e "Để theo dõi log của dịch vụ:   ${YELLOW}docker compose logs -f <service_name>${NC}"
echo -e "Ví dụ:                         ${YELLOW}docker compose logs -f backend${NC}"
echo -e "Để dừng toàn bộ hệ thống:      ${YELLOW}docker compose down${NC}"
