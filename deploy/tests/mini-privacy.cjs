const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const root = path.resolve(__dirname, '../../miniprogram')
const { VERSION, employeeAllowed } = require(path.join(root, 'utils/consent.js'))
const app = { globalData: { apiBase: 'https://example.test' } }
const storage = new Map()
let current, permission, loginCount = 0, bound = false
const requests = []
const flush = () => new Promise(resolve => setImmediate(resolve))
global.Page = page => { current = page }
global.getApp = () => app
global.wx = {
  getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }),
  getStorageSync: key => storage.get(key),
  setStorageSync: (key, value) => storage.set(key, value),
  removeStorageSync: key => storage.delete(key),
  showToast() {}, setNavigationBarTitle() {},
  requirePrivacyAuthorize(opts) { permission = opts },
  login(opts) { loginCount++; opts.success({ code: 'mock' }) },
  request(opts) {
    requests.push(opts)
    const endpoint = new URL(opts.url).pathname
    if (endpoint === '/api/v1/inquiries') return
    const data = {
      '/api/v1/home': { settings: {} },
      '/index.php/mobile/miniapp/preview.html': { name: '张*', remaining: 600 },
      '/index.php/mobile/miniapp/status.html': { bound },
      '/index.php/mobile/miniapp/bind.html': { bound: true },
      '/index.php/mobile/miniapp/entry.html': { ticket: 'a'.repeat(64) },
    }[endpoint]
    assert.ok(data, endpoint)
    opts.success({ statusCode: 200, data: { code: 0, data } })
  },
}
function page(name, options = {}) {
  const file = path.join(root, 'pages', name, 'index.js')
  delete require.cache[file]
  require(file)
  current.setData = function(values) { Object.assign(this.data, values) }
  current.onLoad(options)
  return current
}
async function test() {
  const markup = fs.readFileSync(path.join(root, 'pages/inquiry/index.wxml'), 'utf8')
  assert.match(markup, /doc=terms">《用户服务协议》/)
  assert.match(markup, /doc=privacy">《隐私政策》/)
  assert.ok(markup.indexOf('wx:if="{{consent}}"') < markup.indexOf('<input '))
  const backend = fs.readFileSync(path.join(root, '../api/app/controller/api/PublicApi.php'), 'utf8')
  assert.ok(backend.includes("INQUIRY_CONSENT_VERSION = '" + VERSION + "'"))
  const inquiry = page('inquiry', { product_id: '16' })
  const choose = yes => inquiry.consentChange({ detail: { value: yes ? ['agree'] : [] } })
  const fill = () => {
    for (const [field, value] of Object.entries({ name: '测试', phone: '13800000000', message: '咨询产品材质' })) {
      inquiry.edit({ currentTarget: { dataset: { field } }, detail: { value } })
    }
  }
  for (const doc of ['terms', 'privacy']) {
    const legal = page('legal', { doc })
    legal.onShow()
    assert.equal(legal.data.privacy, doc === 'privacy')
    assert.equal(inquiry.data.consent, false)
  }
  fill()
  await inquiry.submit()
  assert.equal(inquiry.data.phone, '')
  let decision = choose(true)
  fill()
  assert.equal(inquiry.data.name, '')
  permission.fail()
  await decision
  assert.equal(inquiry.data.consent, false)
  decision = choose(true)
  permission.success()
  await decision
  fill()
  assert.equal(inquiry.data.phone, '13800000000')
  await choose(false)
  assert.equal(inquiry.data.name + inquiry.data.phone + inquiry.data.message, '')
  await inquiry.submit()
  assert.equal(requests.length, 0)
  decision = choose(true)
  permission.success()
  await decision
  fill()
  const first = inquiry.submit()
  await inquiry.submit()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, 'https://example.test/api/v1/inquiries')
  assert.equal(requests[0].method, 'POST')
  assert.deepEqual(requests[0].data, { name:'测试', phone:'13800000000', message:'咨询产品材质', product_id:16, consent:true, consent_version:VERSION })
  requests[0].fail({ errMsg: 'timeout' })
  await first
  assert.equal(inquiry.data.submitting, false)
  const retry = inquiry.submit()
  requests[1].success({ statusCode: 200, data: { code: 0 } })
  await retry
  assert.equal(inquiry.data.sent, true)
  assert.equal(inquiry.data.consent, false)
  assert.equal(inquiry.data.phone, '')
  assert.equal(storage.size, 0)
  assert.equal(loginCount, 0)
  const home = page('home')
  home.onShow()
  await flush()
  const wb = page('employee-workbench')
  await flush()
  assert.equal(wb.data.src, '')
  assert.equal(home.data.employeeBound, false)
  const bind = page('employee-bind', { scene: 'b'.repeat(32) })
  await bind.loadPreview()
  decision = bind.agree()
  permission.fail()
  await decision
  assert.equal(bind.data.state, 'consent')
  assert.equal(loginCount, 0)
  assert.equal(requests.filter(r => r.url.includes('/miniapp/')).length, 0)
  decision = bind.agree()
  permission.success()
  await decision
  assert.equal(bind.data.state, 'ready')
  await bind.submit({ detail: { value: { password: 'mock' } } })
  assert.equal(bind.data.state, 'success')
  assert.equal(employeeAllowed(), true)
  assert.deepEqual([...storage.values()], [VERSION])
  bound = true
  home.onShow()
  await flush()
  assert.equal(home.data.employeeBound, true)
  await wb.enter()
  assert.ok(wb.data.src.includes('workbench.html#ticket='))
  const prefs = page('legal', { doc: 'privacy', settings: '1' })
  prefs.onShow()
  await prefs.changeEmployeeCheck()
  assert.equal(employeeAllowed(), false)
  const count = loginCount
  home.onShow()
  await flush()
  assert.equal(home.data.employeeBound, false)
  assert.equal(loginCount, count)
  decision = prefs.changeEmployeeCheck()
  permission.success()
  await decision
  assert.equal(employeeAllowed(), true)
  bound = false
  home.onShow()
  await flush()
  assert.equal(home.data.employeeBound, false)
  assert.equal(employeeAllowed(), false)
  console.log('PASS consent, refusal, clearing, submit, retry, version and employee authorization')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
