const { request, toastError } = require('../../utils/api')
const { enableShareMenu } = require('../../utils/share')
const { VERSION, authorizePrivacy } = require('../../utils/consent')

const emptyForm = { name: '', phone: '', message: '', consent: false }
Page({
  data: { productId: 0, productName: '', ...emptyForm, authorizing: false, submitting: false, sent: false },
  onLoad(options = {}) {
    enableShareMenu()
    const productId = Number(options.product_id)
    if (!Number.isSafeInteger(productId) || productId <= 0) return
    let productName = ''
    try { productName = decodeURIComponent(options.product_name || '') } catch (_) {}
    this.setData({ productId, productName })
  },
  // 仅分享咨询入口，不携带用户填写的联系信息和需求。
  onShareAppMessage() { return { title: '合作咨询 · 志人精密铸造', path: '/pages/inquiry/index' } },
  onShareTimeline() { return { title: '合作咨询 · 志人精密铸造', query: '' } },
  async consentChange(event) {
    if (this.data.authorizing || this.data.submitting || this.data.sent) return
    if (!event.detail.value.includes('agree')) return this.setData({ ...emptyForm })
    this.setData({ authorizing: true })
    try {
      await authorizePrivacy()
      this.setData({ consent: true })
    } catch (error) {
      this.setData({ ...emptyForm })
      toastError(error)
    } finally {
      this.setData({ authorizing: false })
    }
  },
  edit(event) {
    if (!this.data.consent || this.data.submitting || this.data.sent) return
    const field = event.currentTarget.dataset.field
    if (['name', 'phone', 'message'].includes(field)) this.setData({ [field]: event.detail.value })
  },
  home() { wx.switchTab({ url: '/pages/home/index' }) },
  async submit() {
    if (this.data.submitting || this.data.sent) return
    if (!this.data.consent) return wx.showToast({ title: '请先阅读并同意两份协议', icon: 'none' })
    const { name, phone, message, productId, consent } = this.data
    if (name.trim().length < 2) return wx.showToast({ title: '请填写称呼', icon: 'none' })
    if (!/^1[3-9]\d{9}$/.test(phone)) return wx.showToast({ title: '请填写有效手机号', icon: 'none' })
    if (message.trim().length < 5) return wx.showToast({ title: '请填写至少 5 个字的需求', icon: 'none' })
    this.setData({ submitting: true })
    try {
      await request('/inquiries', { method: 'POST', data: { name, phone, message, product_id: productId, consent, consent_version: VERSION } })
      this.setData({ ...emptyForm, sent: true })
    } catch (error) { toastError(error) }
    finally { this.setData({ submitting: false }) }
  },
})
