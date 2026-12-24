import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import { homedir } from 'node:os'
import { adminAccess, parseAccess, helperLimit, weddingRole, type WeddingRole, type Member } from '../src/access'
import { parsePlan } from '../src/persistence'
import { partySizes, reconcileSeats } from '../src/seating'
import { mergePlan, projectPlan } from './permissions'

const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT || (dev ? 5173 : 4173))
const host = process.env.HOST || '127.0.0.1'
const origin = process.env.APP_ORIGIN || 'http://' + host + ':' + port
if (!['127.0.0.1','localhost'].includes(host) && !origin.startsWith('https://'))
  throw Error('Set APP_ORIGIN to your public HTTPS origin before binding a public interface.')
const dbPath = process.env.WEDDING_DB || resolve(homedir(), '.wishlist', 'planner.db')
if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 })
process.umask(0o077)
const db = new DatabaseSync(dbPath)
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS weddings(id TEXT PRIMARY KEY, plan TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS members(
    id TEXT PRIMARY KEY, wedding TEXT NOT NULL REFERENCES weddings(id), name TEXT NOT NULL,
    rights TEXT NOT NULL, login TEXT UNIQUE, password TEXT, invitation TEXT UNIQUE, expires INTEGER
  );
  CREATE TABLE IF NOT EXISTS rsvp_links(
    wedding TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
    guest TEXT NOT NULL, hash TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL,
    meal INTEGER NOT NULL, maybe INTEGER NOT NULL, lang TEXT NOT NULL,
    PRIMARY KEY (wedding,guest)
  );
  CREATE TABLE IF NOT EXISTS member_roles(
    member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE, role TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS roster ON members(wedding);
  CREATE TABLE IF NOT EXISTS sessions(
    hash TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE, expires INTEGER NOT NULL
  );
`)

class Problem extends Error {
  constructor(readonly status: number) { super() }
}
function check(value: unknown, status = 400): asserts value {
  if (!value) throw new Problem(status)
}

const secret = () => randomBytes(32).toString('base64url')
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const day = 86400000
const secure = origin.startsWith('https://')
const cookie = secure ? '__Host-wishlist' : 'wishlist'
const cookieHeader = (token: string) => cookie + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
  (token ? 30 * 86400 : 0) + (secure ? '; Secure' : '')

type Row = { role?: WeddingRole; id: string; name: string; wedding: string; rights: string; expires: number | null }
type Current = Row & { revision: number; plan: string }
function identity(row: Row): Member {
  const rights=JSON.parse(row.rights)
  return { id: row.id, name: row.name, access: rights.admin ? adminAccess : parseAccess(rights) }
}
function current(session: string) {
  const row = db.prepare(`SELECT m.*, w.plan, w.revision FROM sessions s JOIN members m ON m.id=s.member
    JOIN weddings w ON w.id=m.wedding WHERE s.hash=? AND s.expires>?`).get(session, Date.now()) as Current | undefined
  check(row, 401)
  return row
}
function snapshot(row: Current) {
  const member = identity(row)
  const roster = db.prepare('SELECT m.id,m.name,m.rights,m.expires,r.role FROM members m LEFT JOIN member_roles r ON r.member=m.id WHERE m.wedding=? ORDER BY m.rowid').all(row.wedding) as Row[]
  const members = member.access.admin
    ? roster.map(r => ({ ...identity(r), role:r.role ?? undefined, expires: r.expires ?? undefined }))
    : member.access.tasks === 'edit' ? roster.filter(r => !r.expires || r.expires > Date.now()).map(r => ({id:r.id,name:r.name})) : []
  const invitations = member.access.admin ? {
    rsvpGuests: db.prepare('SELECT guest,expires FROM rsvp_links WHERE wedding=? AND expires>?').all(row.wedding, Date.now()),
    rsvpOrigin: origin,
  } : {}
  return { ...invitations, member, members, revision: row.revision, data: projectPlan(JSON.parse(row.plan), member) }
}

function passwordHash(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => err ? reject(err) : resolve(key)))
}

const attempts = new Map<string, number[]>()
let active = 0
function throttle(ip: string) {
  const cutoff = Date.now() - 60000
  const recent = (attempts.get(ip) ?? []).filter(t => t > cutoff)
  check(recent.length < 30 && active < 4, 429)
  attempts.set(ip, [...recent, Date.now()])
  if (attempts.size > 2000) attempts.delete(attempts.keys().next().value!)
}

function transaction<T>(fn: () => T) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = fn()
    db.exec('COMMIT')
    return value
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

type Body = Record<string, unknown>
function nameOf(value: unknown) {
  check(typeof value === 'string' && value.trim() && value.length <= 30)
  return value.trim()
}
function setRole(member:string,value:unknown) {
  db.prepare('INSERT OR REPLACE INTO member_roles VALUES(?,?)').run(member,weddingRole(value))
}

async function authenticate(route: string, body: Body, ip: string, res: ServerResponse, old: string) {
  throttle(ip)
  check(typeof body.login === 'string' && /^[a-z0-9._-]{3,48}$/i.test(body.login))
  const login = body.login.toLowerCase()
  check(typeof body.password === 'string' && body.password.length >= 12 && body.password.length <= 128)
  const existing = db.prepare('SELECT id,password FROM members WHERE login=?').get(login) as {id:string;password:string} | undefined
  const salt = route === 'login' && existing ? existing.password.split(':')[0] : secret()
  active++
  let key: Buffer
  try { key = await passwordHash(body.password, salt) } finally { active-- }
  return transaction(() => {
    let member = randomUUID() as string
    if (route === 'login') {
      check(existing && timingSafeEqual(key, Buffer.from(existing.password.split(':')[1], 'hex')), 401)
      member = existing.id
    } else {
      check(!db.prepare('SELECT 1 FROM members WHERE login=?').get(login), 409)
      const password = salt + ':' + key.toString('hex')
      if (route === 'create') {
        const plan = parsePlan(JSON.stringify(body.data))
        for (const task of plan.tasks) delete task.assigneeId
        check(Buffer.byteLength(JSON.stringify(plan)) <= 5 * 1024 * 1024, 413)
        mergePlan(plan, plan, { id: member, name: nameOf(body.name), access: adminAccess })
        const wedding = randomUUID()
        db.prepare('INSERT INTO weddings(id,plan) VALUES(?,?)').run(wedding, JSON.stringify(plan))
        db.prepare('INSERT INTO members(id,wedding,name,rights,login,password) VALUES(?,?,?,?,?,?)')
          .run(member, wedding, nameOf(body.name), JSON.stringify(adminAccess), login, password)
        if(body.role) setRole(member,body.role)
      } else {
        check(typeof body.token === 'string')
        const invite = db.prepare('SELECT id,wedding FROM members WHERE invitation=? AND expires>?')
          .get(digest(body.token), Date.now()) as Row | undefined
        check(invite, 410)
        member = invite.id
        db.prepare('UPDATE members SET invitation=NULL, expires=NULL, login=?, password=? WHERE id=?').run(login,password,member)
        db.prepare('UPDATE weddings SET revision=revision+1 WHERE id=?').run(invite.wedding)
      }
    }
    const token = secret()
    db.prepare('DELETE FROM sessions WHERE expires<=? OR hash=?').run(Date.now(), old)
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),member,Date.now()+30*day)
    res.setHeader('Set-Cookie',cookieHeader(token))
    return snapshot(current(digest(token)))
  })
}

async function bodyOf(req: IncomingMessage, limit = 6 * 1024 * 1024): Promise<Body> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    check(size <= limit, 413)
    chunks.push(chunk)
  }
  const body = JSON.parse(Buffer.concat(chunks).toString())
  check(body && typeof body === 'object' && !Array.isArray(body))
  return body
}

// An invitation authorizes one response only, independently of any planner session.
function reply(body:Body, submit:boolean) {
  check(typeof body.token==='string' && /^[a-zA-Z0-9_-]{43}$/.test(body.token),410)
  const link=db.prepare('SELECT * FROM rsvp_links WHERE hash=? AND expires>?').get(digest(body.token),Date.now())
  check(link,410)
  const options={meal:!!link.meal,maybe:!!link.maybe,lang:link.lang}
  if(!submit) return options
  const status=body.status
  check(status==='confirmed'||status==='declined'||(options.maybe && status==='pending'))
  check(Object.keys(body).every(key=>['token','status','meal'].includes(key)))
  const meal=body.meal
  check(meal===undefined || (options.meal && status==='confirmed' && typeof meal==='string' && meal.length<=240))
  const row=db.prepare('SELECT plan FROM weddings WHERE id=?').get(link.wedding)
  check(row && typeof row.plan==='string',410)
  const plan=parsePlan(row.plan)
  const guest=plan.guests.find(g=>g.id===link.guest)
  check(guest,410)
  const now=Date.now()
  guest.status=status
  guest.rsvpMaybe=status==='pending'?true:undefined
  guest.updatedAt=now
  guest.updatedBy='RSVP'
  if (typeof meal==='string' && meal.trim()) guest.meal=meal.trim()
  if(status==='declined'){
    const sizes=partySizes(plan.guests)
    plan.seatingTables=plan.seatingTables?.map(t=>t.guestIds.includes(guest.id)
      ? reconcileSeats({...t,guestIds:t.guestIds.filter(id=>id!==guest.id),updatedBy:'RSVP',updatedAt:now},sizes,t) : t)
  }
  const answer=options.lang==='de' ? {confirmed:'Ja',declined:'Nein',pending:'Vielleicht'} : {confirmed:'Yes',declined:'No',pending:'Maybe'}
  plan.activity.unshift({id:randomUUID(),kind:'guest',ts:now,user:'RSVP',message:guest.name+' · '+answer[status]})
  plan.activity=plan.activity.slice(0,200)
  const raw=JSON.stringify(plan)
  check(Buffer.byteLength(raw)<=5*1024*1024,413)
  db.prepare('UPDATE weddings SET plan=?,revision=revision+1 WHERE id=?').run(raw,link.wedding)
  db.prepare('DELETE FROM rsvp_links WHERE wedding=? AND guest=?').run(link.wedding,link.guest)
  return {ok:true}
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const route = url.pathname.slice(5)
  const session = digest(req.headers.cookie?.split(/; */).find(v => v.startsWith(cookie + '='))?.slice(cookie.length + 1) ?? '')
  check(req.headers['x-wishlist'] === '1', 403)
  if (route === 'workspace' && req.method === 'GET') {
    const row = current(session)
    if (url.searchParams.get('member') === row.id && url.searchParams.get('revision') === String(row.revision)) return null
    return snapshot(row)
  }
  check(req.method === 'POST' && req.headers.origin === origin && req.headers['content-type'] === 'application/json', 403)
  const publicReply = route==='rsvp-info' || route==='rsvp-answer'
  const body = await bodyOf(req, publicReply ? 4096 : undefined)
  if (publicReply) return transaction(()=>reply(body,route==='rsvp-answer'))
  if (['create','login','join'].includes(route))
    return authenticate(route, body, req.socket.remoteAddress || '', res, session)
  if (route === 'logout') {
    db.prepare('DELETE FROM sessions WHERE hash=?').run(session)
    res.setHeader('Set-Cookie',cookieHeader(''))
    return null
  }
  return transaction(() => {
    const row = current(session)
    check(row.id === body.member && row.revision === body.revision, 409)
    let token: string | undefined
    if (route === 'save') {
      const before = parsePlan(row.plan)
      const plan = mergePlan(before, body.data, identity(row))
      const guests = new Map(plan.guests.map(g=>[g.id,g]))
      const revoke = db.prepare('DELETE FROM rsvp_links WHERE wedding=? AND guest=?')
      for (const g of before.guests) {
        const next=guests.get(g.id)
        if (!next || next.name!==g.name || next.phone!==g.phone || next.family!==g.family ||
            next.status!==g.status || (next.plusOne??0)!==(g.plusOne??0) || next.meal!==g.meal)
          revoke.run(row.wedding,g.id)
      }
      const serialized = JSON.stringify(plan)
      check(Buffer.byteLength(serialized) <= 5 * 1024 * 1024, 413)
      db.prepare('UPDATE weddings SET plan=? WHERE id=?').run(serialized,row.wedding)
    } else {
      check(identity(row).access.admin, 403)
      if (route === 'rsvp-create' || route === 'rsvp-revoke') {
        check(typeof body.id==='string' && parsePlan(row.plan).guests.some(g=>g.id===body.id))
        db.prepare('DELETE FROM rsvp_links WHERE wedding=? AND guest=?').run(row.wedding,body.id)
        if(route==='rsvp-create') {
          check(typeof body.meal==='boolean' && typeof body.maybe==='boolean' && (body.lang==='en'||body.lang==='de'))
          token=secret()
          db.prepare('INSERT INTO rsvp_links(wedding,guest,hash,expires,meal,maybe,lang) VALUES(?,?,?,?,?,?,?)')
            .run(row.wedding,body.id,digest(token),Date.now()+90*day,Number(body.meal),Number(body.maybe),body.lang)
        }
      } else if (route === 'invite') {
        // Reserve a place for each unexpired invitation within this write transaction.
        const count=db.prepare('SELECT count(*) AS n FROM members WHERE wedding=? AND id<>? AND (expires IS NULL OR expires>?)')
          .get(row.wedding,row.id,Date.now())
        check(count && Number(count.n)<helperLimit,422)
        const invited=randomUUID()
        token = secret()
        db.prepare('INSERT INTO members(id,wedding,name,rights,invitation,expires) VALUES(?,?,?,?,?,?)')
          .run(invited,row.wedding,nameOf(body.name),JSON.stringify(parseAccess(body.access)),digest(token),Date.now()+7*day)
        setRole(invited,body.role ?? 'friend')
      } else {
        check(typeof body.id === 'string' && body.id !== row.id)
        const target = db.prepare('SELECT * FROM members WHERE wedding=? AND id=?').get(row.wedding,body.id) as Row | undefined
        check(target && !identity(target).access.admin,403)
        if (route === 'remove') {
          // A revoked invitation or member must not leave work assigned to an
          // unreachable identity. A later invitation gets a fresh ID.
          const plan = parsePlan(row.plan)
          for (const task of plan.tasks) {
            if (task.assigneeId !== target.id) continue
            delete task.assigneeId
            delete task.assignee
            task.updatedAt = Date.now()
            task.updatedBy = row.name
          }
          db.prepare('UPDATE weddings SET plan=? WHERE id=?').run(JSON.stringify(plan), row.wedding)
          db.prepare('DELETE FROM members WHERE id=?').run(body.id)
        } else if (route === 'rights') {
          if(body.role) setRole(target.id,body.role)
          db.prepare('UPDATE members SET rights=? WHERE id=?').run(JSON.stringify(parseAccess(body.access)),body.id)
        } else throw new Problem(404)
      }
    }
    db.prepare('UPDATE weddings SET revision=revision+1 WHERE id=?').run(row.wedding)
    return { ...snapshot(current(session)), token }
  })
}

const vite = dev ? await (await import('vite')).createServer({ server: { middlewareMode: true, hmr: false } }) : null
const mime: Record<string,string> = { '.js':'text/javascript', '.css':'text/css', '.woff2':'font/woff2', '.svg':'image/svg+xml',
  '.jpg':'image/jpeg', '.png':'image/png', '.webmanifest':'application/manifest+json', '.html':'text/html; charset=utf-8' }

createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  try {
    const url = new URL(req.url || '/',origin)
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('Content-Type','application/json')
      res.end(JSON.stringify(await api(req,res,url)))
      return
    }
    if(url.pathname==='/rsvp') res.setHeader('X-Robots-Tag','noindex, nofollow')
    // Only the planner shell can be embedded by its own mobile preview.
    const shell=url.pathname==='/' || url.pathname==='/index.html'
    if(shell) res.setHeader('X-Frame-Options','SAMEORIGIN')
    if (vite) return vite.middlewares(req,res)
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors " + (shell ? "'self'" : "'none'"))
    const path = url.pathname === '/' || url.pathname === '/rsvp' ? '/index.html' : url.pathname
    check(/^\/(index\.html|sw\.js|manifest\.webmanifest|estate\.svg|(?:icons|assets)\/[\w.-]+)$/.test(path) && mime[extname(path)],404)
    res.setHeader('Content-Type',mime[extname(path)])
    res.end(readFileSync('dist'+path))
  } catch (err) {
    res.statusCode = err instanceof Problem ? err.status : err instanceof Error && err.message === 'Forbidden change' ? 403 : 400
    res.end('{}')
  }
}).listen(port,host,() => console.log('WishList ' + origin))
