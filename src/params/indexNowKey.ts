import type { ParamMatcher } from '@sveltejs/kit';

/** The name of the IndexNow ownership file: 32 hexadecimal characters. */
export const match: ParamMatcher = (param) => /^[a-f0-9]{32}$/.test(param);
