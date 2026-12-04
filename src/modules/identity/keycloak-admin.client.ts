import KcAdminClient from '@keycloak/keycloak-admin-client';
import type { ErrorCode } from '../../shared';

export interface KeycloakAdminOptions {
  baseUrl: string;
  realm: string;
  clientId: string;
  clientSecret: string;
}

export interface IdentityInput {
  email: string;
  firstName: string;
  lastName: string;
  enabled: boolean;
}

export class IdentityError extends Error {
  constructor(
    readonly code: Extract<
      ErrorCode,
      'EMAIL_TAKEN' | 'IDENTITY_PROVIDER_ERROR' | 'VALIDATION_ERROR'
    >,
    message: string,
  ) {
    super(message);
  }
}

interface HttpLikeError {
  response?: { status?: number };
  responseData?: unknown;
}

export class KeycloakAdminClient {
  private readonly client: KcAdminClient;
  private tokenExpiresAt = 0;

  constructor(private readonly options: KeycloakAdminOptions) {
    this.client = new KcAdminClient({ baseUrl: options.baseUrl, realmName: options.realm });
  }

  private async authenticate(): Promise<void> {
    if (Date.now() < this.tokenExpiresAt - 15_000) return;
    await this.client.auth({
      grantType: 'client_credentials',
      clientId: this.options.clientId,
      clientSecret: this.options.clientSecret,
    });
    const token = this.client.accessToken;
    const exp = token
      ? (
          JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as {
            exp?: number;
          }
        ).exp
      : undefined;
    this.tokenExpiresAt = exp ? exp * 1000 : Date.now() + 60_000;
  }

  private async call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      await this.authenticate();
      return await fn();
    } catch (error) {
      throw this.translate(error);
    }
  }

  private translate(error: unknown): Error {
    if (error instanceof IdentityError) return error;
    const status = (error as HttpLikeError).response?.status;
    if (status === 409) return new IdentityError('EMAIL_TAKEN', 'User exists in Keycloak');
    if (status === 400) {
      const data = JSON.stringify((error as HttpLikeError).responseData ?? '');
      return new IdentityError('VALIDATION_ERROR', `Keycloak rejected the request: ${data}`);
    }
    return new IdentityError(
      'IDENTITY_PROVIDER_ERROR',
      error instanceof Error ? error.message : 'Keycloak error',
    );
  }

  async findByEmail(email: string): Promise<string | null> {
    return this.call(async () => {
      const [user] = await this.client.users.find({ email, exact: true, max: 1 });
      return user?.id ?? null;
    });
  }

  async createUser(input: IdentityInput, password: string): Promise<string> {
    return this.call(async () => {
      const { id } = await this.client.users.create({
        username: input.email,
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        enabled: input.enabled,
        emailVerified: true,
        credentials: [{ type: 'password', value: password, temporary: false }],
      });
      return id;
    });
  }

  async updateUser(id: string, input: Partial<IdentityInput>): Promise<void> {
    await this.call(() =>
      this.client.users.update(
        { id },
        {
          ...(input.email ? { email: input.email, username: input.email } : {}),
          ...(input.firstName ? { firstName: input.firstName } : {}),
          ...(input.lastName ? { lastName: input.lastName } : {}),
          ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        },
      ),
    );
  }

  async resetPassword(id: string, password: string): Promise<void> {
    await this.call(() =>
      this.client.users.resetPassword({
        id,
        credential: { type: 'password', value: password, temporary: false },
      }),
    );
  }

  async logoutUser(id: string): Promise<void> {
    await this.call(() => this.client.users.logout({ id }));
  }

  async deleteUser(id: string): Promise<void> {
    await this.call(() => this.client.users.del({ id }));
  }
}
