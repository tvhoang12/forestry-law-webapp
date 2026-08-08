import { ExceptionFilter, ArgumentsHost } from '@nestjs/common';
import { GeminiException } from '../exceptions/gemini.exception';
export declare class GeminiExceptionFilter implements ExceptionFilter {
    catch(exception: GeminiException, host: ArgumentsHost): void;
}
