'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { ROOT } = require('./helpers/browser');

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const listed = readJson('data/manifest.json').factions.flatMap((faction) =>
    faction.spearheads.map((spearhead) => ({ ...spearhead, factionId: faction.factionId }))
);
const armies = listed.map((entry) => ({ file: entry.dataFile, entry, data: readJson(entry.dataFile) }));
const decks = ['data/battle_tactics.json', 'data/city_of_ash_battle_tactics.json'].map((file) => ({
    file,
    tactics: readJson(file).battleTactics
}));

const DURATIONS = [
    'instant',
    'permanent',
    'while_condition',
    'until_end_of_phase',
    'until_end_of_turn',
    'until_end_of_round',
    'until_start_of_next_phase',
    'until_start_of_next_hero_phase'
];
const RESETS = ['per_turn', 'per_battle_round', 'per_battle'];
const STRUCTURAL = ['addAbility', 'addWeaponAbility', 'modifyWeaponStat', 'modifyAbility', 'modifyKeyword'];

const weaponsOf = (unit) => [...(unit.rangedWeapons || []), ...(unit.meleeWeapons || [])];
const rulesOf = ({ data }) => [
    ...data.units.flatMap((unit) => unit.abilities || []),
    ...(data.armyRules || []),
    ...data.regimentAbilities,
    ...data.enhancements
];
const has = (unit, keyword) => (unit.keywords || []).some((k) => k.toLowerCase() === keyword.toLowerCase());

/** Runs `check` on every army and reports all problems at once. */
function forEachArmy(check) {
    const problems = [];
    armies.forEach((army) => check(army, (text) => problems.push(`${army.file}: ${text}`)));
    assert.deepEqual(problems, []);
}

test('every Spearhead is listed once and its file can be read', () => {
    const files = listed.map((entry) => entry.dataFile);
    assert.ok(files.length >= 51);
    assert.equal(new Set(files).size, files.length);
});

test('every army has units, regiment abilities and enhancements to choose from', () => {
    forEachArmy(({ data }, problem) => {
        for (const key of ['units', 'regimentAbilities', 'enhancements']) {
            if (!data[key]?.length) problem(`has no ${key}`);
        }
        const names = data.units.map((unit) => unit.name);
        if (new Set(names).size !== names.length) problem('has two units with the same name');
        data.units.forEach((unit) => {
            for (const stat of ['move', 'health', 'control', 'save']) {
                if (unit.stats?.[stat] === undefined) problem(`${unit.name} has no ${stat}`);
            }
        });
        rulesOf({ data }).forEach((rule) => {
            if (!rule.name || !rule.description) problem(`rule without a name or text: ${rule.name}`);
        });
    });
});

test('every unit picture exists', () => {
    forEachArmy(({ data }, problem) => {
        data.units.forEach((unit) => {
            if (unit.imageUrl && !fs.existsSync(path.join(ROOT, unit.imageUrl))) problem(unit.imageUrl);
        });
    });
});

test('every enhancement changes a unit, weapon, ability or keyword that exists', () => {
    forEachArmy(({ data }, problem) => {
        data.enhancements.forEach((enhancement) => {
            const lists = [enhancement.legacy_effects || [], enhancement.effects || []].map((list) =>
                list.filter((effect) => STRUCTURAL.includes(effect.type))
            );
            // Solo applies both lists and two-player only one, so both would give different cards
            if (lists[0].length && lists[1].length) problem(`${enhancement.name} changes the card in two lists`);
            lists.flat().forEach((effect) => {
                const unit = data.units.find((u) => u.name === effect.target?.unit);
                if (!unit) return problem(`${enhancement.name}: no unit "${effect.target?.unit}"`);
                const { weapon, ability } = effect.target;
                if (weapon && !weaponsOf(unit).some((w) => w.name === weapon)) {
                    problem(`${enhancement.name}: no weapon "${weapon}"`);
                }
                if (ability && !unit.abilities?.some((a) => a.name === ability)) {
                    problem(`${enhancement.name}: no ability "${ability}"`);
                }
                if (effect.type === 'modifyKeyword' && !has(unit, effect.oldKeyword)) {
                    problem(`${enhancement.name}: no keyword "${effect.oldKeyword}"`);
                }
                return undefined;
            });
        });
    });
});

test('effects and usage limits only use values the app understands', () => {
    const check = (rule, problem) => {
        if (rule.usage && !RESETS.includes(rule.usage.reset_period)) problem(`${rule.name}: ${rule.usage.reset_period}`);
        (rule.effects || []).forEach((effect) => {
            if (effect.duration && !DURATIONS.includes(effect.duration)) problem(`${rule.name}: ${effect.duration}`);
        });
    };
    forEachArmy((army, problem) => rulesOf(army).forEach((rule) => check(rule, problem)));
    decks.forEach(({ file, tactics }) => {
        tactics.forEach(({ command }) => check(command, (text) => assert.fail(`${file}: ${text}`)));
    });
});

test('every ability aimed at your own army has at least one unit it can pick', () => {
    forEachArmy(({ data }, problem) => {
        rulesOf({ data }).forEach((rule) => {
            const { type, targeting_criteria: criteria } = rule.targeting || {};
            if (type !== 'friendly_unit') return;
            const matches = data.units.some(
                (unit) =>
                    (criteria.keywords || []).every((keyword) => has(unit, keyword)) &&
                    (!criteria.any_keywords || criteria.any_keywords.some((keyword) => has(unit, keyword)))
            );
            if (!matches) problem(rule.name);
        });
    });
});

test('abilities that allow several unit types do not ask for all of them at once', () => {
    forEachArmy(({ data }, problem) => {
        const types = ['INFANTRY', 'CAVALRY', 'WAR MACHINE', 'MONSTER', 'BEAST'];
        const granted = data.enhancements.flatMap((e) => (e.effects || []).map((x) => x.ability).filter(Boolean));
        [...rulesOf({ data }), ...granted].forEach((rule) => {
            const keywords = rule.targeting?.targeting_criteria?.keywords || [];
            if (keywords.filter((keyword) => types.includes(keyword)).length > 1) problem(rule.name);
        });
    });
});

test('both tactic decks have 12 complete cards', () => {
    decks.forEach(({ file, tactics }) => {
        assert.deepEqual(tactics.map((t) => t.cardNumber).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], file);
        tactics.forEach((tactic) => {
            assert.ok(tactic.name && tactic.requirement, `${file} card ${tactic.cardNumber}`);
            assert.ok(tactic.command.name && tactic.command.timing && tactic.command.effect, `${file} ${tactic.name}`);
        });
    });
});

test('every twist deck has enough different cards for four rounds', () => {
    const { rulesets } = readJson('data/twists.json');
    for (const ruleset of ['fire-and-jade', 'city-of-ash']) {
        rulesets[ruleset].decks.forEach((deck) => {
            assert.ok(new Set(deck.twists.map((twist) => twist.id)).size >= 4, deck.id);
        });
    }
});
