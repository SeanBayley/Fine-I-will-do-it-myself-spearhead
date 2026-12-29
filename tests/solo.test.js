'use strict';
const assert = require('node:assert/strict');
const { after, afterEach, before, beforeEach, test } = require('node:test');
const { launch } = require('./helpers/browser');
const { PHASES_PER_TURN, openSolo, soloPhase, startSolo } = require('./helpers/games');
const { battleTactics } = require('../data/battle_tactics.json');

const cardWithCommand = (name) => battleTactics.find((tactic) => tactic.command.name === name).cardNumber;

let browser;
let page;
before(async () => {
    browser = await launch();
    page = browser.page;
});
after(() => browser?.close());
beforeEach(() => browser.reset());
afterEach(() => assert.deepEqual(page.errors, [], 'the page threw an error'));

const cardStatuses = () => page.texts('#current-cards-display .card-status');
const cardNumbers = async () => (await page.texts('#current-cards-display .card-number')).map(Number);
const effectBadges = () => page.texts('.effect-badge');

/** Plays the opponent's turn, from their hero phase until it ends. */
const opponentTurn = () => soloPhase(page, PHASES_PER_TURN);

async function playerTurn({ primary = [], score = 0, twist = 0 } = {}) {
    await soloPhase(page, PHASES_PER_TURN);
    for (const number of primary) await page.click(`#primary-${number}`);
    for (let i = 0; i < score; i += 1) await page.click('#battle-tactics-scoring .score-btn');
    for (let i = 0; i < twist; i += 1) await page.click('#solo-twist-points-plus');
    await page.click('#confirm-scoring-btn');
}

async function useCommand(index = 1) {
    await page.click(`#current-cards-display .current-card-item:nth-child(${index})`);
    await page.click('#use-command-btn');
}

test('a full game adds up primary, tactic and twist points over four rounds', async () => {
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page);
    // The rigged twists are worth 0, 5, 1 (scored at the end of the round) and 2
    await playerTurn({ primary: [1], score: 1 });
    await opponentTurn();
    await page.click('#confirm-card-drawing-btn');

    assert.equal(await page.text('#round-number'), '2');
    await page.click('#player-first-btn');
    await playerTurn({ primary: [1, 2], score: 1, twist: 6 });
    assert.equal(await page.text('#main-twist-score'), '5', 'twist points stop at the maximum');
    await opponentTurn();
    await page.click('#confirm-card-drawing-btn');

    await page.click('#player-first-btn');
    await playerTurn({ primary: [3], score: 1 });
    await opponentTurn();
    await page.click('#solo-end-round-twist-plus');
    await page.click('#solo-end-round-twist-plus');
    await page.click('#solo-confirm-end-round-twist-btn');
    await page.click('#confirm-card-drawing-btn');

    await page.click('#player-first-btn');
    await playerTurn({ primary: [1, 2, 3], score: 1, twist: 2 });
    assert.equal(await page.text('#main-primary-score'), '7');
    assert.equal(await page.text('#main-tactic-score'), '4');
    assert.equal(await page.text('#main-twist-score'), '8');
    assert.equal(await page.text('#current-score'), '19');
    await opponentTurn();

    assert.ok(await page.visible('#game-over-modal'));
    assert.equal(await page.text('#game-over-message'), 'All 4 rounds have been completed.');
    assert.equal(await page.text('#game-over-final-score'), '19');
});

test('the round has two turns whoever goes first', async () => {
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page, { first: 'opponent' });
    assert.equal(await page.text('#current-turn'), "Opponent's Turn");
    await opponentTurn();
    assert.equal(await page.text('#current-turn'), 'Your Turn');
    assert.equal(await page.text('#current-phase'), 'Hero Phase');
    await playerTurn();
    assert.ok(await page.visible('#card-drawing-modal'));
    await page.click('#confirm-card-drawing-btn');
    assert.equal(await page.text('#round-number'), '2');
});

test('a kept card stays in hand and no card is drawn twice', async () => {
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page, { cards: [5, 9, 2] });
    assert.deepEqual(await cardNumbers(), [5, 9, 2]);
    await playerTurn();
    await opponentTurn();
    await page.click('#card-management-cards [data-card-number="9"] .keep-btn');
    await page.click('#card-management-cards [data-card-number="5"] .bin-btn');
    await page.click('#confirm-card-drawing-btn');
    await page.click('#player-first-btn');
    assert.deepEqual(await cardNumbers(), [9, 1, 3]);
    assert.deepEqual(await cardStatuses(), ['Pending', 'Pending', 'Pending']);
});

