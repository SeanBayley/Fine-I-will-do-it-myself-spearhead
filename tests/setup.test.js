'use strict';
const assert = require('node:assert/strict');
const { after, afterEach, before, beforeEach, test } = require('node:test');
const { launch } = require('./helpers/browser');
const manifest = require('../data/manifest.json');

let browser;
let page;
before(async () => {
    browser = await launch();
    page = browser.page;
});
after(() => browser?.close());
beforeEach(() => browser.reset());
afterEach(() => assert.deepEqual(page.errors, [], 'the page threw an error'));

async function chooseArmy(faction, spearhead = 1) {
    await page.waitVisible('.faction-card');
    await page.click(`.faction-card.theme-${faction}`);
    if (await page.visible('.spearhead-option')) await page.click(`.spearhead-option:nth-child(${spearhead})`);
}

async function chooseRules() {
    await page.waitVisible('#enhancement-selection input');
    await page.click('#regiment-ability-selection input');
    await page.click('#enhancement-selection input');
    await page.click('#faction-rules-continue');
}

async function openTwoPlayerSetup() {
    await page.goto('match-setup.html');
    await page.run(() => document.querySelector('input[name="ruleset"][value="fire-and-jade"]').click());
    await page.click('#ruleset-continue-btn');
}

test('the home page offers every faction', async () => {
    await page.goto('index.html');
    await page.waitVisible('.faction-card');
    assert.deepEqual(await page.texts('.faction-card'), manifest.factions.map((faction) => faction.name));
});

test('choosing an army on the home page opens it in solo', async () => {
    await page.goto('index.html');
    await chooseArmy('fyreslayers');
    await chooseRules();
    await page.waitVisible('#unit-cards-container .unit-card');
    assert.equal(await page.text('#faction-name-header'), 'Fyreslayers — Saga Axeband');
});

test('two-player setup carries both armies into the match', async () => {
    await openTwoPlayerSetup();
    await chooseArmy('fyreslayers');
    await chooseRules();
    assert.match(await page.text('#setup-side-title'), /^Side B/);
    await chooseArmy('nighthaunt');
    await chooseRules();
    await page.waitVisible('#start-match-btn');
    assert.match(await page.text('#side-name-A'), /^Fyreslayers/);
    assert.match(await page.text('#side-name-B'), /^Nighthaunt/);
});

test('going back to Side A keeps its choices', async () => {
    await openTwoPlayerSetup();
    await chooseArmy('fyreslayers');
    await chooseRules();
    await page.click('.setup-step[data-step="A"]');
    await page.waitVisible('#faction-rules-continue');
    assert.deepEqual(await page.texts('.faction-card.selected'), ['Fyreslayers']);
    assert.equal(await page.run(() => document.querySelectorAll('.rule-box input:checked').length), 2);
});

for (const [name, open] of [
    ['the home page', () => page.goto('index.html')],
    ['two-player setup', openTwoPlayerSetup]
]) {
    test(`a slow first choice does not replace the army chosen after it on ${name}`, async () => {
        browser.delays.set('/data/fyreslayers_saga-axeband.json', 500);
        await open();
        await chooseArmy('fyreslayers');
        await chooseArmy('nighthaunt');
        await new Promise((resolve) => setTimeout(resolve, 900));
        assert.match(await page.text('#faction-rules-heading'), /Nighthaunt/);
        assert.equal(await page.run(() => document.body.className), 'nighthaunt');
    });
}
