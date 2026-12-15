'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { authCopy } from '@/content/auth-copy';
import { flowCopy } from '@/content/flow-copy';
import { useLanguage } from '../language-provider';
import { BrandLogo } from '../brand-logo';
import { useAuth } from './provider';
export function AuthFrame({ children }: { children: ReactNode }) {
  const { lang, setLang } = useLanguage();
  const c = authCopy(lang), path = usePathname();
  const { availability, retry, feedback } = useAuth();
  const flows = flowCopy(lang);
  const error = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (feedback.error) error.current?.focus(); }, [feedback]);
  const step = path.includes('verify') ? 1 : path.includes('complete-profile') ? 2 : 0;
  return <>
    <header className="border-b border-line">
      <div className="container-page flex min-h-16 flex-wrap items-center justify-between gap-3 py-2">
        <Link href="/" aria-label="CarryLink"><BrandLogo /></Link>
        <div className="flex items-center gap-3">
          <Link href="/" className="text-link">{c.home}</Link>
          <label className="sr-only" htmlFor="auth-language">Language / 语言 / Sprache</label>
          <select id="auth-language" className="field w-auto" value={lang} onChange={e => setLang(e.target.value as typeof lang)}>
            <option value="en">English</option><option value="zh">中文</option><option value="de">Deutsch</option>
          </select>
        </div>
      </div>
    </header>
    <main id="main" className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-xl">
        {availability === 'loading' ? <p role="status">{c.loading}</p> : availability !== 'ready' ? (
          <div className="card p-6 [overflow-wrap:anywhere] sm:p-8">
            <h1 className="mb-4 text-2xl font-bold">{availability === 'failed' ? c.connectionFailed : c.unavailable}</h1>
            <p className="mb-6 text-sm text-body">{flows.demo}</p>
            <div className="grid gap-3 text-center text-sm font-bold text-white sm:grid-cols-2">
              <Link className="rounded-xl bg-orange px-4 py-3 hover:bg-orange-hover" href="/requests/new">{flows.newRequest}</Link>
              <Link className="rounded-xl bg-ink px-4 py-3 hover:bg-ink-hover" href="/trips/new">{flows.newTrip}</Link>
            </div>
            {availability === 'failed' && <button className="text-link mt-5" onClick={retry}>{c.retry}</button>}
          </div>
        ) : <>
          <p className="mb-6 rounded-xl bg-peach p-4 text-sm" role="note">{c.demo}</p>
          {!path.includes('login') && <ol className="mb-6 grid grid-cols-3 gap-2 text-sm">{[c.accountStep, c.verifyStep, c.profileStep].map((label, i) => <li key={label} className={`rounded-xl px-3 py-3 ${i === step ? 'bg-ink text-white' : 'bg-surface'}`} aria-current={i === step ? 'step' : undefined}>{i + 1}. {label}</li>)}</ol>}
          {feedback.error && <p ref={error} tabIndex={-1} id="auth-error" role="alert" className="mb-5 rounded-xl border border-red-300 p-4 text-sm text-red-800">{c[feedback.error]}</p>}
          <div className="card min-w-0 p-5 [overflow-wrap:anywhere] sm:p-8">{children}</div>
        </>}
      </div>
    </main>
  </>;
}
