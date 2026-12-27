import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './redis/redis.service';
import { HibpClient } from './hibp/hibp.client';
import { CommonPasswordsService } from './passwords/common-passwords';
import { FcmClient } from './fcm/fcm.client';

/**
 * Global infrastructure module. Provides framework-adjacent singletons that
 * every feature module consumes: Postgres (Prisma), Redis, HIBP client, the
 * common-password deny list loader, and the Firebase Cloud Messaging client. Marked @Global so feature modules
 * don't have to re-list them in their own `imports`.
 */
@Global()
@Module({
  providers: [PrismaService, RedisService, HibpClient, CommonPasswordsService, FcmClient],
  exports: [PrismaService, RedisService, HibpClient, CommonPasswordsService, FcmClient],
})
export class InfraModule {}
