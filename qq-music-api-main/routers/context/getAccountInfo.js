const axios = require('axios');
const { getUin, resolveCookie } = require('../../util/requestAuth');
const { getGtk } = require('../../util/loginUtils');
module.exports = async ctx => {
  ctx.set('Cache-Control', 'no-store');
  const cookie = resolveCookie(), uin = getUin(cookie);
  if (uin === '0') { ctx.status=401; ctx.body={error:'请重新登录 QQ 音乐'}; return; }
  const key = /(?:^|;\s*)(?:qm_keyst|qqmusic_key|p_skey)=([^;]+)/.exec(cookie)?.[1] || '';
  if (!key) { ctx.status=401; ctx.body={error:'QQ 音乐登录凭证缺失'}; return; }
  try {
    const response = await axios.get('https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss', {
      params:{format:'json',g_tk:getGtk(key),loginUin:uin,hostuin:uin,sin:0,size:1,platform:'yqq.json',needNewCode:0},
      headers:{Cookie:cookie,Referer:'https://y.qq.com/portal/profile.html'},timeout:10000
    });
    const data=response.data;
    if ([301,1000].includes(data?.code)) { ctx.status=401; ctx.body={error:'QQ 音乐登录已失效，请重新登录'}; return; }
    if (data?.code!==0 || !data.data) throw new Error('Account validation unavailable');
    ctx.body={body:{uin,nickname:''}};
  } catch { ctx.status=502; ctx.body={error:'QQ 音乐账号验证暂不可用，请稍后重试'}; }
};
