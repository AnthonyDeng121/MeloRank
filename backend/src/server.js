const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { default: fetch } = require('node-fetch');

// Load environment variables
dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use('/api/pitch/separation', require('./pitchSeparation'));
app.use('/api/pitch', require('./pitch'));
app.use('/api/published-rankings', require('./publishedRankings').createPublishedRankingsRouter());
app.use(express.json({ limit: '4mb' }));
app.use('/api/mv', require('./mv'));
app.use('/api/music/alternative-audio', require('./alternativeAudio').router);
app.use('/api/music/alternative', require('./unblockPlayback'));
app.use('/api/music/lyrics/external', require('./externalLyrics').createExternalLyricsRouter());
app.use('/api/music/netease', require('./musicPlatforms').createMusicPlatformsRouter());

// Root route
app.get('/', (req, res) => {
  res.send('MeloRank Backend API is running!');
});

// QQ Music image proxy route
app.get('/api/proxy/qqmusic/image', async (req, res) => {
  try {
    const { url } = req.query;
    
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid URL parameter' });
    }
    
    const target = new URL(url);
    const netease = /^p\d+\.music\.126\.net$/.test(target.hostname);
    if (target.protocol !== 'https:' || target.port || target.username || target.password ||
        (!netease && !['y.qq.com', 'y.gtimg.cn'].includes(target.hostname))) {
      return res.status(403).json({ error: 'Unsupported image host' });
    }
    
    // Fetch the image from QQ Music
    const response = await fetch(target.href, { redirect: 'error', size: 10000000, signal: AbortSignal.timeout(10000),
      headers: {
        'Referer': netease ? 'https://music.163.com/' : 'https://y.qq.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    // Get the content type and send the image data
    const contentType = (response.headers.get('content-type') || '').replace(/^image\/jpg\b/i, 'image/jpeg');
    if (!/^image\/(jpeg|png|webp|gif|avif)\b/i.test(contentType)) return res.sendStatus(415);
    const buffer = Buffer.from(await response.arrayBuffer());
    
    res.set('Content-Type', contentType);
    res.send(buffer);
  } catch (error) {
    console.error('Proxy error:', error);
    res.status(500).json({ error: 'Failed to fetch image' });
  }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
