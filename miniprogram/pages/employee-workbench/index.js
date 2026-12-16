const employee = require('../../utils/employee')
const { employeeAllowed } = require('../../utils/consent')

Page({
  data: { src: '', error: '' },
  onLoad() {
    employee.hideSharing()
    this.enter()
  },
  onUnload() { this.closed = true },

  async enter() {
    if (this.pending) return
    this.pending = true
    this.setData({ src: '', error: '', needsConsent: false })
    try {
      const src = await employee.workbenchUrl()
      if (!this.closed) this.setData({ src })
    } catch (error) {
      if (!this.closed) this.setData({ error: error.message, needsConsent: !employeeAllowed() })
    } finally {
      this.pending = false
    }
  },

  onWebError() {
    this.setData({ src: '', error: '工作台加载失败，请检查网络或联系管理员检查网页业务域名' })
  },
  home() { wx.switchTab({ url: '/pages/home/index' }) },
})
