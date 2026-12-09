// The web app manifest of the Arabic pages (src/build/app.ts): /ar/manifest.webmanifest, opening on /ar/.
import type { APIRoute } from 'astro';
import { manifestResponse } from '../../build/app';

export const GET: APIRoute = () => manifestResponse('ar');
