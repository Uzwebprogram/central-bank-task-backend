import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { CSRF_HEADER } from '../../shared';

export const SESSION_COOKIE_AUTH = 'session';
export const CSRF_AUTH = 'csrf';

const DESCRIPTION = `
**Sign in:** call \`POST /api/v1/auth/login\`. The server sets the \`__Host-urm_sid\` cookie
(HttpOnly) and returns \`csrfToken\`. The browser sends the cookie on its own.

**Writes** (POST, PATCH, DELETE) also need the \`${CSRF_HEADER}\` header with that \`csrfToken\`
(click *Authorize* and paste it), and the request must come from the app's own origin.

**Success** responses look like \`{ "success": true, "message"?: "...", "data": ..., "meta"?: {...} }\`;
\`meta\` is present on paginated lists.

**Errors** always look like \`{ "success": false, "statusCode", "code", "message", "details"?, "path",
"timestamp", "requestId" }\`. \`code\` is stable for programs; \`message\` follows the
\`Accept-Language\` header (uz by default, ru, en). \`details\` lists the fields that failed
validation.

**Roles:** ADMIN can do everything. PAYMENT reads payments, REPORTS reads reports.
`.trim();

export function buildSwaggerDocument(app: INestApplication): OpenAPIObject {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('User & Role Management API')
      .setDescription(DESCRIPTION)
      .setVersion('1.0')
      .addCookieAuth(
        '__Host-urm_sid',
        { type: 'apiKey', in: 'cookie', description: 'Set by POST /auth/login' },
        SESSION_COOKIE_AUTH,
      )
      .addApiKey(
        {
          type: 'apiKey',
          in: 'header',
          name: CSRF_HEADER,
          description: 'csrfToken from POST /auth/login or GET /auth/session; needed on writes',
        },
        CSRF_AUTH,
      )
      .addGlobalParameters({
        name: 'Accept-Language',
        in: 'header',
        required: false,
        description: 'Language of `message` fields',
        schema: { type: 'string', enum: ['uz', 'ru', 'en'], default: 'uz' },
      })
      .build(),
  );
}
