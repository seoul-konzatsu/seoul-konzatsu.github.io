// 1タップ体感投票。Supabase（匿名ログイン + RLS）が設定されていればそちらへ、
// 未設定ならこの端末の localStorage だけに保存する（ローカル確認用のデモモード）。

import type { SupabaseClient } from '@supabase/supabase-js';

export type Choice = 0 | 1 | 2;
export const VOTE_OPTIONS: Choice[] = [0, 1, 2];

export interface VoteSummary {
  counts: [number, number, number];
  mine: Choice | null;
  mode: 'remote' | 'local';
}

const SB_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const VOTE_MODE: 'remote' | 'local' = SB_URL && SB_KEY ? 'remote' : 'local';

const WINDOW_MIN = 60;
const LS_KEY = 'konzatsu:myvotes:v1';

type Mine = Record<string, { c: Choice; at: number }>;

function readMine(): Mine {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  } catch {
    return {};
  }
}
function writeMine(m: Mine) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(m));
  } catch {
    /* private mode など */
  }
}
function myRecent(code: string): Choice | null {
  const v = readMine()[code];
  return v && Date.now() - v.at < WINDOW_MIN * 60_000 ? v.c : null;
}

let client: Promise<SupabaseClient> | null = null;
function sb(): Promise<SupabaseClient> {
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SB_URL!, SB_KEY!, { auth: { persistSession: true, autoRefreshToken: true } }),
  );
  return client;
}

async function ensureSignedIn(c: SupabaseClient) {
  const { data } = await c.auth.getSession();
  if (data.session) return;
  const { error } = await c.auth.signInAnonymously();
  if (error) throw error;
}

function toCounts(rows: { choice: number; n: number }[] | null): [number, number, number] {
  const counts: [number, number, number] = [0, 0, 0];
  for (const r of rows ?? []) if (r.choice >= 0 && r.choice <= 2) counts[r.choice] = Number(r.n);
  return counts;
}

export async function getSummary(code: string): Promise<VoteSummary> {
  const mine = myRecent(code);
  if (VOTE_MODE === 'local') {
    const counts: [number, number, number] = [0, 0, 0];
    if (mine !== null) counts[mine] = 1;
    return { counts, mine, mode: 'local' };
  }
  const c = await sb();
  const { data, error } = await c.rpc('vote_summary', { p_area: code });
  if (error) throw error;
  return { counts: toCounts(data), mine, mode: 'remote' };
}

export async function castVote(code: string, choice: Choice): Promise<VoteSummary> {
  const m = readMine();
  m[code] = { c: choice, at: Date.now() };
  if (VOTE_MODE === 'local') {
    writeMine(m);
    return getSummary(code);
  }
  const c = await sb();
  await ensureSignedIn(c);
  const { data, error } = await c.rpc('cast_vote', { p_area: code, p_choice: choice });
  if (error) throw error;
  writeMine(m);
  return { counts: toCounts(data), mine: choice, mode: 'remote' };
}
