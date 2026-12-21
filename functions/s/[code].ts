import { openShortLink } from '../api/short'
import type { Env } from '../_lib'

/** Short share links (/s/abc1234) when deployed as Pages. The Worker routes them in worker/index.ts. */
export const onRequestGet: PagesFunction<Env> = (ctx) => openShortLink(ctx)
