import { webkit, chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const {html}=JSON.parse(await readFile('mobile/planner.json','utf8'))
const engine=process.env.WEBKIT ? webkit : chromium
const browser=await engine.launch(engine===chromium ? {channel:'chrome'} : {})
const page=await browser.newPage({viewport:{width:390,height:750},isMobile:true,hasTouch:true})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.setDefaultTimeout(4500)
await page.route('https://wishlist.invalid/**',r=>r.fulfill({contentType:'text/html',body:html}))
await page.addInitScript(()=>{
  localStorage.setItem('wedding-lang','en')
  window.wishlistLaunch={view:'dashboard',demo:true}
})
const loc=s=>page.locator(s)
const btn=(name)=>page.getByRole('button',{name,exact:true})
async function swipe(selector,x,end){
  await loc(selector).first().evaluate((el,[x,end])=>{
    for(const [type,clientX] of [['touchstart',x],['touchend',end]]){
      const event=new Event(type,{bubbles:true})
      event.changedTouches=event.touches=[{clientX,clientY:360}]
      el.dispatchEvent(event)
    }
  },[x,end])
}
try {
  await page.goto('https://wishlist.invalid/')
  await btn('All').click()
  await btn('Profile & policies').click()
  await loc('.app-profile summary').first().click()
  assert.ok(await loc('.app-profile details[open]').count())
  await loc('.dismiss').click()
  await btn('Tasks').click()
  assert.equal(await loc('.chapter-bar button').count(),12)
  assert.ok(await loc('.chapter-bar').evaluate(el=>el.scrollWidth===el.clientWidth && el.getBoundingClientRect().bottom<innerHeight-80))
  await swipe('.task-title',300,70)
  assert.equal(await loc('.chapter-bar button').nth(1).getAttribute('aria-pressed'),'true')
  await page.evaluate(()=>window.scrollTo(0,800))
  await swipe('main',10,170)
  await btn('Customize shortcuts').click()
  await loc('.section-drawer select').first().selectOption('vendors')
  await page.waitForTimeout(380)
  await page.screenshot({path:'test-results/mobile-drawer.png'})
  await page.reload()
  await btn('Vendors').click()
  await btn('Ideas').click()
  await btn('+ Photography').click()
  assert.equal(await loc('input[name=service]').inputValue(),'Photography')
  await loc('.theme-picker select').selectOption('pink')
  await btn('Budget').click()
  await btn('Ideas').click()
  await loc('.idea-list input').first().check()
  await loc('.idea-list input').nth(1).check()
  await loc('.chapter-ideas .choices .primary').click()
  const flowers=loc('.budget-group').filter({hasText:'Car flowers'})
  assert.equal(await flowers.locator('details').count(),2)
  await flowers.locator('header button').click()
  const form=loc('.payments-view form.card')
  assert.equal(await form.locator('input[list=expense-groups]').inputValue(),'Flowers')
  await form.locator('input[required]').first().fill('Bouquet')
  await form.locator('[inputmode=decimal]').first().fill('150')
  await form.locator('[inputmode=decimal]').last().fill('35')
  await form.locator('input[type=date]').first().fill('2026-10-12')
  await form.locator('.primary').click()
  const bouquet=flowers.locator('details').filter({hasText:'Bouquet'})
  await bouquet.locator('summary').click()
  await bouquet.locator('input[type=date]').fill('2026-11-18')
  await bouquet.locator('.record-input').fill('40')
  await bouquet.locator('.pay-record button').click()
  await btn('Guests').click()
  await btn('Budget').click()
  await bouquet.locator('summary').click()
  assert.match(await bouquet.innerText(),/12 Oct 2026/)
  assert.match(await bouquet.innerText(),/18 Nov 2026/)
  assert.match(await bouquet.locator('.remaining').innerText(),/75/)
  assert.equal(await loc('html').getAttribute('data-theme'),'pink')
  await bouquet.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.screenshot({path:'test-results/mobile-flowers.png'})
  await page.addInitScript(()=>{
    window.ReactNativeWebView={postMessage:s=>{
      const msg=JSON.parse(s)
      if(msg.type==='dock') window.sentDock=msg
    }}
  })
  await page.route('https://wishlist.invalid/glass',r=>r.fulfill({contentType:'text/html',body:html.replace('<meta charset="utf-8">','<meta charset="utf-8"><script>window.wishlistLaunch.glass=true</script>')}))
  await page.goto('https://wishlist.invalid/glass')
  await page.waitForFunction(()=>window.sentDock?.items.length===5)
  assert.deepEqual(await page.evaluate(()=>window.sentDock.items.map(item=>item.id)),['dashboard','vendors','payments','guests','all'])
  assert.equal(await loc('.quick-nav').isVisible(),false)
  await page.evaluate(()=>document.querySelectorAll('.quick-nav button')[2].click())
  await loc('.budget-head').waitFor()
  await page.waitForFunction(()=>window.sentDock.selected===2)
  await page.evaluate(()=>document.querySelectorAll('.quick-nav button')[0].click())
  await loc('.overview').waitFor()
  assert.deepEqual(errors,[])
  console.log(engine.name(),'workflows passed')
} catch(error) {
  console.log(errors)
  await page.screenshot({path:'test-results/workflow-error.png'})
  throw error
} finally {await browser.close()}
