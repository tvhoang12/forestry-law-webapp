import { Module, Global } from '@nestjs/common';
import { poolPromise } from './database.provider';

export const DATABASE_POOL = 'DATABASE_POOL';

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      useValue: poolPromise,
    },
  ],
  exports: [DATABASE_POOL],
})
export class DatabaseModule {}
