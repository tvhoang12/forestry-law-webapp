import { HttpException } from '@nestjs/common';

type HttpExceptionClass<E extends HttpException> = new (objectOrError?: unknown, description?: string) => E;

/** Tạo lỗi HTTP của Nest kèm trường `code` cố định để client phân biệt nguyên nhân mà không phải so khớp câu chữ */
export function codedHttpError<E extends HttpException>(
  Exception: HttpExceptionClass<E>,
  code: string,
  message: string,
): E {
  const template = new Exception();
  const label = (template.getResponse() as { message?: unknown })?.message;
  return new Exception({
    statusCode: template.getStatus(),
    error: typeof label === 'string' ? label : template.name,
    code,
    message,
  });
}
