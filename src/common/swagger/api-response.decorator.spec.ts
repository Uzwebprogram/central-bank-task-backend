import { Controller, Get, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiProperty } from '@nestjs/swagger';
import type { OpenAPIObject } from '@nestjs/swagger';
import { ErrorCode } from '../../shared';
import { ApiErrors, ApiOkEnvelope, WRITE_ERRORS, WriteAuth } from './api-response.decorator';
import { buildSwaggerDocument } from './document';

type Loose = ReturnType<typeof JSON.parse>;

class ThingDto {
  @ApiProperty({ example: 'one' })
  name: string;
}

@Controller('things')
class ThingsController {
  @Get()
  @ApiOkEnvelope(ThingDto, { paginated: true })
  @ApiErrors('/things', ErrorCode.VALIDATION_ERROR, ErrorCode.FORBIDDEN, ErrorCode.CSRF_INVALID)
  list() {
    return [];
  }

  @Post()
  @WriteAuth()
  @ApiOkEnvelope(null, { status: 201, message: 'messages.userCreated' })
  @ApiErrors('/things', ...WRITE_ERRORS)
  create() {
    return null;
  }
}

describe('swagger decorators', () => {
  let doc: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ThingsController] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    doc = buildSwaggerDocument(app);
    await app.close();
  });

  const op = (method: 'get' | 'post') => doc.paths['/things']![method]!;
  const json = (method: 'get' | 'post', status: string): Loose =>
    (op(method).responses[status] as Loose).content['application/json'];

  it('wraps data in the success envelope with pagination meta', () => {
    const schema = json('get', '200').schema;
    expect(schema.required).toEqual(['success', 'data', 'meta']);
    expect(schema.properties.data).toEqual({
      type: 'array',
      items: { $ref: '#/components/schemas/ThingDto' },
    });
    expect(schema.properties.meta).toEqual({ $ref: '#/components/schemas/PaginationMetaDto' });
  });

  it('shows the translated message and null data', () => {
    const schema = json('post', '201').schema;
    expect(schema.properties.message.example).toBe("Foydalanuvchi qo'shildi");
    expect(schema.properties.data.nullable).toBe(true);
  });

  it('groups error examples by status in the real error shape', () => {
    const forbidden = json('get', '403');
    expect(forbidden.schema).toEqual({ $ref: '#/components/schemas/ErrorResponseDto' });
    expect(Object.keys(forbidden.examples)).toEqual(['FORBIDDEN', 'CSRF_INVALID']);
    expect(forbidden.examples.FORBIDDEN.value).toMatchObject({
      success: false,
      statusCode: 403,
      code: 'FORBIDDEN',
      path: '/things',
    });
    const invalid = json('get', '400');
    expect(invalid.examples.VALIDATION_ERROR.value.details).toHaveLength(1);
  });

  it('asks for the session cookie and the csrf header on writes', () => {
    expect(op('post').security).toEqual([{ session: [], csrf: [] }]);
    expect(doc.components?.securitySchemes).toMatchObject({
      session: { type: 'apiKey', in: 'cookie', name: '__Host-urm_sid' },
      csrf: { type: 'apiKey', in: 'header', name: 'x-csrf-token' },
    });
  });
});
