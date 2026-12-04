import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env.schema';

@Injectable()
export class AppConfig {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get<K extends keyof Env>(key: K): Env[K] {
    return this.config.get(key, { infer: true });
  }

  get isProduction(): boolean {
    return this.get('NODE_ENV') === 'production';
  }

  get keycloakIssuer(): string {
    return `${this.get('KEYCLOAK_PUBLIC_URL')}/realms/${this.get('KEYCLOAK_REALM')}`;
  }

  get keycloakInternalRealmUrl(): string {
    return `${this.get('KEYCLOAK_INTERNAL_URL')}/realms/${this.get('KEYCLOAK_REALM')}`;
  }
}