test('a card whose command was used can no longer be scored', async () => {
    const bolt = cardWithCommand('Scroll of Arcane Bolt');
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page, { cards: [bolt, 1, 2] });
    await useCommand();
    await page.click('.targeting-unit-card');
    assert.deepEqual(await cardStatuses(), ['Used', 'Pending', 'Pending']);
    await soloPhase(page, PHASES_PER_TURN);
    assert.equal((await page.texts('#battle-tactics-scoring .score-btn')).length, 2);
});

test('card details close with the button, the X and Escape', async () => {
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page);
    const closers = [
        () => page.click('#close-tactic-btn'),
        () => page.click('#tactic-modal-close-x'),
        () => page.run(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    ];
    for (const close of closers) {
        await page.click('#current-cards-display .current-card-item');
        assert.ok(await page.visible('#tactic-modal'));
        await close();
        assert.equal(await page.visible('#tactic-modal'), false);
    }
});

test("a unit's Use button shows when the ability is spent and when it is back", async () => {
    await openSolo(page, { faction: 'seraphon' });
    await startSolo(page);
    const ability = () => page.text('.unit-card .ability-with-button');
    assert.equal(await ability(), 'Ancient Warlord (0/1) Use');
    await page.click('.ability-activate-btn');
    await page.click('.targeting-unit-card');
    assert.equal(await ability(), 'Ancient Warlord (1/1) Used');
    await playerTurn();
    assert.equal(await ability(), 'Ancient Warlord (0/1) Use');
});

test('using an ability without lasting effects still counts as a use', async () => {
    await openSolo(page, { faction: 'cities_fusil_platoon' });
    await startSolo(page);
    await page.click(`[data-ability-name="CAN'T STOP!"]`);
    await page.click('.targeting-unit-card');
    assert.ok((await page.texts('.unit-card .ability-with-button')).includes("CAN'T STOP! (1/1) Used"));
});

