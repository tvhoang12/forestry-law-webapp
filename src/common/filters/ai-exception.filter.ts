import { ExceptionFilter, Catch, ArgumentsHost } from '@nestjs/common';
import { Response } from 'express';
import { AiQuotaException } from '../exceptions/ai-quota.exception';

@Catch(AiQuotaException)
export class AiExceptionFilter implements ExceptionFilter {
  catch(exception: AiQuotaException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const status = exception.getStatus();
    const errorResponse = exception.getResponse();

    response.status(status).json(errorResponse);
  }
}
