// Removes image-date footer wrappers whose <img> has been deleted from the
// Rich Text (TinyMCE) editor. Without this, deleting an image leaves the
// wrapper span behind, and its CSS ::before/::after metadata stays visible.
//
// This script is loaded through the MarkdownIt content-script assets list;
// TinyMCE loads application/javascript assets into its content iframe. It is
// harmless when loaded in the Markdown viewer (no matching wrappers).
(function() {
	'use strict';

	var WRAPPER_SELECTOR = '.joplin-image-date-frame';

	function cleanup() {
		var wrappers = document.querySelectorAll(WRAPPER_SELECTOR);
		for (var i = wrappers.length - 1; i >= 0; i--) {
			var wrapper = wrappers[i];
			var hasImage = false;
			for (var j = 0; j < wrapper.children.length; j++) {
				if (wrapper.children[j].tagName === 'IMG') {
					hasImage = true;
					break;
				}
			}
			if (!hasImage) wrapper.remove();
		}
	}

	function init() {
		cleanup();
		if (!document.body || typeof MutationObserver === 'undefined') return;

		var timer = null;
		function schedule() {
			if (timer !== null) return;
			timer = setTimeout(function() {
				timer = null;
				cleanup();
			}, 0);
		}

		var observer = new MutationObserver(function(mutations) {
			for (var i = 0; i < mutations.length; i++) {
				var mutation = mutations[i];
				if (mutation.type !== 'childList') continue;
				var target = mutation.target;
				if (target && target.nodeType === 1) {
					if (target.closest && target.closest(WRAPPER_SELECTOR)) {
						schedule();
						return;
					}
					for (var j = 0; j < mutation.removedNodes.length; j++) {
						var removed = mutation.removedNodes[j];
						if (removed.nodeType !== 1) continue;
						if ((removed.matches && removed.matches(WRAPPER_SELECTOR)) ||
							(removed.closest && removed.closest(WRAPPER_SELECTOR))) {
							schedule();
							return;
						}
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
