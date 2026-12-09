const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '../qq-music-api-main');
const axiosPath = require.resolve(path.join(root,'node_modules/axios'));
let reply={code:0,data:{disslist:[]}}, fail=false;
require.cache[axiosPath]={id:axiosPath,filename:axiosPath,loaded:true,exports:{get:async()=>{if(fail)throw Error('timeout');return {data:reply};}}};
const account=require(path.join(root,'routers/context/getAccountInfo'));
const {requestAuth}=require(path.join(root,'util/requestAuth'));
async function check(cookie){const ctx={set(){}};await requestAuth.run({cookie},()=>account(ctx));return ctx;}
(async()=>{
 assert.equal((await check('')).status,401);
 assert.equal((await check('uin=123')).status,401);
 assert.equal((await check('uin=123; qm_keyst=test')).body.body.uin,'123');
 reply={code:1000};assert.equal((await check('uin=123; qm_keyst=test')).status,401);
 fail=true;assert.equal((await check('uin=123; qm_keyst=test')).status,502);
 console.log('PASS account validation: missing credentials, success, expired credentials and transient failures');
})().catch(e=>{console.error(e);process.exitCode=1;});
