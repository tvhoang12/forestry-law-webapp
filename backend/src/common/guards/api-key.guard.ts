import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  HttpStatus,
} from '@nestjs/common';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { RequestWithApiKey } from '../interfaces/api-key.interface';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithApiKey>();

    // If already validated by middleware, pass immediately
    if (request.apiKey) {
      return true;
    }

    const rawKey = extractApiKeyFromHeader(request.headers);

    if (!rawKey) {
      throw new UnauthorizedException(
        'API key is missing. Please provide a valid API key starting with "flapikey-" in Authorization (Bearer flapikey-...) or X-API-Key header.',
      );
    }

    if (!isValidApiKeyFormat(rawKey)) {
      throw new UnauthorizedException(
        'Invalid API key format. API key must strictly start with prefix "flapikey-".',
      );
    }

    const validation = await this.apiKeyService.verifyApiKey(rawKey);

    if (!validation.isValid || !validation.keyRecord) {
      if (validation.statusCode === HttpStatus.FORBIDDEN) {
        throw new ForbiddenException(validation.message || 'API key is inactive or expired.');
      }
      throw new UnauthorizedException(validation.message || 'Invalid API key.');
    }

    request.apiKey = validation.keyRecord;
    return true;
  }
}
