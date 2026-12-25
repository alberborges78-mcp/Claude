// Scoped DNS fallback for the Cloudflare live-log endpoint only.
const dns = require('node:dns');
const original = dns.lookup;
dns.lookup = function(host, options, callback) {
  if (host !== 'tail.developers.workers.dev') return original.apply(this, arguments);
  if (typeof options === 'function') { callback = options; options = {}; }
  const record = { address: '172.67.133.177', family: 4 };
  process.nextTick(() => options?.all ? callback(null, [record]) : callback(null, record.address, record.family));
};
