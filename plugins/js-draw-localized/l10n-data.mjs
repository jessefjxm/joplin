// Chinese localization data for the bundled Freehand Drawing (js-draw) plugin.
// Used by patch-plugin-dir.mjs and kept in the workspace so the patch can be
// reapplied after a Joplin update.

export const commonZh = {
  insertDrawing: '插入绘图',
  insertDrawingInNewWindow: '在新窗口中插入绘图',
  restoreFromAutosave: '从自动保存的绘图中恢复',
  deleteAutosave: '删除所有自动保存的绘图',
  noSuchAutosaveExists: '没有自动保存的绘图',
  discardChanges: '放弃更改',
  defaultImageTitle: '手绘图',
  edit: '编辑',
  close: '关闭',
  saveAndClose: '保存并关闭',
  overwriteExisting: '覆盖现有绘图',
  saveAsNewDrawing: '另存为新绘图',
  clickBelowToContinue: '完成！请点击下方继续。',
  discardUnsavedChanges: '放弃未保存的更改？',
  resumeEditing: '继续编辑',
  saveAndResumeEditing: '保存并继续编辑',
  saveChanges: '保存更改',
  exitInstructions: '所有更改已保存！请点击下方退出。',
  settingsPaneDescription: '手绘绘图编辑器的设置。',
  setting__disableFullScreen: '对话框模式',
  setting__disableFullScreenDescription: '启用后，编辑器只会填满 Joplin 窗口的一部分。',
  setting__autosaveIntervalSettingLabel: '自动保存间隔（分钟）',
  setting__autosaveIntervalSettingDescription: '调整创建当前绘图备份的频率。可在命令面板（Ctrl+Shift+P，macOS 上为 Cmd+Shift+P）中搜索“:restore autosave”并点击“从自动保存的绘图中恢复”，以恢复最近的自动保存。若设为 0，则每两分钟自动保存一次。',
  setting__themeLabel: '主题',
  setting__toolbarTypeLabel: '工具栏类型',
  setting__toolbarTypeDescription: '在图片编辑器可用的工具栏界面之间切换。',
  setting__keyboardShortcuts: '键盘快捷键',
  toolbarTypeDefault: '默认',
  toolbarTypeSidebar: '侧边栏',
  toolbarTypeDropdown: '下拉菜单',
  styleMatchJoplin: '与 Joplin 一致',
  styleJsDrawLight: '浅色',
  styleJsDrawDark: '深色',
  images: '图片',
  pdfs: 'PDF 文件',
  allFiles: '所有文件',
};

export const commonZhFunctions = {
  loadLargePdf: (pageCount) => `所选文件是大型 PDF（${pageCount} 页）。加载可能需要一些时间，并会增加当前绘图的大小。是否继续？`,
  notAnEditableImage: (resourceId, resourceType) => `资源 ${resourceId} 不是可编辑的图片，无法编辑类型为 ${resourceType} 的资源。`,
};

export const hostExtraZh = {
  settingsSectionName: '手绘绘图',
  notSaved: '未保存：',
};

// Keys that are absent from js-draw's zh table (they were falling back to
// English) plus corrections to existing typos/translations.
export const coreZhOverrides = {
  // Hover help text
  penDropdown__baseHelpText: '此工具用于绘制形状或徒手线条。',
  penDropdown__colorHelpText: '更改画笔颜色',
  penDropdown__thicknessHelpText: '更改画笔绘制线条的粗细。',
  penDropdown__penTypeHelpText: '更改画笔样式。\n\n可选择“画笔”或“形状”样式。选择“画笔”样式会绘制徒手线条，选择“形状”会绘制形状。',
  penDropdown__autocorrectHelpText: '将近似徒手线条和矩形转换为标准形状。\n\n需在笔画结束时保持画笔静止，才会触发自动更正。',
  penDropdown__stabilizationHelpText: '绘制更平滑的线条。\n\n这也会在鼠标/触控笔与线条之间增加短暂延迟。',
  penDropdown__pressureSensitivityHelpText: '使用触控笔等兼容设备时，根据按压力度更改线条粗细。',
  handDropdown__baseHelpText: '此工具用于滚动、旋转和缩放编辑器。',
  handDropdown__zoomInHelpText: '放大。',
  handDropdown__zoomOutHelpText: '缩小。',
  handDropdown__resetViewHelpText: '将缩放重置为 100% 并重置滚动位置。',
  handDropdown__zoomDisplayHelpText: '显示当前缩放级别。100% 表示按图片实际大小显示。',
  handDropdown__touchPanningHelpText: '启用后，触摸屏手势将移动图片，而不是选择或绘制。',
  handDropdown__lockRotationHelpText: '启用后，禁止触摸手势旋转屏幕。',
  eraserDropdown__baseHelpText: '此工具会擦除光标下的线条、图片和文本。',
  eraserDropdown__thicknessHelpText: '更改橡皮擦的大小。',
  eraserDropdown__fullStrokeEraserHelpText: '处于整笔模式时，会擦除整个形状。\n\n不处于整笔模式时，可以部分擦除形状。',
  selectionDropdown__baseHelpText: '选择内容并操作选区',
  selectionDropdown__resizeToHelpText: '将绘图裁剪为当前所选内容的大小。\n\n如果启用了自动调整大小，将会被禁用。',
  selectionDropdown__deleteHelpText: '擦除所选项目。',
  selectionDropdown__duplicateHelpText: '创建所选项目的副本。',
  selectionDropdown__changeColorHelpText: '更改所选项目的颜色。',
  pageDropdown__baseHelpText: '控制绘图画布的背景颜色、图案和大小。',
  pageDropdown__backgroundColorHelpText: '更改绘图画布的背景颜色。',
  pageDropdown__gridCheckboxHelpText: '启用/禁用背景网格图案。',
  pageDropdown__autoresizeCheckboxHelpText: '选中时，页面会扩展以适应绘图。\n\n未选中时，页面保持可见，可以手动设置其大小。',
  pageDropdown__aboutButtonHelpText: '显示版本、调试及其他信息。',
  colorPickerPipetteHelpText: '从屏幕上选取颜色。',
  colorPickerToggleHelpText: '打开/关闭颜色选择器。',
  // Corrections to existing zh entries
  paste: '粘贴',
  erasedNoElements: '未删除任何内容',
  roundedTipPen: '圆头笔',
  selectPenType: '画笔类型',
  fullStrokeEraser: '整笔橡皮擦',
  selectAllTool: '全选快捷键',
  inputStabilization: '稳定化',
  selectionMenu__duplicate: '创建副本',
  selectedElements: (count) => `已选择 ${count} 个元素`,
  fileInput__andNMoreFiles: (n) => `（还有 ${n} 个）`,
};
