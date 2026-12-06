// Entry point of the parsers: works out which lockfile format each dropped file is and
// dispatches to the matching parser. package.json is optional extra input (exact direct
// and dev dependencies for formats that don't record them).
//
// Every parser returns the same frozen graph (see ./finalize.js for its shape).
import { tr } from '../../shared/i18n.js';
import { parseBun } from './bun.js';
import { parseLockObject } from './npm.js';
import { parseYarn } from './yarn.js';
import { parsePnpm } from './pnpm.js';

export { parseLockObject } from './npm.js';
export { transferList } from './finalize.js';

/** files: [{ name, text }] → graph. Throws a readable, localised Error for unusable input. */

export function detectAndParse(files) {
  let lock = null, pkgJson = null, yarnText = null, lockName = '';
  for (const f of files) {
    const t = f.text.replace(/^﻿/, '');
    if (/(^|\/)bun\.lockb$/.test(f.name) || t.startsWith('#!/usr/bin/env bun')) {
      throw new Error(`${f.name}: ${tr('bun.lockb là file nhị phân — chạy "bun install --save-text-lockfile" để tạo bun.lock dạng văn bản rồi thả file đó vào.', 'bun.lockb is binary — run "bun install --save-text-lockfile" to produce a text bun.lock and drop that instead.')}`);
    }
    if (/(^|\/)bun\.lock$/.test(f.name) || /^\s*\{\s*"lockfileVersion"\s*:\s*\d+\s*,\s*(?:"configVersion"\s*:\s*\d+\s*,\s*)?"workspaces"\s*:/.test(t)) {
      return parseBun(t, f.name);
    }
    if (t.trimStart().startsWith('{')) {
      let j;
      try { j = JSON.parse(t); } catch (e) { throw new Error(`${f.name}: ${tr('JSON không hợp lệ', 'invalid JSON')} (${e.message})`); }
      if (j && j.lockfileVersion != null) { lock = j; lockName = f.name; }
      else if (j && (j.dependencies || j.devDependencies || j.name)) pkgJson = j;
      else throw new Error(`${f.name}: ${tr('không phải package-lock.json hay package.json', 'not a package-lock.json or package.json')}`);
    } else if (/^lockfileVersion:/m.test(t) && !/^__metadata:/m.test(t)) {
      return parsePnpm(t, f.name);
    } else if (/^# yarn lockfile v1|^__metadata:|^"?[^\s#][^\n]*@[^\n]*:\s*$/m.test(t)) {
      yarnText = t; lockName = f.name;
    } else {
      throw new Error(`${f.name}: ${tr('không nhận diện được định dạng lockfile', 'unrecognised lockfile format')}`);
    }
  }
  if (lock) return parseLockObject(lock, pkgJson, lockName);
  if (yarnText) return parseYarn(yarnText, pkgJson, lockName);
  if (pkgJson) throw new Error(tr('Cần thêm package-lock.json, yarn.lock hoặc pnpm-lock.yaml — package.json chỉ dùng để bổ sung thông tin.', 'Add a package-lock.json, yarn.lock or pnpm-lock.yaml — package.json only adds extra information.'));
  throw new Error(tr('Không có file nào được nhận diện.', 'No file was recognised.'));
}
