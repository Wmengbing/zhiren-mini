const employee = require('../../utils/employee')
const { authorizePrivacy } = require('../../utils/consent')

Page({
  data: { state: 'consent', name: '', timeLeft: '', error: '', retryable: false, authorizing: false },

  onLoad(options = {}) {
    employee.hideSharing()
    this.scene = employee.readScene(options.scene)
    if (!this.scene) this.showError('请扫描管理员为本人生成的微信绑定码')
  },

  async agree() {
    if (this.data.state !== 'consent' || this.data.authorizing) return
    this.setData({ authorizing: true, error: '' })
    try {
      await authorizePrivacy()
      if (this.closed) return
      this.agreed = true
      await this.loadPreview()
    } catch (error) {
      if (!this.closed) this.setData({ error: error.message })
    } finally {
      if (!this.closed) this.setData({ authorizing: false })
    }
  },

  onShow() {
    this.visible = true
    if (this.data.state === 'ready') this.startClock()
  },
  onHide() {
    this.visible = false
    clearInterval(this.timer)
  },
  onUnload() {
    this.closed = true
    clearInterval(this.timer)
    this.scene = ''
  },

  async loadPreview() {
    if (!this.scene) return this.showError('请扫描管理员为本人生成的微信绑定码')
    if (!this.agreed || this.loading) return
    this.loading = true
    this.setData({ state: 'loading', error: '' })
    try {
      const info = await employee.preview(this.scene)
      if (this.closed) return
      this.deadline = Date.now() + Number(info.remaining) * 1000
      this.setData({ state: 'ready', name: info.name })
      if (this.visible) this.startClock()
    } catch (error) {
      if (!this.closed) this.showError(error.message, !/失效|已停用/.test(error.message))
    } finally {
      this.loading = false
    }
  },

  startClock() {
    clearInterval(this.timer)
    const tick = () => {
      const seconds = Math.ceil((this.deadline - Date.now()) / 1000)
      if (seconds <= 0) return this.showError('绑定码已过期，请联系管理员重新生成')
      const two = n => ('0' + n).slice(-2)
      this.setData({ timeLeft: two(Math.floor(seconds / 60)) + ':' + two(seconds % 60) })
    }
    this.timer = setInterval(tick, 1000)
    tick()
  },

  showError(error, retryable = false) {
    clearInterval(this.timer)
    this.setData({ state: 'error', name: '', error, retryable })
  },

  async submit(event) {
    if (!this.agreed || this.data.state !== 'ready') return
    if (Date.now() >= this.deadline) return this.showError('绑定码已过期，请联系管理员重新生成')
    // 只从本次表单取密码，不放入页面 data、路由或本地缓存。
    const password = event.detail.value.password
    if (!password || !password.trim()) return this.setData({ error: '请输入本人 MES 登录密码' })
    clearInterval(this.timer)
    this.setData({ state: 'submitting', error: '' })
    try {
      const remembered = await employee.bind(this.scene, password)
      if (this.closed) return
      this.scene = ''
      this.setData({ state: 'success', remembered })
    } catch (error) {
      if (this.closed) return
      if (/失效|过多|已停用|已绑定其他/.test(error.message)) return this.showError(error.message)
      this.setData({ state: 'ready', error: error.message })
      if (this.visible) this.startClock()
    }
  },

  openWorkbench() { wx.redirectTo({ url: '/pages/employee-workbench/index' }) },
  home() { wx.switchTab({ url: '/pages/home/index' }) },
})
