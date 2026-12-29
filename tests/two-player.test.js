'use strict';
const assert = require('node:assert/strict');
const { after, afterEach, before, beforeEach, test } = require('node:test');
const { launch } = require('./helpers/browser');
const { PHASES_PER_TURN, matchPhase, openMatch, startMatch } = require('./helpers/games');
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

const SKAVEN = { faction: 'skaven' };
const SERAPHON = { faction: 'seraphon' };

/** Plays the active side's turn and confirms its score. */
async function turn({ primary = [], score = 0, twist = 0, custom = [] } = {}) {
    await matchPhase(page, PHASES_PER_TURN);
    for (const number of primary) await page.click(`#match-primary-${number}`);
    for (const number of custom) await page.click(`#match-custom-tactic-${number}`);
    for (let i = 0; i < score; i += 1) await page.click('#match-battle-tactics-scoring .score-btn');
    for (let i = 0; i < twist; i += 1) await page.click('#match-twist-points-plus');
    await page.click('#match-confirm-scoring-btn');
}
const totals = async () => [await page.text('#score-total-A'), await page.text('#score-total-B')].map(Number);

test('a full match scores both sides, marks the underdog and names the winner', async () => {
    await openMatch(page, { sideA: SKAVEN, sideB: SERAPHON });
    await startMatch(page);
    await turn({ primary: [1, 2], score: 1 });
    await turn({ primary: [1] });
    await page.click('#match-confirm-cards-btn');
    await page.click('#side-a-first-btn');
    assert.deepEqual(await totals(), [3, 1]);
    assert.ok(await page.visible('#underdog-icon-B'));
    assert.equal(await page.visible('#underdog-icon-A'), false);

    // Round 2's rigged twist is worth up to 5
    await turn({ primary: [1], twist: 6 });
    await turn({ score: 2 });
    assert.deepEqual(await totals(), [9, 3]);
    await page.click('#match-confirm-cards-btn');
    await page.click('#side-a-first-btn');

    // Round 3's is scored by both sides once the round ends
    await turn();
    await turn();
    await page.click('#match-end-round-twist-modal .twist-points-btn[data-side="B"][data-dir="1"]');
    await page.click('#match-confirm-end-round-twist-btn');
    await page.click('#match-confirm-cards-btn');
    await page.click('#side-a-first-btn');
    await turn();
    await turn({ primary: [1, 2, 3] });

    assert.ok(await page.visible('#match-game-over-modal'));
    assert.deepEqual([await page.text('#final-score-A'), await page.text('#final-score-B')], ['9', '7']);
    assert.match(await page.text('#match-winner-line'), /^Winner: Skaven/);
});

test('seizing the initiative skips the draw and keeps the hand', async () => {
    await openMatch(page, { sideA: SKAVEN, sideB: SERAPHON });
    await startMatch(page, { cardsB: [4, 5, 6] });
    await turn();
    await turn();
    await page.click('#card-manage-B [data-card-number="5"] .keep-btn');
    await page.click('#match-confirm-cards-btn');
    await page.click('#side-b-first-btn');
    await page.click('#seize-yes-btn');
    assert.equal((await page.texts('.seize-kept-card')).length, 1);
    await page.click('#seize-confirm-btn');
    assert.deepEqual(await page.texts('#side-cards-B .card-number'), ['5']);
    assert.equal((await page.texts('#side-cards-A .card-number')).length, 3);
});

test('City of Ash uses its own tactic deck', async () => {
    await openMatch(page, { ruleset: 'city-of-ash', sideA: SKAVEN, sideB: SERAPHON });
    await startMatch(page, { cardsA: [1, 2, 3] });
    const { battleTactics } = require('../data/city_of_ash_battle_tactics.json');
    const expected = [1, 2, 3].map((number) => battleTactics.find((t) => t.cardNumber === number).name);
    assert.deepEqual(await page.texts('#side-cards-A .card-name'), expected);
});

test('the custom ruleset has no cards and scores ticked tactics', async () => {
    await openMatch(page, { ruleset: 'custom', sideA: SKAVEN, sideB: SERAPHON });
    await startMatch(page);
    assert.equal(await page.visible('#match-cards-row'), false);
    await turn({ primary: [1], custom: [1, 2] });
    await turn();
    assert.deepEqual(await totals(), [3, 0]);
    assert.ok(await page.visible('#match-turn-order'));
});

test("the page takes the active side's colours for every pair of factions", async () => {
    const ids = manifest.factions.map((faction) => faction.factionId);
    for (const [a, b] of [
        ['sylvaneth', 'orruk-warclans_ironjawz-bigmob'],
        ['nighthaunt_slasher-host', 'fyreslayers_saga-axeband']
    ]) {
        await openMatch(page, { sideA: { faction: a }, sideB: { faction: b } });
        await startMatch(page);
        const factionClasses = () =>
            page.run((known) => known.filter((id) => document.body.classList.contains(id)), ids);
        const owner = (name) => [ids.find((id) => name.startsWith(id))];
        assert.deepEqual(await factionClasses(), owner(a));
        await turn();
        assert.deepEqual(await factionClasses(), owner(b));
        await turn();
        await page.click('#match-confirm-cards-btn');
        await page.click('#side-a-first-btn');
        assert.deepEqual(await factionClasses(), owner(a));
    }
});

