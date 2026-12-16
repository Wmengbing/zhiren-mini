const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '../../miniprogram')
const flush = () => new Promise(resolve => setImmediate(resolve))

function fixture(name) {
  let page
  const menus = []
  const hidden = []
  const requests = []
  const redirects = []
  const app = { globalData: {} }
  const wx = {
    showShareMenu: options => menus.push(options),
    hideShareMenu: options => hidden.push(options),
    switchTab: options => redirects.push(options.url),
    setNavigationBarTitle() {},
  }
  const shareSandbox = { module: { exports: {} }, wx }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/share.js'), 'utf8'), shareSandbox)
  const employee = { module: { exports: {} }, wx, require: () => ({ mesBase: 'https://mes.zhirencasting.cc' }) }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/employee.js'), 'utf8'), employee)
  const sandbox = {
    wx,
    clearInterval,
    getApp: () => app,
    Page: definition => { page = definition },
    require: name => {
      if (name === '../../utils/share') return shareSandbox.module.exports
      if (name === '../../utils/employee') return employee.module.exports
      if (name === '../../utils/consent') return require('../../miniprogram/utils/consent')
      assert.equal(name, '../../utils/api')
      return {
        request: url => new Promise((resolve, reject) => requests.push({ url, resolve, reject })),
        toastError() {},
      }
    },
  }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'pages', name, 'index.js'), 'utf8'), sandbox)
  page.data = JSON.parse(JSON.stringify(page.data))
  page.setData = values => Object.assign(page.data, values)
  return { page, menus, hidden, requests, redirects, app }
}

async function main() {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'))
  for (const route of config.pages) {
    const name = route.split('/')[1]
    const { page, menus, hidden } = fixture(name)
    page.onLoad({ id: '42' })
    if (name === 'employee-bind' || name === 'employee-workbench') {
      assert.equal(menus.length, 0)
      assert.equal(hidden.length, 1)
      assert.deepEqual(Array.from(hidden[0].menus), ['shareAppMessage', 'shareTimeline'])
      assert.equal(page.onShareAppMessage, undefined)
      assert.equal(page.onShareTimeline, undefined)
      continue
    }
    assert.equal(menus.length, 1, `${name}: share menu is enabled on direct entry`)
    assert.equal(Array.from(menus[0].menus).join(','), 'shareAppMessage,shareTimeline')
    assert.equal(typeof page.onShareAppMessage, 'function', `${name}: friend sharing`)
    assert.equal(typeof page.onShareTimeline, 'function', `${name}: timeline sharing`)
    const friend = page.onShareAppMessage()
    assert.ok(friend.title)
    assert.ok(friend.path.startsWith(`/${route}`), `${name}: share opens the current page`)
    assert.ok(page.onShareTimeline().title)
  }

  for (const [name, resource, fallback] of [
    ['product-detail', 'products', '/pages/products/index'],
    ['news-detail', 'articles', '/pages/news/index'],
  ]) {
    const { page, requests } = fixture(name)
    page.onLoad({ id: '42' })
    assert.equal(requests[0].url, `/${resource}/42`)
    assert.equal(page.onShareTimeline().query, 'id=42', 'ID survives sharing before data loads')
    requests[0].resolve({ id: 42, title: '测试铸件与资讯', cover_url: 'https://zhirencasting.cc/uploads/cover.jpg' })
    await flush()
    const friend = page.onShareAppMessage()
    assert.equal(friend.title, '测试铸件与资讯')
    assert.equal(friend.imageUrl, page.data.item.cover_url)
    assert.equal(page.onShareTimeline().imageUrl, friend.imageUrl)
    for (const query of [friend.path.split('?')[1], page.onShareTimeline().query]) {
      const receiver = fixture(name)
      receiver.page.onLoad(Object.fromEntries(new URLSearchParams(query)))
      assert.equal(receiver.requests[0].url, `/${resource}/42`, 'receiver fetches the shared item')
    }
    for (const id of [undefined, 'NaN', '-1', '0', '1.5', 'Infinity']) {
      const invalid = fixture(name)
      invalid.page.onLoad({ id })
      assert.equal(invalid.requests.length, 0, 'invalid IDs are not requested')
      assert.equal(invalid.redirects[0], fallback)
      assert.equal(invalid.page.onShareAppMessage().path, fallback)
    }
  }

  const sender = fixture('products')
  sender.page.setData({ selected: 8, keyword: '阀门 & 管件 + A/B' })
  for (const query of [sender.page.onShareTimeline().query, sender.page.onShareAppMessage().path.split('?')[1]]) {
    const receiver = fixture('products')
    receiver.page.onLoad(Object.fromEntries(new URLSearchParams(query)))
    assert.equal(receiver.page.data.selected, 8)
    assert.equal(receiver.page.data.keyword, sender.page.data.keyword)
    receiver.page.onShow()
    const url = receiver.requests.find(request => request.url.startsWith('/products?')).url
    assert.ok(url.includes('category_id=8'))
    assert.equal(new URLSearchParams(url.split('?')[1]).get('keyword'), sender.page.data.keyword)
  }
  const inquiry = fixture('inquiry').page
  inquiry.onLoad({ product_id: '42', product_name: encodeURIComponent('阀门') })
  inquiry.setData({ name: '客户名字', phone: '13800000000', message: '私人需求', consent: true })
  assert.equal(inquiry.onShareAppMessage().path, '/pages/inquiry/index')
  assert.equal(inquiry.onShareTimeline().query, '', 'form data is not shared')
  console.log('PASS: all page share menus, friend/timeline links, receiver loading, covers, filters, invalid IDs and inquiry privacy.')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
