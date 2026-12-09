import { applyEffects, useEffectSettings, type Effects } from '../services/playerEffects';
import { usePlatformAccounts } from './PlatformAccountsContext';
import { toast } from 'sonner';
import React, { createContext, useState, useContext, ReactNode, useEffect, useRef } from 'react';
import { platformSongUrl, platformLyric, resolvePlaybackSong, type PlatformSong } from '../services/platformSongs';
import { spotifyPlayback } from '../services/spotifyPlayback';
import { dataAPI } from '../services/apiService';

// 歌曲类型定义
type Song = PlatformSong;

// 播放模式类型
type PlayMode = 'single' | 'sequence' | 'random';

// 播放状态类型定义
interface MusicContextType {
  effects: Effects;
  setEffects: (settings: Effects) => void;
  currentSong: Song | null;
  isPlaying: boolean;
  playbackNotice: string;
  volume: number;
  currentTime: number;
  duration: number;
  lyrics: string;
  lyricSource: string;
  translation: string;
  romanization: string;
  playMode: PlayMode;
  playQueue: Song[];
  currentIndex: number;
  setCurrentSong: (song: Song, queue?: Song[]) => void;
  togglePlay: () => void;
  setIsPlaying: (isPlaying: boolean) => void;
  setVolume: (volume: number) => void;
  seekTo: (time: number) => void;
  setLyrics: (lyrics: string) => void;
  setPlayMode: (mode: PlayMode) => void;
  addSongToQueue: (song: Song) => void;
  removeSongFromQueue: (index: number) => void;
  clearPlayQueue: () => void;
  nextSong: () => void;
  previousSong: () => void;
}

// 创建上下文
const MusicContext = createContext<MusicContextType | undefined>(undefined);

// 上下文提供者组件
interface MusicProviderProps {
  children: ReactNode;
}

