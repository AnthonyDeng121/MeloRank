import { useEffect, useRef, useState } from 'react';
import { platformNames, usePlatformAccounts } from '../contexts/PlatformAccountsContext';
import { searchAwardWorks, type AwardWorkResult } from './AwardWorkSearch';

type Entry = Pick<AwardWorkResult, 'title' | 'artist'>;
export type AwardWorkKind = 'song' | 'album';
type Candidate = AwardWorkResult & { kind: AwardWorkKind };
type Row = { line: string; candidates: Candidate[]; selected: number; status?: string };

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '');
export const awardWorkKey = ({ title, artist }: Entry) => JSON.stringify([normalize(title), normalize(artist)]);

function parseEntry(line: string): Entry {
  const content = line.replace(/^\d+\\?[.．、)）]\s*/, '');
  const separators = [...content.matchAll(/\s+[-–—]\s+/g)];
  const separator = separators.pop() ?? [...content.matchAll(/[–—]/g)].pop();
  if (separator?.index === undefined) return { title: content.trim(), artist: '' };
  return {
    title: content.slice(0, separator.index).trim(),
    artist: content.slice(separator.index + separator[0].length).trim(),
  };
}

export function AwardBatchSearch(props: { album: boolean; onAdd: (items: Candidate[]) => void }) {
  const { activeProvider } = usePlatformAccounts();
  return <BatchSearch key={activeProvider} provider={activeProvider} {...props} />;
}

function BatchSearch({ album, onAdd, provider }: Parameters<typeof AwardBatchSearch>[0] & {
  provider: Parameters<typeof searchAwardWorks>[0];
}) {
  const [input, setInput] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);
  const lines = input.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const selected = rows.flatMap(row => row.candidates[row.selected] ?? []);

  async function match() {
    const current = ++run.current;
    setBusy(true);
    setRows([]);
    const results: Row[] = [];
    for (const line of lines) {
      if (run.current !== current) return;
      setProgress(`正在搜索 ${results.length + 1} / ${lines.length}…`);
      const entry = parseEntry(line);
      const exact = (item: AwardWorkResult) => awardWorkKey(item) === awardWorkKey(entry);
      const sameTitle = (item: AwardWorkResult) => normalize(item.title) === normalize(entry.title);
      const kinds: AwardWorkKind[] = album ? ['album', 'song'] : ['song', 'album'];
      const searches = await Promise.allSettled(kinds.map(async kind => {
        const search = (keyword: string) => searchAwardWorks(provider, kind === 'album', keyword);
        const items = await search([entry.title, entry.artist].filter(Boolean).join(' '));
        if (entry.artist && !items.some(exact) && run.current === current) {
          const more = await search(entry.title).catch(() => []);
          items.push(...more.filter(item => !items.some(candidate => candidate.id === item.id)));
        }
        return items.map(item => ({ ...item, kind }));
      }));
      const candidates = searches.flatMap(search => search.status === 'fulfilled' ? search.value : []);
      const rank = (item: Candidate) => exact(item) ? 0 : sameTitle(item) ? 1 : 2;
      candidates.sort((left, right) => rank(left) - rank(right));
      const exactKinds = new Set(candidates.filter(exact).map(item => item.kind));
      const failed = searches.filter(search => search.status === 'rejected').length;
      results.push({
        line, candidates,
        selected: !failed && exactKinds.size === 1 ? candidates.findIndex(exact) : -1,
        status: failed ? '部分或全部搜索失败' : exactKinds.size > 1 ? '歌曲和专辑均匹配，请选择类型' : undefined,
      });
    }
    if (run.current !== current) return;
    setRows(results);
    setBusy(false);
    setProgress('');
  }

  return <details className="awards-nomination awards-batch">
    <summary>批量添加提名</summary>
    <label>提名名单 · {platformNames[provider]}
      <textarea rows={5} placeholder="每行一项，例如 1. 作品名 – 艺人" value={input} disabled={busy}
        onChange={event => { setInput(event.target.value); setRows([]); setProgress(''); }} />
    </label>
    <button type="button" className="award-primary" disabled={busy || !lines.length} onClick={() => void match()}>
      搜索匹配歌曲和专辑
    </button>
    <p role="status">{progress || (rows.length ? `已选 ${selected.length} / ${rows.length} 项，添加时跳过重复提名。` : '')}</p>
    {rows.length > 0 && <>
      <ol>{rows.map((row, index) => <li key={index}>
        <label>{row.line}
          <select value={row.selected} disabled={!row.candidates.length} onChange={event => {
            const choice = Number(event.target.value);
            setRows(previous => previous.map((item, position) => position === index ? { ...item, selected: choice } : item));
          }}>
            <option value={-1}>{row.status ?? (row.candidates.length ? '跳过此项' : '没有找到作品')}</option>
            {row.candidates.map((item, position) => <option key={position} value={position}>{item.kind === 'album' ? '专辑' : '歌曲'} · {item.title} · {item.artist}</option>)}
          </select>
        </label>
      </li>)}</ol>
      <button type="button" className="award-primary" disabled={!selected.length} onClick={() => {
        onAdd(selected);
        setInput(rows.filter(row => row.selected === -1).map(row => row.line).join('\n'));
        setRows([]);
        setProgress(`已处理 ${selected.length} 项，重复提名已跳过。`);
      }}>添加所选提名</button>
    </>}
  </details>;
}
