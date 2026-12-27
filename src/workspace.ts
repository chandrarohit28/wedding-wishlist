import type { Access, Member, WeddingRole } from './access'
import type { AppData } from './types'

export type Person = { role?:WeddingRole; id: string; name: string; expires?: number; access?: Access }
export type Snapshot = { rsvpGuests?:{guest:string;expires:number}[]; rsvpOrigin?:string; member: Member; members: Person[]; data: AppData; revision: number }

export class ApiError extends Error {
  constructor(public status: number) { super(String(status)) }
}

export async function request<T = Snapshot>(route: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/' + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Wishlist': '1' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new ApiError(response.status)
  if (!response.headers.get('content-type')?.includes('application/json')) throw new ApiError(503)
  return response.json()
}
