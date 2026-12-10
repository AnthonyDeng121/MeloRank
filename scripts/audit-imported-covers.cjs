const fs=require('fs'),vm=require('vm'),ts=require('typescript');
const input=process.argv[2];if(!input)throw Error('Provide ranking text path');
const sandbox={URL,AbortSignal,setTimeout,setInterval:()=>0,window:{setInterval:()=>0,addEventListener(){},dispatchEvent(){}},localStorage:{getItem:()=>null},fetch,console:{log(){},error(){},warn(...args){if(args[0]==='封面匹配失败')failures.push(args[1]);}}};
const failures=[];vm.createContext(sandbox);
const parser=ts.transpile(fs.readFileSync('src/app/utils/rankingImport.ts','utf8').replace(/export /g,'')+'\nglobalThis.parse=parseRankingText;', {target:ts.ScriptTarget.ES2022});vm.runInContext(parser,sandbox);
const parsed=sandbox.parse(fs.readFileSync(input,'utf8'));
const code=fs.readFileSync('src/app/services/qqMusicService.ts','utf8').replace(/import .*?;\s*/,"const QQ_MUSIC_CONFIG={baseUrl:'http://localhost:3200',backendUrl:'http://localhost:5000'};\n").replace('export const qqMusicService','const qqMusicService')+'\nglobalThis.service=qqMusicService;';
vm.runInContext(ts.transpile(code,{target:ts.ScriptTarget.ES2022}),sandbox);
(async()=>{const results=[];for(const [i,item] of parsed.items.entries()){const start=Date.now();const cover=await sandbox.service.findCover(item.title,item.artist,'年度专辑榜',true);results.push({...item,cover,ms:Date.now()-start});fs.writeFileSync(process.argv[3]||'cover-audit.json',JSON.stringify({errors:parsed.errors,results,failures},null,2));console.log(`${i+1}/${parsed.items.length} ${cover?'OK':'MISS'} ${item.title}`);} })().catch(e=>{console.error(e);process.exitCode=1;});

