// The home-screen icons the manifests name (src/build/app.ts): /icons/icon-192.png, icon-512, icon-maskable-512.
import type { APIRoute, GetStaticPaths } from 'astro';
import { ICONS, iconResponse, type IconName } from '../../build/app';

export const getStaticPaths = (() =>
  (Object.keys(ICONS) as IconName[]).filter((name) => name !== 'apple-touch-icon').map((name) => ({ params: { name } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => iconResponse(params.name as IconName);
