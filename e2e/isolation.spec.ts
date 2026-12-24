import { expect, test, type APIRequestContext } from '@playwright/test'
import { buildSeedData } from '../src/seed'
import { defaultAccess } from '../src/access'
import type { Snapshot } from '../src/workspace'

// Two independent cookie jars against the Playwright in-memory wedding database.
// Identical guest IDs and display names must never link different plans.
test('wedding data stays with the current account and stale saves cannot cross sessions', async ({ playwright,baseURL },info)=>{
  test.skip(info.project.name !== '375','API test only needs one viewport')
  const options={ baseURL,extraHTTPHeaders:{'X-Wishlist':'1',Origin:baseURL!} }
  const first=await playwright.request.newContext(options)
  const second=await playwright.request.newContext(options)
  const prefix=crypto.randomUUID()
  const password='sample-only-password-2026'
  async function create(client:APIRequestContext,key:string,phone:string):Promise<Snapshot>{
    const data=buildSeedData()
    data.guests=[{id:'guest',name:'Jo',status:'invited',updatedAt:1,updatedBy:'Sam',phone},
      {id:'other',name:'Jo',status:'invited',updatedAt:1,updatedBy:'Sam'}]
    data.seatingTables=[{id:'table',name:'Private',capacity:2,guestIds:['guest','other'],seats:['0:guest','0:other'],updatedBy:'Sam',updatedAt:1}]
    const response=await client.post('/api/create',{data:{login:prefix+key,password,name:'Sam',data}})
    expect(response.ok()).toBe(true)
    return response.json()
  }
  async function read(client:APIRequestContext):Promise<Snapshot>{
    const response=await client.get('/api/workspace')
    expect(response.headers()['cache-control']).toContain('no-store')
    expect(response.ok()).toBe(true)
    return response.json()
  }
  try {
    const a=await create(first,'a','+12025550123')
    const b=await create(second,'b','+12025550124')
    expect(a.member.id).not.toEqual(b.member.id)
    expect(a.revision).toEqual(b.revision)
    expect((await read(first)).data.guests[0].phone).toBe('+12025550123')
    expect((await read(second)).data.guests[0].phone).toBe('+12025550124')
    expect((await first.post('/api/logout',{data:{}})).ok()).toBe(true)
    expect((await first.get('/api/workspace')).status()).toBe(401)
    expect((await first.post('/api/login',{data:{login:prefix+'b',password}})).ok()).toBe(true)
    // A previous tab still holds an old draft after the browser switched weddings.
    const outdated=await first.post('/api/save',{data:{member:a.member.id,revision:a.revision,data:a.data}})
    expect(outdated.status()).toBe(409)
    expect(await read(first)).toEqual(b)
    expect(await read(second)).toEqual(b)
    // Reopen A and keep B signed in to check that an RSVP only follows the invitation.
    expect((await first.post('/api/login',{data:{login:prefix+'a',password}})).ok()).toBe(true)
    async function manage(client:APIRequestContext, route:string, args:object){
      const {member,revision}=await read(client)
      const response=await client.post('/api/'+route,{data:{member:member.id,revision,...args}})
      expect(response.ok()).toBe(true)
      return await response.json() as Snapshot & {token?:string}
    }
    const options={id:'guest',meal:false,maybe:false,lang:'de'}
    const rejected=await first.post('/api/rsvp-create',{data:{member:b.member.id,revision:b.revision,...options}})
    expect(rejected.status()).toBe(409)
    const expired=await manage(first,'rsvp-create',options)
    await manage(first,'rsvp-revoke',{id:'guest'})
    const infoFor=(token:string)=>second.post('/api/rsvp-info',{data:{token}})
    expect((await infoFor(expired.token!)).status()).toBe(410)
    const replaced=await manage(first,'rsvp-create',options)
    const active=await manage(first,'rsvp-create',options)
    expect((await infoFor(replaced.token!)).status()).toBe(410)
    expect(await (await infoFor(active.token!)).json()).toEqual({meal:false,maybe:false,lang:'de'})
    const answer=(fields:object)=>second.post('/api/rsvp-answer',{data:{token:active.token,...fields}})
    for (const fields of [{status:'pending'},{status:'confirmed',meal:'Vegan'},{status:'confirmed',id:'other'}]){
      expect((await answer(fields)).status()).toBe(400)
    }
    const beforeReply=await read(first)
    expect(JSON.stringify(beforeReply)).not.toContain(active.token)
    const results=await Promise.all([answer({status:'declined'}),answer({status:'declined'})])
    expect(results.map(r=>r.status()).sort()).toEqual([200,410])
    expect(await results.find(r=>r.ok())!.json()).toEqual({ok:true})
    const stale=await first.post('/api/save',{data:{member:a.member.id,revision:beforeReply.revision,data:beforeReply.data}})
    expect(stale.status()).toBe(409)
    const afterReply=await read(first)
    expect(afterReply.data.guests.map(g=>g.status)).toEqual(['declined','invited'])
    expect(afterReply.data.seatingTables?.[0]).toMatchObject({guestIds:['other'],seats:[null,'0:other']})
    expect(await read(second)).toEqual(b)

    const followup=await manage(first,'rsvp-create',{...options,maybe:true})
    expect((await second.post('/api/rsvp-answer',{data:{token:followup.token,status:'pending'}})).ok()).toBe(true)
    const tentative=await read(first)
    expect(tentative.data.guests[0]).toMatchObject({status:'pending',rsvpMaybe:true})
    tentative.data.guests[0].notes='Check travel dates'
    await manage(first,'save',{data:tentative.data})
    expect((await read(first)).data.guests[0].rsvpMaybe).toBe(true)

    // A guest-list editor may update attendance but cannot see the contact,
    // issue invitations, or recycle a live invitation after a rename.
    const invitation=await manage(first,'invite',{name:'Sam',access:{...defaultAccess,guests:'edit'}})
    const joined=await second.post('/api/join',{data:{login:prefix+'c',password,token:invitation.token}})
    expect(joined.ok()).toBe(true)
    expect(await joined.text()).not.toContain('+12025550123')
    const original=await manage(first,'rsvp-create',options)
    const helper=await read(second)
    expect(helper.data.guests[0].phone).toBeUndefined()
    const denied=await second.post('/api/rsvp-create',{data:{member:helper.member.id,revision:helper.revision,...options}})
    expect(denied.status()).toBe(403)
    helper.data.guests[0].name='Different person'
    await manage(second,'save',{data:helper.data})
    expect((await read(first)).data.guests[0].phone).toBeUndefined()
    expect((await infoFor(original.token!)).status()).toBe(410)
  } finally {
    await Promise.all([first.dispose(),second.dispose()])
  }
})
