import { useEffect, useRef, useState } from 'react';
import { platformNames, usePlatformAccounts } from '../contexts/PlatformAccountsContext';
import { searchAwardWorks, type AwardWorkResult } from './AwardWorkSearch';

type Entry = Pick<AwardWorkResult, 'title' | 'artist'>;
type Row = { line: string; candidates: AwardWorkResult[]; selected: number; status?: string };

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

export function AwardBatchSearch(props: { album: boolean; onAdd: (items: AwardWorkResult[]) => void }) {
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
      let row: Row = { line, candidates: [], selected: -1 };
      try {
        const candidates = await searchAwardWorks(provider, album, [entry.title, entry.artist].filter(Boolean).join(' '));
        const exact = (item: AwardWorkResult) => awardWorkKey(item) === awardWorkKey(entry);
        if (run.current !== current) return;
        if (entry.artist && !candidates.some(exact)) {
          const more = await searchAwardWorks(provider, album, entry.title).catch(() => []);
          candidates.push(...more.filter(item => !candidates.some(candidate => candidate.id === item.id)));
        }
        row = { line, candidates, selected: candidates.findIndex(exact) };
      } catch {
        row.status = '搜索失败';
      }
      results.push(row);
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
      搜索匹配{album ? '专辑' : '歌曲'}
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
            {row.candidates.map((item, position) => <option key={position} value={position}>{item.title} · {item.artist}</option>)}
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
