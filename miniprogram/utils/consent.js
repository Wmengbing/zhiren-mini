// 咨询授权仅限当前表单。员工自动核验单独授权，设备上只记住已同意的版本。
const VERSION = '2026-12-16'
const employeeKey = 'zhiren.employeeConsent'

// 只从用户明确同意的操作发起。若微信平台另需授权，等待其成功回调后再开放输入。
function authorizePrivacy() {
  return new Promise((resolve, reject) => {
    if (typeof wx.requirePrivacyAuthorize !== 'function') {
      return reject(new Error('请更新微信后再授权，您仍可浏览官网'))
    }
    wx.requirePrivacyAuthorize({
      success: resolve,
      fail: () => reject(new Error('未完成微信隐私授权，您仍可浏览官网')),
    })
  })
}

function employeeAllowed() {
  try { return wx.getStorageSync(employeeKey) === VERSION } catch (_) { return false }
}

function setEmployeeAllowed(allowed) {
  try {
    if (allowed) wx.setStorageSync(employeeKey, VERSION)
    else wx.removeStorageSync(employeeKey)
    return employeeAllowed() === allowed
  } catch (_) { return false }
}

module.exports = { VERSION, employeeAllowed, setEmployeeAllowed, authorizePrivacy }
