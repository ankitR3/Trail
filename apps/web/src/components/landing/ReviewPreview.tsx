type Step = {
  title: string;
  files: number;
  status: 'done' | 'active' | 'todo';
};

type DiffLine = {
  kind: 'add' | 'remove' | 'context';
  text: string;
};

const steps: Step[] = [
  { title: 'Add User model', files: 2, status: 'done' },
  { title: 'GitHub OAuth controllers', files: 4, status: 'active' },
  { title: 'Protect routes with auth', files: 2, status: 'todo' },
  { title: 'Wire up the dashboard', files: 3, status: 'todo' },
];

const diff: DiffLine[] = [
  { kind: 'context', text: 'const githubCallback = async (req, res) => {' },
  { kind: 'context', text: '  const code = req.query.code;' },
  { kind: 'remove', text: '  const token = await getToken(code);' },
  { kind: 'add', text: '  const { accessToken, refreshToken } =' },
  { kind: 'add', text: '    await exchangeCode(code);' },
  { kind: 'add', text: '  const user = await saveUser(accessToken);' },
  { kind: 'context', text: "  res.redirect('/dashboard');" },
  { kind: 'context', text: '};' },
];

const lineStyles: Record<DiffLine['kind'], string> = {
  add: 'bg-emerald-500/10 text-emerald-300',
  remove: 'bg-rose-500/10 text-rose-300',
  context: 'text-zinc-400',
};

const lineMarks: Record<DiffLine['kind'], string> = {
  add: '+',
  remove: '-',
  context: ' ',
};

function StepDot({ status }: { status: Step['status'] }) {
  if (status === 'done') {
    return (
      <span className='flex size-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400'>
        <svg viewBox='0 0 16 16' fill='none' className='size-3' aria-hidden='true'>
          <path d='m3.5 8.5 3 3 6-7' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' />
        </svg>
      </span>
    );
  }

  if (status === 'active') {
    return <span className='size-5 rounded-full border-2 border-white/80 bg-white/10' />;
  }

  return <span className='size-5 rounded-full border border-zinc-700' />;
}

export default function ReviewPreview() {
  return (
    <div className='w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-zinc-900/60 shadow-2xl shadow-black/50 backdrop-blur'>
      <div className='flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5'>
        <div className='flex items-center gap-3'>
          <span className='rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-400'>
            Open
          </span>
          <span className='text-sm font-medium text-zinc-200'>Add GitHub login</span>
          <span className='text-sm text-zinc-500'>#42</span>
        </div>
        <span className='hidden text-xs text-zinc-500 sm:block'>Step 2 of 4</span>
      </div>

      <div className='grid md:grid-cols-[260px_1fr]'>
        <ol className='flex flex-col gap-1 border-b border-white/[0.06] p-3 md:border-r md:border-b-0'>
          {steps.map((step, index) => (
            <li
              key={step.title}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${
                step.status === 'active' ? 'bg-white/[0.06]' : ''
              }`}
            >
              <StepDot status={step.status} />
              <div className='min-w-0 text-left'>
                <p
                  className={`truncate text-sm ${
                    step.status === 'todo' ? 'text-zinc-500' : 'text-zinc-200'
                  }`}
                >
                  {index + 1}. {step.title}
                </p>
                <p className='text-xs text-zinc-600'>{step.files} files</p>
              </div>
            </li>
          ))}
        </ol>

        <div className='p-4 text-left'>
          <p className='mb-3 font-mono text-xs text-zinc-500'>
            src/controllers/controller.auth.github_callback.ts
          </p>
          <pre className='overflow-x-auto rounded-lg border border-white/[0.06] bg-zinc-950/80 py-2 font-mono text-[13px] leading-6'>
            {diff.map((line, index) => (
              <div key={index} className={`flex px-3 ${lineStyles[line.kind]}`}>
                <span className='w-8 shrink-0 select-none text-zinc-600'>{index + 12}</span>
                <span className='w-4 shrink-0 select-none'>{lineMarks[line.kind]}</span>
                <span className='whitespace-pre'>{line.text}</span>
              </div>
            ))}
          </pre>
          <div className='mt-3 flex items-start gap-3 rounded-lg border border-white/[0.06] bg-zinc-950/60 p-3'>
            <span className='flex size-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-semibold text-indigo-300'>
              AR
            </span>
            <p className='text-sm text-zinc-300'>
              Should we handle the case where GitHub doesn&apos;t return a refresh token?
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
