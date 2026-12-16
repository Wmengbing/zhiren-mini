const { mesBase } = require('../config')
const { employeeAllowed, setEmployeeAllowed, authorizePrivacy } = require('./consent')
const endpoint = mesBase + '/index.php/mobile/miniapp/'

function loginCode() {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error('微信登录失败，请重新打开小程序'))
    wx.login({
      timeout: 10000,
      success(result) { result.code ? resolve(result.code) : failed() },
      fail: failed,
    })
  })
}

// 只向用户展示可操作的原因。不要输出原始请求、绑定码、临时登录凭证或密码。
function connectionError(error) {
  const detail = String(error && error.errMsg || '')
  if (/not in domain list|not in (?:the )?allowed domains|domain not allowed|合法域名/i.test(detail)) {
    if (mesBase === 'http://www.mes.com') return '开发者工具拦截了本机站点，请检查本地调试配置'
    return '微信未放行员工服务，请重新打开小程序。仍失败请管理员核对当前小程序的 request 合法域名 ' + mesBase
  }
  if (/ssl|tls|certificat|err_cert_|证书/i.test(detail)) {
    return '员工服务的 HTTPS 验证失败，请检查手机时间或联系管理员核对证书'
  }
  if (/timeout|timed[ _]out|超时/i.test(detail)) return '连接员工服务超时，请切换网络后重试'
  if (/dns|name_not_resolved|resolve host|unknown host|域名解析/i.test(detail)) {
    return '无法解析员工服务域名，请切换网络后重试'
  }
  if (/internet_disconnected|network is (?:down|unreachable)|not connected to the internet|网络不可用/i.test(detail)) {
    return '手机网络不可用，请检查微信的联网权限或切换网络后重试'
  }
  if (/connection[ _]refused/i.test(detail)) return '员工服务拒绝连接，请联系管理员检查服务状态'
  if (/connection[ _](?:reset|closed|aborted)|network_changed|interrupted/i.test(detail)) {
    return '与员工服务的连接中断，请切换网络后重试'
  }
  const code = error && (error.errno || error.errCode)
  const suffix = /^-?\d{1,10}$/.test(String(code)) ? '（微信错误码 ' + code + '）' : ''
  return '微信请求员工服务失败，请重新打开小程序后重试' + suffix
}

function post(action, fields) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: endpoint + action + '.html',
      method: 'POST',
      data: Object.keys(fields).map(key => key + '=' + encodeURIComponent(fields[key])).join('&'),
      header: { 'content-type': 'application/x-www-form-urlencoded' },
      timeout: 15000,
      success(res) {
        if (res.statusCode === 404) return reject(new Error('员工服务接口尚未上线，请联系管理员更新 MES'))
        const result = res.data
        if (res.statusCode !== 200 || !result || typeof result.code !== 'number') {
          return reject(new Error('员工服务暂时不可用，请稍后重试'))
        }
        if (result.code !== 0) {
          const msg = typeof result.msg === 'string' ? result.msg : ''
          return reject(new Error(msg || '员工身份验证失败，请重试'))
        }
        resolve(result.data || {})
      },
      fail(error) { reject(new Error(connectionError(error))) },
    })
  })
}

function readScene(value) {
  try {
    const scene = decodeURIComponent(value || '')
    return /^[a-f0-9]{32}$/.test(scene) ? scene : ''
  } catch (_) { return '' }
}

async function preview(scene) {
  const data = await post('preview', { scene })
  if (!data.name || !(data.remaining > 0)) throw new Error('绑定码已失效，请联系管理员重新生成')
  return data
}

async function bind(scene, password) {
  const data = await post('bind', { scene, password, code: await loginCode() })
  if (data.bound !== true) throw new Error('未能确认绑定，请重试')
  return setEmployeeAllowed(true)
}

async function checkBinding() {
  const data = await post('status', { code: await loginCode() })
  if (data.bound !== true) setEmployeeAllowed(false)
  return data.bound === true
}

// 普通访客进入首页不调用 wx.login，也不向 MES 提交身份信息。
async function status() {
  if (!employeeAllowed()) return false
  return (await checkBinding()) && employeeAllowed()
}

async function enableEmployeeCheck() {
  await authorizePrivacy()
  if (!await checkBinding()) throw new Error('当前微信没有已绑定的员工账号')
  if (!setEmployeeAllowed(true)) throw new Error('无法保存授权，请检查微信存储空间')
}

async function workbenchUrl() {
  if (!employeeAllowed()) throw new Error('请先在《隐私政策》文末开启员工身份核验，再返回这里重新进入')
  const data = await post('entry', { code: await loginCode() })
  if (typeof data.ticket !== 'string' || !/^[a-f0-9]{64}$/.test(data.ticket)) {
    throw new Error('访问凭证无效，请重试')
  }
  // 跳转目的地固定，忽略小程序启动参数或服务端返回的其他地址。
  return endpoint + 'workbench.html#ticket=' + data.ticket
}

function hideSharing() {
  if (wx.hideShareMenu) wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
}

module.exports = { readScene, preview, bind, status, workbenchUrl, hideSharing, enableEmployeeCheck }
