const fs = require('node:fs')
const path = require('node:path')
const charts = require('../charts/data.json')

// Change the lower bound for the next release. Set albumRange to null to publish every chart.
const albumRange = [1, 249]
const output = process.argv[2]
if (!output || fs.existsSync(output)) throw Error('请指定一个尚不存在的输出目录')
const published = albumRange
  ? [charts[0].filter(x => x.rank >= albumRange[0] && x.rank <= albumRange[1]), ...charts.slice(1)]
  : charts
if (albumRange && published[0].length !== albumRange[1]-albumRange[0]+1) throw Error('排名区间不完整')

const root = path.join(__dirname, '../charts')
fs.mkdirSync(path.join(output, 'covers'), { recursive: true })
fs.copyFileSync(path.join(root,'index.html'), path.join(output,'index.html'))
fs.writeFileSync(path.join(output,'data.json'), JSON.stringify(published))
for (const item of published.flat()) {
  if (!/^covers\/[\w-]+\.webp$/.test(item.image)) throw Error('封面路径无效')
  fs.copyFileSync(path.join(root,item.image),path.join(output,item.image))
}
