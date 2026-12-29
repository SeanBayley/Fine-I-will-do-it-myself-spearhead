'use strict';
// Slow, so it has its own file: test files run side by side.
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { launch } = require('./helpers/browser');
const { openMatch } = require('./helpers/games');
const manifest = require('../data/manifest.json');

let browser;
let page;
before(async () => {
    browser = await launch();
    page = browser.page;
    await page.skipImages();
});
after(() => browser?.close());

test('every army opens in a two-player match', { timeout: 300000 }, async () => {
    const files = manifest.factions.flatMap((faction) => faction.spearheads.map((spearhead) => spearhead.dataFile));
    const side = (file) => {
        const army = require(`../${file}`);
        return {
            faction: file.slice('data/'.length, -'.json'.length),
            ability: army.regimentAbilities.at(-1).name,
            enhancement: army.enhancements.at(-1).name
        };
    };
    for (let i = 0; i < files.length; i += 2) {
        const pair = [files[i], files[i + 1] || files[0]];
        await openMatch(page, { sideA: side(pair[0]), sideB: side(pair[1]) });
        for (const [index, id] of ['A', 'B'].entries()) {
            const units = await page.texts(`#side-units-${id} .unit-card h3`);
            assert.deepEqual(units, require(`../${pair[index]}`).units.map((unit) => unit.name));
        }
        assert.deepEqual(page.errors, [], pair.join(' v '));
    }
});
