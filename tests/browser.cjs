'use strict';
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require('playwright');

let browser;
before(async () => {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-unsafe-swiftshader', '--mute-audio']
  });
});
after(async () => { await browser?.close(); });

async function game(t, width = 1280, height = 720, touch = false) {
  const page = await browser.newPage({viewport: {width, height},
    hasTouch:touch, isMobile:touch, deviceScaleFactor:touch?2:1});
  const errors = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
  await page.waitForFunction(() => window.__api);
  await page.evaluate(() => {
    // Keep test seeding separate from the playable game.
    window.randomFor = seed => () =>
      ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  });
  return page;
}

module.exports = {test, assert, game};
