# Mở trang quản trị cho một nhóm qua Cloudflare Tunnel + Access

## Trạng thái: ĐÃ TRIỂN KHAI (10/12/2026)

Cả 5 bước đã xong, `--verify` đạt 6/6 phép thử. Trạng thái thực đo trên server:

- `admin.forestrylaw.app` → `/health`, `/admin`, `/api/user` đều 302 về trang Access. `/health` là canary: 200 ở đó mới là hở, 302 là đúng.
- `forestrylaw.app` không đổi: `/health` 200, `/admin` 404, `/api/user` 404.
- Cổng mở ra ngoài vẫn chỉ 22 và 80. `cloudflared` active + enabled, 4 kết nối hướng ra edge, token lưu ở `/etc/cloudflared/token` quyền `600 root:root`.
- Repo trên server ở `/home/ubuntu/forestry` (commit `d885ee4`, khác local), script đã đồng bộ vào `scripts/`.

**Việc còn phải làm:**

1. **Xoay token** — xem mục "Phát hiện khi triển khai" bên dưới.
2. **Phép thử âm**: đăng nhập bằng một email KHÔNG có trong Access policy, xác nhận bị từ chối. Không tự động hóa được.

## Phát hiện khi triển khai: token lọt vào auth.log

`cloudflared` 2026.12.0 chỉ nhận token dưới dạng **tham số dòng lệnh** (`service install --help` ghi rõ), nên `sudo` ghi nguyên dòng lệnh kèm token vào `/var/log/auth.log`, journald nhân bản lại. Đã đo: 2 dòng chứa token thật.

Nhánh "truyền qua `TUNNEL_TOKEN`" mà script từng có **không cứu được và còn tệ hơn**: `sudo` ghi cả trường `ENV=`, mà bản cloudflared hiện tại cũng không đọc biến đó — nên nó vừa thất bại vừa làm lọt token thêm một lần. Đã bỏ hẳn nhánh này khỏi script.

Bù lại, một lo ngại ban đầu hóa ra không có: `cloudflared` ghi token vào `/etc/cloudflared/token` (600, root) rồi trỏ unit vào đó bằng `--token-file`, nên token **không** nằm trong unit và `systemctl show -p ExecStart` không làm lọt nó.

Cách xử lý sạch duy nhất là **xoay token**: Zero Trust → Networks → Tunnels → tunnel → Configure → refresh token, rồi chạy lại script với token mới. Xoay xong thì chuỗi trong log thành vô giá trị. `~/.bash_history` vốn đã sạch vì script nhận token qua prompt ẩn.

## Lưu ý vận hành phát sinh

`cloudflared service install` bật kèm `cloudflared-update.timer`, chạy hằng ngày (lần tới 05:47 UTC ≈ 12:47 giờ Việt Nam) và `systemctl restart cloudflared` nếu có bản mới. Tức mỗi ngày trang quản trị có thể gián đoạn vài giây. Không muốn thì `sudo systemctl disable --now cloudflared-update.timer`, đổi lại là phải tự cập nhật cloudflared.

---

## Context

Trang quản trị (`/admin*`) hiện chỉ phục vụ ở server block `listen 8081` của nginx, và Docker chỉ bind `127.0.0.1:8081` trên EC2. Security Group chỉ mở 22 và 80, nên từ ngoài không ai chạm được trang quản trị; cách duy nhất đang có là `ssh -L 8081:127.0.0.1:8081`. Cần một đường cho **một nhóm nhỏ** vào được từ xa mà **không mở thêm inbound port** nào.

Ba ràng buộc quyết định lựa chọn:

