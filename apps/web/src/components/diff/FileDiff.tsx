import type { DiffFile, DiffLine } from '@repo/diff';

type FileDiffProps = {
  file: DiffFile;
  expanded: boolean;
  onToggle: () => void;
};

const lineStyles: Record<DiffLine['kind'], string> = {
  add: 'bg-emerald-500/10',
  remove: 'bg-rose-500/10',
  context: '',
};

const markStyles: Record<DiffLine['kind'], string> = {
  add: 'text-emerald-400',
  remove: 'text-rose-400',
  context: 'text-zinc-700',
};

const marks: Record<DiffLine['kind'], string> = {
  add: '+',
  remove: '-',
  context: ' ',
};

const statusBadges: Record<DiffFile['status'], { label: string; className: string } | null> = {
  added: { label: 'New', className: 'bg-emerald-500/15 text-emerald-400' },
  deleted: { label: 'Deleted', className: 'bg-rose-500/15 text-rose-400' },
  renamed: { label: 'Renamed', className: 'bg-sky-500/15 text-sky-300' },
  modified: null,
};

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox='0 0 16 16'
      fill='none'
      aria-hidden='true'
      className={`size-3.5 shrink-0 text-zinc-500 transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
    >
      <path d='m6 4 4 4-4 4' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' />
    </svg>
  );
}

function DiffBody({ file }: { file: DiffFile }) {
  if (file.binary) {
    return <p className='px-4 py-3 text-sm text-zinc-500'>Binary file — no text diff to show.</p>;
  }

  if (file.hunks.length === 0) {
    return <p className='px-4 py-3 text-sm text-zinc-500'>No line changes (file mode or rename only).</p>;
  }

  return (
    <div className='overflow-x-auto'>
      <table className='w-full border-collapse font-mono text-xs leading-5'>
        <tbody>
          {file.hunks.map((hunk, hunkIndex) => (
            <HunkRows key={hunkIndex} header={hunk.header} lines={hunk.lines} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HunkRows({ header, lines }: { header: string; lines: DiffLine[] }) {
  return (
    <>
      <tr className='bg-sky-500/[0.06]'>
        <td colSpan={4} className='px-4 py-1 text-sky-300/70 select-none'>
          {header}
        </td>
      </tr>
      {lines.map((line, index) => (
        <tr key={index} className={lineStyles[line.kind]}>
          <td className='w-12 min-w-12 pr-2 text-right text-zinc-600 tabular-nums select-none'>
            {line.oldNumber ?? ''}
          </td>
          <td className='w-12 min-w-12 pr-2 text-right text-zinc-600 tabular-nums select-none'>
            {line.newNumber ?? ''}
          </td>
          <td className={`w-5 min-w-5 text-center select-none ${markStyles[line.kind]}`}>{marks[line.kind]}</td>
          <td className='pr-4 whitespace-pre text-zinc-300'>{line.text}</td>
        </tr>
      ))}
    </>
  );
}

// One changed file: a clickable header row that expands into its line-by-line diff
export default function FileDiff({ file, expanded, onToggle }: FileDiffProps) {
  const badge = statusBadges[file.status];

  return (
    <li>
      <button
        onClick={onToggle}
        aria-expanded={expanded}
        className='flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-white/[0.03]'
      >
        <Chevron open={expanded} />
        <span className='min-w-0 flex-1 truncate font-mono text-xs text-zinc-300'>
          {file.oldPath && <span className='text-zinc-500'>{file.oldPath} → </span>}
          {file.path}
        </span>
        {badge && (
          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}>
            {badge.label}
          </span>
        )}
        <span className='shrink-0 font-mono text-xs tabular-nums'>
          <span className='text-emerald-400'>+{file.additions}</span>{' '}
          <span className='text-rose-400'>−{file.deletions}</span>
        </span>
      </button>

      {expanded && (
        <div className='border-t border-white/[0.04] bg-zinc-950/60'>
          <DiffBody file={file} />
        </div>
      )}
    </li>
  );
}
