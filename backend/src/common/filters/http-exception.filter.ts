import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const status = exception.getStatus();
    const res: any = exception.getResponse();

    let message = 'Đã có lỗi xảy ra';
    if (typeof res === 'string') {
      message = res;
    } else if (typeof res === 'object' && res !== null) {
      if (Array.isArray(res.message)) {
        message = res.message.join(', ');
      } else if (res.message) {
        message = res.message;
      } else if (res.error) {
        message = res.error;
      }
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      error: typeof res === 'object' && res?.error ? res.error : exception.name,
      timestamp: new Date().toISOString(),
    });
  }
}
