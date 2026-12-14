const { resolveCookie, getUin } = require('../../util/requestAuth');
const { playlistRpc } = require('../../util/playlistRpc');

function createUserFavorite({ rpc = playlistRpc, cookieForRequest = resolveCookie } = {}) {
  return async ctx => {
    ctx.set('Cache-Control', 'no-store');
    let writing = false;
    try {
      const cookie = cookieForRequest();
      if (!cookie || getUin(cookie) === '0') throw Object.assign(new Error('请先登录 QQ 音乐'), { status: 401 });
      const { trackId } = ctx.request.body || {};
      if (typeof trackId !== 'string' || !/^[a-zA-Z0-9]{1,32}$/.test(trackId)) throw Object.assign(new Error('无效的歌曲标识'), { status: 400 });
      const song = (await rpc(cookie, 'music.pf_song_detail_svr', 'get_song_detail_yqq', { song_mid: trackId, song_type: 0, song_id: 0 }))?.track_info;
      if (song?.mid !== trackId || !Number.isSafeInteger(song.id) || song.id <= 0 || !Number.isSafeInteger(song.type)) throw new Error('无法核实歌曲信息，请稍后重试');
      // 201 is the authenticated user's fixed “我喜欢” directory.
      writing = true;
      await rpc(cookie, 'music.musicasset.PlaylistDetailWrite', 'AddSonglist', { dirId: 201, v_songInfo: [{ songId: song.id, songType: song.type }] });
      ctx.body = { success: true };
    } catch (error) {
      ctx.status = error.status || 502;
      ctx.body = { error: /timeout|ECONN|ENOTFOUND|socket/i.test(error.message) ? (writing ? '收藏请求超时，可能已生效，请刷新“我喜欢”核对后再试' : '读取歌曲信息超时，尚未提交收藏，请稍后重试') : error.status ? error.message : 'QQ 音乐收藏失败，请刷新“我喜欢”核对后重试' };
    }
  };
}
module.exports = createUserFavorite();
module.exports.createUserFavorite = createUserFavorite;
