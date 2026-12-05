function enableShareMenu() {
  if (typeof wx.showShareMenu === 'function') {
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
  }
}

module.exports = { enableShareMenu }
