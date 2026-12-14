import '../../styles/PublishRanking.css';
import React, { useState } from 'react';
import { toast } from 'sonner';
import type { RankingItem } from '../contexts/RankingContext';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
const backend=import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:5000';
export function PublishRanking({title,items,scoring,identity}:{title:string;items:RankingItem[];scoring:boolean;identity:string}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[link,setLink]=useState('');
 const publish=async()=>{setBusy(true);try{const key=`melorank-publication:${identity}`;let saved;try{saved=JSON.parse(localStorage.getItem(key)||'null');}catch{}const response=await fetch(`${backend}/api/published-rankings`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...saved,title,items:items.map(item=>({...item,finalScore:item.originalScore})),scoring}),signal:AbortSignal.timeout(30000)});const result=await response.json();if(!response.ok)throw Error(result.error||'发布失败，请检查服务是否运行');localStorage.setItem(key,JSON.stringify(result));setLink(`${backend}/api/published-rankings/${result.id}`);toast.success(saved?'已更新发布快照':'榜单已发布');}catch(e){toast.error(e instanceof Error?e.message:'发布失败');}finally{setBusy(false);}};
 return <><button className="export-btn" onClick={()=>{setLink('');setOpen(true);}}>发布榜单</button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="publish-dialog"><DialogTitle>发布榜单</DialogTitle><DialogDescription>发布当前顺序、封面、评分和乐评的只读快照。之后编辑不会自动更新已发布内容。</DialogDescription><p>当前为本地服务，链接需在服务运行且访问者能连接到该地址时使用。公网独立展示网址稍后提供。</p><button disabled={busy||!items.length} onClick={publish}>{busy?'发布中…':'发布 / 更新当前榜单'}</button>{link&&<><a href={link} target="_blank" rel="noreferrer">查看已发布榜单</a><input aria-label="榜单展示链接" readOnly value={link}/><button onClick={()=>void navigator.clipboard.writeText(link).then(()=>toast.success('链接已复制')).catch(()=>toast.error('复制失败，请手动复制'))}>复制链接</button></>}</DialogContent></Dialog></>;
}
