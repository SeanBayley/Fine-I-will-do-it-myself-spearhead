'use strict';
// Shared steps for playing solo and two-player games in the browser.
const PHASES_PER_TURN = 6;
const TACTIC_DECK = 12;
const TWIST_DECK = 6;

/** Random values that make the app draw these 1-based tactic cards, in order, from a full deck. */
function cardDraws(cards) {
    const left = Array.from({ length: TACTIC_DECK }, (_, i) => i + 1);
    return cards.map((card) => {
        const index = left.indexOf(card);
        const value = (index + 0.5) / left.length;
        left.splice(index, 1);
        return value;
    });
}

/** Queues values for the page's draws. Once they run out, the first item left is always drawn. */
async function rigDraws(page, values) {
    await page.run((queue) => {
        const original = Math.random;
        Math.random = () => {
            // Effects use Math.random for their ids, and those must stay unique
            if (new Error().stack.includes('generateUniqueId')) return original();
            return queue.length ? queue.shift() : 0;
        };
    }, values);
}

async function openSolo(page, { faction, ability = '', enhancement = '' }) {
    const query = new URLSearchParams({ faction: `data/${faction}.json`, ability, enhancement });
    await page.goto(`units.html?${query}`);
    await page.waitVisible('#unit-cards-container .unit-card');
    await page.waitVisible('#solo-twist-deck-options');
    await page.waitFor(() => Boolean(document.querySelector('#solo-twist-deck-options input')));
}

/** Starts a solo game. `twist` is the 0-based card of the first deck to use in round 1. */
async function startSolo(page, { first = 'player', cards = [1, 2, 3], twist = 0 } = {}) {
    await page.click('#start-game-btn');
    await rigDraws(page, [(twist + 0.5) / TWIST_DECK, ...cardDraws(cards)]);
    await page.click(`#${first}-first-btn`);
}

async function openMatch(page, { ruleset = 'fire-and-jade', sideA, sideB }) {
    const side = ({ faction, ability = '', enhancement = '' }) => ({
        faction: `data/${faction}.json`,
        ability,
        enhancement
    });
    await page.goto('match-setup.html');
    await page.run((setup) => sessionStorage.setItem('spearheadMatchSetup', JSON.stringify(setup)), {
        ruleset,
        sideA: side(sideA),
        sideB: side(sideB)
    });
    await page.goto('match.html');
    await page.waitVisible('#side-units-A .unit-card, #start-match-btn');
}

/** Starts a two-player match. `twist` is the 0-based card of the first deck to use in round 1. */
async function startMatch(page, { first = 'A', cardsA = [1, 2, 3], cardsB = [1, 2, 3], twist = 0 } = {}) {
    if (await page.run(() => Boolean(document.querySelector('.twist-deck-option input')))) {
        await page.run(() => document.querySelector('.twist-deck-option input').click());
    }
    await page.click('#start-match-btn');
    await page.waitVisible('#versus-continue-btn');
    await page.click('#versus-continue-btn');
    await rigDraws(page, [...cardDraws(cardsA), ...cardDraws(cardsB), (twist + 0.5) / TWIST_DECK]);
    await page.click(`#side-${first.toLowerCase()}-first-btn`);
}

const soloPhase = async (page, times = 1) => {
    for (let i = 0; i < times; i += 1) await page.click('#next-phase-btn');
};
const matchPhase = async (page, times = 1) => {
    for (let i = 0; i < times; i += 1) await page.click('#match-next-phase-btn');
};

module.exports = { PHASES_PER_TURN, matchPhase, openMatch, openSolo, soloPhase, startMatch, startSolo };
