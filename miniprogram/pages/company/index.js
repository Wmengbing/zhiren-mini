const { request, toastError } = require('../../utils/api')
const { enableShareMenu } = require('../../utils/share')
Page({
  data: { settings: {}, pages: [], videos: [], expandedPageId: 0, videosOpen: false, activeVideo: 0 },
  onLoad() { enableShareMenu(); this.load() },
  onShareAppMessage() { return { title: '公司简介 · 江西志人不锈钢制品有限公司', path: '/pages/company/index' } },
  onShareTimeline() { return { title: '公司简介 · 江西志人不锈钢制品有限公司' } },
  async load() {
    try { this.setData(await request('/company')) } catch (error) { toastError(error) }
  },
  toggleSection(event) {
    const id = Number(event.currentTarget.dataset.id)
    this.setData({ expandedPageId: this.data.expandedPageId === id ? 0 : id })
  },
  previewPhoto(event) {
    const url = event.currentTarget.dataset.url
    if (url) wx.previewImage({ current: url, urls: [url] })
  },
  toggleVideos() { this.setData({ videosOpen: !this.data.videosOpen }) },
  selectVideo(event) { this.setData({ activeVideo: Number(event.currentTarget.dataset.index) }) },
})
