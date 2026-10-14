import { randomUUID } from 'node:crypto';
import express from 'express';
import type { ErrorRequestHandler, Request, RequestHandler, Response } from 'express';
import { getApp, listApps, saveApp } from '../platform/index.ts';
import type { StoredApp } from '../platform/types.ts';
import type { AppSummary, LibraryApp, LibraryErrorBody } from '../platform/library-types.ts';
import { validateApplication } from '../validate/index.ts';

export const STUB = false;
const router = express.Router();
const cookieName = 'blocks_profile';
const profilePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function profileCookie(request: Request): string | undefined {
  const values = (request.headers.cookie ?? '').split(';')
    .map((part) => part.trim()).filter((part) => part.startsWith(`${cookieName}=`));
  if (values.length !== 1) return undefined;
  const value = values[0]!.slice(cookieName.length + 1);
  return profilePattern.test(value) ? value : undefined;
}

function fail(response: Response, status: number, code: string, message: string): void {
  const body: LibraryErrorBody = { error: { code, message } };
  response.status(status).json(body);
}

function summary(app: StoredApp): AppSummary {
  return {
    id: app.id,
    name: app.doc.meta.name,
    description: app.doc.meta.description,
    ...(app.doc.meta.icon ? { icon: app.doc.meta.icon } : {}),
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

function publicApp(app: StoredApp): LibraryApp {
  return { id: app.id, doc: app.doc, version: app.version, createdAt: app.createdAt, updatedAt: app.updatedAt };
}

router.use('/api/apps', (request, response, next) => {
  response.set('Cache-Control', 'no-store');
  const origin = request.get('Origin');
  if (origin && origin !== `${request.protocol}://${request.get('Host')}`) {
    fail(response, 403, 'ORIGIN_NOT_ALLOWED', 'Open My Apps in this browser before continuing.');
    return;
  }
  let profile = profileCookie(request);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (!profile || request.get('X-Blocks-Request') !== '1') {
      fail(response, 403, 'PROFILE_REQUIRED', 'Open My Apps in this browser before importing an application.');
      return;
    }
  } else if (!profile) {
    profile = randomUUID();
    response.cookie(cookieName, profile, {
      httpOnly: true,
      sameSite: 'strict',
      secure: request.secure,
      maxAge: 365 * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }
  response.locals.profile = `browser:${profile}`;
  next();
});

router.get('/api/apps', async (_request, response) => {
  try {
    const apps = await listApps(response.locals.profile as string);
    response.json({ apps: apps.map(summary).reverse() });
  } catch {
    fail(response, 503, 'STORAGE_UNAVAILABLE', 'Your applications could not be loaded. Check storage and try again.');
  }
});

router.get('/api/apps/:id', async (request, response) => {
  try {
    const app = await getApp(request.params.id as string);
    if (!app || app.profile !== response.locals.profile) {
      fail(response, 404, 'APP_NOT_FOUND', 'This application is not in your library.');
      return;
    }
    response.json({ app: publicApp(app) });
  } catch {
    fail(response, 503, 'STORAGE_UNAVAILABLE', 'This application could not be loaded. Check storage and try again.');
  }
});

router.post('/api/apps/import',
  (request, response, next) => {
    const charset = /(?:^|;)\s*charset\s*=\s*"?([^";\s]+)/i.exec(request.get('Content-Type') ?? '')?.[1];
    if (charset && !['utf-8', 'utf8'].includes(charset.toLowerCase())) {
      fail(response, 415, 'UNSUPPORTED_FILE', 'Choose a UTF-8 JSON application file.');
      return;
    }
    next();
  },
  express.text({ type: ['text/plain', 'application/json'], limit: '1mb', inflate: false }),
  async (request, response) => {
    if (!request.is(['text/plain', 'application/json'])) {
      fail(response, 415, 'UNSUPPORTED_FILE', 'Choose a JSON application file.');
      return;
    }
    if (typeof request.body !== 'string' || !request.body.trim()) {
      fail(response, 400, 'EMPTY_FILE', 'Choose an application file with content.');
      return;
    }
    const validation = validateApplication(request.body);
    if (!validation.ok) {
      response.status(422).json({ error: {
        code: 'INVALID_APPLICATION',
        message: validation.report.summary,
        issues: validation.errors,
      } });
      return;
    }
    try {
      const app = await saveApp(validation.document, response.locals.profile as string);
      response.status(201).json({ app: publicApp(app), warnings: validation.report.warnings });
    } catch {
      fail(response, 503, 'STORAGE_UNAVAILABLE', 'The application was not saved. Check storage and try again.');
    }
  });

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) { next(error); return; }
  const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined;
  if (status === 413) fail(response, 413, 'FILE_TOO_LARGE', 'Choose an application file no larger than 1 MB.');
  else if (status === 415) fail(response, 415, 'UNSUPPORTED_FILE', 'Choose an uncompressed UTF-8 JSON application file.');
  else if (status === 400) fail(response, 400, 'INVALID_REQUEST', 'The application request could not be read.');
  else fail(response, 500, 'REQUEST_FAILED', 'The application request could not be completed.');
};
router.use(handleError);

export const appRoutes: RequestHandler[] = [router];
