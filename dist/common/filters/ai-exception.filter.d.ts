import { ExceptionFilter, ArgumentsHost } from '@nestjs/common';
import { AiQuotaException } from '../exceptions/ai-quota.exception';
export declare class AiExceptionFilter implements ExceptionFilter {
    catch(exception: AiQuotaException, host: ArgumentsHost): void;
}
