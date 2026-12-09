// Apple's home-screen icon, at the address iOS also looks for by itself: /apple-touch-icon.png (src/build/app.ts).
import type { APIRoute } from 'astro';
import { iconResponse } from '../build/app';

export const GET: APIRoute = () => iconResponse('apple-touch-icon');
