/* 星辰公會：設定資料（畫面用；真正的檢查都在 GAS/星語公會.gs）
   圖片由站長上傳到 assets/guild/（檔名見 assets/guild/圖片清單.md），.webp 或 .png 都可以，放進去就會自動顯示，不用改程式。 */
window.GUILD_DATA = {
  roles: { leader: '會長', vice: '副會長', elder: '長老', member: '一般成員' },
  roleOrder: { leader: 0, vice: 1, elder: 2, member: 3 },
  can: { review: ['leader', 'vice', 'elder'], notice: ['leader', 'vice', 'elder'], invite: ['leader', 'vice', 'elder'], kick: ['leader', 'vice'], edit: ['leader'], role: ['leader'], transfer: ['leader'], dissolve: ['leader'] },
  join: { free: '自由加入', apply: '審核加入', invite: '邀請加入' },
  emblems: 24, frames: 5,
  // 大廳入口：[代號（圖片是 guild-icon-代號）, 名稱, 開放的公會等級, 開發階段（1＝已完成；其他＝製作中）, 需要的權限]
  menu: [['members', '公會成員', 1, 1], ['quest', '公會任務', 2, 2], ['donate', '公會捐獻', 1, 2], ['boss', '公會魔王', 5, 3],
    ['shop', '公會商店', 3, 2], ['pet', '公會守護獸', 4, 4], ['research', '公會研究', 6, 4], ['ranking', '公會排行榜', 1, 1],
    ['treasure', '公會寶箱', 1, 4], ['notice', '公會公告', 1, 1], ['log', '公會紀錄', 1, 1], ['management', '公會管理', 1, 1, 'review']]
};
