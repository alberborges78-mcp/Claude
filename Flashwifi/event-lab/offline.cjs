function offline() { throw Error('offline') }
global.fetch = offline
require('node:net').Socket.prototype.connect = offline
for (const protocol of ['node:http','node:https']) require(protocol).request = offline
