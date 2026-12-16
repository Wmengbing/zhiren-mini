const { enableShareMenu } = require('../../utils/share')
const { VERSION, employeeAllowed, setEmployeeAllowed } = require('../../utils/consent')
const { enableEmployeeCheck } = require('../../utils/employee')

Page({
  data: { version: VERSION, privacy: false, employeeEnabled: false, busy: false, notice: '' },
  onLoad(options = {}) {
    const privacy = options.doc === 'privacy'
    this.setData({ privacy, settings: options.settings === '1', title: privacy ? '隐私政策' : '用户服务协议' })
    wx.setNavigationBarTitle({ title: this.data.title })
    enableShareMenu()
  },
  onShow() {
    if (this.data.privacy) this.setData({ employeeEnabled: employeeAllowed() })
  },
  onShareTimeline() {
    return { title: this.data.title + ' · 志人制造', query: 'doc=' + (this.data.privacy ? 'privacy' : 'terms') }
  },
  onShareAppMessage() {
    const share = this.onShareTimeline()
    return { title: share.title, path: '/pages/legal/index?' + share.query }
  },
  async changeEmployeeCheck() {
    if (!this.data.privacy || !this.data.settings || this.data.busy) return
    this.setData({ busy: true, notice: '' })
    try {
      if (this.data.employeeEnabled) {
        if (!setEmployeeAllowed(false)) throw new Error('关闭失败，请重试')
        this.setData({ notice: '已关闭本机自动核验。如需解绑，请联系公司管理员。' })
      } else {
        await enableEmployeeCheck()
        this.setData({ notice: '核验成功，返回首页即可使用员工工作台。' })
      }
    } catch (error) {
      this.setData({ notice: error.message })
    } finally {
      this.setData({ busy: false, employeeEnabled: employeeAllowed() })
    }
  },
  back() {
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 })
    else wx.switchTab({ url: '/pages/contact/index' })
  },
})
