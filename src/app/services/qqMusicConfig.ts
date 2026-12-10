export const QQ_MUSIC_CONFIG = {
  backendUrl: import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:5000',
  // 真实的qq-music-api部署地址
  baseUrl: import.meta.env.VITE_QQ_MUSIC_API_URL || 'http://localhost:3200',
  // QQ音乐API的GitHub仓库：https://github.com/Rain120/qq-music-api
  // 该API是基于Koa2实现的QQ音乐API代理服务
};
