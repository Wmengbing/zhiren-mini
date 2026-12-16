// Production uses the company domain; config.local.js can override either environment.
let local = {}
try { local = require('./config.local') } catch (_) {}
const version = wx.getAccountInfoSync().miniProgram.envVersion
const production = version === 'release' || version === 'trial'
const base = production ? (local.productionApiBase || 'https://zhirencasting.cc') : (local.developmentApiBase || 'http://127.0.0.1:18081')
const normalized = String(base || '').replace(/\/+$/, '')
const valid = !production || /^https:\/\/(?!localhost(?:[:/]|$)|127\.|0\.0\.0\.0)[^/\s]+$/i.test(normalized)
// 仅在开发者工具中允许使用已配置到本机的 phpStudy 站点。真机始终走公司 HTTPS 域名。
const localMes = version === 'develop' && local.mesDevtoolsBase === 'http://www.mes.com'
  && typeof wx.getDeviceInfo === 'function' && wx.getDeviceInfo().platform === 'devtools'
const mesBase = localMes ? local.mesDevtoolsBase : 'https://mes.zhirencasting.cc'
module.exports = { apiBase: valid ? normalized : '', production, mesBase }