export const MusicProvider: React.FC<MusicProviderProps> = ({ children }) => {
  const { activeProvider } = usePlatformAccounts();
  const [playbackSong, setPlaybackSong] = useState<Song | null>(null);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(20);
  const [currentTime, setCurrentTime] = useState(0); // 当前播放时间（秒）
  const [duration, setDuration] = useState(0); // 歌曲总时长（秒）
  const [lyrics, setLyrics] = useState('');
  const [lyricSource, setLyricSource] = useState('');
  const [translation, setTranslation] = useState('');
  const [romanization, setRomanization] = useState('');
  const [playMode, setPlayMode] = useState<PlayMode>('single'); // 默认单曲循环
  const [playQueue, setPlayQueue] = useState<Song[]>([]); // 播放队列
  const [currentIndex, setCurrentIndex] = useState(-1); // 当前歌曲在队列中的索引
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [effects, updateEffects] = useEffectSettings();
  const setEffects = (settings: Effects) => {
    try { if (audioRef.current) applyEffects(audioRef.current, settings); updateEffects(settings); localStorage.setItem('melorank-effects', JSON.stringify(settings)); }
    catch { toast.error('当前浏览器无法启用音效'); }
  };
  const currentProviderRef = useRef(activeProvider);
  currentProviderRef.current = activeProvider;
  const playbackGeneration = useRef(0);
  const [playbackNotice, setPlaybackNotice] = useState('');
  const previewLimit = useRef<number | null>(null);
  const [authVersion, setAuthVersion] = useState(0);
  useEffect(() => {
    const changed = (event: Event) => {
      if (event.type === 'qqmusic-auth-change' && currentProviderRef.current !== 'qq') return;
      playbackGeneration.current++;
      spotifyPlayback.disconnect();
      audioRef.current?.pause();
      audioRef.current?.removeAttribute('src');
      audioRef.current?.load();
      setIsPlaying(false);
      setCurrentSong(null);
      setPlayQueue([]); setCurrentIndex(-1); setCurrentTime(0); setDuration(0); setLyrics('');
      setAuthVersion(version => version + 1);
    };
    window.addEventListener('qqmusic-auth-change', changed);
    window.addEventListener('music-platform-change', changed);
    return () => { window.removeEventListener('qqmusic-auth-change', changed); window.removeEventListener('music-platform-change', changed); spotifyPlayback.disconnect(); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    playbackGeneration.current++;
    const samePlatform = !!currentSong && !currentSong.songmid.startsWith('editor:') && (currentSong.provider || 'qq') === activeProvider;
    setPlaybackSong(samePlatform ? currentSong : null);
    setLyrics(''); setCurrentTime(0); setDuration(0); setIsPlaying(false);
    audioRef.current?.pause();
    spotifyPlayback.disconnect();
    if (currentSong && !samePlatform) {
      setPlaybackNotice('正在匹配播放来源…');
      void resolvePlaybackSong(currentSong, activeProvider).then(song => {
        if (!cancelled) { setPlaybackNotice(''); setPlaybackSong(song); }
      }).catch(error => {
        if (!cancelled) { const message = error instanceof Error ? error.message : '播放来源匹配失败'; setPlaybackNotice(message); toast.error(message); }
      });
    }
    return () => { cancelled = true; };
  }, [currentSong, activeProvider, authVersion]);

  const playAudio = async () => {
    if (!playbackSong) return;
    const audio = audioRef.current, generation = playbackGeneration.current;
    if (playbackSong?.provider === 'spotify') { try { await spotifyPlayback.resume(); setIsPlaying(true); } catch { setIsPlaying(false); } return; }
    if (!audio?.src) return;
    try {
      await audio.play();
      if (generation !== playbackGeneration.current) return;
      if (previewLimit.current) toast.info('当前为平台试听片段，最长30秒', { id: 'preview', duration: 3000 });
    } catch (error) {
      if (generation !== playbackGeneration.current || (error as Error).name === 'AbortError') return;
      setIsPlaying(false);
      toast.error('音频无法播放，请重试或登录后重试', { id: 'play-error', duration: 3000 });
    }
  };

  // 使用useCallback包装nextSong和previousSong函数，确保它们总是使用最新的状态
  const nextSong = React.useCallback(() => {
    if (playQueue.length === 0) return;

    let nextIndex: number;
    
    switch (playMode) {
      case 'single':
        // 单曲循环，重新播放当前歌曲
        if (playbackSong?.provider === 'spotify') { void spotifyPlayback.seek(0).then(() => spotifyPlayback.resume()); return; }
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          // 设置isPlaying为true，确保歌曲会继续播放
          setIsPlaying(true);
          void playAudio();
        }
        return;
      
      case 'sequence':
        // 顺序播放，播放下一首，到达末尾时自动暂停
        if (currentIndex === playQueue.length - 1) {
          // 已到达最后一首，自动暂停
          setIsPlaying(false);
          if (audioRef.current) {
            audioRef.current.pause();
          }
          return;
        }
        nextIndex = currentIndex + 1;
        break;
      
      case 'random':
        // 随机播放，随机选择队列中的一首歌曲，避免连续播放同一首
        if (playQueue.length === 1) {
          nextIndex = 0;
        } else {
          do {
            nextIndex = Math.floor(Math.random() * playQueue.length);
          } while (nextIndex === currentIndex);
        }
        break;
      
      default:
        nextIndex = 0;
    }
    
    setCurrentIndex(nextIndex);
    setCurrentSong(playQueue[nextIndex]);
  }, [playQueue, playMode, currentIndex, playbackSong, setIsPlaying, setCurrentIndex, setCurrentSong]);

  const previousSong = React.useCallback(() => {
    if (playQueue.length === 0) return;
    
    let prevIndex: number;
    
    switch (playMode) {
      case 'single':
        if (playbackSong?.provider === 'spotify') { void spotifyPlayback.seek(0).then(() => spotifyPlayback.resume()); return; }
        // 单曲循环，重新播放当前歌曲
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          // 设置isPlaying为true，确保歌曲会继续播放
          setIsPlaying(true);
          void playAudio();
        }
        return;
      
      case 'sequence':
        // 顺序播放，播放上一首，到达开头时循环到末尾
        prevIndex = currentIndex === 0 ? playQueue.length - 1 : currentIndex - 1;
        break;
      
      case 'random':
        // 随机播放，随机选择队列中的一首歌曲，避免连续播放同一首
        if (playQueue.length === 1) {
          prevIndex = 0;
        } else {
          do {
            prevIndex = Math.floor(Math.random() * playQueue.length);
          } while (prevIndex === currentIndex);
        }
        break;
      
      default:
        prevIndex = 0;
    }
    
    setCurrentIndex(prevIndex);
    setCurrentSong(playQueue[prevIndex]);
  }, [playQueue, playMode, currentIndex, playbackSong, setIsPlaying, setCurrentIndex, setCurrentSong]);

  useEffect(() => {
    if (playbackSong?.provider !== 'spotify') return;
    let active = true;
    let lastPosition = 0;
    const update = (state: import('../services/spotifyPlayback').SpotifyState | null) => {
      if (!active || !state || state.track_window.current_track.uri !== playbackSong.uri) return;
      setIsPlaying(!state.paused); setCurrentTime(state.position / 1000); setDuration(state.duration / 1000);
      if (state.paused && state.position === 0 && lastPosition > 0 && state.duration - lastPosition < 2000) { lastPosition = 0; nextSong(); return; }
      lastPosition = state.position;
    };
    const unsubscribe = spotifyPlayback.subscribe(update);
    const timer = setInterval(() => { void spotifyPlayback.state().then(update).catch(() => {}); }, 1000);
    return () => { active = false; unsubscribe(); clearInterval(timer); };
  }, [playbackSong, nextSong]);

  // 初始化audio元素
  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.crossOrigin = "anonymous";
      // 设置初始音量
      audioRef.current.volume = volume / 100;
    }
    
    // 监听播放和暂停事件
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => {
      nextSong();
    };
    // 监听播放时间更新事件
    const handleTimeUpdate = () => {
      if (audioRef.current) {
        if (previewLimit.current && audioRef.current.currentTime >= previewLimit.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
        setCurrentTime(audioRef.current.currentTime);
      }
    };
    let frame = 0;
    const tick = () => {
      if (audioRef.current && !audioRef.current.paused) handleTimeUpdate();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // 监听总时长变化事件
    const handleDurationChange = () => {
      if (audioRef.current) {
        setDuration(Number.isFinite(audioRef.current.duration) ? Math.min(audioRef.current.duration, previewLimit.current || Infinity) : 0);
      }
    };
    
    audioRef.current.addEventListener('play', handlePlay);
    audioRef.current.addEventListener('pause', handlePause);
    audioRef.current.addEventListener('ended', handleEnded);
    audioRef.current.addEventListener('timeupdate', handleTimeUpdate);
    audioRef.current.addEventListener('durationchange', handleDurationChange);
    
    return () => {
      cancelAnimationFrame(frame);
      if (audioRef.current) {
        audioRef.current.removeEventListener('play', handlePlay);
        audioRef.current.removeEventListener('pause', handlePause);
        audioRef.current.removeEventListener('ended', handleEnded);
        audioRef.current.removeEventListener('timeupdate', handleTimeUpdate);
        audioRef.current.removeEventListener('durationchange', handleDurationChange);
      }
    };
  }, [nextSong, volume, setIsPlaying, setCurrentTime, setDuration]);

  // 当音量变化时，更新音频元素的音量
  useEffect(() => {
    if (playbackSong?.provider === 'spotify') void spotifyPlayback.volume(volume);
    if (audioRef.current) {
      audioRef.current.volume = volume / 100;
    }
  }, [volume, playbackSong?.provider]);



  // 当playbackSong变化时，获取播放URL并播放
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const generation = ++playbackGeneration.current;
    if (playbackSong?.provider !== 'spotify') spotifyPlayback.disconnect();
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.removeAttribute('src'); audioRef.current.load(); }
    setCurrentTime(0);
    setDuration(0);
    setPlaybackNotice(''); previewLimit.current = null;
    setIsPlaying(false);
    const playSong = async () => {
      if (playbackSong && audioRef.current) {
        try {
          if (playbackSong.provider === 'spotify') {
            await spotifyPlayback.play(playbackSong.uri || `spotify:track:${playbackSong.providerId}`, controller.signal);
            if (!cancelled && generation === playbackGeneration.current) { setIsPlaying(true); setDuration(playbackSong.duration || 0); }
            return;
          }
          // 获取歌曲播放URL
          console.log('获取歌曲播放URL，songmid:', playbackSong.songmid);
          const response = await platformSongUrl(playbackSong);
          if (cancelled || generation !== playbackGeneration.current) return;
          console.log('获取歌曲播放URL响应:', response);
          
          // 处理响应，获取播放URL
          let songUrl = '';
          let errorMessage = '';
          
          // 适配不同的API返回格式
          if (response.data) {
            // 情况1: { data: { playUrl: { songmid: { url: string } } } } 格式
            if (response.data.playUrl && response.data.playUrl[playbackSong.songmid]) {
              const songInfo = response.data.playUrl[playbackSong.songmid];
              if (songInfo) {
                if (songInfo.isAlternative) toast.info(`当前使用替代音源：${songInfo.source}，请留意版本差异`, { duration: 6000 });
                if (songInfo.isPreview) {
                  previewLimit.current = 30;
                }
                if (songInfo.url) {
                  songUrl = songInfo.url;
                }
                if (songInfo.error) {
                  errorMessage = songInfo.error;
                }
              }
            }
            // 情况2: { data: { url: string } } 格式
            else if (response.data.url) {
              songUrl = response.data.url;
            }
            // 情况3: { data: [{ url: string }] } 格式
            else if (Array.isArray(response.data) && response.data[0]?.url) {
              songUrl = response.data[0].url;
            }
          }
          // 情况4: 直接返回 { url: string } 格式
          else if (response.url) {
            songUrl = response.url;
          }
          // 情况5: 直接返回 { playUrl: string } 格式
          else if (response.playUrl) {
            songUrl = response.playUrl;
          }
          
          console.log('使用歌曲播放URL:', songUrl);
          console.log('歌曲错误信息:', errorMessage);
          
          if (songUrl) {
              // 设置audio元素的src
              audioRef.current.src = songUrl;
              
              // 设置isPlaying为true，确保歌曲会播放
              setIsPlaying(true);
              // 立即调用play方法，确保歌曲播放
              void playAudio();
            } else {
              console.error('未能获取到有效的歌曲播放URL');
              // 显示适当的错误提示
              if (errorMessage) {
                toast.error('无法播放该歌曲: ' + errorMessage);
              } else {
                toast.error('无法播放该歌曲，可能是VIP专属或版权受限');
              }
          }
        } catch (error) {
          if (cancelled || generation !== playbackGeneration.current) return;
          console.error('播放歌曲失败:', error);
          // 显示更友好的错误提示
          toast.error(error instanceof Error ? error.message : '播放失败，请检查网络连接或稍后重试');
        }
      }
    };
    
    playSong();
    return () => { cancelled = true; controller.abort(); };
  }, [playbackSong, authVersion]);

  // 当playbackSong变化时，获取歌词
  useEffect(() => {
    let cancelled = false;
    setLyrics(''); setLyricSource(''); setTranslation(''); setRomanization('');
    if (playbackSong) void platformLyric(playbackSong).then(result => {
      if (cancelled) return;
      setLyrics(result.response.lyric);
      setLyricSource(result.response.source || '');
      setTranslation(result.response.trans || '');
      setRomanization(result.response.roma || '');
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [playbackSong]);

  // 当isPlaying变化时，控制播放或暂停
  useEffect(() => {
    if (playbackSong?.provider === 'spotify') { if (!isPlaying) void spotifyPlayback.pause(); return; }
    if (audioRef.current) {
      if (isPlaying) {
        void playAudio();
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying]);

  // 播放/暂停切换
  const togglePlay = () => {
    if (!playbackSong) return;
    if (playbackSong?.provider === 'spotify') { void (isPlaying ? spotifyPlayback.pause() : spotifyPlayback.resume()).then(() => setIsPlaying(!isPlaying)).catch(() => toast.error('Spotify 播放失败，请重新授权')); return; }
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        void playAudio();
      }
    }
  };

  // 手动设置当前播放时间
  const handleSetCurrentTime = (time: number) => {
    if (playbackSong?.provider === 'spotify') { void spotifyPlayback.seek(time); setCurrentTime(time); return; }
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  // 更新 setCurrentSong 方法，支持传入播放队列
  const updateCurrentSong = (song: Song, queue?: Song[]) => {
    if (playbackSong?.provider === 'spotify' && song.provider !== 'spotify') spotifyPlayback.disconnect();
    setCurrentSong(song);
    
    if (queue) {
      // 如果提供了队列，使用该队列
      setPlayQueue(queue);
      const index = queue.findIndex(item => item.songmid === song.songmid);
      setCurrentIndex(index !== -1 ? index : 0);
    } else if (currentIndex === -1 || currentSong?.songmid !== song.songmid) {
      // 如果没有提供队列，但当前歌曲不在队列中，添加到队列
      const updatedQueue = [...playQueue];
      const existingIndex = updatedQueue.findIndex(item => item.songmid === song.songmid);
      
      if (existingIndex === -1) {
        // 如果歌曲不在队列中，添加到队列末尾
        updatedQueue.push(song);
        setPlayQueue(updatedQueue);
        setCurrentIndex(updatedQueue.length - 1);
      } else {
        // 如果歌曲已在队列中，更新当前索引
        setCurrentIndex(existingIndex);
      }
    }
  };

  // 添加歌曲到队列
  const addSongToQueue = (song: Song) => {
    if (!playQueue.some(item => item.songmid === song.songmid)) {
      setPlayQueue([...playQueue, song]);
    }
  };

  // 从队列中移除歌曲
  const removeSongFromQueue = (index: number) => {
    if (index >= 0 && index < playQueue.length) {
      const updatedQueue = playQueue.filter((_, i) => i !== index);
      setPlayQueue(updatedQueue);
      
      // 如果移除的是当前播放的歌曲，调整当前索引
      if (index === currentIndex) {
        if (updatedQueue.length > 0) {
          // 播放下一首，如果是最后一首则播放第一首
          const newIndex = Math.min(index, updatedQueue.length - 1);
          setCurrentIndex(newIndex);
          setCurrentSong(updatedQueue[newIndex]);
        } else {
          // 队列为空，重置状态
          setCurrentIndex(-1);
          setCurrentSong(null);
        }
      } else if (index < currentIndex) {
        // 如果移除的是当前索引之前的歌曲，调整当前索引
        setCurrentIndex(currentIndex - 1);
      }
    }
  };

  // 清空播放队列
  const clearPlayQueue = () => {
    // Stop synchronously, including requests started before this click.
    playbackGeneration.current++;
    spotifyPlayback.disconnect();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setLyrics('');
    setPlayQueue([]);
    setCurrentIndex(-1);
    setCurrentSong(null);
  };

  const value: MusicContextType = {
    currentSong,
    isPlaying,
    volume,
    playbackNotice,
    currentTime,
    duration,
    lyrics,
    lyricSource,
    translation,
    romanization,
    effects, setEffects,
    playMode,
    playQueue,
    currentIndex,
    setCurrentSong: updateCurrentSong,
    togglePlay,
    setIsPlaying,
    setVolume,
    seekTo: handleSetCurrentTime,
    setLyrics,
    setPlayMode,
    addSongToQueue,
    removeSongFromQueue,
    clearPlayQueue,
    nextSong,
    previousSong
  };

  return (
    <MusicContext.Provider value={value}>
      {children}
    </MusicContext.Provider>
  );
};

// 自定义钩子，用于在组件中使用上下文
export const useMusic = (): MusicContextType => {
  const context = useContext(MusicContext);
  if (context === undefined) {
    throw new Error('useMusic must be used within a MusicProvider');
  }
  return context;
};
