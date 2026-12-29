// Evaluate the patched commandAttachFileToBody from the built bundle with mock
// dependencies, to verify the markdown/rich-text spacing logic without opening
// the desktop app.
import fs from 'node:fs';
import vm from 'node:vm';

const bundle = fs.readFileSync('D:/工作综合区/joplin-migration/work/app-3.7.27-trailing-src/main-html.bundle.js', 'utf8');
const start = bundle.indexOf('async function hIi(e,t=null,n=null){');
const end = bundle.indexOf('function j6l(e)', start);
if (start < 0 || end < 0) throw new Error('function not found');
let fnCode = bundle.slice(start, end);
const exportMarker = 'o(hIi,"commandAttachFileToBody");';
if (fnCode.endsWith(exportMarker)) fnCode = fnCode.slice(0, -exportMarker.length);

const makeSandbox = () => {
	let counter = 0;
	const sandbox = {
		Rmn: { MarkupLanguage: { Markdown: 1 } },
		Z$: { default: { value: () => 'alwaysResize' } },
		J$: { info: () => {}, error: (e) => { throw e; } },
		dIi: { default: () => ({ showOpenDialog: async () => [], showErrorMessageBox: (m) => { throw new Error(m); } }) },
		pIi: { getCollatorLocale: () => 'en', getCollator: () => ({ compare: (a, b) => a.localeCompare(b) }) },
		Dj: {
			default: {
				attachFileToNoteBody: async (body, filePath, position, options) => {
					const name = filePath.split('/').pop();
					const tag = `![${name}](:/res${++counter})`;
					const prefix = options.resourcePrefix || '';
					const suffix = options.resourceSuffix || '';
					return body.substring(0, position) + prefix + tag + suffix + body.substring(position);
				},
			},
		},
	};
	vm.createContext(sandbox);
	vm.runInContext(fnCode + '\nthis.__hIi = hIi;', sandbox);
	return sandbox;
};

const run = async (body, files, options) => {
	const s = makeSandbox();
	return await s.__hIi(body, files, options);
};

const files = ['/tmp/a.jpg', '/tmp/b.png', '/tmp/c.webp'];

console.log('--- markdown insert at start ---');
console.log(JSON.stringify(await run('# Heading', files, { position: 0 })));
console.log('--- markdown insert at end ---');
console.log(JSON.stringify(await run('text', files, { position: 4 })));
console.log('--- markdown insert after blank line ---');
console.log(JSON.stringify(await run('text\n\nmore', files, { position: 5 })));
console.log('--- markdown insert before existing blank line ---');
console.log(JSON.stringify(await run('head\n\ntail', files, { position: 5 })));
console.log('--- rich text (TinyMCE) ---');
console.log(JSON.stringify(await run('', files, { richTextImageSpacing: true })));
console.log('--- single image markdown ---');
console.log(JSON.stringify(await run('text', ['/tmp/a.jpg'], { position: 4 })));
console.log('--- single image rich ---');
console.log(JSON.stringify(await run('', ['/tmp/a.jpg'], { richTextImageSpacing: true })));
console.log('--- non-image files (old behaviour) ---');
console.log(JSON.stringify(await run('text', ['/tmp/a.pdf', '/tmp/b.pdf'], { position: 4 })));