test('Start New Game clears scores, cards, effects and spent abilities', async () => {
    await openSolo(page, { faction: 'stormcast_eternals' });
    await startSolo(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('.targeting-unit-card');
    assert.equal(await page.text('.phase-section.active .phase-ability-use-btn'), 'Used');
    await playerTurn({ primary: [1, 2], score: 1 });
    await page.click('#end-game-btn');
    await page.click('#new-game-btn');

    assert.equal((await page.texts('.phase-ability-use-btn')).includes('Used'), false);
    assert.deepEqual(await effectBadges(), []);
    assert.equal(await page.text('#current-score'), '0');
    await startSolo(page);
    assert.equal(await page.text('#current-round'), '1');
    assert.deepEqual(await cardStatuses(), ['Pending', 'Pending', 'Pending']);
});

test('an enhancement shows its own effect on the unit it was used on', async () => {
    await openSolo(page, { faction: 'sylvaneth', enhancement: 'TREESONG' });
    await startSolo(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('.targeting-unit-card');
    assert.deepEqual(await effectBadges(), ['🗡️']);
    const shown = await page.run(() => document.querySelector('.temp-effect-ability span').dataset.description);
    assert.notEqual(shown, 'Active effect');
});

test('instant effects leave nothing behind on the unit', async () => {
    const bolt = cardWithCommand('Scroll of Arcane Bolt');
    await openSolo(page, { faction: 'daughters_of_khaine' });
    await startSolo(page, { cards: [bolt, 1, 2] });
    await useCommand();
    await page.click('.targeting-unit-card');
    assert.deepEqual(await effectBadges(), []);
    assert.equal(await page.run(() => document.querySelectorAll('.has-effects').length), 0);
});

test('a command that found no target is not spent by the next ability', async () => {
    const bolt = cardWithCommand('Scroll of Arcane Bolt');
    browser.overrides.set('/data/seraphon.json', (army) => {
        army.units.forEach((unit) => {
            unit.keywords = unit.keywords.filter((keyword) => keyword !== 'HERO');
        });
        return army;
    });
    await openSolo(page, { faction: 'seraphon' });
    await startSolo(page, { cards: [bolt, 1, 2] });
    await useCommand();
    assert.deepEqual(page.dialogs, ['No valid targets for this command ability']);
    await page.click('#close-tactic-btn');
    await page.click('.ability-activate-btn');
    await page.click('.targeting-unit-card');
    assert.deepEqual(await cardStatuses(), ['Pending', 'Pending', 'Pending']);
    assert.equal(await page.text('.ability-activate-btn'), 'Used');
});

test('once-per-turn army rules can be used again each turn', async () => {
    await openSolo(page, { faction: 'stormcast_eternals' });
    await startSolo(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('.targeting-unit-card');
    assert.equal(await page.text('.phase-section.active .phase-ability-use-btn'), 'Used');
    await playerTurn();
    assert.equal(await page.text('.phase-section.active .phase-ability-use-btn'), 'Use');
});

test('once-per-battle abilities stay spent', async () => {
    await openSolo(page, { faction: 'stormcast_eternals', ability: 'Blaze of Glory' });
    await startSolo(page);
    const button = '.phase-ability-use-btn[data-ability-name="Blaze of Glory"]';
    await soloPhase(page, 4);
    await page.click(button);
    await page.click('.targeting-unit-card');
    await soloPhase(page, 2);
    await page.click('#confirm-scoring-btn');
    await opponentTurn();
    await page.click('#confirm-card-drawing-btn');
    await page.click('#player-first-btn');
    assert.equal(await page.text(button), 'Used');
});

test('a limited enhancement shares one count between the unit card and the phase rules', async () => {
    const buttons = () => page.texts('[data-ability-name="TRAINED RANGER"]');
    for (const place of ['.unit-card', '.phase-section.active']) {
        await openSolo(page, { faction: 'cities_sentinels_of_embergard', enhancement: 'TRAINED RANGER' });
        await startSolo(page);
        await soloPhase(page);
        assert.deepEqual(await buttons(), ['Use', 'Use']);
        await page.click(`${place} [data-ability-name="TRAINED RANGER"]`);
        await page.click('.targeting-unit-card');
        assert.deepEqual(await buttons(), ['Used', 'Used'], `used from ${place}`);
    }
});

test('abilities aimed at the enemy are marked used without asking for a unit', async () => {
    await openSolo(page, { faction: 'helsmiths_of_hashut', ability: 'SUPPRESSIVE BOMBARDMENT' });
    await startSolo(page);
    await soloPhase(page, 2);
    await page.click('.phase-section.active .phase-ability-use-btn');
    assert.equal(await page.visible('#targeting-modal'), false);
    assert.equal(await page.text('.phase-section.active .phase-ability-use-btn'), 'Used');
    assert.deepEqual(await effectBadges(), []);

    // This one has no limit of its own, so it comes back next turn
    await openSolo(page, { faction: 'sylvaneth' });
    await startSolo(page);
    await page.click('[data-ability-name="GROUNDSHAKER"]');
    assert.equal(await page.visible('#targeting-modal'), false);
    assert.equal(await page.text('[data-ability-name="GROUNDSHAKER"]'), 'Used');
    assert.deepEqual(await effectBadges(), []);
    await playerTurn();
    assert.equal(await page.text('[data-ability-name="GROUNDSHAKER"]'), 'Use');
});

test("an effect lasting until your next hero phase survives the opponent's turn", async () => {
    await openSolo(page, { faction: 'stormcast_eternals' });
    await startSolo(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('.targeting-unit-card');
    await playerTurn();
    await opponentTurn();
    await page.click('#confirm-card-drawing-btn');
    await page.click('#opponent-first-btn');
    assert.equal((await effectBadges()).length, 1);
    await opponentTurn();
    assert.equal(await page.text('#current-turn'), 'Your Turn');
    assert.deepEqual(await effectBadges(), []);
});

test('that effect ends at once when you start the next round', async () => {
    await openSolo(page, { faction: 'stormcast_eternals' });
    await startSolo(page);
    await page.click('.phase-section.active .phase-ability-use-btn');
    await page.click('.targeting-unit-card');
    await playerTurn();
    await opponentTurn();
    await page.click('#confirm-card-drawing-btn');
    await page.click('#player-first-btn');
    assert.deepEqual(await effectBadges(), []);
});

test('there is no keep or discard step after round 4', async () => {
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page);
    for (let round = 1; round <= 4; round += 1) {
        if (round > 1) await page.click('#player-first-btn');
        await playerTurn();
        await opponentTurn();
        if (await page.visible('#solo-end-round-twist-modal')) await page.click('#solo-confirm-end-round-twist-btn');
        if (round < 4) await page.click('#confirm-card-drawing-btn');
    }
    assert.equal(await page.visible('#card-drawing-modal'), false);
    assert.ok(await page.visible('#game-over-modal'));
});

test('cards left undecided at the end of the round are discarded', async () => {
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page);
    await playerTurn();
    await opponentTurn();
    await page.click('#confirm-card-drawing-btn');
    await page.click('#player-first-btn');
    await page.click('#view-all-cards-btn');
    assert.equal(await page.text('.library-card-item .library-card-status'), 'Discarded');
});

test('closing a card does not reopen a list it was not opened from', async () => {
    const bolt = cardWithCommand('Scroll of Arcane Bolt');
    await openSolo(page, { faction: 'skaven' });
    await startSolo(page, { cards: [bolt, 1, 2] });
    await page.click('#view-all-cards-btn');
    await page.click(`.library-card-item:nth-child(${bolt})`);
    await page.click('#use-command-btn');
    await page.click('.targeting-unit-card');
    await page.click('#current-cards-display .current-card-item:nth-child(2)');
    await page.click('#close-tactic-btn');
    assert.equal(await page.visible('#all-cards-modal'), false);
});
