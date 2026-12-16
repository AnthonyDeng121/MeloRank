import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import type { RankingItem } from '../contexts/RankingContext';

type Context = CanvasRenderingContext2D;
type Reader = (url: string, strict?: boolean) => Promise<Uint8Array>;
const serif = '"Times New Roman", SimSun, serif';
const red = '#eb2426';

export function splitPosters(items: RankingItem[], name: string) {
  const count = Math.min(items.length, name.includes('单曲榜') ? Math.ceil(items.length / 4)
    : name.includes('EP榜') ? 9 : 27);
  const cut = (i: number) => Math.ceil(i * items.length / count);
  return Array.from({ length: count }, (_, i) => items.slice(cut(i), cut(i + 1)));
}

function label(c: Context, value: string, x: number, y: number, width: number, font: string, color = '#17171a') {
  c.font = font;
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(value, x, y, width);
}

async function banner(c: Context, name: string, single: boolean) {
  c.fillStyle = '#010d3b';
  c.fillRect(0, 0, 1080, 320);
  for (const [i, j, color] of [[0,0,'white'],[1,1,'#74f9a7'],[1,2,'white'],[0,3,'#104ccc'],
    [11,0,'white'],[12,1,'#104ccc'],[11,2,'white'],[12,2,'#74f9a7'],[10,3,'#74f9a7']] as const) {
    c.fillStyle = color;
    c.fillRect(i*83, j*80, 84, 80);
  }
  c.fillStyle = '#104ccc'; c.fillRect(108,104,32,32);
  if (single) {
    label(c,'BITCHFUCK',405,98,410,'68px monospace','white');
    label(c,'Year-End Singles',495,171,590,'66px monospace','white');
    c.fillStyle = '#74f9a7'; c.fillRect(200,278,580,42);
    label(c,'THE MOST AUTHORITATIVE MUSIC CRITICISM INSTITUTION',490,300,535,'18px Arial');
    label(c,'注：年度单曲选评',232,350,190,'bold 22px '+serif,red);
  } else {
    const art = new Image();
    art.src = name.includes('EP榜') ? '/year-ep.jpg' : '/year-album.jpg';
    await art.decode();
    c.drawImage(art,170,0,656,320);
    label(c,'注：终评根据原评最高分至最低分线性映射。',356,350,478,'22px '+serif,'#52525a');
    c.fillStyle = '#080808'; c.fillRect(90,374,900,36);
    ['封面','详情','评分'].forEach((s,i)=>label(c,s,240+i*300,393,260,'bold 24px '+serif,'white'));
  }
}

function rating(c: Context, item: RankingItem, y: number) {
  const marked = item.integrity > 0 && item.durability > 0;
  const color = marked ? red : '#191919';
  const radius = marked ? 74 : 86;
  if (marked) {
    c.save(); c.translate(840,y-82); c.fillStyle = red;
    c.fill(new Path2D('M-32 12 L-21 1 L-10 12 Z M10 12 L21 1 L32 12 Z M-5 12 V-9 H-12 L0 -20 L12 -9 H5 V12 Z'));
    c.restore(); y += 17;
  }
  c.beginPath(); c.arc(840,y,radius,0,2*Math.PI);
  c.strokeStyle = color; c.lineWidth = 8; c.stroke();
  label(c,item.finalScore.toFixed(1),840,y+5,radius*1.6,'bold '+radius+'px '+serif,color);
}

function wrap(c: Context, value: string, width: number) {
  c.font = '22px '+serif;
  return value.split('\n').flatMap(paragraph => {
    const lines = [''];
    for (const char of paragraph) {
      if (c.measureText(lines[lines.length-1]+char).width > width) lines.push('');
      lines[lines.length-1] += char;
    }
    return lines;
  });
}

