// Kept out of index.js: the Workers runtime rejects non-handler exports from the entry module.
export const MONITOR_CRON = '* * * * *'; // must match wrangler.toml
// Per hour, per network address (or per subscription for 'write').
export const LIMITS = { signup: 5, signupGlobal: 200, badToken: 30, write: 60, test: 5 };
