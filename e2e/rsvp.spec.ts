import { expect,test } from '@playwright/test'
import { buildSeedData } from '../src/seed'

test('owner shares a private RSVP, guest replies on the web and owner sees it',async({page,browser,baseURL},info)=>{
  const data=buildSeedData()
  data.guests=[
    {id:'g1',name:'Taylor Sample',phone:'+12025550123',status:'invited',updatedAt:1,updatedBy:'Alex'},
    {id:'g2',name:'Hidden Person',notes:'private note',status:'confirmed',updatedAt:1,updatedBy:'Alex'},
  ]
  const created=await page.request.post('/api/create',{headers:{'X-Wishlist':'1',Origin:baseURL!},
    data:{login:crypto.randomUUID(),password:'example-only-password-123',name:'Alex',data}})
  expect(created.status()).toBe(200)
  await page.addInitScript(()=>{
    localStorage.setItem('wedding-lang','en')
    Object.assign(window,{wishlistLaunch:{view:'guests',online:true,demo:false}})
  })
  await page.goto('/')
  await page.locator('.invitation-row').filter({hasText:'Taylor Sample'}).locator('summary').click()
  await page.getByText('Invite · RSVP',{exact:true}).first().waitFor({state:'attached'})
  await page.locator('.rsvp-action:visible').click()
  await page.getByLabel('Ask about food requirements').check()
  await page.getByText('Create RSVP link').click()
  await expect(page.getByRole('img',{name:'RSVP QR'})).toBeVisible()
  const url=await page.getByLabel('RSVP link').inputValue()
  expect(url).toMatch(/\/rsvp#[\w-]{43}$/)
  await page.getByRole('button',{name:'Close',exact:true}).click()
  const guest=await browser.newPage({viewport:page.viewportSize()!})
  const requests:string[]=[]
  guest.on('request',req=>requests.push(req.url()))
  await guest.goto(url)
  await guest.getByText('Yes, I’ll be there').click()
  expect(await guest.locator('body').innerText()).not.toMatch(/Taylor|Hidden Person|private note|1202555/)
  expect(requests.some(r=>r.includes('/api/workspace') || r.includes(new URL(url).hash.slice(1)))).toBe(false)
  expect(guest.url()).toBe(baseURL+'/rsvp?open')
  await guest.locator('textarea').fill('Vegetarian')
  if(info.project.name==='375') await guest.screenshot({path:'test-results/rsvp-guest.png'})
  await guest.getByText('Send reply').click()
  await expect(guest.getByText('Thank you!')).toBeVisible()
  await guest.goto(url)
  await expect(guest.getByText(/no longer active/)).toBeVisible()
  await guest.close()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.locator('.guest-meta:visible')).toHaveText('Vegetarian',{timeout:10000})
  await expect(page.locator('.status-select:visible')).toHaveValue('confirmed')
})
