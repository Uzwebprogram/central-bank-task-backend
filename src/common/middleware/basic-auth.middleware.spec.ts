import express from 'express';
import request from 'supertest';
import { basicAuth } from './basic-auth.middleware';

const app = express();
app.use(['/docs', '/docs-json'], basicAuth('docs', 's3cret:with-colon'));
app.get('/docs', (_req, res) => res.send('swagger'));
app.get('/docs/asset.js', (_req, res) => res.send('asset'));
app.get('/docs-json', (_req, res) => res.json({ openapi: '3.0.0' }));
app.get('/open', (_req, res) => res.send('open'));

const header = (value: string) => `Basic ${Buffer.from(value).toString('base64')}`;

describe('basicAuth', () => {
  it('asks the browser for a login when no credentials are sent', async () => {
    const res = await request(app).get('/docs').expect(401);
    expect(res.headers['www-authenticate']).toBe('Basic realm="API docs", charset="UTF-8"');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).not.toContain('swagger');
  });

  it.each([
    ['wrong password', header('docs:nope')],
    ['wrong user', header('admin:s3cret:with-colon')],
    ['empty credentials', header(':')],
    ['no colon', header('docs')],
    ['other scheme', 'Bearer abc'],
    ['broken header', 'Basic'],
  ])('rejects %s', async (_name, value) => {
    await request(app).get('/docs').set('Authorization', value).expect(401);
  });

  it('lets the right credentials through, password may contain a colon', async () => {
    await request(app)
      .get('/docs')
      .set('Authorization', header('docs:s3cret:with-colon'))
      .expect(200, 'swagger');
  });

  it('covers the json spec and the asset paths too', async () => {
    await request(app).get('/docs-json').expect(401);
    await request(app).get('/docs/asset.js').expect(401);
    await request(app)
      .get('/docs/asset.js')
      .set('Authorization', header('docs:s3cret:with-colon'))
      .expect(200);
  });

  it('leaves other routes alone', async () => {
    await request(app).get('/open').expect(200, 'open');
  });
});
