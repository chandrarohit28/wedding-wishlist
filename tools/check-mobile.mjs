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
    let ideaPosition
    async function checkLayout(label) {
      const issues=await page.evaluate(()=>{
        const issues=[]
        if(document.documentElement.scrollWidth>innerWidth+1) issues.push('page overflow')
        for(const el of document.querySelectorAll('input:not([type=checkbox],[type=radio]),select,textarea')) {
          const rect=el.getBoundingClientRect()
          if(!rect.width) continue
          if(parseFloat(getComputedStyle(el).fontSize)<16) issues.push('small '+el.outerHTML.slice(0,80))
          if(rect.left< -1 || rect.right>innerWidth+1) issues.push('clipped '+el.outerHTML.slice(0,80))
        }
        for(const row of document.querySelectorAll('.field-row,.task-row,.pay-top,.pay-actions,.pay-record,.form-actions,.guest-actions,.backup-controls')) {
          const items=[...row.querySelectorAll('input,select,textarea,button,.due,.pay-badge,strong')].filter(el=>el.getBoundingClientRect().width)
          for(const [i,item] of items.entries()) {
            const a=item.getBoundingClientRect()
            for(const other of items.slice(i+1)) {
              if(item.contains(other)||other.contains(item)) continue
              const b=other.getBoundingClientRect()
              if(a.left<b.right-1 && a.right>b.left+1 && a.top<b.bottom-1 && a.bottom>b.top+1)
                issues.push(row.className+' overlap '+item.tagName+' '+other.tagName)
            }
          }
        }
        return [...new Set(issues)]
      })
      errors.push(...issues.map(issue=>label+' '+issue))
    }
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
      await checkLayout(view)
      if(['tasks','payments','guests','vendors','seating','timeline'].includes(view)){
        const ideas=page.locator('.view > .view-head > .idea-button')
        const box=await ideas.boundingBox()
        ideaPosition ??= box
        assert.deepEqual(box,ideaPosition,view+' Ideas position')
        await ideas.click()
        await checkLayout(view+' Ideas')
        await page.locator('dialog[open] .view-head button').click()
        const add=page.locator(view==='timeline'?'.run-controls .primary':'.view > .view-head > .primary')
        await add.click()
        await checkLayout(view+' form')
        const field=page.locator('main form input:not([type=checkbox],[type=radio]):visible').first()
        if(await field.count()){
          await field.focus()
          await field.blur()
          await checkLayout(view+' after blur')
        }
        await page.reload()
        await ideas.waitFor()
      }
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
        await page.locator('.task-row .row-btn').first().click()
        await checkLayout('task editor')
        await page.locator('.task-row .row-btn').first().click()
        await page.locator('.task-options').click()
        await page.locator('.task-status-sort').selectOption('all')
        await page.locator('.task-status').first().selectOption('in-progress')
        assert.equal(await page.locator('.task-status').first().inputValue(),'in-progress')
        assert.equal(await page.evaluate(()=>localStorage.getItem('wedding-data-v1')),null)
      }
      if(view==='guests'){
        await page.locator('.invitation-row summary').first().click()
        await page.locator('.rsvp-action:visible').first().click()
        const invite=page.locator('.rsvp-invitation')
        await invite.locator('input[type=checkbox]').last().check()
        await invite.locator(':scope > button').first().click()
        await invite.locator('.reply-form button[aria-pressed]').first().click()
        await checkLayout('invitation preview')
        assert.ok(await invite.evaluate(el=>{
          el.scrollTop=0
          return el.querySelector('header button').getBoundingClientRect().top>=el.getBoundingClientRect().top
        }))
        await invite.locator('header button').click()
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
        await page.locator('.pay-top').first().click()
        await checkLayout('expanded payment')
        const first=page.locator('.vendor-jump').first()
        const name=(await first.innerText()).replace('↗','').trim()
        await first.click()
        await page.locator('.vendor-card[open]').waitFor()
        assert.equal(await page.locator('.vendor-card[open] summary strong').innerText(),name)
      }
    }
    await page.goto('https://wishlist.invalid/welcome')
    await page.locator('.setup input').first().fill('Alex')
    await page.locator('.setup .primary').click()
    await page.locator('.profile').click()
    await page.locator('.backup-controls .danger').scrollIntoViewIfNeeded()
    await checkLayout('backup controls')
    await page.screenshot({path:'test-results/mobile-'+width+'-backup.png'})
    await page.locator('.dismiss').click()
    await page.locator('.quick-nav').waitFor()
    await page.close()
    assert.deepEqual(errors,[])
  }
} finally { await browser.close() }
