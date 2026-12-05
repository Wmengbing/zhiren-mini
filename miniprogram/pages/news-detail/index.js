const { request, toastError } = require('../../utils/api')
const { enableShareMenu } = require('../../utils/share')
Page({
  data: { item: null },
  onLoad(options = {}) {
    enableShareMenu()
    this.id = Number(options.id)
    if (!Number.isSafeInteger(this.id) || this.id <= 0) { wx.switchTab({ url: '/pages/news/index' }); return }
    this.load()
  },
  async load() {
    try { const item = await request(`/articles/${this.id}`); this.setData({ item }); wx.setNavigationBarTitle({ title: item.title }) }
    catch (error) { toastError(error) }
  },
  copySource() {
    if (this.data.item?.source_url) wx.setClipboardData({ data: this.data.item.source_url })
  },
  onShareAppMessage() {
    return { title: this.data.item?.title || '志人资讯', path: Number.isSafeInteger(this.id) && this.id > 0 ? `/pages/news-detail/index?id=${this.id}` : '/pages/news/index', imageUrl: this.data.item?.cover_url || undefined }
  },
  onShareTimeline() { return { title: this.data.item?.title || '志人资讯', query: Number.isSafeInteger(this.id) && this.id > 0 ? `id=${this.id}` : '', imageUrl: this.data.item?.cover_url || undefined } },
})