test('using a command updates the status in the card window', async () => {
    await openMatch(page, { sideA: SKAVEN, sideB: SERAPHON });
    await startMatch(page);
    await page.click('#side-cards-A .match-tactic-slot');
    assert.equal(await page.text('#match-tactic-status'), 'Pending');
    await page.click('#match-use-command-btn');
    assert.equal(await page.text('#match-tactic-status'), 'Used');
    await page.click('#match-close-tactic-btn');
    await matchPhase(page, PHASES_PER_TURN);
    assert.equal((await page.texts('#match-battle-tactics-scoring .score-btn')).length, 2);
});

test('an effect is counted once on the unit it was used on', async () => {
    await openMatch(page, { sideA: { faction: 'sylvaneth', enhancement: 'TREESONG' }, sideB: SKAVEN });
    await startMatch(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('#match-targeting-units-grid .targeting-unit-card');
    assert.deepEqual(await page.texts('.effect-badge'), ['🗡️']);
});

test('using an ability without lasting effects still counts as a use', async () => {
    await openMatch(page, { sideA: { faction: 'cities_fusil_platoon' }, sideB: SKAVEN });
    await startMatch(page);
    await page.click(`#side-units-A [data-ability-name="CAN'T STOP!"]`);
    await page.click('#match-targeting-units-grid .targeting-unit-card');
    assert.ok((await page.texts('#side-units-A .ability-with-button')).includes("CAN'T STOP! (1/1) Used"));
});

test('Shield Bash can pick enemy infantry, cavalry or war machines, but nothing else', async () => {
    await openMatch(page, { sideA: { faction: 'cities_fusil_platoon', enhancement: 'SHIELD BASH' }, sideB: SKAVEN });
    await startMatch(page);
    await matchPhase(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    const allowed = require('../data/skaven.json')
        .units.filter((unit) => unit.keywords.some((k) => ['INFANTRY', 'CAVALRY', 'WAR MACHINE'].includes(k)))
        .map((unit) => unit.name);
    assert.ok(allowed.length > 0);
    assert.deepEqual(await page.texts('#match-targeting-units-grid .targeting-unit-name'), allowed);
});

test('Voltaic Charge is added to the weapon', async () => {
    await openMatch(page, { sideA: { faction: 'idoneth_deepkin', enhancement: 'VOLTAIC CHARGE' }, sideB: SKAVEN });
    const weapon = (await page.texts('#side-units-A .weapons-table tbody tr')).filter((row) =>
        row.startsWith('Akhelian Royal Weapons')
    );
    assert.equal(weapon.length, 1);
    assert.match(weapon[0], /Charge \(\+1 Damage\)$/);
});

test("abilities for the enemy's turn can be used in the enemy's turn", async () => {
    await openMatch(page, { sideA: { faction: 'cities_castelite_company', ability: 'IRONWELD DISCIPLINE' }, sideB: SKAVEN });
    await startMatch(page);
    await turn();
    await matchPhase(page, 2);
    const button = '.phase-section.active [data-ability-name="IRONWELD DISCIPLINE"]';
    await page.click(button);
    await page.click('#match-targeting-units-grid .targeting-unit-card');
    assert.equal(await page.text(button), 'Used');

    // Side B goes first next round, so the enemy's next turn is also the very next turn
    await matchPhase(page, PHASES_PER_TURN - 2);
    await page.click('#match-confirm-scoring-btn');
    await page.click('#match-confirm-cards-btn');
    await page.click('#side-b-first-btn');
    await page.click('#seize-forced-btn');
    await matchPhase(page, 2);
    assert.equal(await page.text(button), 'Use');
    await page.click(button);
});

test("abilities for your own turn stay off in the enemy's turn", async () => {
    await openMatch(page, { sideA: { faction: 'stormcast_eternals' }, sideB: SKAVEN });
    await startMatch(page);
    const shield = () => page.run(() => document.querySelector('[data-ability-name="Shield of Azyr"]').disabled);
    assert.equal(await shield(), false);
    await turn();
    assert.equal(await shield(), true);
});

test('an effect lasting until your next hero phase survives the round end', async () => {
    await openMatch(page, { sideA: { faction: 'helsmiths_of_hashut', ability: 'SUPPRESSIVE BOMBARDMENT' }, sideB: SKAVEN });
    await startMatch(page);
    await matchPhase(page, 2);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('#match-targeting-units-grid .targeting-unit-card');
    await matchPhase(page, PHASES_PER_TURN - 2);
    await page.click('#match-confirm-scoring-btn');
    await turn();
    await page.click('#match-confirm-cards-btn');
    await page.click('#side-b-first-btn');
    await page.click('#seize-forced-btn');
    assert.equal((await page.texts('#side-units-B .effect-badge')).length, 1);
    await turn();
    assert.deepEqual(await page.texts('#side-units-B .effect-badge'), []);
});

test('a once-per-battle enhancement cannot also be used from the unit card', async () => {
    await openMatch(page, {
        sideA: { faction: 'cities_sentinels_of_embergard', enhancement: 'TRAINED RANGER' },
        sideB: SKAVEN
    });
    await startMatch(page);
    await matchPhase(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('#match-targeting-units-grid .targeting-unit-card');
    assert.equal(await page.text('#side-units-A [data-ability-name="TRAINED RANGER"]'), 'Used');

    await openMatch(page, {
        sideA: { faction: 'cities_sentinels_of_embergard', enhancement: 'TRAINED RANGER' },
        sideB: SKAVEN
    });
    await startMatch(page);
    await matchPhase(page);
    await page.click('#side-units-A [data-ability-name="TRAINED RANGER"]');
    await page.click('#match-targeting-units-grid .targeting-unit-card');
    assert.equal(await page.text('.phase-section.active [data-ability-name="TRAINED RANGER"]'), 'Used');
});
