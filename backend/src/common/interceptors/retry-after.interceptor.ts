import { CallHandler, ExecutionContext, HttpException, HttpStatus, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

/**
 * Lỗi 429 có trường `retryAfterSeconds` trong body (LOGIN_RATE_LIMITED, OTP_DAILY_LIMIT,
 * OTP_RESEND_TOO_SOON) thì thêm header `Retry-After` cùng giá trị (RFC 9110 mục 10.2.3).
 * Body lỗi giữ nguyên.
 */
@Injectable()
export class RetryAfterInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpException && err.getStatus() === HttpStatus.TOO_MANY_REQUESTS) {
          const body = err.getResponse() as { retryAfterSeconds?: unknown };
          const seconds = Number(body?.retryAfterSeconds);
          const res = context.switchToHttp().getResponse();
          if (Number.isInteger(seconds) && seconds > 0 && res && !res.headersSent && typeof res.setHeader === 'function') {
            res.setHeader('Retry-After', String(seconds));
          }
        }
        return throwError(() => err);
      }),
    );
  }
}
