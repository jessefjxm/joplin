// Joplin plugin: show the text colors used in the current note inside the
// rich-text editor's text-color palette.
//
// The editor UI is in the parent window, so the work is done by panel.js in
// a hidden webview panel (the same approach used by the local folder-children
// plugin). This file only creates that panel.

const PANEL_ID = 'joplinDocColorsPanel';

joplin.plugins.register({
	onStart: async function() {
		const panel = await joplin.views.panels.create(PANEL_ID);
		await joplin.views.panels.setHtml(panel, '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>');
		await joplin.views.panels.addScript(panel, './panel.js');
		await joplin.views.panels.show(panel, false);
	},
});
