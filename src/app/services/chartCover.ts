import charts from '../../../charts/data.json';
import type { RankingItem } from '../contexts/RankingContext';

function key(item: Pick<RankingItem, 'artist' | 'title'>) {
  return JSON.stringify([item.title, item.artist].map(s => s.normalize('NFKC').trim().toLowerCase()));
}

const images = import.meta.glob<string>('../../../charts/covers/*.webp', {
  eager: true, query: '?url&no-inline', import: 'default',
});
const indexes = charts.map(items => new Map(items.map(item => [key(item), images['../../../charts/' + item.image]])));

export function chartCover(item: RankingItem, mode: string, year: number | string) {
  if (String(year) !== '2026') return '';
  const index = mode === '年度专辑榜' ? 0 : mode === '年度EP榜' ? 1 : -1;
  return indexes[index]?.get(key(item)) || '';
}
