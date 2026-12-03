# Hướng Dẫn Chi Tiết Xác Thực Người Dùng & Các Phương Pháp Bảo Mật

Tài liệu này giải thích chi tiết các bước triển khai logic Đăng ký, Đăng nhập, Đăng xuất cho dự án **Forestry Law Web App** trên kiến trúc **NestJS**, đề xuất phương án bảo mật tất cả tính năng khác bằng NestJS Guards / Middleware và đưa ra các khuyến nghị bảo mật nâng cao.

---

## 1. Giải Thích Logic Đăng Ký, Đăng Nhập, Đăng Xuất Từng Bước

Tất cả các logic nghiệp vụ đã được hoàn thiện trong module khép kín [src/user/](file:///d:/Workspace/forestry-law-webapp/src/user/):
- **Bộ điều khiển (Controller)**: [user.controller.ts](file:///d:/Workspace/forestry-law-webapp/src/user/user.controller.ts)
- **Dịch vụ nghiệp vụ (Service)**: [user.service.ts](file:///d:/Workspace/forestry-law-webapp/src/user/user.service.ts)
- **Module NestJS**: [user.module.ts](file:///d:/Workspace/forestry-law-webapp/src/user/user.module.ts)
- **Đối tượng truyền dữ liệu (DTO)**: [src/user/dto/](file:///d:/Workspace/forestry-law-webapp/src/user/dto/)

### Bước 1: Đăng Ký Tài Khoản (`POST /api/user/register`)
1. **Thu thập dữ liệu**: Nhận `username`, `firstName`, `lastName`, `phoneNumber`, `email`, `password` và `reCheckPassword` từ `RegisterUserDto`.
2. **Kiểm tra đầu vào đầy đủ**: Đảm bảo tất cả các trường đều được gửi lên, nếu thiếu trả về `BadRequestException` (mã HTTP 400).
3. **Kiểm tra khớp mật khẩu**: So sánh `password` với `reCheckPassword`. Nếu không khớp, trả về lỗi.
4. **Kiểm tra độ mạnh của mật khẩu (Password Strength)**:
   - Sử dụng biểu thức chính quy (Regex) để xác thực mật khẩu có độ dài tối thiểu là 8 ký tự, chứa ít nhất 1 chữ in hoa (`/[A-Z]/`), ít nhất 1 chữ thường (`/[a-z]/`), ít nhất 1 số (`/[0-9]/`) và ít nhất 1 ký tự đặc biệt (`/[^A-Za-z0-9]/`).
5. **Kiểm tra độ dài số điện thoại chuẩn**:
   - Nếu bắt đầu bằng `0`: Độ dài phải chính xác là 10 ký tự số.
   - Nếu bắt đầu bằng `+84`: Độ dài phải chính xác là 12 ký tự (tính cả dấu `+`) và theo sau bởi các chữ số.
6. **Bảo mật chống SQL Injection**:
   - Sử dụng các truy vấn được tham số hóa (Parameterized Queries) của thư viện `mssql` thông qua phương thức `.input()`. Các giá trị đầu vào không được chèn trực tiếp vào chuỗi SQL mà được truyền dưới dạng các tham số an toàn, ngăn chặn hoàn toàn tấn công SQL Injection.
7. **Kiểm tra trùng lặp Tên đăng nhập (Username)**: Truy vấn trong database xem username đã tồn tại chưa trước khi tạo.
8. **Mã hóa mật khẩu**:
   - Băm mật khẩu bằng **PBKDF2-HMAC-SHA512**, 210.000 vòng, muối ngẫu nhiên 16 byte (`backend/src/common/security/password-hash.util.ts`). Dữ liệu lưu trữ có định dạng `pbkdf2_sha512$<số vòng>$<salt hex>$<hash hex>`.
   - Mật khẩu lưu theo định dạng cũ `salt:hash` (1.000 vòng) vẫn đăng nhập được; lần đăng nhập đúng đầu tiên sẽ băm lại theo định dạng mới.
9. **Ép buộc vai trò (Role Override)**:
   - Vai trò lưu vào DB được gán cứng là `customer`. Bất kỳ tham số `role` nào do client gửi lên trong body của request Đăng ký đều bị bỏ qua để tránh tấn công chiếm quyền quản trị.
10. **Lưu DB và trả về kết quả**: Chèn bản ghi vào bảng `Users` và trả về thông tin người dùng mới (không kèm mật khẩu).

### Bước 2: Đăng Nhập Tài Khoản (`POST /api/user/login`)
1. **Truy vấn người dùng**: Tìm kiếm tài khoản trong DB theo `username` bằng truy vấn tham số hóa.
2. **Kiểm tra sự tồn tại**: Nếu kết quả truy vấn rỗng, trả về `BadRequestException`: `"Người dùng không tồn tại"`.
3. **Kiểm tra mật khẩu**:
   - Dùng `verifyPassword` (`password-hash.util.ts`) tính lại hash từ mật khẩu đăng nhập với muối và số vòng đọc từ chuỗi băm trong DB, rồi so sánh bằng `crypto.timingSafeEqual`.
   - Nếu không khớp, trả về `BadRequestException`: `"Password sai"`.
4. **Tạo mã thông báo JWT**:
   - Khi thông tin chính xác, hệ thống ký mã thông báo JWT (JSON Web Token) chứa `id`, `username`, và `role` của người dùng sử dụng chuỗi bí mật `jwtSecret`. Thời gian hết hạn là `1 ngày` (1d).
5. **Trả về client**: Gửi về JWT cùng thông tin tài khoản của người dùng.

### Bước 3: Đăng Xuất Tài Khoản (`POST /api/user/logout`)
- Vì JWT là một cơ chế xác thực phi trạng thái (stateless), server không cần lưu trữ session.
- Endpoint trả về phản hồi thành công và hướng dẫn phía Client xóa mã JWT khỏi bộ lưu trữ cục bộ (`localStorage` / `sessionStorage`) hoặc xóa cookies.

---

## 2. Đề Xuất Các Phương Án Xác Thực Cho Các Tính Năng Còn Lại (NestJS AuthGuard)

Để bảo vệ toàn bộ các tính năng khác trong dự án (News, Documents, Chatbot, Appointments) nhằm yêu cầu người dùng phải đăng nhập trước khi truy cập, phương án tối ưu nhất trong **NestJS** là sử dụng **AuthGuard / JwtAuthGuard**.

### Phương Án: Tạo và Áp Dụng `JwtAuthGuard` trong NestJS

#### Bước 1: Tạo Guard mới `src/common/guards/jwt-auth.guard.ts`
Guard này sẽ chịu trách nhiệm chặn các yêu cầu, kiểm tra Header `Authorization`, giải mã JWT và kiểm tra tính hợp lệ.

```typescript
import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { jwtSecret } from '../../database/database.provider';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      throw new UnauthorizedException('Yêu cầu đăng nhập trước khi thực hiện hành động này.');
    }

    try {
      const decoded = jwt.verify(token, jwtSecret);
      request.user = decoded;
      return true;
    } catch (err) {
      throw new UnauthorizedException('Mã xác thực không hợp lệ hoặc đã hết hạn.');
    }
  }
}
```

#### Bước 2: Tích hợp Guard vào Controller hoặc Route handler bằng `@UseGuards()`

##### Ví dụ bảo vệ toàn bộ tính năng Lịch hẹn trong `src/appointments/appointments.controller.ts`:
```typescript
import { Controller, Get, Post, Put, Delete, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard) // Bắt buộc đăng nhập cho TẤT CẢ endpoint trong AppointmentsController
@Controller('appointments')
export class AppointmentsController {
  // ... các route handler
}
```

##### Ví dụ bảo vệ tính năng Chatbot AI trong `src/chatbot/chatbot.controller.ts`:
```typescript
import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('chatbot')
export class ChatbotController {
  @UseGuards(JwtAuthGuard)
  @Post('message')
  sendMessage(@Body() dto: SendMessageDto) {
    return this.chatbotService.sendMessage(dto);
  }
}
```

---

## 3. Đề Xuất Các Phương Pháp Bảo Mật Người Dùng Nâng Cao

Để bảo vệ thông tin người dùng khỏi các nguy cơ tấn công mạng hiện đại, chúng tôi đề xuất áp dụng các giải pháp bảo mật sau:

### 1. Sử dụng Cookies HTTP-Only thay thế LocalStorage
* **Vấn đề**: Lưu JWT trong `localStorage` dễ bị tấn công đánh cắp token thông qua lỗ hổng XSS (Cross-Site Scripting).
* **Giải pháp**: Gửi JWT qua Cookie với cờ `httpOnly: true`, `secure: true` (chỉ gửi qua HTTPS) và `sameSite: 'strict'`. Việc này khiến JavaScript phía client không thể đọc được cookie, triệt tiêu nguy cơ bị ăn cắp token qua XSS.

### Trạng thái triển khai hiện tại

- Backend đặt JWT vào cookie `fl_jwt` với `httpOnly: true`, `sameSite: 'lax'`, `secure` khi chạy production và `path=/`.
- Frontend gửi request với `credentials: 'include'` và không lưu JWT trong `localStorage`.
- Logout xóa cookie phía server và xóa thông tin hiển thị user phía client.
- Khu vực admin chỉ chấp nhận một tài khoản có `id = ADMIN_USER_ID`, `role = 'admin'` và tồn tại trong MySQL. Tài khoản này phải được tạo trực tiếp trong database với mật khẩu PBKDF2 đã băm.

### 2. Triển khai Giới hạn Tần suất Yêu cầu (Rate Limiting với `@nestjs/throttler`)
* **Vấn đề**: Kẻ tấn công có thể thực hiện dò quét mật khẩu hàng loạt (Brute-Force Attack) vào các API đăng nhập hoặc đăng ký.
* **Giải pháp**: Sử dụng `@nestjs/throttler` để giới hạn số lượng request từ một địa chỉ IP (ví dụ: tối đa 5 lần đăng nhập sai trong 15 phút).

### 3. Cơ chế Khóa tài khoản tạm thời (Account Lockout)
* **Giải pháp**: Thiết lập số lần đăng nhập sai tối đa cho tài khoản (ví dụ: 5 lần). Khi vượt quá, cột `isLocked` trong DB của tài khoản đó sẽ được đặt thành `true` trong vòng 30 phút, hoặc yêu cầu đặt lại mật khẩu qua email.

### 4. Sử dụng HTTPS / TLS bắt buộc
* **Giải pháp**: Tất cả dữ liệu truyền qua internet (đặc biệt là mật khẩu và token) bắt buộc phải được mã hóa bằng giao thức HTTPS. Cấu hình HTTP Strict Transport Security (HSTS) để ép trình duyệt luôn sử dụng HTTPS.

### 5. Lưu trữ nhật ký kiểm toán (Audit Logs)
* **Giải pháp**: Lưu lại nhật ký các hành động nhạy cảm (Đăng nhập thất bại, Thay đổi mật khẩu, Thay đổi quyền hạn, Đăng ký mới) kèm theo IP và thời gian để dễ dàng điều tra khi xảy ra sự cố bảo mật.
