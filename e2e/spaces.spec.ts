import { test, expect } from '@playwright/test'
import { buildSeedData } from '../src/seed'
import { defaultAccess } from '../src/access'

test('one wedding reserves at most five places, including outstanding invites',async({request,baseURL})=>{
  const api=(route:string,data:object)=>request.post('/api/'+route,{
    headers:{origin:baseURL!,'X-Wishlist':'1'},data,
  })
  const created=await (await api('create',{login:'a'+crypto.randomUUID(),password:'example-unique-pass-2026',
    name:'Alex',data:buildSeedData(),role:'bride'})).json()
  const member=created.member.id
  let revision=created.revision
  expect(created.members[0].role).toBe('bride')
  const invite=()=>api('invite',{member,revision,name:'Jo',role:'planner',access:defaultAccess})
  let first=''
  for(let i=0;i<5;i++){
    const response=await invite()
    expect(response.ok()).toBe(true)
    const snapshot=await response.json()
    revision=snapshot.revision
    first=snapshot.members[1].id
    expect(snapshot.members[1].role).toBe('planner')
    expect(snapshot.members[1].access.admin).toBe(false)
    expect(snapshot.members[1].access.budget).toBe(false)
  }
  expect((await invite()).status()).toBe(422)
  const removed=await (await api('remove',{member,revision,id:first})).json()
  revision=removed.revision
  expect((await invite()).ok()).toBe(true)
})

test('local wedding keeps its five helpers and the combined theme on reload',async({page})=>{
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await page.goto('/')
  await button('English').click()
  await page.getByLabel('Your name').fill('Alex')
  await page.getByLabel('The couple').fill('Alex & Sam')
  await page.locator('.setup button').click()
  await page.locator('.theme-picker select').selectOption('bouquet')
  await button('Team').click()
  await expect(button('New wedding')).toHaveCount(0)
  for(let i=1;i<=5;i++){
    await button('Add person').click()
    await page.getByLabel('Invitee name').fill('Jo '+i)
    await page.locator('select[name=role]').selectOption('witness')
    await button('Save').click()
  }
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme','bouquet')
  await button('Team').click()
  await expect(page.locator('.person')).toHaveCount(5)
  await expect(page.locator('.person').first()).toContainText('Best man / woman')
  await expect(button('Add person')).toBeDisabled()
})
