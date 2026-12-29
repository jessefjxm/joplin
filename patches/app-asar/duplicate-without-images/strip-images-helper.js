/* joplin-strip-images-from-body v1 */
(function() {
  if (window.__joplinStripImagesFromBody) return;

  const stripImagesFromChunk = (chunk) => chunk
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\[[^\]]*\]/g, '');

  const stripImagesFromLine = (line) => {
    let out = '';
    let index = 0;
    while (index < line.length) {
      const start = line.indexOf('`', index);
      if (start < 0) {
        out += stripImagesFromChunk(line.slice(index));
        break;
      }
      out += stripImagesFromChunk(line.slice(index, start));
      let runEnd = start;
      while (runEnd < line.length && line[runEnd] === '`') runEnd++;
      const run = line.slice(start, runEnd);
      const close = line.indexOf(run, runEnd);
      if (close < 0) {
        out += line.slice(start);
        break;
      }
      out += line.slice(start, close + run.length);
      index = close + run.length;
    }
    return out;
  };

  // Removes <img> tags and Markdown image syntax, while leaving fenced code
  // blocks and inline code spans untouched so code examples survive.
  window.__joplinStripImagesFromBody = (body) => {
    if (!body) return body || '';
    const parts = String(body).split(/(\r?\n)/);
    let fence = null;
    let out = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i % 2 === 1) {
        out += part;
        continue;
      }
      const fenceMatch = part.match(/^\s{0,3}(`{3,}|~{3,})/);
      if (fence) {
        out += part;
        const closesFence = fenceMatch && fenceMatch[1][0] === fence.char && fenceMatch[1].length >= fence.len &&
          /^\s*$/.test(part.slice(part.indexOf(fenceMatch[1]) + fenceMatch[1].length));
        if (closesFence) fence = null;
        continue;
      }
      if (fenceMatch) {
        fence = { char: fenceMatch[1][0], len: fenceMatch[1].length };
        out += part;
        continue;
      }
      out += stripImagesFromLine(part);
    }
    return out;
  };
})();
