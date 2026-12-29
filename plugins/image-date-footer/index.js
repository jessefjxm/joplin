// Joplin plugin: image date footer (方案 A).
// A Markdown-It content script wraps rendered images with a small metadata
// bar. The date/source are derived from the resource title; the note body and
// image files are never modified.

joplin.plugins.register({
	onStart: async function() {
		await joplin.contentScripts.register(
			'markdownItPlugin',
			'imageDateFooter',
			'./markdownItPlugin.js'
		);
	},
});
