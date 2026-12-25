import { createHandler } from '../lib/bb-client.mjs';
export default { fetch: createHandler({ bankEnvironment: 'production' }) };

