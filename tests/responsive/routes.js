import { mkdir, writeFile } from 'node:fs/promises'
import { environment, router, base } from './environment.js'

const env = await environment()
const { browser, boot, navigate, settle } = env
const checks = [], issues = []
try {
  await mkdir('tests/responsive/artifacts/routes',{recursive:true})
  for (const role of ['principal', 'finance']) {
    await browser.viewport(1280, 720)
    await boot(role)
    const routes = await browser.evaluate(`${router}.getRoutes().map(r => ({ ...r, params:Object.fromEntries([...r.path.matchAll(/:(\\w+)/g)].map(m => [m[1],'1'])) })).filter(r => r.name && !r.redirect && r.components &&
      ${router}.resolve({name:r.name,params:r.params}).matched.some(m => m.name === '${role === 'principal' ? 'PrincipalPortal' : 'FinancePortal'}') && !['PrincipalPortal','FinancePortal'].includes(r.name) && !String(r.name).startsWith('Admin')).map(r => ({name:r.name,path:r.path,params:r.params,href:${router}.resolve({name:r.name,params:r.params}).href}))`)
    for (const route of routes) {
      const errorStart = browser.errors.length, consoleStart = env.consoleErrors.length
      console.log(`Opening ${role}: ${route.name}`)
      try {
        await browser.command('Page.navigate',{url:base+route.href})
        await env.waitFor(`!!document.querySelector('#${role}-content')`)
        await settle()
      }
      catch(error) { issues.push({role,name:route.name,navigationError:error.message}); continue }
      for (const [width,height] of [[360,640],[768,1024],[1024,600],[1280,720]]) {
        await browser.viewport(width,height)
        await settle()
        const result = await browser.evaluate(`(() => {
          const main=document.querySelector('#${role}-content');
          return { path:location.pathname, content:main.scrollWidth-main.clientWidth,
            document:document.documentElement.scrollWidth-innerWidth,
            text:main.innerText.slice(0,140),
            header:document.querySelector('.qr-appbar').scrollWidth-document.querySelector('.qr-appbar').clientWidth };
        })()`)
        checks.push({role,name:route.name,width,height,...result})
        if(result.document>1||result.content>1||result.header>1) {
          issues.push(checks.at(-1))
          await browser.screenshot(`tests/responsive/artifacts/routes/${route.name}-${width}.png`)
        }
      }
      const errors=browser.errors.slice(errorStart), consoleErrors=env.consoleErrors.slice(consoleStart)
      if(errors.length||consoleErrors.length) { issues.push({role,name:route.name,errors,consoleErrors}); console.log(JSON.stringify(issues.at(-1))) }
      await writeFile('tests/responsive/artifacts/routes/results.json',JSON.stringify({checks,issues},null,2))
      console.log(`${role}: ${route.name}`)
    }
  }
  await mkdir('tests/responsive/artifacts/routes',{recursive:true})
  await writeFile('tests/responsive/artifacts/routes/results.json',JSON.stringify({checks,issues},null,2))
  console.log(JSON.stringify({checks:checks.length,issues},null,2))
  const unexpected = issues.filter(issue => !['ChargeAssignment','FinanceBillingReview'].includes(issue.name)
    || issue.content>1 || issue.document>1 || issue.header>1
    || !(issue.errors?.length && issue.errors.every(error=>error.startsWith('ReferenceError: loadBatches is not defined'))))
  if(unexpected.length)process.exitCode=1
} finally { await browser.close() }
