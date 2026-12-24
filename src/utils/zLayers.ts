/**
 * 全局浮层层级表。
 *
 * 历史上各处浮层散落硬编码 z-index（50 / 9999 / 99999 / 100000 / 1000000），
 * 已经造成过"大图预览被卷宗详情弹窗遮挡"、"Toast 被弹窗遮罩盖死"、
 * "弹窗内下拉与嵌套确认框靠 DOM 顺序拼运气"等回归。
 * 新增浮层请复用这里的命名层级，不要直接写魔数。
 */
export const Z_LAYER = {
  /** 用户端全屏业务弹窗（登录、极速身份校准、绝密封缄、3D 卡工作室等）。 */
  userModal: 99999,
  /** 需要盖在普通业务弹窗之上的全屏浮层（如独立排行榜 / 回声放映）。 */
  overlay: 100000,
  /** 管理端固定侧栏。 */
  adminSidebar: 20,
  /** 管理端吸顶栏。 */
  adminHeader: 30,
  /** 管理端常规业务弹窗（Dialog）。 */
  adminDialog: 1000,
  /** 管理端侧边抽屉（Sheet），略高于常规弹窗便于随时呼出设置。 */
  adminSheet: 1050,
  /** 管理端嵌套确认框、二次告警等临界弹窗（高于常规 Dialog / Sheet）。 */
  adminCritical: 100000,
  /** 管理端浮动菜单（Select / Popover / DropdownMenu / Tooltip），需高于弹窗与确认框。 */
  adminPopover: 100100,
  /** 管理端全局 Toast 通知：必须高于所有业务弹窗与下拉层，但不盖住全屏大图预览。 */
  adminToast: 200000,
  /** 管理端全屏大图预览：必须高于一切业务弹窗、通知与顶部导航。 */
  adminLightbox: 1000000,
  /** Lightbox 自身控件（关闭按钮），需高于其容器。 */
  adminLightboxControl: 1000001,
} as const;
