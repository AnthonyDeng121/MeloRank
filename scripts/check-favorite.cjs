const assert = require('node:assert/strict');
const { createUserFavorite } = require('../qq-music-api-main/routers/context/userFavorite');
async function run() {
  const calls = [];
  const ctx = () => ({ set() {}, request: { body: { trackId: 'abc123' } } });
  const handler = createUserFavorite({ cookieForRequest: () => 'uin=o12345;', rpc: async (...args) => { calls.push(args); return args[2] === 'get_song_detail_yqq' ? { track_info: { mid: 'abc123', id: 123, type: 0 } } : {}; } });
  const ok = ctx(); await handler(ok);
  assert.equal(ok.body.success, true); assert.equal(calls.length, 2);
  assert.deepEqual(calls[1][3], { dirId: 201, v_songInfo: [{ songId: 123, songType: 0 }] });
  const bad = ctx(); bad.request.body.trackId = '../invalid'; await handler(bad); assert.equal(bad.status, 400); assert.equal(calls.length, 2);
  for (const writing of [false, true]) {
    const timeout = ctx();
    await createUserFavorite({ cookieForRequest: () => 'uin=o12345;', rpc: async (_, __, method) => { if (writing && method === 'get_song_detail_yqq') return { track_info: { mid: 'abc123', id: 123, type: 0 } }; throw new Error('timeout of 12000ms exceeded'); } })(timeout);
    assert.equal(timeout.status, 502); assert.match(timeout.body.error, writing ? /可能已生效/ : /尚未提交/);
  }
  const anonymous = ctx(); await createUserFavorite({ cookieForRequest: () => '' })(anonymous); assert.equal(anonymous.status, 401);
  console.log('PASS 收藏：固定目录、两次请求、参数校验、未登录、读写超时区分');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
