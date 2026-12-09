// The web app manifest of the English pages (src/build/app.ts): /manifest.webmanifest.
import type { APIRoute } from 'astro';
import { manifestResponse } from '../build/app';

export const GET: APIRoute = () => manifestResponse('en');
