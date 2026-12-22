// Joplin plugin: add "打开所在文件夹" to the note list context menu.
// It reveals the right-clicked note in its parent notebook.

const COMMAND_NAME = 'openContainingFolder';
const MENU_VIEW_ID = 'openContainingFolderMenu';
const LABEL = '打开所在文件夹';

function firstNoteIdFromArgs(args) {
	for (const arg of args) {
		if (typeof arg === 'string' && arg) return arg;
		if (Array.isArray(arg) && typeof arg[0] === 'string' && arg[0]) return arg[0];
		if (arg && Array.isArray(arg.noteIds) && typeof arg.noteIds[0] === 'string' && arg.noteIds[0]) {
			return arg.noteIds[0];
		}
	}
	return '';
}

async function revealNote(noteId) {
	if (!noteId) {
		const selected = await joplin.workspace.selectedNoteIds();
		noteId = selected && selected.length ? selected[0] : '';
	}
	if (!noteId) return;

	try {
		// Built-in command: selects the note's parent notebook and the note itself.
		await joplin.commands.execute('openNote', noteId);
	} catch (error) {
		// Fallback for older/newer command implementations: at least open the folder.
		const note = await joplin.data.get(['notes', noteId], { fields: ['id', 'parent_id'] });
		if (!note || !note.parent_id) throw error;
		await joplin.commands.execute('openFolder', note.parent_id);
	}
}

joplin.plugins.register({
	onStart: async function() {
		await joplin.commands.register({
			name: COMMAND_NAME,
			label: LABEL,
			iconName: 'fas fa-folder-open',
			execute: async (...args) => {
				await revealNote(firstNoteIdFromArgs(args));
			},
		});

		await joplin.views.menuItems.create(
			MENU_VIEW_ID,
			COMMAND_NAME,
			'noteListContextMenu',
		);
	},
});
