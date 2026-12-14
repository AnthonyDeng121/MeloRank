const express=require('express'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function createPublishedRankingsRouter(directory=path.join(__dirname,'../data/published-rankings')){
 const router=express.Router();const valid=id=>/^[a-f0-9]{32}$/.test(id);const file=id=>path.join(directory,id+'.json');
 const read=id=>JSON.parse(fs.readFileSync(file(id),'utf8'));
 const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 router.use(express.json({limit:'16mb'}));
 router.post('/',(req,res)=>{
  const {id,token,title,items,scoring}=req.body||{};
  if(typeof title!=='string'||!title.trim()||title.length>160||!Array.isArray(items)||!items.length||items.length>2000)return res.status(400).json({error:'请提供标题及1–2000条榜单内容'});
  if(items.some(v=>!v||typeof v.title!=='string'||typeof v.artist!=='string'||typeof v.review!=='string'||typeof v.coverUrl!=='string'||!Number.isFinite(v.finalScore)))return res.status(400).json({error:'榜单内容格式不正确'});
  try{
   let key=id,secret=token;
   if(id){if(!valid(id))return res.sendStatus(400);const old=read(id);if(!token||old.tokenHash!==crypto.createHash('sha256').update(String(token)).digest('hex'))return res.sendStatus(403);}
   else{key=crypto.randomBytes(16).toString('hex');secret=crypto.randomBytes(32).toString('hex');}
   const snapshot={title:title.trim(),items:items.map(v=>({title:v.title,artist:v.artist,review:v.review,coverUrl:/^(https?:\/\/|data:image\/(?:png|jpeg|webp);base64,)/i.test(v.coverUrl)?v.coverUrl:'',finalScore:v.finalScore})),scoring:!!scoring,updatedAt:new Date().toISOString(),tokenHash:crypto.createHash('sha256').update(secret).digest('hex')};
   fs.mkdirSync(directory,{recursive:true});const temp=file(key)+'.'+crypto.randomBytes(4).toString('hex')+'.tmp';fs.writeFileSync(temp,JSON.stringify(snapshot));fs.renameSync(temp,file(key));res.json({id:key,token:secret});
  }catch(e){res.status(e.code==='ENOENT'?404:500).json({error:'发布失败，请稍后重试'});}
 });
 router.get('/:id',(req,res)=>{
  if(!valid(req.params.id))return res.sendStatus(404);
  try{const s=read(req.params.id);res.set('Cache-Control','no-store');res.set('Content-Security-Policy',"default-src 'none'; img-src http: https: data:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");res.type('html').send(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(s.title)} · MeloRank</title><style>body{margin:0;background:#15151c;color:#eee;font:16px/1.6 system-ui}main{max-width:900px;margin:auto;padding:40px 20px}h1{font-size:30px}small{color:#aaa}article{display:grid;grid-template-columns:40px 90px 1fr;gap:18px;align-items:start;padding:24px 0;border-bottom:1px solid #343440}img{width:90px;height:90px;object-fit:cover;border-radius:10px}h2{font-size:19px;margin:0}p{margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere}.rank{color:#b3a5ff;font-size:24px}.score{color:#b3a5ff}@media(max-width:500px){article{grid-template-columns:26px 60px 1fr;gap:12px}img{width:60px;height:60px}h1{font-size:24px}}</style><main><small>MeloRank · 已发布榜单</small><h1>${escape(s.title)}</h1><small>${s.items.length} 项 · 更新于 ${escape(s.updatedAt)}</small>${s.items.map((v,i)=>`<article><strong class="rank">${i+1}</strong><img src="${escape(v.coverUrl)}" alt="${escape(v.title)}" loading="lazy" referrerpolicy="no-referrer"><div><h2>${escape(v.title)}</h2><small>${escape(v.artist)}</small>${s.scoring?`<p class="score">${escape(v.finalScore.toFixed(2))} 分</p>`:''}${v.review?`<p>${escape(v.review)}</p>`:''}</div></article>`).join('')}</main></html>`);}catch{res.status(404).type('text').send('榜单不存在或已不可用');}
 });return router;
}
module.exports={createPublishedRankingsRouter};
