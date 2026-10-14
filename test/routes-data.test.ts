import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { dataRoutes } from '../src/api/routes-data.ts';

type GetResult = { status: number; body: string };

function get(app: express.Express, url: string): Promise<GetResult> {
  return new Promise((resolve, reject) => {
    const request = new IncomingMessage(new Socket());
    request.method = 'GET';
    request.url = url;
    const response = new ServerResponse(request);
    response.end = ((body: string | Buffer) => {
      resolve({ status: response.statusCode, body: String(body) });
      return response;
    }) as typeof response.end;
    app(request as express.Request, response as express.Response, (error?: unknown) =>
      reject(error ?? new Error(`No route for ${url}`)));
  });
}

test('GET /api/data/datasets lists the catalogue', async () => {
  const app = express();
  app.use(...dataRoutes);
  const { status, body } = await get(app, '/api/data/datasets');
  assert.equal(status, 200);
  const parsed = JSON.parse(body) as { datasets: unknown[] };
  assert.ok(parsed.datasets.length > 0, 'the catalogue must not be empty');
});

test('GET /api/data/datasets/:id returns 404 for an unknown dataset', async () => {
  const app = express();
  app.use(...dataRoutes);
  const { status, body } = await get(app, '/api/data/datasets/missing:table');
  assert.equal(status, 404);
  assert.match(body, /DATASET_NOT_FOUND/);
});