1. **Bắt buộc HTTPS.** Cookie phiên `fl_jwt` đặt `secure: NODE_ENV === 'production'` và `sameSite: 'strict'` ([cookie.util.ts:16-28](../backend/src/common/utils/cookie.util.ts#L16-L28)); server chạy `NODE_ENV=production`. Mở thẳng `http://<IP>:8081` thì đăng nhập trả 200 nhưng trình duyệt bỏ cookie → mọi request sau đó 401. Vì vậy "chỉ thêm IP vào inbound rule" **một mình không giải quyết được**.
2. **Không phân quyền được ở tầng ứng dụng.** Backend chỉ có một admin duy nhất theo `ADMIN_USER_ID`, không có RBAC ([admin-auth.guard.ts:23-25](../backend/src/common/guards/admin-auth.guard.ts#L23-L25), [admin.util.ts:3](../backend/src/common/utils/admin.util.ts#L3)). "Nhóm được phép" phải chặn ở tầng edge.
3. **Hạ tầng đã sẵn.** Domain `forestrylaw.app` đã nằm sau Cloudflare, và `scripts/setup-admin-tunnel.sh` (chưa commit) đã hiện thực gần đủ phương án này.

**Phương án đã chốt:** Cloudflare Tunnel (`cloudflared` chạy trên host, gọi vào `127.0.0.1:8081`) + Cloudflare Access lọc theo **danh sách email + mã OTP qua mail**. Không sửa `docker-compose.yml`, nginx, backend, frontend; Security Group không đổi. SSH tunnel giữ nguyên làm đường dự phòng.

**Ngoài phạm vi:** không cập nhật `README.md`, `bao_cao/`, `evidence/claims.csv`.

---

## Kết luận rà soát: những thứ KHÔNG cần sửa

Đã kiểm chứng để khỏi làm thừa:

- **Không cần thêm `CORS_ORIGINS`.** SPA gọi API bằng đường dẫn tương đối `/api` (`API_BASE` mặc định `"/api"` ở [api.js](../frontend/src/services/api.js)), và nginx 8081 phục vụ cả SPA lẫn proxy `/api` → luôn same-origin. `CORS_ORIGINS=https://forestrylaw.app` không liên quan.
- **Không cần sửa nginx/compose.** `cloudflared` chạy trên host, gọi vào cổng mà compose đã publish; `server_name _` khớp mọi Host.
- **Không vướng OAuth.** Trang `/admin/login` chỉ có form username/password, không có nút Google/GitHub. `FRONTEND_URL` chỉ dùng cho redirect OAuth ([oauth.service.ts:30](../backend/src/modules/auth/oauth.service.ts#L30)) nên subdomain mới không ảnh hưởng. (Nếu sau này thêm OAuth vào trang quản trị thì sẽ vỡ: cookie `fl_jwt` là host-only, không chia sẻ giữa `forestrylaw.app` và `admin.forestrylaw.app`.)
- **Không vướng `X-Forwarded-Proto`.** nginx gửi `X-Forwarded-Proto: http` ở chặng 8081, nhưng backend không đọc header này ở đâu cả, và cờ `secure` của cookie lấy từ `NODE_ENV` chứ không từ `req.secure`.
- **Không nên thêm `real_ip_header CF-Connecting-IP`.** Chuỗi hiện tại: nginx nối `$remote_addr` vào **cuối** `X-Forwarded-For` ([nginx-common.conf:44](../frontend/nginx-common.conf#L44)), backend đặt `trust proxy = 1` ([main.ts:18](../backend/src/main.ts#L18)). Express với `trust proxy = 1` tin đúng một hop sát app, nên `req.ip` = phần tử cuối của XFF = **peer của nginx**, không bao giờ là người dùng thật. Nghĩa là bộ đếm **đã** bị gộp từ trước khi có tunnel: lưu lượng công khai gộp theo IP edge của Cloudflare, lưu lượng qua tunnel gộp theo gateway bridge của Docker.

  Ảnh hưởng thật của tunnel: nhóm dùng chung một bucket. Nhưng (a) chỉ có **một** tài khoản admin nên bucket chặt nhất — 5 lần sai / (tài khoản + IP) / 15 phút ([login-rate-limiter.ts:6-8](../backend/src/common/security/login-rate-limiter.ts#L6-L8)) — hành xử y như trước; (b) mọi request phải qua Access (email + OTP) mới tới được nginx, nên brute force từ Internet không chạm tới limiter; (c) bucket của tunnel tách biệt với bucket của lưu lượng công khai.

  Đổi lại, sửa thì **xấu hơn hiện trạng**: `nginx-common.conf` được **cả hai** server block include, nên sửa là sửa luôn đường công khai; và vì Security Group vẫn mở cổng 80 cho `0.0.0.0/0`, ai cũng gọi thẳng `http://<EC2-IP>/api/user/login` kèm `CF-Connecting-IP` tự bịa để vừa lách rate limit vừa đầu độc log. Làm cho đúng đòi phải khóa SG:80 về đúng dải IP của Cloudflare trước — việc riêng, không gộp vào đây. **Giữ nguyên.**

  Cần truy vết *ai* đã vào trang quản trị thì Access đã gắn header `Cf-Access-Authenticated-User-Email` cho mọi request, và Zero Trust → Logs → Access lưu từng lần đăng nhập — đủ dùng, không phải sửa dòng code nào.

---

## Thực hiện

### Bước 0 — Kiểm tra trạng thái thật của server

Cấu hình trên server không suy ra được từ repo, nên phải xác nhận trước. Trên máy local có alias `ForestryEC2` trong `~/.ssh/config`:

```bash
ssh ForestryEC2 'sudo ss -ltnH | awk "{print \$4}" | sort -u'
ssh ForestryEC2 'cd ~/forestry-law-webapp && sudo docker compose ps frontend'
ssh ForestryEC2 'curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8081/admin'   # chờ 200
ssh ForestryEC2 'curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1/admin'        # chờ 404
```

Nếu `127.0.0.1:8081` không nghe, hoặc `/admin` ở 8081 không trả 200, dừng lại xử lý trước — `setup-admin-tunnel.sh` cũng sẽ fail ở tiền kiểm tra.

> Ghi chú: phiên làm việc này bị chặn SSH nên chưa chạy được các lệnh trên; đây là việc đầu tiên của bước thực thi.

### Bước 1 — Sửa `scripts/setup-admin-tunnel.sh`

File đã có ([scripts/setup-admin-tunnel.sh](../scripts/setup-admin-tunnel.sh)) và phần cài đặt dùng được, nhưng có một bug chặn đường rollback và vài giả định cứng. Sửa:

1. **BUG: `--uninstall` không chạy được khi hỏng.** Khối xử lý uninstall (dòng 92-106) nằm *sau* tiền kiểm tra, và dòng 77 `fail` nếu `127.0.0.1:8081/admin` không trả 200. Container frontend chết → không gỡ được tunnel, đúng lúc cần gỡ nhất. Dòng 61 cũng `fail` nếu không có `docker-compose.yml` trong thư mục hiện tại. → Chuyển nhánh uninstall lên **trước** tiền kiểm tra; hạ kiểm tra `docker-compose.yml` xuống `warn`.

2. **Thêm mode `--verify [hostname]`** — thuần `curl`, không cần sudo, chạy được từ laptop và cron được. Canary là **`/health`** (không có guard, [app.controller.ts:21](../backend/src/app.controller.ts#L21), và `nginx-common.conf` include vào cả hai server block): `https://admin.forestrylaw.app/health` trả **200 ⇒ Access CHƯA bật, host đang mở công khai** → exit khác 0. Kỳ vọng đúng là 302 tới `https://<team>.cloudflareaccess.com/cdn-cgi/access/login/...`, hoặc 403 nếu đã bật "Protect with Access". Kiểm luôn `/admin`, `/api/user`, và `forestrylaw.app` vẫn 404 cho `/admin` + `/api/user`, 200 cho `/health`.

3. **Sửa hướng dẫn policy — đang làm yếu đúng mô hình đã chốt.** Dòng 186-192 bảo đặt **cả** `Include > IP ranges` **và** `Include > Emails`. Include là "hoặc" ⇒ ai ở đúng IP vào được **không cần OTP**. Phải là **chỉ `Include > Emails`**. Thêm hai điều kiện script đang thiếu: bật **One-time PIN** ở Zero Trust → Settings → Authentication, và **Application domain để trống phần path** (đặt path `/admin` thì `/api/*` và `/health` trên host đó không được Access bảo vệ).

4. **Đảo thứ tự dựng.** Script hướng dẫn tạo public hostname trước, Access application sau → có khoảng thời gian trang quản trị mở cho cả Internet. Đổi thành Access app trước, public hostname cuối cùng.

5. **Thêm lớp fail-closed: "Protect with Access" trên public hostname.** Trong Public hostname → Additional application settings → Access, điền Team name + **AUD tag** của Access application. Khi đó chính `cloudflared` verify JWT `Cf-Access-Jwt-Assertion` và trả 403 nếu thiếu. Khác biệt quan trọng: xóa Access app hay sửa sai policy cũng **không** mở host ra Internet. Đây là cách triệt tiêu rủi ro, không chỉ phát hiện nó.

6. **Cổng thành cấu hình được.** `ADMIN_PORT=8081` (dòng 45) và `http://127.0.0.1/admin` (dòng 80) đang hardcode. Comment trong [nginx-common.conf:3](../frontend/nginx-common.conf#L3) và [nginx.conf:6](../frontend/nginx.conf#L6) vẫn ghi "map ra cổng 8080" (vết trước commit `8d1fbeb`) — nếu server thật khác, dòng 80 đo sai cổng rồi chỉ `warn`. → `ADMIN_PORT="${ADMIN_PORT:-8081}"`, `PUBLIC_PORT` tự dò 80/8080, và in rõ URL phải điền vào dashboard.

7. **`ss` phải phân biệt hai ca.** Dòng 65 chỉ khớp `127.0.0.1:8081`; nếu cổng bị publish thành `0.0.0.0:8081` thì script chỉ `warn` giống như khi không có ai nghe. → có listener nhưng không phải loopback = **LỖI bảo mật**, exit khác 0.

8. **Chứng minh connector đã đăng ký.** Dòng 161-167 dùng `sleep 4` + `systemctl is-active`; token sai thì unit ở `activating (auto-restart)` và kết quả ở giây thứ 4 là ngẫu nhiên. → poll `journalctl` tìm `Registered tunnel connection`, fail khi thấy `invalid tunnel token` / `Couldn't connect`.

9. **Giảm phơi token.** Ba việc: chuẩn hóa chuỗi dán vào (bỏ `\r\n` và space) trước khi kiểm tra tiền tố `eyJ`; kiểm `[ -t 0 ]` trước `read -rsp` để không chết im lặng khi không có tty; ưu tiên truyền token qua biến môi trường `TUNNEL_TOKEN` thay vì argv, có fallback về argv nếu bản cloudflared không hỗ trợ.

   Và sửa comment dòng 26 vì nó hứa nhiều hơn thực tế: `chmod 600` chỉ chặn đọc **tệp**, không chặn `systemctl show cloudflared -p ExecStart` mà user thường đọc được qua D-Bus; `sudo` cũng ghi nguyên dòng lệnh kèm token vào `/var/log/auth.log` nếu truyền bằng argv.

10. **Uninstall phải dọn sạch.** `cloudflared service uninstall` lỗi thì dòng 97 chỉ `warn` rồi để lại unit mồ côi **vẫn còn token**; `service install` còn sinh thêm `cloudflared-update.service`/`.timer` mà `chmod 600` ở dòng 150 không phủ. → thêm fallback xóa tay các unit và `daemon-reload` + `reset-failed`.

11. Thêm `-h|--help`, và hỏi xác nhận trước khi gỡ-cài-lại connector lên tunnel khác (hoặc cờ `--force`).

Sửa xong thì commit — script không chứa bí mật (token chỉ đến từ prompt hoặc env lúc chạy), đã có tiền lệ `scripts/build-and-package.sh`, `scripts/push-images.sh`, và để untracked thì lần đổi máy là mất đúng lúc cần rollback.

### Bước 2 — Bật One-time PIN và tạo Access application (TRƯỚC TIÊN)

Trên [one.dash.cloudflare.com](https://one.dash.cloudflare.com):

1. **Settings → Authentication → Login methods**: phải có **One-time PIN**. Không có thì không gửi được OTP.
2. **Access → Applications → Add an application → Self-hosted**:

| Trường | Giá trị |
|---|---|
| Application name | `Forestry Admin` |
| Application domain | `admin.forestrylaw.app` — **path để trống** |
| Session duration | `24 hours` |
| Identity providers | chỉ **One-time PIN** |

Path để trống là bắt buộc: đặt `/admin` thì `/api/*`, `/health`, `/api-docs` trên host đó **không** được Access bảo vệ.

3. Policy: Action **Allow**, **Include → Emails** = email từng thành viên. **Không** thêm `Include → IP ranges` — Include là "hoặc", thêm vào là ai ở đúng IP vào được mà không cần OTP. Muốn ràng buộc thêm IP thì để ở **Require** (và), nhưng IP nhà của nhà mạng Việt Nam thường động nên không khuyến khích.

4. Mở app vừa tạo → tab Overview → copy **Application Audience (AUD) Tag** và **team name**, dùng ở bước 4.

Dashboard có thể cảnh báo "chưa có DNS record" — bỏ qua, hostname sẽ tạo ở bước 4.

Chỉ dùng một nhãn subdomain (`admin.forestrylaw.app`). Universal SSL chỉ phủ apex + một cấp subdomain, `qt.admin.forestrylaw.app` sẽ lỗi TLS.

### Bước 3 — Tạo tunnel và cài connector

**Networks → Tunnels → Create a tunnel → Cloudflared**, đặt tên `forestry-admin`. Ở bước "Install and run connector", chép chuỗi token bắt đầu bằng `eyJ`. **Chưa thêm public hostname.**

Trên server:

```bash
cd ~/forestry-law-webapp
bash scripts/setup-admin-tunnel.sh --check     # tiền kiểm tra, chưa cài gì
bash scripts/setup-admin-tunnel.sh             # dán token ở prompt, KHÔNG đặt trên dòng lệnh
```

Dán ở prompt thay vì `CF_TUNNEL_TOKEN='eyJ...' bash scripts/...` vì cách sau đưa token vào `~/.bash_history` và `/proc/<pid>/environ`.

Hết bước này tunnel đã HEALTHY nhưng **chưa có route nào** → chưa có gì phơi ra Internet.

### Bước 4 — Public hostname kèm "Protect with Access" (BƯỚC CUỐI)

Trong tunnel vừa tạo, tab **Public hostname** (bản dashboard khác gọi là *Published application routes*):

| Trường | Giá trị |
|---|---|
| Subdomain | `admin` |
| Domain | `forestrylaw.app` |
| Type | `HTTP` |
| URL | `127.0.0.1:<ADMIN_PORT thật từ bước 0>` |

Rồi **Additional application settings → Access → Protect with Access**: điền team name + AUD tag từ bước 2.

Cloudflare tự tạo CNAME proxied. Khoảnh khắc hostname phân giải được thì cả edge (bước 2) lẫn connector (bước 4) đều đã chặn → không có cửa sổ mở công khai.

---

## Kiểm chứng

**Từ máy ngoài — Access phải chặn.** Chạy `bash scripts/setup-admin-tunnel.sh --verify admin.forestrylaw.app`, hoặc trực tiếp:

```bash
# canary mạnh nhất: /health không có guard, 200 ở đây nghĩa là host đang MỞ CÔNG KHAI
curl -sS -D - -o /dev/null https://admin.forestrylaw.app/health
#   chờ: 302 + location: https://<team>.cloudflareaccess.com/cdn-cgi/access/login/admin.forestrylaw.app?...
#   hoặc 403 nếu "Protect with Access" đã bật ở connector
curl -sS -o /dev/null -w '%{http_code}\n' https://admin.forestrylaw.app/admin      # 302 hoặc 403
curl -sS -o /dev/null -w '%{http_code}\n' https://admin.forestrylaw.app/api/user   # 302/403; 401 hoặc 404 = Access bị đặt theo path, SAI
```

**Trang công khai không được đổi:**

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://forestrylaw.app/admin      # 404
curl -sS -o /dev/null -w '%{http_code}\n' https://forestrylaw.app/api/user   # 404  ($is_admin_api còn hiệu lực)
curl -sS -o /dev/null -w '%{http_code}\n' https://forestrylaw.app/health     # 200  (site vẫn sống)
curl -sS --max-time 8 -o /dev/null http://<EC2-public-IP>:8081/   # phải timeout (SG không đổi)
```

**Trên trình duyệt:**

1. Email **có** trong policy: mở `https://admin.forestrylaw.app/admin` → trang Access hỏi email → nhập mã OTP từ mail → `/admin/login` → đăng nhập mật khẩu admin → vào được, và các tab Accounts / Documents / Reviews **tải được dữ liệu** (chứng tỏ cookie `Secure` được giữ và `/api` chạy).
2. DevTools → Application → Cookies: thấy `CF_Authorization` và `fl_jwt` với `Secure`, `HttpOnly`, `SameSite=Strict`.
3. **Phép thử âm (bắt buộc)**: email **ngoài** danh sách → Access từ chối trước khi thấy form đăng nhập. Đây mới là bằng chứng policy đúng. Lưu ý: thử bằng 4G *không* phải phép thử hợp lệ cho mô hình email+OTP — 4G cũng phải ra trang nhập email.
4. Zero Trust → **Logs → Access**: thấy cả lần cho phép và lần từ chối.
5. `https://admin.forestrylaw.app/api-docs` → 404, đúng thiết kế vì `SWAGGER_ENABLED=false`, không phải tunnel hỏng.

**Trên server — không mở thêm cổng nào:**

```bash
ss -ltnH 'sport = :8081'                        # chỉ 127.0.0.1 (và có thể [::1]); thấy 0.0.0.0 là SAI
ss -tnp state established | grep cloudflared    # các kết nối HƯỚNG RA tới edge (7844/443)
systemctl is-active cloudflared                 # active
journalctl -u cloudflared -n 50 --no-pager | grep -c "Registered tunnel connection"   # >= 1
```

**Đường dự phòng vẫn chạy:**

```bash
ssh -N -L 8081:127.0.0.1:8081 ForestryEC2    # rồi mở http://localhost:8081/admin
```

Chạy được vì trình duyệt coi `http://localhost` là secure context nên vẫn nhận cookie `Secure`.

Gợi ý: cắm `--verify` vào cron hằng ngày để phát hiện nếu ai đó xóa Access application.

---

## Vận hành & rollback

```bash
sudo systemctl status cloudflared
sudo journalctl -u cloudflared -f
systemctl is-enabled cloudflared          # enabled => tự chạy lại sau reboot

# công tắc tắt nhanh: hostname còn nhưng không có origin; Access vẫn chặn phía trước
sudo systemctl stop cloudflared
sudo systemctl start cloudflared

# gỡ hẳn phía server (sau khi sửa bug ở bước 1.1)
bash scripts/setup-admin-tunnel.sh --uninstall
# rồi dashboard: xóa Public hostname -> xóa Tunnel
```

**Nên GIỮ lại Access application** khi gỡ: nếu sau này dựng lại hostname, Access đã chặn sẵn, không có cửa sổ mở.

**Thêm/bớt người:** sửa danh sách Emails trong Access policy, hiệu lực ngay, không đụng tới server.

**Xoay token:** Tunnels → chọn tunnel → tạo lại token, rồi chạy lại script với token mới. Nên làm nếu đã từng truyền token bằng argv (token nằm trong `/var/log/auth.log`).

**Thứ tự chẩn đoán khi mất truy cập:** `--verify` → nếu 502/1033 thì `systemctl status` + `journalctl` trên server → nếu connector OK mà vẫn sai thì Public hostname trỏ sai cổng (trỏ `127.0.0.1:80` sẽ ra 404 cho `/admin` vì đó là server block công khai) → cuối cùng dùng SSH tunnel.

**Giám sát:** Zero Trust → Networks → Tunnels (HEALTHY/DOWN) và Access → Logs. Đừng chĩa uptime monitor vào `admin.forestrylaw.app/health` (đã nằm sau Access) — dùng `forestrylaw.app/health`.

## Sự cố hay gặp

| Hiện tượng | Nguyên nhân |
|---|---|
| Đăng nhập xong vẫn 401 ở mọi request | Đang mở bằng `http://` chứ không phải `https://`; cookie `Secure` bị trình duyệt bỏ |
| Request `/api` lỗi mạng bất thường | Phiên Cloudflare Access hết hạn → redirect cross-origin tới `cloudflareaccess.com`, `fetch` reject. Tải lại trang để đăng nhập Access lại |
| Cloudflare trả 502 | `cloudflared` không gọi được `127.0.0.1:8081`; kiểm tra `docker compose ps frontend` |
| Lỗi 1033 / "tunnel not found" | Service `cloudflared` không chạy, hoặc token thuộc tunnel đã bị xóa |
| 429 khi đăng nhập sớm hơn dự kiến | Cả nhóm dùng chung bộ đếm 5 lần sai / 15 phút (xem phần "không cần sửa" ở trên). Chờ hết cửa sổ |
