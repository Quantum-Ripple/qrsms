import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { environment, base } from './environment.js'

const env = await environment()
const { browser, boot, navigate, settle, waitFor } = env
const checks = []
async function click(selector) {
  await browser.evaluate(`(() => {const el=document.querySelector(${JSON.stringify(selector)}); if(!el)throw new Error('Missing '+${JSON.stringify(selector)}); el.focus(); el.click()})()`)
  await settle()
}
async function button(text) {
  await browser.evaluate(`(() => {const el=[...document.querySelectorAll('main button')].find(el=>el.textContent.trim().includes(${JSON.stringify(text)}));if(!el)throw new Error('Missing button '+${JSON.stringify(text)});el.click()})()`)
  await settle()
}
async function inside(selector) {
  return browser.evaluate(`(() => {const el=document.querySelector(${JSON.stringify(selector)}),r=el.getBoundingClientRect();return r.width>0&&r.top>=-1&&r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})()`)
}
async function overflow(role) {
  const metrics=await browser.evaluate(`(() => {const main=document.querySelector('#${role}-content');return [document.documentElement.scrollWidth-innerWidth,main.scrollWidth-main.clientWidth]})()`)
  assert.ok(metrics.every(value=>value<=1),`Overflow: ${metrics}`)
}
async function escape() {
  await browser.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await settle()
}
try {
  for(const role of ['principal','finance']) {
    await browser.viewport(768,600)
    await boot(role)
    assert.equal(await browser.evaluate(`document.querySelector('.qr-sidebar--desktop').getBoundingClientRect().width`),76)
    await click('.qr-desktop-sidebar-toggle')
    assert.ok(await browser.evaluate(`document.querySelector('.qr-sidebar--desktop').getBoundingClientRect().width>200`))
    await overflow(role)
    await click('.qr-search-mobile')
    assert.ok(await inside('.qr-search input'),'Search fits expanded-sidebar tablet')
    await escape()
    await click('.qr-mobile-context')
    assert.ok(await inside('.qr-mobile-context-panel'),'Context fits expanded-sidebar tablet')
    await escape()
    await browser.evaluate(`document.querySelector('.qr-navigation').scrollTop=100000`)
    assert.ok(await browser.evaluate(`(() => {const nav=document.querySelector('.qr-sidebar--desktop .qr-navigation'),last=nav.querySelector('.qr-nav-group:last-child').getBoundingClientRect(),r=nav.getBoundingClientRect();return last.bottom<=r.bottom+1})()`),'Last navigation item can scroll into view')
    checks.push(`${role}: compact and expanded tablet sidebar, search, academic context, short-screen navigation`)
    await browser.viewport(360,640)
    await click('.qr-mobile-menu')
    assert.ok(await inside('.portal-drawer .qr-sidebar--mobile'))
    assert.ok(await browser.evaluate(`!!document.querySelector('.portal-frame').inert`))
    await escape()
    await waitFor(`!document.querySelector('.portal-drawer')`)
    assert.equal(await browser.evaluate(`document.activeElement.classList.contains('qr-mobile-menu')`),true)
    await click('.qr-mobile-menu')
    await browser.viewport(1024,600)
    await settle()
    await waitFor(`!document.querySelector('.portal-drawer')`)
    await overflow(role)
    checks.push(`${role}: mobile drawer, Escape/focus restoration, resize without refreshing`)
    // Equivalent CSS viewports for a 1280x720 monitor at browser/display scale.
    for(const scale of [1,1.25,1.5,2]) {
      await browser.viewport(Math.round(1280/scale),Math.round(720/scale),scale)
      await settle()
      await overflow(role)
      assert.ok(await inside('.qr-avatar'))
      if(scale===2) {
        await click('.notification-bell__trigger')
        assert.ok(await inside('.notification-bell__popover'),'Notifications fit short scaled viewport')
        await click('[aria-label="Close notifications"]')
        await click('.qr-mobile-context')
        assert.ok(await inside('.qr-mobile-context-panel'))
        await escape()
      }
      checks.push(`${role}: ${scale*100}% scale-equivalent viewport and device pixel ratio`)
    }
  }
  await browser.viewport(1024,600)
  await boot('principal')
  await navigate('/principal/exams')
  await button('Create Exam')
  assert.ok(await inside('.portal-dialog'),'Assessment fits short desktop')
  await browser.viewport(640,360)
  await settle()
  assert.ok(await inside('.portal-dialog'),'Assessment fits 200% scale-equivalent desktop')
  await browser.evaluate(`document.querySelector('.portal-dialog').scrollTop=100000`)
  assert.equal(await browser.evaluate(`document.querySelector('.portal-dialog form').checkValidity()`),false,'Required form validation remains active')
  await browser.screenshot('tests/responsive/artifacts/interactions/assessment-640x360.png')
  checks.push('Principal: assessment dialog fits 1024x600 and 640x360, internal scrolling and required validation')
  await navigate('/principal/teacher/1')
  await button('Edit Teacher')
  await button('Add Assignment')
  for(const [width,height] of [[360,640],[768,600],[1024,600]]) {
    await browser.viewport(width,height)
    await settle()
    await overflow('principal')
  }
  await navigate('/principal/student/1')
  await button('Edit')
  await button('Add Another Parent')
  await browser.viewport(360,640)
  await settle()
  await overflow('principal')
  checks.push('Principal: teacher edit, teaching assignments, and second-parent student form remain usable')
  await boot('finance')
  await browser.viewport(768,600)
  await navigate('/finance/invoices')
  const table=await browser.evaluate(`(() => {const table=document.querySelector('main table'),wrap=table.parentElement;wrap.scrollLeft=100000;return {scroll:wrap.scrollLeft,overflow:getComputedStyle(wrap).overflowX}})()`)
  assert.ok(table.scroll>0&&table.overflow==='auto')
  await overflow('finance')
  checks.push('Finance: invoice table scrolls locally with all columns retained')
  await navigate('/finance/payments-register')
  assert.ok(await browser.evaluate(`document.querySelector('#finance-content').innerText.includes('Alexandria Wanjiru')`),'Payment register renders populated rows')
  assert.equal(await browser.evaluate(`document.querySelector('#finance-content').innerText.includes('Could not reach the server')`),false)
  await button('Record Payment')
  assert.ok(await inside('.portal-dialog'))
  await browser.viewport(640,360)
  await settle()
  assert.ok(await inside('.portal-dialog'))
  await browser.evaluate(`document.querySelector('.portal-dialog').scrollTop=100000`)
  await browser.screenshot('tests/responsive/artifacts/interactions/payment-640x360.png')
  checks.push('Finance: record-payment dialog fits tablet and 640x360 with internal scrolling')
  await navigate('/finance/invoice-detail/1')
  await button('Add discount')
  assert.ok(await inside('.portal-dialog'))
  await browser.screenshot('tests/responsive/artifacts/interactions/discount-640x360.png')
  checks.push('Finance: populated invoice discount dialog fits 640x360')
  await navigate('/finance/how-to-pay')
  await button('Add payment mode')
  for(const [width,height] of [[360,640],[768,600],[1024,600]]) {
    await browser.viewport(width,height)
    await settle()
    await overflow('finance')
  }
  checks.push('Finance: payment-mode creation and preview fit mobile, tablet, and short desktop')
  for(const state of ['empty','error']) {
    env.data.state=state
    for(const role of ['principal','finance']) {
      await browser.viewport(360,640)
      await boot(role)
      await navigate(role==='principal'?'/principal/students':'/finance/invoices')
      await overflow(role)
      checks.push(`${role}: ${state} state at 360x640`)
    }
  }
  env.data.state='populated'
  for(const [role,prefix,content] of [['teacher','teachers','teachers'],['parent','parent','parents']]) {
    env.data.role=role
    await browser.command('Page.navigate',{url:base+'/'+prefix+'/settings'})
    await waitFor(`!!document.querySelector('#${content}-content')`)
    for(const [width,height] of [[360,640],[1024,600]]) {
      await browser.viewport(width,height)
      await settle()
      await overflow(content)
      assert.equal(await browser.evaluate(`document.querySelector('.portal-frame')===null`),true)
    }
    checks.push(`${role}: unchanged settings shell passes mobile and desktop overflow smoke checks`)
  }
  await mkdir('tests/responsive/artifacts/interactions',{recursive:true})
  await writeFile('tests/responsive/artifacts/interactions/results.json',JSON.stringify({checks,errors:browser.errors},null,2))
  assert.equal(browser.errors.length,0,JSON.stringify(browser.errors))
  console.log(JSON.stringify({checks,errors:browser.errors},null,2))
} finally { await browser.close() }
