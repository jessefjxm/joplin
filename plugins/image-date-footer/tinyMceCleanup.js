// Keeps the Rich Text (TinyMCE) editor healthy around image-date wrappers:
//  - removes a wrapper whose <img> has been deleted;
//  - moves text typed/pasted inside a wrapper out into a normal paragraph
//    before/after the image, so the text never becomes part of the footer style.
//
// The script is loaded through the MarkdownIt content-script assets list;
// TinyMCE loads application/javascript assets into its content iframe. It is
// harmless when loaded in the Markdown viewer (no matching wrappers).
(function() {
	'use strict';

	var WRAPPER_SELECTOR = '.joplin-image-date-frame';
	var BLOCK_SELECTOR = 'p,div,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,pre';
	var composing = false;

	function isInsideWrapper(node) {
		return !!(node && node.closest && node.closest(WRAPPER_SELECTOR));
	}

	function hasDirectImage(wrapper) {
		for (var i = 0; i < wrapper.children.length; i++) {
			if (wrapper.children[i].tagName === 'IMG') return true;
		}
		return false;
	}

	function isMeaningfulNode(node) {
		if (node.nodeType === 3) return node.nodeValue.replace(/\u00a0/g, ' ').trim() !== '';
		if (node.nodeType === 1) return node.tagName !== 'BR';
		return false;
	}

	function isEmptyParagraph(node) {
		if (!node || node.nodeType !== 1 || node.tagName !== 'P') return false;
		if (node.hasAttribute('data-joplin-trailing-sentinel')) return false;
		if (node.querySelector('img,' + WRAPPER_SELECTOR)) return false;
		return node.textContent.replace(/\u00a0/g, ' ').trim() === '';
	}

	function clearNode(node) {
		while (node.firstChild) node.removeChild(node.firstChild);
	}

	function insertBeforeBlock(block) {
		var prev = block.previousElementSibling;
		if (isEmptyParagraph(prev)) {
			clearNode(prev);
			return prev;
		}
		var p = document.createElement('p');
		block.parentNode.insertBefore(p, block);
		return p;
	}

	function insertAfterBlock(block) {
		var p = document.createElement('p');
		block.parentNode.insertBefore(p, block.nextSibling);
		return p;
	}

	function restoreCaret(container) {
		try {
			var range = document.createRange();
			range.selectNodeContents(container);
			range.collapse(false);
			var selection = window.getSelection();
			if (selection) {
				selection.removeAllRanges();
				selection.addRange(range);
			}
		} catch (error) {
			// ignore
		}
		// Keep TinyMCE's own selection model in sync too.
		try {
			var editor = window.parent && window.parent.tinymce ? window.parent.tinymce.activeEditor : null;
			if (editor && editor.dom && editor.dom.doc === document) {
				var rng = editor.dom.createRng();
				rng.selectNodeContents(container);
				rng.collapse(false);
				editor.selection.setRng(rng);
				if (editor.nodeChanged) editor.nodeChanged();
			}
		} catch (error) {
			// parent tinymce is not available (e.g. viewer), DOM selection is enough
		}
	}

	function moveWrapperContent(wrapper) {
		var before = [];
		var after = [];
		var seenImage = false;
		for (var i = 0; i < wrapper.childNodes.length; i++) {
			var child = wrapper.childNodes[i];
			if (child.nodeType === 1 && child.tagName === 'IMG') {
				seenImage = true;
				continue;
			}
			if (!isMeaningfulNode(child)) {
				// Drop stray whitespace / bogus <br> left inside the wrapper.
				if (child.nodeType === 3 || (child.nodeType === 1 && child.tagName === 'BR')) {
					wrapper.removeChild(child);
					i--;
				}
				continue;
			}
			(seenImage ? after : before).push(child);
		}
		if (!before.length && !after.length) return;

		var block = wrapper.closest(BLOCK_SELECTOR) || wrapper;
		var selection = window.getSelection();
		var caretInside = false;
		if (selection && selection.rangeCount) {
			var range = selection.getRangeAt(0);
			caretInside = wrapper.contains(range.startContainer) && wrapper.contains(range.endContainer);
		}

		var movedContainer = null;
		if (before.length) {
			var beforeContainer = insertBeforeBlock(block);
			for (var b = 0; b < before.length; b++) beforeContainer.appendChild(before[b]);
			movedContainer = beforeContainer;
		}
		if (after.length) {
			var afterContainer = insertAfterBlock(block);
			for (var a = 0; a < after.length; a++) afterContainer.appendChild(after[a]);
			movedContainer = afterContainer;
		}
		if (caretInside && movedContainer) restoreCaret(movedContainer);
	}

	function cleanup() {
		if (composing) return;
		var wrappers = document.querySelectorAll(WRAPPER_SELECTOR);
		for (var i = wrappers.length - 1; i >= 0; i--) {
			var wrapper = wrappers[i];
			if (!hasDirectImage(wrapper)) {
				wrapper.remove();
				continue;
			}
			moveWrapperContent(wrapper);
		}
	}

	function init() {
		if (!document.body) return;
		cleanup();

		var timer = null;
		function schedule() {
			if (timer !== null) return;
			timer = setTimeout(function() {
				timer = null;
				cleanup();
			}, 0);
		}

		document.addEventListener('compositionstart', function() { composing = true; }, true);
		document.addEventListener('compositionend', function() {
			composing = false;
			schedule();
		}, true);

		if (typeof MutationObserver === 'undefined') return;
		var observer = new MutationObserver(function(mutations) {
			for (var i = 0; i < mutations.length; i++) {
				var mutation = mutations[i];
				if (mutation.type !== 'childList') continue;
				var target = mutation.target;
				if (isInsideWrapper(target)) {
					schedule();
					return;
				}
				for (var j = 0; j < mutation.removedNodes.length; j++) {
					if (isInsideWrapper(mutation.removedNodes[j])) {
						schedule();
						return;
					}
				}
			}
		});
		observer.observe(document.body, { childList: true, subtree: true });
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
