import { QueryClient, useQuery } from '@tanstack/react-query'
import { getSura, type Sura } from './data.ts'
import { all, del, put, save, type Kv, type TableName } from './db.ts'
/** كل البيانات على الجهاز، فلا إعادة تحميل من تلقاء نفسها ولا انتظار للشبكة */
export const qc = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', staleTime: Infinity, gcTime: 10 * 60_000, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false }, mutations: { networkMode: 'always' } } })
export const suraQuery = (s: number) => ({ queryKey: ['sura', s], queryFn: (): Promise<Sura> => getSura(s) })
export const useSura = (s: number) => useQuery(suraQuery(s))
type Rows<T extends TableName> = Awaited<ReturnType<typeof all<T>>>
const table = <T extends TableName>(t: T) => ({ queryKey: ['db', t], queryFn: () => all(t) as Promise<Rows<T>> })
const EMPTY: never[] = []
export const useTable = <T extends TableName>(t: T): Rows<T> => (useQuery(table(t)).data ?? EMPTY) as Rows<T>
export const refresh = (t?: TableName): Promise<void> => qc.invalidateQueries({ queryKey: t ? ['db', t] : ['db'] })
export async function write<T extends TableName>(t: T, v: Rows<T>[number]): Promise<void> { await put(t, v as never); await refresh(t) }
export async function erase(t: TableName, id: string): Promise<void> { await del(t, id); await refresh(t) }
/** الإعدادات تُقرأ كلها قبل أول رسم، فلا تتبدل الألوان بعد الفتح */
export const loadSettings = (): Promise<Kv[]> => qc.fetchQuery({ ...table('kv'), staleTime: 0 })
export function useSetting<T>(id: string, fallback: T): [T, (v: T) => void] {
  const hit = useTable('kv').find(x => x.id === id)
  return [hit ? (hit.value as T) : fallback, v => setSetting(id, v)]
}
export function setSetting(id: string, value: unknown): void {
  qc.setQueryData<Kv[]>(['db', 'kv'], old => [...(old ?? []).filter(x => x.id !== id), { id, value }])
  void save(id, value)
}
