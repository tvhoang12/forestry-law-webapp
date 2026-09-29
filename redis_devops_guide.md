# Cẩm Nang DevOps: Thiết Kế & Vận Hành Redis

Tài liệu này cung cấp hướng dẫn thiết kế kiến trúc, cấu hình hệ thống, giám sát vận hành và khắc phục sự cố (Troubleshooting) Redis cho dự án **Forestry Law Web App**.

---

## 1. Thiết Kế Kiến Trúc & Luồng Dữ Liệu (Architecture & Flow)

Redis được định vị như một lớp **Cache** và **Rate Limiter** trung gian nằm giữa Backend (NestJS) và các tài nguyên tốn kém hơn (MySQL, Milvus Vector Database, Neo4j Graph DB, Google Gemini API).

```mermaid
graph TD
    Client[Client Browser / API Client] -->|HTTP Request| Backend[NestJS Backend]
    
    Backend -->|1. Check Health / Connection| Redis[(Redis Cache & Limiter)]
    
    subgraph Caching Logic
        Redis -->|Cache Hit| Return[Return Response Immediately]
    end
    
    subgraph Fallback / Cache Miss
        Backend -->|Cache Miss / Redis Down| DB[(MySQL Database)]
        Backend -->|Query Vectors| Milvus[(Milvus Vector DB)]
        Backend -->|Query Graph| Neo4j[(Neo4j Graph DB)]
        Backend -->|Call AI model| Gemini[Google Gemini API]
    end
    
    Gemini -.->|Save to Cache| Redis
    DB -.->|Save to Cache| Redis
```

### Nguyên Tắc Thiết Kế DevOps
1. **Graceful Fallback**: Redis được cấu hình `lazyConnect` và `maxRetriesPerRequest: 3`. Nếu Redis container bị sập, NestJS Backend sẽ không crash. `RedisService` bắt toàn bộ exception và trả về `null`, hệ thống tự động fallback trực tiếp xuống database/in-memory.
2. **Minimizing User PII**: Chỉ lưu trữ thông tin khóa tối thiểu (`userId`, `username`) trong các cache key nhằm tuân thủ bảo mật và quyền riêng tư dữ liệu.
3. **Atomic Operations**: Sử dụng lệnh atomic như `INCR` và `EXPIRE` để làm cơ chế quản lý quota lượt hỏi trong ngày hoặc rate limit.

---

## 2. Cấu Hình Môi Trường & Docker Compose

### Cấu Hình docker-compose.yml
Dịch vụ Redis được định nghĩa trong [docker-compose.yml](file:///c:/Users/hh950/Documents/Nodejs/forrestry_law_webapp/docker-compose.yml) như sau:

```yaml
  redis:
    image: redis:7-alpine
    container_name: forestry-redis
    restart: unless-stopped
    ports:
      - "${REDIS_PORT:-6379}:6379"
    volumes:
      - redis_data:/data
    command: redis-server --requirepass ${REDIS_PASSWORD:?REDIS_PASSWORD must be set in .env} --appendonly yes
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD:?REDIS_PASSWORD must be set in .env}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 5s
    networks:
      - forestry-network
```

- **Mật khẩu bảo mật**: Sử dụng biến `REDIS_PASSWORD` thông qua lệnh `--requirepass`.
- **Độ bền vững dữ liệu**: Bật `--appendonly yes` để kích hoạt cơ chế lưu trữ **AOF (Append Only File)** ghi lại mọi lệnh thay đổi dữ liệu giúp giảm thiểu tối đa nguy cơ mất mát dữ liệu khi khởi động lại container.

### Cấu Hình File `.env` (Backend)
Các thông số kết nối Redis trong file `.env` của backend:
```env
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=replace_with_a_strong_redis_password
```

---

## 3. Lệnh Vận Hành & Quản Trị Redis (DevOps Commands)

### 3.1. Khởi Chạy Dịch Vụ
Khởi chạy container Redis chạy ngầm:
```powershell
docker-compose up -d redis
```

### 3.2. Giám Sát Log Hệ Thống
Theo dõi log kết nối và hoạt động ghi đĩa của Redis:
```powershell
docker-compose logs -f redis
```

### 3.3. Truy Cập Giao Diện Dòng Lệnh (Redis CLI)
Kết nối trực tiếp vào cli trong container để truy vấn:
```powershell
docker exec -it forestry-redis redis-cli -a "$REDIS_PASSWORD"
```

Một số lệnh tương tác hữu ích trong CLI:
- **Ping kiểm tra liveness**:
  ```text
  PING
  ```
  *(Kết quả kỳ vọng: `PONG`)*
- **Liệt kê danh sách các khóa**:
  ```text
  KEYS *
  ```
- **Xem thông tin chi tiết hệ thống (memory, clients, CPU)**:
  ```text
  INFO
  ```
- **Kiểm tra thời gian sống của 1 khóa (Time-To-Live)**:
  ```text
  TTL key_name
  ```
- **Xóa toàn bộ cache**:
  ```text
  FLUSHALL
  ```

---

## 4. Xử Lý Sự Cố & Troubleshooting (Runbook)

### Tình Huống 1: Backend Báo Lỗi Kết Nối `[Redis] Connection error` hoặc `ECONNREFUSED`
- **Nguyên nhân**: Redis chưa được bật, sai cổng hoặc firewall chặn kết nối.
- **Cách khắc phục**:
  1. Kiểm tra trạng thái container bằng lệnh:
     ```powershell
     docker ps -a --filter name=forestry-redis
     ```
  2. Nếu container đã tắt hoặc khởi động lại liên tục, chạy lệnh kiểm tra log lỗi:
     ```powershell
     docker logs forestry-redis
     ```
  3. Đảm bảo cổng `6379` không bị chiếm dụng bởi một tiến trình Redis local khác trên hệ điều hành host.

### Tình Huống 2: Tràn Bộ Nhớ (Out of Memory - OOM)
- **Nguyên nhân**: Các khóa cache không được set TTL hoặc bộ nhớ RAM của Docker Host bị cạn kiệt.
- **Cách khắc phục**:
  1. Kiểm tra dung lượng RAM đang sử dụng trong Redis CLI:
     ```text
     INFO memory
     ```
  2. Cấu hình giới hạn bộ nhớ tối đa (`maxmemory`) và chính sách giải phóng dữ liệu khi đầy (`maxmemory-policy`) trong file cấu hình bằng cách thêm tham số chạy:
     ```text
     --maxmemory 512mb --maxmemory-policy allkeys-lru
     ```
     *(allkeys-lru sẽ tự động xóa các khóa ít được sử dụng nhất khi bộ nhớ đầy)*.

---

## 5. Hướng Dẫn Tích Hợp Cho Nhà Phát Triển (Developer API)

Trong mã nguồn Backend, bạn có thể dễ dàng sử dụng `RedisService` bằng cách tiêm (inject) vào constructor:

```typescript
import { Injectable } from '@nestjs/common';
import { RedisService } from '../../core/redis/redis.service';

@Injectable()
export class MyService {
  constructor(private readonly redisService: RedisService) {}

  async getData(key: string) {
    // 1. Lấy dữ liệu từ Cache
    const cached = await this.redisService.get(key);
    if (cached) return cached;

    // 2. Nếu Cache Miss, thực hiện xử lý hoặc query database
    const freshData = { data: 'some_val' };

    // 3. Set lại vào Cache với TTL là 1 tiếng (3600 giây)
    await this.redisService.set(key, freshData, 3600);

    return freshData;
  }
}
```
