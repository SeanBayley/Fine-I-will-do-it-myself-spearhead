'use strict';
// Slow, so it has its own file: test files run side by side.
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { launch } = require('./helpers/browser');
const { openSolo } = require('./helpers/games');
const manifest = require('../data/manifest.json');

let browser;
let page;
before(async () => {
    browser = await launch();
    page = browser.page;
    await page.skipImages();
});
after(() => browser?.close());

test('every army opens in solo with each of its enhancements', { timeout: 300000 }, async () => {
    for (const { dataFile } of manifest.factions.flatMap((faction) => faction.spearheads)) {
        const army = require(`../${dataFile}`);
        for (const { name } of army.enhancements) {
            await openSolo(page, {
                faction: dataFile.slice('data/'.length, -'.json'.length),
                ability: army.regimentAbilities[0].name,
                enhancement: name
            });
            assert.equal((await page.texts('#unit-cards-container .unit-card')).length, army.units.length, dataFile);
            const shown = await page.run(
                (text) => [...document.querySelectorAll('.ability-name')].some((el) => el.textContent.startsWith(text)),
                name
            );
            assert.ok(shown, `${dataFile}: ${name} is not shown anywhere`);
            assert.deepEqual(page.errors, [], dataFile);
        }
    }
});
