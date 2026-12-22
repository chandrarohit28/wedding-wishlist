import { chromium, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const {html} = JSON.parse(await readFile('mobile/planner.json','utf8'))
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.PW_CHANNEL || 'chrome'})
try {
  for (const [width,lang] of [[320,'de'], [390,'en']]) {
    const page = await browser.newPage({viewport:{width,height:760},hasTouch:true,isMobile:true})
    page.setDefaultTimeout(4000)
    const errors = []
    page.on('pageerror',error => errors.push(error.message))
    await page.route('https://wishlist.invalid/**', route =>
      route.fulfill({contentType:'text/html',body:html}))
    await page.addInitScript(lang => {
      localStorage.setItem('wedding-lang',lang)
      localStorage.setItem('wishlist-activity','yes')
      window.wishlistLaunch = {view:location.pathname.slice(1),demo:location.pathname !== '/welcome'}
      window.messages = []
      window.ReactNativeWebView = {postMessage:raw=>window.messages.push(JSON.parse(raw))}
    },lang)
    for (const view of ['welcome','dashboard','tasks','payments','guests','vendors','seating','timeline','activity']) {
      await page.goto('https://wishlist.invalid/'+view)
      await page.waitForSelector(view==='welcome'?'.setup':'.content',{timeout:5000})
      await page.evaluate(()=>document.fonts.ready)
      assert.equal(await page.locator('.tabbar').count(),0)
      const state = await page.evaluate(()=>window.messages.filter(m=>m.type==='chrome').at(-1))
      assert.equal(state.lang,lang)
      assert.equal(state.ready,view!=='welcome')
      const overflow = await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      console.log(width,view,overflow)
      if (overflow>1) console.log(await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth).slice(0,6).map(el=>el.outerHTML.slice(0,100))))
      if (overflow>1) errors.push(view+' overflow '+overflow)
      await page.waitForTimeout(380)
      await page.screenshot({path:'test-results/mobile-'+width+'-'+view+'.png'})
      if(view==='welcome') {
        await page.locator('.demo-start').click()
        assert.ok(await page.evaluate(()=>window.messages.some(m=>m.type==='restart'&&m.demo)))
      }
      if(view==='seating') {
        await page.getByText(lang==='en'?'Floor plan':'Saalplan',{exact:true}).click()
        await page.getByText('3D',{exact:true}).click()
        await page.locator('.venue-render').waitFor({timeout:5000})
      }
      if(view==='tasks') {
        await page.locator('.task-options').click()
        await page.locator('.task-status-sort').selectOption('all')
        await page.locator('.task-status').first().selectOption('in-progress')
        assert.equal(await page.locator('.task-status').first().inputValue(),'in-progress')
        assert.equal(await page.evaluate(()=>localStorage.getItem('wedding-data-v1')),null)
      }
      if(view==='dashboard') {
        assert.equal(await page.locator('.deadline,.overview-lists,.planner-links').count(),0)
        assert.deepEqual(await page.locator('.quick-nav button').allTextContents(),lang==='en'?['Home','Tasks','Budget','Guests','All']:['Übersicht','Aufgaben','Budget','Gäste','Alle'])
        await page.locator('.quick-nav button').last().click()
        assert.equal(await page.locator('.section-drawer nav button').count(),8)
        await page.locator('.section-drawer nav button').nth(3).click()
        await page.locator('.vendors').waitFor()
      }
      if(view==='payments'){
        const first=page.locator('.vendor-jump').first()
        const name=(await first.innerText()).replace('↗','').trim()
        await first.click()
        await page.locator('.vendor-card[open]').waitFor()
        assert.equal(await page.locator('.vendor-card[open] summary strong').innerText(),name)
      }
    }
    await page.close()
    assert.deepEqual(errors,[])
  }
} finally { await browser.close() }
