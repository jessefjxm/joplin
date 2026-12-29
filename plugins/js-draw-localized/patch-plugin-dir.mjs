// Patch Chinese localization into an extracted Freehand Drawing plugin directory.
// Usage: node patch-plugin-dir.mjs <dir-with-manifest.json>
import fs from 'node:fs';
import path from 'node:path';
import { commonZh, commonZhFunctions, hostExtraZh, coreZhOverrides } from './l10n-data.mjs';

const marker = '/* joplin-plugin-zh-completion v1 */';
const pluginDir = process.argv[2];
if (!pluginDir) throw new Error('Usage: node patch-plugin-dir.mjs <pluginDir>');

const hostExtraDefaults = {
  settingsSectionName: 'Freehand Drawing',
  notSaved: 'Not saved: ',
};

const stringLiteral = (v) => JSON.stringify(v);
const memberLines = (obj, indent = '      ') => Object.entries(obj).map(([key, value]) => {
  const rendered = typeof value === 'function' ? value.toString() : stringLiteral(value);
  return `${indent}${key}: ${rendered}`;
}).join(',\n');

const zhTable = (extra = {}) => {
  const allStrings = { ...commonZh, ...extra };
  return `{\n${marker}\n${memberLines(allStrings)},\n${memberLines(commonZhFunctions)}\n    }`;
};

function patchLocalizationMap(text, extraZh, label) {
  if (text.includes(marker)) {
    console.log(`${label}: already patched`);
    return text;
  }
  const locStart = text.indexOf('var localizations = {');
  if (locStart < 0) throw new Error(`${label}: var localizations not found`);
  const locEnd = text.indexOf('var localization;', locStart);
  const enNeedle = 'en: defaultStrings,';
  const enIndex = text.indexOf(enNeedle, locStart);
  if (enIndex < 0 || (locEnd >= 0 && enIndex > locEnd)) throw new Error(`${label}: en: defaultStrings, not found in localizations`);
  const insertAt = enIndex + enNeedle.length;
  // zhTable() uses 6-space property indentation; in the localization map the
  // object itself sits at 4 spaces ("    zh: {"), so shift every line by 4.
  const block = `\n    zh: ${zhTable(extraZh).split('\n').map((line, i) => (i === 0 ? line : `    ${line}`)).join('\n')},`;
  return text.slice(0, insertAt) + block + text.slice(insertAt);
}

function patchHost(text) {
  if (text.includes(marker)) {
    console.log('host index.js: already patched');
    return text;
  }

  // 1. Add two host-only default strings.
  const dsStart = text.indexOf('var defaultStrings = {');
  const dsEnd = text.indexOf('\n};', dsStart);
  if (dsStart < 0 || dsEnd < 0) throw new Error('host: defaultStrings block not found');
  const defaultLines = Object.entries(hostExtraDefaults)
    .map(([k, v]) => `  ${k}: ${stringLiteral(v)}`).join(',\n');
  text = text.slice(0, dsEnd) + ',\n' + defaultLines + text.slice(dsEnd);

  // 2. Add the zh table to localizations (host-only keys included).
  text = patchLocalizationMap(text, hostExtraZh, 'host');

  // 3. Localize the settings section label and the save-error alert.
  const sectionLabel = 'label: "Freehand Drawing",';
  if (!text.includes(sectionLabel)) throw new Error('host: section label not found');
  text = text.replace(sectionLabel, 'label: localization_default.settingsSectionName,');
  const notSavedAlert = 'alert("Not saved: " + error);';
  if (!text.includes(notSavedAlert)) throw new Error('host: Not saved alert not found');
  text = text.replace(notSavedAlert, 'alert(localization_default.notSaved + error);');
  return text;
}

function patchWebview(text) {
  if (text.includes(marker)) {
    console.log('webview.js: already patched');
    return text;
  }

  // 1. Add zh to the plugin wrapper localization map (save/exit screens,
  //    file picker filter names, etc.).
  text = patchLocalizationMap(text, {}, 'webview wrapper');

  // 2. Complete js-draw's own zh table (hover help texts etc.) by overriding
  //    at the end of localization2, right before it is exported as zh_default.
  const zhDefaultIdx = text.indexOf('var zh_default = localization2;');
  if (zhDefaultIdx < 0) throw new Error('webview: zh_default not found');
  const closeIdx = text.lastIndexOf('\n  };', zhDefaultIdx);
  if (closeIdx < 0) throw new Error('webview: zh table end not found');
  const entries = Object.entries(coreZhOverrides).map(([key, value]) => {
    const rendered = typeof value === 'function' ? value.toString() : stringLiteral(value);
    return `    ${key}: ${rendered}`;
  }).join(',\n');
  const before = text.slice(0, closeIdx);
  const after = text.slice(closeIdx);
  text = before + `,\n\n    ${marker}\n` + entries + after;
  return text;
}

const hostPath = path.join(pluginDir, 'index.js');
const webviewPath = path.join(pluginDir, 'dialog', 'webview', 'webview.js');
for (const [file, patch] of [[hostPath, patchHost], [webviewPath, patchWebview]]) {
  const original = fs.readFileSync(file, 'utf8');
  const patched = patch(original);
  if (patched !== original) {
    fs.writeFileSync(file, patched, 'utf8');
    console.log(`patched: ${file}`);
  }
}
console.log('done');