export async function renderPoster(items: RankingItem[], name: string, first: boolean, scoring: boolean, read: Reader) {
  const single = name.includes('单曲榜');
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;
  const top = first ? (single ? 380 : 410) : 10;
  const reviews = items.map(item => wrap(c,item.review || '没有评价的义务！',single ? 410 : 268));
  const heights = reviews.map((lines,i) => single
    ? 300 + Math.max(4,lines.length,reviews[i^1]?.length || 0)*31
    : Math.max(286,180+lines.length*30));
  canvas.width = 1080;
  canvas.height = top + heights.reduce((h,v,i)=>single && i%2 ? h : h+v,0) + 10;
  if (canvas.height > 32000) throw new Error('单页过长，请缩短评论');
  c.fillStyle = '#fff'; c.fillRect(0,0,1080,canvas.height);
  if (first) await banner(c,name,single);
  let y = top;
  for (let i=0; i<items.length; i++) {
    const item = items[i], h = heights[i], x = 90+(single ? i%2*450 : 0);
    const width = single ? 450 : 900, mid = y+20+h/2;
    const box = (left:number,top:number,w:number,h:number) => {
      c.lineWidth = 1; c.strokeStyle = '#949497'; c.strokeRect(left,top,w,h);
    };
    box(x,y,width,h); box(x,y,width,40);
    label(c,(single ? '' : 'NO.'+item.rank+' ')+item.title+' - '+item.artist,
      x+width/2,y+21,width-18,'bold '+(single ? 23 : 26)+'px '+serif);
    const bytes = await read(item.coverUrl, /^https?:/.test(item.coverUrl));
    const cover = await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
    c.drawImage(cover,single ? x+115 : 130,single ? y+52 : mid-110,220,220);
    cover.close();
    if (single) box(x,y+40,width,244);
    else {
      box(390,y+40,300,h-40);
      if (scoring && item.originalScore == null) {
        label(c,'未评分',540,mid,270,'24px '+serif);
        label(c,'—',840,mid,270,'48px '+serif);
      } else if (scoring) {
        const bonus = (v:number)=>v ? '+'+v.toFixed(1) : '0';
        ['原始分数：'+(Number.isInteger(item.originalScore) ? item.originalScore.toFixed(1) : item.originalScore),'整体性：'+bonus(item.integrity),'保值度：'+bonus(item.durability)]
          .forEach((s,j)=>label(c,s,540,y+85+j*34,270,'23px '+serif));
        c.fillStyle = '#aaa'; c.fillRect(416,y+178,248,1);
        rating(c,item,mid);
      } else label(c,item.artist,840,mid,270,'24px '+serif);
    }
    if (scoring && !single && item.originalScore == null) { y+=h; continue; }
    const center = single ? y+(h+284)/2 : scoring ? y+(h+178)/2 : mid;
    reviews[i].forEach((s,j)=>label(c,s,x+width/2,center+(j-(reviews[i].length-1)/2)*30,width-22,'22px '+serif));
    if (!single || i%2) y+=h;
  }
  return canvas;
}

function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('图片编码失败'))));
}

export async function exportPosters(items: RankingItem[],name: string,paged: boolean,scoring: boolean,read: Reader) {
  const pages = splitPosters(items,name);
  const zip = new JSZip();
  const strips: Blob[] = [];
  let height = 0;
  for (const [i,group] of pages.entries()) {
    const canvas = await renderPoster(group,name,i===0,scoring,read);
    if (paged) {
      zip.file(name+'_'+String(i+1).padStart(3,'0')+'.png',await png(canvas));
      canvas.width = 0;
    } else {
      height += canvas.height;
      strips.push(await png(canvas));
      canvas.width = 0;
    }
  }
  if (paged) return saveAs(await zip.generateAsync({type:'blob'}),name+'_分页图片.zip');
  const result = document.createElement('canvas');
  const scale = Math.min(1, 32000/height);
  result.width = Math.round(1080*scale);
  result.height = Math.round(height*scale);
  let y=0;
  for (const blob of strips) {
    const strip = await createImageBitmap(blob);
    const top = Math.round(y*scale);
    y += strip.height;
    result.getContext('2d')!.drawImage(strip,0,top,result.width,Math.round(y*scale)-top);
    strip.close();
  }
  saveAs(await png(result),name+'_长图.png');
}
