import { ExceptionFilter, Catch, ArgumentsHost, HttpException } from '@nestjs/common';
import { Response } from 'express';
import { GeminiException } from '../exceptions/gemini.exception';

@Catch(GeminiException)
export class GeminiExceptionFilter implements ExceptionFilter {
  catch(exception: GeminiException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const status = exception.getStatus();
    const errorResponse = exception.getResponse();

    response.status(status).json(errorResponse);
  }
}
