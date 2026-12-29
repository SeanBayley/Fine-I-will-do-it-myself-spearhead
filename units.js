document.addEventListener('DOMContentLoaded', () => {
    const unitCardsContainer = document.getElementById('unit-cards-container');
    const factionNameHeader = document.getElementById('faction-name-header');



    // --- UI helper: apply staggered reveal to a NodeList or container+selector ---
    function applyReveal(target, selector, baseDelay = 0, stepMs = 60) {
        let elements;
        if (selector && target && typeof target.querySelectorAll === 'function') {
            elements = target.querySelectorAll(selector);
        } else if (target && typeof target.forEach === 'function') {
            elements = target;
        } else {
            elements = [];
        }
        elements.forEach((el, idx) => {
            el.classList.add('reveal-in');
            el.style.animationDelay = `${baseDelay + idx * stepMs}ms`;
        });
    }

    // --- Read query params, then sessionStorage (same keys as script.js) ---
    // Fallback covers stripped query strings (some browsers/extensions/servers) while index flow still sets storage.
    function getQueryParam(param) {
        const urlParams = new URLSearchParams(window.location.search);
        const fromUrl = urlParams.get(param);
        if (fromUrl !== null && fromUrl !== '') {
            return fromUrl;
        }
        const sessionKeys = {
            faction: 'selectedFaction',
            ability: 'selectedAbility',
            enhancement: 'selectedEnhancement'
        };
        const storageKey = sessionKeys[param];
        if (storageKey) {
            const stored = sessionStorage.getItem(storageKey);
            if (stored) return stored;
        }
        return null;
    }

    // Function to apply enhancement effects systematically
    function applyEnhancementEffect(effect, units) {
        // Handle both old and new enhancement structures
        if (!effect.target || !effect.target.unit) {
            console.warn('Enhancement effect missing target unit information:', effect);
            return;
        }
        
        const targetUnit = units.find(u => u.name === effect.target.unit);
        if (!targetUnit) {
            console.warn(`Target unit '${effect.target.unit}' not found for enhancement effect`);
            return;
        }

        switch (effect.type) {
            case 'addAbility':
                if (!targetUnit.abilities) {
                    targetUnit.abilities = [];
                }
                // Avoid adding duplicates
                if (!targetUnit.abilities.some(ab => ab.name === effect.ability.name)) {
                    targetUnit.abilities.push(effect.ability);
                    console.log(`Applied ability '${effect.ability.name}' to ${targetUnit.name}`);
                }
                break;

            case 'addWeaponAbility':
                const weapon = targetUnit.meleeWeapons?.find(w => w.name === effect.target.weapon) || 
                              targetUnit.rangedWeapons?.find(w => w.name === effect.target.weapon);
                if (weapon) {
                    if (!weapon.abilities) {
                        weapon.abilities = [];
                    }
                    // Avoid adding duplicates
                    if (!weapon.abilities.some(ab => ab.name === effect.ability.name)) {
                        weapon.abilities.push(effect.ability);
                        console.log(`Applied weapon ability '${effect.ability.name}' to ${targetUnit.name}'s ${weapon.name}`);
                    }
                } else {
                    console.warn(`Weapon '${effect.target.weapon}' not found on ${targetUnit.name}`);
                }
                break;

            case 'modifyWeaponStat':
                const targetWeapon = targetUnit.meleeWeapons?.find(w => w.name === effect.target.weapon) || 
                                   targetUnit.rangedWeapons?.find(w => w.name === effect.target.weapon);
                if (targetWeapon) {
                    if (effect.operation === 'add') {
                        const currentValue = parseInt(targetWeapon[effect.stat]);
                        if (!isNaN(currentValue)) {
                            targetWeapon[effect.stat] = currentValue + effect.value;
                        } else {
                            targetWeapon[effect.stat] = effect.value;
                        }
                    } else {
                        targetWeapon[effect.stat] = effect.value;
                    }
                    console.log(`Modified ${targetUnit.name}'s ${targetWeapon.name} ${effect.stat} to ${targetWeapon[effect.stat]}`);
                } else {
                    console.warn(`Weapon '${effect.target.weapon}' not found on ${targetUnit.name}`);
                }
                break;

            case 'modifyAbility':
                const targetAbility = targetUnit.abilities?.find(ab => ab.name === effect.target.ability);
                if (targetAbility) {
                    Object.assign(targetAbility, effect.modifications);
                    console.log(`Modified ability '${effect.target.ability}' on ${targetUnit.name}`);
                } else {
                    console.warn(`Ability '${effect.target.ability}' not found on ${targetUnit.name}`);
                }
                break;

            case 'modifyKeyword':
                if (targetUnit.keywords) {
                    const keywordIndex = targetUnit.keywords.indexOf(effect.oldKeyword);
                    if (keywordIndex !== -1) {
                        targetUnit.keywords[keywordIndex] = effect.newKeyword;
                        console.log(`Modified keyword '${effect.oldKeyword}' to '${effect.newKeyword}' on ${targetUnit.name}`);
                    } else {
                        console.warn(`Keyword '${effect.oldKeyword}' not found on ${targetUnit.name}`);
                    }
                }
                break;

            default:
                console.warn(`Unknown enhancement effect type: ${effect.type}`);
        }
    }

    // --- NEW Helper function to display a single Unit Card ---
    function displayUnitCard(unit, container) {
        // details/summary so the whole unit body can collapse (esp. mobile)
        const card = document.createElement('details');
        card.className = 'unit-card';
        card.open = true;

        // Create unit header with background image (summary stays visible when collapsed)
        let backgroundPosition = 'center center';
        if (unit.imageUrl && unit.backgroundPosition !== undefined) {
            // Convert percentage to CSS background-position
            // 100% means top of image aligns with top of card
            // 0% means bottom of image aligns with bottom of card
            backgroundPosition = `center ${unit.backgroundPosition}%`;
        }

        const headerStyle = unit.imageUrl
            ? ` style="background-image: url('${escapeHtml(unit.imageUrl)}'); background-position: ${backgroundPosition};"`
            : '';
        // Dedicated image control — does not wrap the header (header tap toggles collapse)
        const imageLinkHTML = unit.imageUrl
            ? `<a href="${escapeHtml(unit.imageUrl)}" target="_blank" rel="noopener noreferrer" class="unit-image-link" title="View full-size image" aria-label="View full-size image of ${escapeHtml(unit.name)}"></a>`
            : '';

        let headerHTML = `
            <summary class="unit-summary">
                <div class="unit-header"${headerStyle}>
                    <div class="unit-header-content">
                        <h3>${escapeHtml(unit.name)}</h3>
                        <div class="stats-container">
        `;

        // Stats
        if (unit.stats) {
            const headers = Object.keys(unit.stats);
            headers.forEach(header => {
                 headerHTML += `<div class="stat-box"><span class="stat-label">${header.toUpperCase()}</span><span class="stat-value">${unit.stats[header]}</span></div>`;
            });
        }

        headerHTML += `
                        </div>
                    </div>
                    ${imageLinkHTML}
                </div>
            </summary>
        `;

        let cardHTML = headerHTML + '<div class="unit-content">';

        // Ranged Weapons Table (MODIFIED for Abilities and Collapsible)
        if (unit.rangedWeapons && unit.rangedWeapons.length > 0) {
            cardHTML += '<details class="weapon-section" open>'; // Expanded by default
            cardHTML += '<summary><h4 class="card-section-header">Ranged Weapons</h4></summary>'; // Use h4 as summary
            // ADDED Abilities Header — wrapped in scroll container for mobile
            cardHTML += '<div class="table-scroll-wrapper"><table class="weapons-table ranged-weapons-table"><thead><tr><th>Name</th><th>Range</th><th>Attacks</th><th>Hit</th><th>Wound</th><th>Rend</th><th>Damage</th><th>Abilities</th></tr></thead><tbody>';
            unit.rangedWeapons.forEach(w => {
                // ADDED Abilities rendering logic
                let abilitiesHTML = '';
                if (w.abilities && w.abilities.length > 0) {
                    abilitiesHTML = w.abilities.map(ab => {
                        // *** Store data in attributes, remove data-tooltip ***
                        const description = escapeHtml(ab.description || '');
                        const timing = escapeHtml(ab.timing || '');
                        const frequency = escapeHtml(ab.frequency || '');
                        return `<span class="ability-name" data-description="${description}" data-timing="${timing}" data-frequency="${frequency}">${escapeHtml(ab.name)}</span>`;
                    }).join(', ');
                }
                // ADDED abilities cell
                cardHTML += `<tr><td>${w.name}</td><td>${w.range}</td><td>${w.attacks}</td><td>${w.hit}</td><td>${w.wound}</td><td>${w.rend}</td><td>${w.damage}</td><td>${abilitiesHTML || '-'}</td></tr>`;
            });
            cardHTML += '</tbody></table></div>'; // Close table + scroll wrapper
            cardHTML += '</details>'; // Close details
        }
        
        // Melee Weapons Table (MODIFIED for Collapsible)
        if (unit.meleeWeapons && unit.meleeWeapons.length > 0) {
            cardHTML += '<details class="weapon-section" open>'; // Expanded by default
            cardHTML += '<summary><h4 class="card-section-header">Melee Weapons</h4></summary>'; // Use h4 as summary
            // CORRECTED THEAD: Removed Range header — wrapped in scroll container for mobile
            cardHTML += '<div class="table-scroll-wrapper"><table class="weapons-table melee-weapons-table"><thead><tr><th>Name</th><th>Attacks</th><th>Hit</th><th>Wound</th><th>Rend</th><th>Damage</th><th>Abilities</th></tr></thead><tbody>';
            unit.meleeWeapons.forEach(w => {
                let abilitiesHTML = '';
                if (w.abilities && w.abilities.length > 0) {
                    abilitiesHTML = w.abilities.map(ab => {
                         // *** Store data in attributes, remove data-tooltip ***
                        const description = escapeHtml(ab.description || '');
                        const timing = escapeHtml(ab.timing || '');
                        const frequency = escapeHtml(ab.frequency || '');
                        // Ensure escapeHtml is used for name
                        return `<span class="ability-name" data-description="${description}" data-timing="${timing}" data-frequency="${frequency}">${escapeHtml(ab.name)}</span>`;
                    }).join(', ');
                }
                // Corrected TR: Removed range cell
                cardHTML += `<tr><td>${w.name}</td><td>${w.attacks}</td><td>${w.hit}</td><td>${w.wound}</td><td>${w.rend}</td><td>${w.damage}</td><td>${abilitiesHTML || '-'}</td></tr>`;
            });
            cardHTML += '</tbody></table></div>'; // Close table + scroll wrapper
            cardHTML += '</details>'; // Close details
        }

        // Abilities List
        if (unit.abilities && unit.abilities.length > 0) {
            cardHTML += '<h4 class="card-section-header">Abilities</h4>';
            cardHTML += '<ul class="abilities-list">';
            unit.abilities.forEach(ability => {
                // *** Store data in attributes, remove data-tooltip ***
                const description = escapeHtml(ability.description || '');
                const timing = escapeHtml(ability.timing || '');
                const frequency = escapeHtml(ability.frequency || '');

                // Check if ability has targeting
                if (ability.targeting) {
                    // Check if ability can be used
                    const canUse = canUseAbility(unit.name, ability.name);
                    const usage = getUnitAbilityUsage(unit.name, ability.name);
                    const usageText = usage ? ` (${usage.used}/${usage.maxUses})` : '';
                    
                    // Add ability with button
                    cardHTML += `<li class="ability-with-button">
                        <span class="ability-name" data-description="${description}" data-timing="${timing}" data-frequency="${frequency}">${escapeHtml(ability.name)}${usageText}</span>
                        <button class="ability-activate-btn ${canUse ? '' : 'disabled'}" data-ability-name="${escapeHtml(ability.name)}" data-unit-name="${escapeHtml(unit.name)}" title="Activate ${escapeHtml(ability.name)}" ${canUse ? '' : 'disabled'}>${canUse ? 'Use' : 'Used'}</button>
                    </li>`;
                } else {
                    // Regular ability without targeting
                    cardHTML += `<li><span class="ability-name" data-description="${description}" data-timing="${timing}" data-frequency="${frequency}">${escapeHtml(ability.name)}</span></li>`;
                }
            });
            cardHTML += '</ul>';
        }

        // Keywords
        if (unit.keywords && unit.keywords.length > 0) {
            cardHTML += '<h4 class="card-section-header">Keywords</h4>';
            // --- MODIFIED Keyword Rendering ---
            const keywordTooltip = "This unit can be replaced when destroyed, see Call for Reinforcements in the movement phase for details";
            const keywordsHTML = unit.keywords.map(keyword => {
                if (keyword.toUpperCase() === 'REINFORCEMENTS') {
                    const escapedKeyword = escapeHtml(keyword);
                    const escapedTooltip = escapeHtml(keywordTooltip);
                    // *** Use new data attributes for JS tooltip ***
                    return `<span class="ability-name" data-description="${escapedTooltip}" data-timing="" data-frequency="">${escapedKeyword}</span>`;
                } else {
                    return escapeHtml(keyword); // Escape other keywords too for safety
                }
            }).join(', '); // Join the processed keywords/spans
            cardHTML += `<p class="keywords-list">${keywordsHTML}</p>`;
            // --- END MODIFIED Keyword Rendering ---
        }

        cardHTML += '</div>'; // Close unit-content div

        card.innerHTML = cardHTML;
        container.appendChild(card);

        // Image link must not toggle the unit collapse (summary click would otherwise)
        const imageLink = card.querySelector('.unit-image-link');
        if (imageLink) {
            const stopToggle = (e) => e.stopPropagation();
            imageLink.addEventListener('click', stopToggle);
            imageLink.addEventListener('pointerdown', stopToggle);
        }
        
        // Add event listeners for ability buttons
        const abilityButtons = card.querySelectorAll('.ability-activate-btn');
        abilityButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent card click
                const abilityName = button.dataset.abilityName;
                const unitName = button.dataset.unitName;
                
                // Find the ability and unit
                const ability = unit.abilities.find(a => a.name === abilityName);
                if (ability) {
                    activateAbility(ability, unit);
                }
            });
        });
    }

    // --- Load data based on URL parameter ---
    // The faction value comes from the URL / sessionStorage, so it must never be
    // fetched directly: only accept an exact dataFile path listed in data/manifest.json.
    function fetchAllowedFactionData(requestedFile) {
        return fetch('data/manifest.json')
            .then(response => {
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                return response.json();
            })
            .then(manifest => {
                const allowedFiles = new Set();
                (manifest.factions || []).forEach(faction => {
                    (faction.spearheads || []).forEach(spearhead => {
                        if (typeof spearhead.dataFile === 'string') allowedFiles.add(spearhead.dataFile);
                    });
                });
                if (!allowedFiles.has(requestedFile)) {
                    throw new Error('Faction data file is not listed in the manifest.');
                }
                return fetch(requestedFile);
            });
    }

    const factionDataFile = getQueryParam('faction');

    if (factionDataFile) {
        fetchAllowedFactionData(factionDataFile)
            .then(response => {
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                return response.json();
            })
            .then(factionData => {
                console.log('Fetched faction data for units page:', factionData);
                
                // Store faction data in game state for targeting system
                gameState.factionData = factionData;
                
                 // *** ADD FACTION CLASS TO BODY ***
                 document.body.className = ''; // Clear previous classes
                 if (factionData.factionId) {
                     document.body.classList.add(factionData.factionId);
                 }
                 // ********************************

                // Display Faction / Spearhead Name
                if (factionNameHeader && factionData.factionName) {
                    factionNameHeader.textContent = factionData.spearheadName
                        ? `${factionData.factionName} — ${factionData.spearheadName}`
                        : `${factionData.factionName} Units`;
                }
                
                // *** NEW: Apply Enhancement Effects to Units ***
                const selectedEnhancementNameForUnitMod = decodeURIComponent(getQueryParam('enhancement') || '');
                
                if (selectedEnhancementNameForUnitMod && factionData.units && factionData.enhancements) {
                    // Find the selected enhancement
                    const selectedEnhancement = factionData.enhancements.find(enh => enh.name === selectedEnhancementNameForUnitMod);
                    
                    if (selectedEnhancement) {
                        console.log(`Applying enhancement: ${selectedEnhancementNameForUnitMod}`);

                        // Structural card effects (addAbility, weapon mods, etc.) always apply to units.
                        // Runtime targeting effects still fire from phase / card Use buttons.
                        const STRUCTURAL_EFFECT_TYPES = new Set([
                            'addAbility',
                            'addWeaponAbility',
                            'modifyWeaponStat',
                            'modifyAbility',
                            'modifyKeyword'
                        ]);
                        const effectLists = [];
                        if (selectedEnhancement.legacy_effects?.length) {
                            effectLists.push(selectedEnhancement.legacy_effects);
                        }
                        if (selectedEnhancement.effects?.length) {
                            effectLists.push(selectedEnhancement.effects);
                        }
                        effectLists.forEach((list) => {
                            list.forEach((effect) => {
                                if (STRUCTURAL_EFFECT_TYPES.has(effect.type) && effect.target?.unit) {
                                    applyEnhancementEffect(effect, factionData.units);
                                }
                            });
                        });
                        if (selectedEnhancement.targeting && selectedEnhancement.effects) {
                            console.log('Enhancement has targeting - also available in phase rules');
                        }
                    }
                }
                // ********************************************

                limitEnemyAbilities(factionData);

                 // Clear container before adding new cards
                unitCardsContainer.innerHTML = ''; 

                // Display Unit Cards (using potentially modified factionData)
                if (factionData.units && factionData.units.length > 0) {
                    factionData.units.forEach(unit => {
                         displayUnitCard(unit, unitCardsContainer);
                    });
                    // Reveal cards after render
                    applyReveal(unitCardsContainer, '.unit-card', 0, 60);
                } else {
                     unitCardsContainer.innerHTML = '<p>No units found for this faction.</p>';
                }

                // Populate Phase Rules (using potentially modified factionData)
                populatePhaseRules(factionData);

                // Reveal phase sections
                const phaseColumn = document.getElementById('phase-rules-column');
                applyReveal(phaseColumn, 'details.phase-section', 150, 80);

            })
            .catch(error => {
                 console.error('Error loading faction data on units page:', error);
                 document.body.className = 'error-loading'; // Optional: class for error state
                 unitCardsContainer.innerHTML = '<p>Error loading unit data.</p>';
                 if (factionNameHeader) factionNameHeader.textContent = 'Error Loading Faction';
             });
    } else {
         console.error('No faction data file specified in URL parameter.');
         document.body.className = 'error-loading'; // Optional: class for error state
         unitCardsContainer.innerHTML = '<p>No faction specified. Please go back and select a faction.</p>';
         if (factionNameHeader) factionNameHeader.textContent = 'No Faction Specified';
     }

    // --- NEW: Function to populate Phase Rules column ---
    function populatePhaseRules(factionData) {
        const phaseColumn = document.getElementById('phase-rules-column');
        const phaseDetailsElements = phaseColumn.querySelectorAll('details.phase-section');
        
        // --- Get selected ability/enhancement from URL ---
        const selectedAbilityName = decodeURIComponent(getQueryParam('ability') || '');
        const selectedEnhancementName = decodeURIComponent(getQueryParam('enhancement') || '');
        console.log('Selected Ability:', selectedAbilityName);
        console.log('Selected Enhancement:', selectedEnhancementName);
        // --------------------------------------------------
        
        const phaseAbilities = {
            hero: [],
            movement: [],
            shooting: [],
            charge: [],
            combat: [],
            end: []
        };

         // --- Define Core Phase Rules ---
         const corePhaseRules = {
            hero: [], // No generic core actions typically listed for Hero phase
            movement: [
                { name: "Move", description: "Standard move up to the unit's Move characteristic." },
                { name: "Run", description: "Unit cannot shoot or charge later. Roll a D6 and add the result to the Move characteristic for this phase." }
            ],
            shooting: [
                { name: "Shoot", description: "Units shoot with their ranged weapons if eligible." }
            ],
            charge: [
                { name: "Charge", description: "Roll 2D6. If the result is >= the distance to the target enemy unit, move your unit within 1/2\" of the target." }
            ],
            combat: [
                { name: "Fight", description: "Starting with the active player, players alternate picking eligible units to fight." }
            ],
            end: [
                { name: "Score Objectives", description: "Check conditions for scoring objectives." }
            ]
        };

        // --- Helper to map timing strings to phase keys ---
        function getPhaseKey(timing) {
            if (!timing) return null;
            const lowerTiming = timing.toLowerCase();
            if (lowerTiming.includes('hero phase')) return 'hero';
            if (lowerTiming.includes('movement phase')) return 'movement';
            if (lowerTiming.includes('shooting phase')) return 'shooting';
            if (lowerTiming.includes('charge phase')) return 'charge';
            // Include start/during/end of combat phase and 'any combat phase'
            if (lowerTiming.includes('combat phase')) return 'combat';
            // "End of Turn", "Any End of Turn", and "End of Any Turn" (Sylvaneth, CoS, Idoneth, etc.)
            if (lowerTiming.includes('end of turn') || lowerTiming.includes('end of any turn') || lowerTiming.includes('end of your turn')) return 'end';
            // Ignore 'passive', 'n/a', etc.
            return null;
        }

        // --- Clear previous dynamic content (enhancement, phase lists) ---
        const existingEnhancementDisplay = phaseColumn.querySelector('.selected-enhancement-display');
        if (existingEnhancementDisplay) {
            existingEnhancementDisplay.remove();
        }
        // ----------------------------------------------------------------

        // --- Process Selected Enhancement (Conditional Display) ---
        let enhancementAddedToPhase = false;
        if (selectedEnhancementName && factionData.enhancements) {
            const selectedEnhancement = factionData.enhancements.find(enh => enh.name === selectedEnhancementName);
            if (selectedEnhancement) {
                const phaseKey = getPhaseKey(selectedEnhancement.timing);
                if (phaseKey) {
                    // Add to the specific phase list
                    phaseAbilities[phaseKey].push({
                        name: selectedEnhancement.name,
                        description: selectedEnhancement.description,
                        source: 'Enhancement',
                        timing: selectedEnhancement.timing,
                        frequency: selectedEnhancement.frequency,
                        targeting: selectedEnhancement.targeting, // NEW
                        effects: selectedEnhancement.effects, // NEW
                        usage: selectedEnhancement.usage, // NEW
                        abilityData: selectedEnhancement // Store full data
                    });
                    enhancementAddedToPhase = true; // Mark that it was handled
                } else {
                    // Display separately if timing is passive/other
                    const enhancementDiv = document.createElement('div');
                    enhancementDiv.className = 'selected-enhancement-display';
                    // *** Use data-description instead of data-tooltip ***
                    enhancementDiv.innerHTML = `
                        <h4>Selected Enhancement</h4>
                        <p>
                            <span class="ability-name" data-description="${escapeHtml(selectedEnhancement.description)}" data-timing="" data-frequency="">${escapeHtml(selectedEnhancement.name)}</span>
                        </p>
                    `;
                    phaseColumn.querySelector('h2').insertAdjacentElement('afterend', enhancementDiv);
                }
            }
        }
        // -------------------------------------
        
        // --- NEW: Check for Reinforcements keyword and add core ability ---
        const hasReinforcements = factionData.units?.some(unit => 
            unit.keywords?.some(kw => kw.toUpperCase() === 'REINFORCEMENTS')
        );

        if (hasReinforcements) {
            phaseAbilities.movement.push({
                name: "Call for Reinforcements",
                description: "Declare: Pick a friendly REINFORCEMENTS unit that has been destroyed. Effect: Set up an identical replacement unit on the battlefield, wholly within friendly territory, wholly within 6\" of the battlefield edge and not in combat. Each REINFORCEMENTS unit can only be replaced once. Replacement units cannot themselves be replaced.",
                source: 'Core Rule',
                timing: 'Movement Phase',
                frequency: 'Once per turn per unit' // Clarified frequency
            });
             console.log("Added 'Call for Reinforcements' to Movement phase.");
        }
        // --- END Reinforcements Check ---

        // --- Gather dynamic abilities by phase --- 
        // Army Rules
        if (factionData.armyRules) {
            factionData.armyRules.forEach(rule => {
                const phaseKey = getPhaseKey(rule.timing);
                if (phaseKey) {
                    phaseAbilities[phaseKey].push({ 
                        name: rule.name, 
                        description: rule.description, 
                        source: 'Army Rule', 
                        timing: rule.timing,
                        frequency: rule.frequency,
                        targeting: rule.targeting, // NEW
                        effects: rule.effects, // NEW
                        usage: rule.usage, // NEW
                        abilityData: rule // Store full data
                    });
                }
            });
        }

        // Regiment Abilities (FILTERED)
        if (factionData.regimentAbilities) {
            factionData.regimentAbilities.forEach(ability => {
                 if (ability.name === selectedAbilityName) {
                     const phaseKey = getPhaseKey(ability.timing);
                     if (phaseKey) {
                         phaseAbilities[phaseKey].push({ 
                             name: ability.name, 
                             description: ability.description, 
                             source: 'Regiment Ability', 
                             timing: ability.timing,
                             frequency: ability.frequency,
                             targeting: ability.targeting, // NEW
                             effects: ability.effects, // NEW
                             usage: ability.usage, // NEW
                             abilityData: ability // Store full data
                         });
                     }
                 }
            });
        }

        // Unit & Weapon Abilities 
        if (factionData.units) {
            factionData.units.forEach(unit => {
                // Unit-level abilities
                if (unit.abilities) {
                    unit.abilities.forEach(ability => {
                        // Skip abilities granted by the selected enhancement — already listed as Enhancement
                        if (selectedEnhancementName && ability.name === selectedEnhancementName) {
                            return;
                        }
                        const phaseKey = getPhaseKey(ability.timing);
                        if (phaseKey) {
                            phaseAbilities[phaseKey].push({ 
                                name: ability.name, 
                                description: ability.description, 
                                source: unit.name, // Source is the unit name
                                timing: ability.timing,
                                frequency: ability.frequency
                            });
                        }
                    });
                }
                // Ranged Weapon abilities 
                if (unit.rangedWeapons) {
                     unit.rangedWeapons.forEach(weapon => {
                         if (weapon.abilities) {
                             weapon.abilities.forEach(ability => {
                                 const phaseKey = getPhaseKey(ability.timing); 
                                 if (phaseKey) {
                                      phaseAbilities[phaseKey].push({ 
                                          name: ability.name, 
                                          description: ability.description, 
                                          source: `${unit.name} (${weapon.name})`, 
                                          timing: ability.timing,
                                          frequency: ability.frequency
                                      });
                                 }
                             });
                         }
                     });
                }
                // Melee Weapon abilities
                 if (unit.meleeWeapons) {
                     unit.meleeWeapons.forEach(weapon => {
                         if (weapon.abilities) {
                             weapon.abilities.forEach(ability => {
                                 const phaseKey = getPhaseKey(ability.timing); 
                                 if (phaseKey) {
                                      phaseAbilities[phaseKey].push({ 
                                          name: ability.name, 
                                          description: ability.description, 
                                          source: `${unit.name} (${weapon.name})`,
                                          timing: ability.timing,
                                          frequency: ability.frequency
                                      });
                                 }
                             });
                         }
                     });
                 }
            });
        }

        // --- Populate HTML --- 
        phaseDetailsElements.forEach(detailsEl => {
            const phaseKey = detailsEl.dataset.phase;
            const summary = detailsEl.querySelector('summary'); // Keep the summary
            
            // Clear previous content except summary
            while (detailsEl.lastChild !== summary) {
                 if (detailsEl.lastChild) {
                    detailsEl.removeChild(detailsEl.lastChild);
                 } else {
                    break; // Should not happen if summary exists
                 }
            }

            const itemsForPhase = [];

            // Add Core Rules First (if any)
            if (corePhaseRules[phaseKey] && corePhaseRules[phaseKey].length > 0) {
                 corePhaseRules[phaseKey].forEach(coreRule => {
                     itemsForPhase.push({ name: coreRule.name, description: coreRule.description, isCore: true });
                 });
            }

            // Add Dynamic Abilities
            if (phaseAbilities[phaseKey] && phaseAbilities[phaseKey].length > 0) {
                phaseAbilities[phaseKey].forEach(ability => {
                    itemsForPhase.push({ 
                        name: ability.name, 
                        description: ability.description, 
                        source: ability.source, 
                        timing: ability.timing,
                        frequency: ability.frequency,
                        targeting: ability.targeting, // NEW
                        effects: ability.effects, // NEW
                        usage: ability.usage, // NEW
                        abilityData: ability.abilityData, // NEW
                        isCore: false 
                    });
                });
            }

            // Build and append the list if there are any items
            if (itemsForPhase.length > 0) {
                const list = document.createElement('ul');
                itemsForPhase.forEach(item => {
                    const listItem = document.createElement('li');
                    if (item.isCore) {
                        // Simple display for core rules
                        listItem.innerHTML = `<strong>${escapeHtml(item.name)}:</strong> ${escapeHtml(item.description)}`;
                    } else {
                        // Tooltip display for dynamic abilities
                        // *** Use data-* attributes for JS tooltip ***
                        const description = escapeHtml(item.description || '');
                        const timing = escapeHtml(item.timing || '');
                        const frequency = escapeHtml(item.frequency || '');
                        const source = escapeHtml(item.source || '');
                        
                        // Check if ability has targeting
                        if (item.targeting && item.effects) {
                            const canUse = canUsePhaseAbility(item);
                            const usageText = item.usage ? getUsageText(item) : '';
                            
                            listItem.innerHTML = `
                                <div class="ability-with-button">
                                    <span class="ability-name" data-description="${description}" data-timing="${timing}" data-frequency="${frequency}">${escapeHtml(item.name)}${usageText}</span>
                                    <span class="ability-source">(${source})</span>
                                    <button class="phase-ability-use-btn ${canUse ? '' : 'disabled'}" 
                                            data-ability-source="${source}"
                                            data-ability-name="${escapeHtml(item.name)}"
                                            ${canUse ? '' : 'disabled'}>
                                        ${canUse ? 'Use' : 'Used'}
                                    </button>
                                </div>
                            `;
                        } else {
                            // Regular ability without targeting
                            listItem.innerHTML = `
                                <span class="ability-name" data-description="${description}" data-timing="${timing}" data-frequency="${frequency}">${escapeHtml(item.name)}</span>
                                <span class="ability-source">(${source})</span>
                            `;
                        }
                    }
                    list.appendChild(listItem);
                });
                detailsEl.appendChild(list); // Append the list after the summary
            } else {
                // Add a 'No specific rules...' message if nothing else is present
                const noContentMsg = document.createElement('p');
                noContentMsg.textContent = '(No specific rules or abilities for this phase)';
                // Apply styles similar to list items for consistency
                noContentMsg.style.fontSize = '0.9em'; 
                noContentMsg.style.padding = '0.5em 0.8em';
                noContentMsg.style.margin = '0';
                noContentMsg.style.borderTop = `1px solid var(--primary-color)`;
                noContentMsg.style.color = 'var(--text-color)'; // Ensure text color matches
                detailsEl.appendChild(noContentMsg);
            }
        });

        setupTooltips(); // *** ADD Call setup after populating phases ***
        attachPhaseAbilityListeners(); // *** ADD Call to attach phase ability listeners ***
    }

    // --- Helper function to escape HTML for attributes ---
    function escapeHtml(unsafe) {
        if (!unsafe) return '';
        return unsafe
             .replace(/&/g, "&amp;")
             .replace(/</g, "&lt;")
             .replace(/>/g, "&gt;")
             .replace(/"/g, "&quot;")
             .replace(/'/g, "&#039;");
    }

    // --- Accordion functionality for Phase Rules ---
    const phaseSections = document.querySelectorAll('#phase-rules-column details.phase-section');
    
    phaseSections.forEach(section => {
        section.addEventListener('toggle', (event) => {
            // If the section was opened
            if (section.open) {
                // Close all other sections
                phaseSections.forEach(otherSection => {
                    if (otherSection !== section && otherSection.open) {
                        otherSection.open = false;
                    }
                });
            }
        });
    });

    // --- JavaScript Tooltip Logic with Touch Support --- 
    let tooltipElement = null;
    let isTouchDevice = false;
    let currentTooltipTarget = null;

    function showTooltip(event, targetSpan) {
        const span = targetSpan || event.target.closest('[data-description]') || event.target;
        const description = span.dataset.description;
        const timing = span.dataset.timing;
        const frequency = span.dataset.frequency;

        if (!description && !timing) {
            return; // Don't show empty tooltip
        }

        // Create tooltip element if it doesn't exist
        if (!tooltipElement) {
            tooltipElement = document.createElement('div');
            tooltipElement.className = 'js-tooltip';
            document.body.appendChild(tooltipElement);
        }

        // Construct content
        let tooltipHTML = '';
        if (timing && timing.toLowerCase() !== 'passive' && timing !== 'N/A') {
            tooltipHTML += `<strong>Timing:</strong> ${timing}<br>`;
        }
        if (frequency && frequency !== 'N/A') {
            tooltipHTML += `<strong>Frequency:</strong> ${frequency}<br>`;
        }
        tooltipHTML += description || '';

        tooltipElement.innerHTML = tooltipHTML;
        tooltipElement.style.display = 'block';
        
        currentTooltipTarget = span;

        if (isTouchDevice) {
            // On touch devices: position tooltip below the element, centered
            const rect = span.getBoundingClientRect();
            const tooltipRect = tooltipElement.getBoundingClientRect();
            
            // Position below the element
            let top = rect.bottom + window.scrollY + 8;
            let left = rect.left + window.scrollX + (rect.width / 2) - (tooltipRect.width / 2);
            
            // Keep within viewport horizontally
            const viewportWidth = window.innerWidth;
            if (left < 10) left = 10;
            if (left + tooltipRect.width > viewportWidth - 10) {
                left = viewportWidth - tooltipRect.width - 10;
            }
            
            // If tooltip would go off bottom, show above instead
            if (top + tooltipRect.height > window.innerHeight + window.scrollY - 10) {
                top = rect.top + window.scrollY - tooltipRect.height - 8;
            }
            
            tooltipElement.style.left = `${left}px`;
            tooltipElement.style.top = `${top}px`;
            tooltipElement.classList.add('touch-active');
        } else {
            // Desktop: position above cursor
            tooltipElement.classList.remove('touch-active');
            const scrollX = window.scrollX || window.pageXOffset;
            const scrollY = window.scrollY || window.pageYOffset;
            let top = event.clientY + scrollY - tooltipElement.offsetHeight - 10;
            let left = event.clientX + scrollX - (tooltipElement.offsetWidth / 2);

            if (top < scrollY) top = scrollY + 5;
            if (left < scrollX) left = scrollX + 5;
            
            // Check right edge
            const viewportWidth = window.innerWidth;
            if (left + tooltipElement.offsetWidth > viewportWidth + scrollX - 10) {
                left = viewportWidth + scrollX - tooltipElement.offsetWidth - 10;
            }

            tooltipElement.style.top = `${top}px`;
            tooltipElement.style.left = `${left}px`;
        }
    }

    function hideTooltip() {
        if (tooltipElement) {
            tooltipElement.style.display = 'none';
            tooltipElement.classList.remove('touch-active');
        }
        currentTooltipTarget = null;
    }

    function handleTooltipTouch(event) {
        const span = event.target.closest('[data-description]');
        
        if (span) {
            // Tapped on an ability - toggle tooltip
            event.preventDefault();
            event.stopPropagation();
            
            if (currentTooltipTarget === span && tooltipElement?.style.display === 'block') {
                // Tapping same element - hide tooltip
                hideTooltip();
            } else {
                // Show tooltip for this element
                hideTooltip();
                showTooltip(event, span);
            }
        } else if (tooltipElement?.style.display === 'block') {
            // Tapped elsewhere - hide tooltip (unless tapped on tooltip itself)
            if (!event.target.closest('.js-tooltip')) {
                hideTooltip();
            }
        }
    }

    function setupTooltips() {
        // Remove previous listeners if any
        document.querySelectorAll('.ability-name').forEach(span => {
            span.removeEventListener('mouseover', showTooltip);
            span.removeEventListener('mouseout', hideTooltip);
        });

        // Add new listeners for desktop hover
        document.querySelectorAll('.ability-name').forEach(span => {
            span.addEventListener('mouseover', showTooltip);
            span.addEventListener('mouseout', hideTooltip);
        });
        
        // Touch support: detect touch device and handle touches
        if (!document._tooltipTouchSetup) {
            document._tooltipTouchSetup = true;
            
            // Detect touch device
            document.addEventListener('touchstart', () => {
                isTouchDevice = true;
            }, { once: true, passive: true });
            
            // Handle touch on abilities
            document.addEventListener('touchend', handleTooltipTouch, { passive: false });
        }
    }

    // --- NEW: Back Button Navigation --- 
    const backButton = document.getElementById('back-button');
    if (backButton) {
        backButton.addEventListener('click', () => {
            window.location.href = 'index.html';
        });
    } else {
        console.error("Could not find the back button (#back-button) to attach listener.");
    }
    
    // Load battle tactics data
    loadBattleTactics();
    loadTwistDecks();

    // --- GAME STATE MANAGEMENT ---
    let gameState = {
        isGameActive: false,
        currentRound: 1,
        currentTurn: 'player', // 'player' or 'enemy'
        startingPlayer: null,
        currentPhase: 0, // Index of current phase
        phases: ['hero', 'movement', 'shooting', 'charge', 'combat', 'end'],
        phaseNames: ['Hero Phase', 'Movement Phase', 'Shooting Phase', 'Charge Phase', 'Combat Phase', 'End of Turn'],
        roundTurnsCompleted: 0, // Track how many turns have been completed in current round
        // Card system
        allCards: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        drawnCards: [],
        currentRoundCards: [],
        cardsByRound: {}, // Track which cards were drawn in which round
        usedCards: [], // Track which cards have been used
        keptCards: [], // Track which cards are kept for next round
        scoredCards: [], // Track which cards have been scored
        // New centralized card status storage
        cardStates: {}, // Store each card's status: Pending, Used, Scored, Kept, Discarded
        battleTactics: [], // Will store battle tactics data
        // Twist system (Fire and Jade decks for solo play)
        twistDeckId: null,
        twistDeckName: '',
        currentTwist: null,
        twistByRound: {},
        drawnTwistIds: [],
        endRoundTwistScored: {},
        pendingTwistPoints: 0,
        pendingEndRoundTwistPoints: 0,
        // Scoring system
        scores: {
            rounds: {}, // Store scores for each round
            gameTotal: 0
        },
        // Ability usage tracking
        abilityUsage: {}, // Format: "unitName:abilityName" -> { used: number, maxUses: number, resetPeriod: string }
        // Phase ability usage tracking
        enhancementUsage: {}, // Track enhancement ability uses
        regimentAbilityUsage: {}, // Track regiment ability uses
        armyRuleUsage: {}, // Track army rule uses
        // Effect system
        effectSymbols: {
            "charge_roll": "⚡",
            "save": "🛡️", 
            "move": "🏃",
            "wound": "💪",
            "attack": "⚔️",
            "hit": "🎯",
            "rend": "🗡️",
            "damage": "💥"
        }
    };

    // --- GAME CONTROLS ---
    const startGameBtn = document.getElementById('start-game-btn');
    const gameSetup = document.getElementById('game-setup');
    const gameInProgress = document.getElementById('game-in-progress');
    const nextPhaseBtn = document.getElementById('next-phase-btn');
    const endGameBtn = document.getElementById('end-game-btn');
    const currentTurnSpan = document.getElementById('current-turn');
    const currentRoundSpan = document.getElementById('current-round');
    const currentPhaseSpan = document.getElementById('current-phase');
    const turnIndicator = document.querySelector('.turn-indicator');
    const currentScoreSpan = document.getElementById('current-score');
    const currentCardsDisplay = document.getElementById('current-cards-display');
    const viewAllCardsBtn = document.getElementById('view-all-cards-btn');
    const allCardsModal = document.getElementById('all-cards-modal');
    const allCardsGrid = document.getElementById('all-cards-grid');
    
    // Track which modal was open before card details modal
    let previousModal = null;
    
    // --- ABILITY TARGETING SYSTEM ---
    /**
     * Represents an active ability effect applied to a unit
     * @class AbilityEffect
     */
    class AbilityEffect {
        /**
         * Creates a new ability effect
         * @param {Object} ability - The ability that created this effect
         * @param {Object} target - The unit this effect is applied to
         * @param {Object} caster - The unit that cast this ability
         * @param {string} duration - How long the effect lasts (until_end_of_phase, until_end_of_turn, until_end_of_round)
         * @param {string[]} activePhases - Which phases this effect is active in
         */
        constructor(ability, target, caster, duration, activePhases) {
            this.id = generateUniqueId();
            this.ability = ability;
            this.target = target;
            this.caster = caster;
            this.duration = duration;
            this.activePhases = activePhases;
            this.appliedAt = {
                turn: gameState.currentTurn,
                phase: gameState.currentPhase,
                round: gameState.currentRound
            };
            this.isActive = true;
        }
        
        /**
         * Checks if this effect has expired based on its duration
         * @returns {boolean} True if the effect has expired
         */
        isExpired() {
            const currentTurn = gameState.currentTurn;
            const currentPhase = gameState.currentPhase;
            const currentRound = gameState.currentRound;
            
            switch (this.duration) {
                case 'until_end_of_phase':
                    return currentPhase !== this.appliedAt.phase || 
                           currentTurn !== this.appliedAt.turn ||
                           currentRound !== this.appliedAt.round;
                case 'until_end_of_turn':
                    return currentTurn !== this.appliedAt.turn ||
                           currentRound !== this.appliedAt.round;
                case 'until_end_of_round':
                    return currentRound !== this.appliedAt.round;
                case 'until_start_of_next_phase':
                    // Expire as soon as the phase index changes (same turn/round)
                    return currentPhase !== this.appliedAt.phase ||
                           currentTurn !== this.appliedAt.turn ||
                           currentRound !== this.appliedAt.round;
                case 'until_start_of_next_hero_phase': {
                    // "Until the start of your next hero phase" (Shield of Azyr, etc.)
                    const heroPhaseIndex = 0;
                    // Between rounds nobody has started a turn yet, so it cannot be anyone's hero phase
                    if (gameState.roundTurnsCompleted >= 2) return false;
                    if (currentPhase !== heroPhaseIndex || currentTurn !== 'player') return false;
                    // Still in the turn it was used in — keep it
                    return currentRound !== this.appliedAt.round || this.appliedAt.turn !== 'player';
                }
                default:
                    return false;
            }
        }
        
        /**
         * Checks if this effect is active in the current game phase
         * @returns {boolean} True if the effect is active in the current phase
         */
        isActiveInCurrentPhase() {
            if (!this.isActive) return false;
            if (this.isExpired()) return false;
            
            // Safety check for gameState and phaseNames
            if (!gameState || !gameState.phaseNames || gameState.currentPhase === undefined) {
                console.warn('GameState or phaseNames not available');
                return false;
            }
            
            const currentPhaseName = gameState.phaseNames[gameState.currentPhase];
            if (!currentPhaseName) {
                console.warn('Current phase name not found');
                return false;
            }
            
            const currentPhaseLower = currentPhaseName.toLowerCase();
            
            // Map JSON phase names to actual phase names
            const phaseMapping = {
                'hero_phase': 'hero',
                'movement_phase': 'movement', 
                'shooting_phase': 'shooting',
                'charge_phase': 'charge',
                'combat_phase': 'combat',
                'taking_damage': 'taking damage',
                'end_of_turn': 'end of turn'
            };
            
            return this.activePhases.some(phase => {
                if (!phase) return false;
                const key = phase.toLowerCase();
                if (key === 'all') return true;
                const mappedPhase = phaseMapping[key] || key;
                return currentPhaseLower.includes(mappedPhase);
            });
        }
    }
    
    /**
     * Handles targeting validation for abilities
     * @class TargetingSystem
     */
    class TargetingSystem {
        /**
         * Gets all valid targets for an ability
         * @param {Object} ability - The ability to find targets for
         * @param {Object} caster - The unit casting the ability
         * @returns {Object[]} Array of valid target units
         */
        getValidTargets(ability, caster) {
            if (!ability.targeting) return [];
            
            const criteria = ability.targeting.targeting_criteria;
            const range = ability.targeting.range;
            const validTargets = [];
            
            // Get all friendly units (for now, we'll implement range checking later)
            const allUnits = gameState.factionData?.units || [];
            
            // Debug: Check if faction data is loaded
            if (!gameState.factionData) {
                console.error('gameState.factionData is not loaded!');
                return [];
            }
            
            if (!allUnits || allUnits.length === 0) {
                console.error('No units found in faction data!');
                return [];
            }
            
            console.log('Targeting debug:', {
                ability: ability.name,
                caster: caster.name,
                criteria: criteria,
                gameStateFactionData: gameState.factionData,
                allUnitsCount: allUnits.length,
                allUnits: allUnits.map(u => ({ name: u.name, keywords: u.keywords }))
            });
            
            allUnits.forEach(unit => {
                const isValid = this.isValidTarget(unit, criteria, caster);
                console.log(`Checking ${unit.name}:`, {
                    keywords: unit.keywords,
                    isValid: isValid,
                    criteria: criteria
                });
                
                if (isValid) {
                    validTargets.push(unit);
                }
            });
            
            return validTargets;
        }
        
        /**
         * Checks if a unit is a valid target for an ability
         * @param {Object} unit - The unit to check
         * @param {Object} criteria - The targeting criteria
         * @param {Object} caster - The unit casting the ability
         * @returns {boolean} True if the unit is a valid target
         */
        isValidTarget(unit, criteria, caster) {
            // Check if unit matches keywords
            if (criteria.keywords) {
                const unitKeywords = unit.keywords || [];
                const hasRequiredKeywords = criteria.keywords.every(keyword =>
                    unitKeywords.some(unitKeyword => 
                        unitKeyword.toLowerCase() === keyword.toLowerCase()
                    )
                );
                if (!hasRequiredKeywords) return false;
            }

            // At least one of these is enough, e.g. "an INFANTRY or CAVALRY unit"
            if (criteria.any_keywords) {
                const unitKeywords = (unit.keywords || []).map(keyword => keyword.toLowerCase());
                if (!criteria.any_keywords.some(keyword => unitKeywords.includes(keyword.toLowerCase()))) {
                    return false;
                }
            }
            
            // Check if excluding self
            if (criteria.exclude_self && unit.name === caster.name) {
                return false;
            }
            
            // Check if excluding general
            if (criteria.exclude_general && unit.keywords && unit.keywords.includes('HERO')) {
                return false;
            }
            
            // Check max targets (will be handled at selection level)
            
            return true;
        }
    }
    
    /**
     * Manages active effects and their lifecycle
     * @class EffectManager
     */
    class EffectManager {
        constructor() {
            this.activeEffects = [];
            this.effectHistory = [];
        }
        
        /**
         * Adds a new effect to the active effects list
         * @param {AbilityEffect} effect - The effect to add
         */
        addEffect(effect) {
            this.activeEffects.push(effect);
            this.effectHistory.push({
                ...effect,
                addedAt: new Date().toISOString()
            });
            this.updateEffectDisplay();
        }
        
        /**
         * Removes an effect by its ID
         * @param {string} effectId - The ID of the effect to remove
         */
        removeEffect(effectId) {
            const effectIndex = this.activeEffects.findIndex(e => e.id === effectId);
            if (effectIndex !== -1) {
                const effect = this.activeEffects[effectIndex];
                this.activeEffects.splice(effectIndex, 1);
                this.effectHistory.push({
                    ...effect,
                    removedAt: new Date().toISOString()
                });
                this.updateEffectDisplay();
            }
        }
        
        getEffectsForUnit(unitName) {
            return this.activeEffects.filter(effect => 
                effect.target.name === unitName && effect.isActive
            );
        }
        
        cleanupExpiredEffects() {
            const expiredEffects = this.activeEffects.filter(effect => {
                try {
                    return effect && effect.isExpired && effect.isExpired();
                } catch (error) {
                    console.warn('Error checking if effect is expired:', error, effect);
                    return true; // Remove problematic effects
                }
            });
            expiredEffects.forEach(effect => {
                this.removeEffect(effect.id);
            });
        }
        
        updateEffectDisplay() {
            console.log('Updating effect display for', this.activeEffects.length, 'active effects');
            
            // Update all unit cards to show their current effects
            const unitCards = document.querySelectorAll('.unit-card');
            unitCards.forEach(card => {
                this.updateUnitCardEffects(card);
            });
        }
        
        updateUnitCardEffects(unitCard) {
            // Get the unit name from the card
            const unitNameElement = unitCard.querySelector('h3');
            if (!unitNameElement) return;
            
            const unitName = unitNameElement.textContent;
            
            // Get effects for this unit
            const unitEffects = this.getEffectsForUnit(unitName);
            
            // Remove existing effect indicators
            unitCard.classList.remove('has-effects', 'has-active-effects');
            
            // Remove existing temporary effect abilities
            const existingTempAbilities = unitCard.querySelectorAll('.temp-effect-ability');
            existingTempAbilities.forEach(ability => ability.remove());
            
            // Remove existing effect symbol badges
            const existingEffectBadges = unitCard.querySelectorAll('.effect-badges');
            existingEffectBadges.forEach(badge => badge.remove());
            
            // Add visual indicators if there are active effects
            if (unitEffects.length > 0) {
                unitCard.classList.add('has-effects');
                
                // Check if any effects are active in current phase
                const activeEffects = unitEffects.filter(effect => {
                    try {
                        return effect && effect.isActiveInCurrentPhase && effect.isActiveInCurrentPhase();
                    } catch (error) {
                        console.warn('Error checking if effect is active:', error, effect);
                        return false;
                    }
                });
                
                if (activeEffects.length > 0) {
                    unitCard.classList.add('has-active-effects');
                    
                    // Add effect symbol badges to unit card header
                    this.addEffectSymbolBadges(unitCard, activeEffects);
                    
                    // Add temporary effect abilities to the abilities list
                    const abilitiesList = unitCard.querySelector('.abilities-list');
                    if (abilitiesList) {
                        activeEffects.forEach(effect => {
                            const tempAbility = document.createElement('li');
                            tempAbility.className = 'temp-effect-ability';
                            
                            const abilitySpan = document.createElement('span');
                            abilitySpan.className = 'ability-name temp-effect';
                            abilitySpan.setAttribute('data-description', effect.ability.effects[0]?.description || 'Active effect');
                            abilitySpan.setAttribute('data-timing', 'Active Effect');
                            abilitySpan.setAttribute('data-frequency', 'Temporary');
                            abilitySpan.textContent = `${effect.ability.effects[0]?.symbol || '⚡'} ${effect.ability.name}`;
                            
                            // Add tooltip event listeners (same as other ability names)
                            abilitySpan.addEventListener('mouseover', showTooltip);
                            abilitySpan.addEventListener('mouseout', hideTooltip);
                            abilitySpan.addEventListener('mousemove', (e) => {
                                // Update position on mouse move
                            });
                            
                            // Add click handler for debugging
                            abilitySpan.addEventListener('click', () => {
                                console.log('Temporary effect clicked:', effect);
                            });
                            
                            tempAbility.appendChild(abilitySpan);
                            abilitiesList.appendChild(tempAbility);
                        });
                    }
                }
            }
        }
        
        addEffectSymbolBadges(unitCard, activeEffects) {
            // Create effect badges container
            const effectBadges = document.createElement('div');
            effectBadges.className = 'effect-badges';
            
            // Group effects by stat type for stacking display
            const effectsByStat = {};
            activeEffects.forEach(effect => {
                const statType = effect.ability.effects[0]?.stat || 'unknown';
                if (!effectsByStat[statType]) {
                    effectsByStat[statType] = [];
                }
                effectsByStat[statType].push(effect);
            });
            
            // Create symbol badges for each stat type
            Object.entries(effectsByStat).forEach(([statType, effects]) => {
                const symbol = gameState.effectSymbols[statType] || '⚡';
                const badge = document.createElement('span');
                badge.className = 'effect-badge';
                badge.textContent = symbol;
                badge.title = this.createEffectTooltip(effects);
                
                // Add click handler for debugging
                badge.addEventListener('click', () => {
                    console.log('Effect badge clicked:', { statType, effects });
                });
                
                effectBadges.appendChild(badge);
            });
            
            // Insert effect badges after the unit name
            const unitNameElement = unitCard.querySelector('h3');
            if (unitNameElement && unitNameElement.parentNode) {
                unitNameElement.parentNode.insertBefore(effectBadges, unitNameElement.nextSibling);
            }
        }
        
        createEffectTooltip(effects) {
            return effects.map(effect => {
                const effectData = effect.ability.effects[0];
                const caster = effect.caster.name;
                const duration = effect.duration;
                const phases = effect.activePhases.join(', ');
                const modifier = effectData?.modifier || '+1';
                const description = effectData?.description || 'Active effect';
                
                // Add command source indicator
                const source = caster.includes('Command') || caster.includes('Scroll') || caster.includes('Stand') || caster.includes('Rise') || caster.includes('Fall') || caster.includes('Go') ? '⚡ COMMAND' : caster;
                
                return `${effect.ability.name} (${source}): ${description}\nModifier: ${modifier}\nDuration: ${duration}\nActive in: ${phases}`;
            }).join('\n\n');
        }
        
        removeAllEffectsForUnit(unitName) {
            const effectsToRemove = this.activeEffects.filter(effect => 
                effect.target.name === unitName
            );
            
            effectsToRemove.forEach(effect => {
                this.removeEffect(effect.id);
            });
            
            console.log(`Removed ${effectsToRemove.length} effects for unit: ${unitName}`);
        }
        
        validateEffectData(effectData) {
            if (!effectData || !effectData.ability || !effectData.target || !effectData.caster) {
                console.warn('Invalid effect data provided:', effectData);
                return false;
            }
            
            if (!effectData.ability.effects || effectData.ability.effects.length === 0) {
                console.warn('Ability has no effects defined:', effectData.ability);
                return false;
            }
            
            return true;
        }
    }
    
    // Initialize targeting system and effect manager
    const targetingSystem = new TargetingSystem();
    const effectManager = new EffectManager();
    
    // Helper function to generate unique IDs
    function generateUniqueId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }
    
    // --- ABILITY USAGE TRACKING ---
    function getAbilityUsageKey(unitName, abilityName) {
        return `${unitName}:${abilityName}`;
    }
    
    function getSelectedEnhancementName() {
        return decodeURIComponent(getQueryParam('enhancement') || '');
    }

    /** Uses spent of a unit's ability, or null when it can be used any number of times. */
    function getUnitAbilityUsage(unitName, abilityName) {
        const unit = gameState.factionData?.units?.find(u => u.name === unitName);
        const limits = unit?.abilities?.find(a => a.name === abilityName)?.usage;
        if (!limits) return null;

        // The selected enhancement is on the unit card and in the phase rules, and both share one count
        const isEnhancement = abilityName === getSelectedEnhancementName();
        const store = isEnhancement ? gameState.enhancementUsage : gameState.abilityUsage;
        const key = isEnhancement
            ? getEnhancementUsageKey(abilityName)
            : getAbilityUsageKey(unitName, abilityName);
        if (!store[key]) {
            store[key] = { used: 0, maxUses: limits.max_uses, resetPeriod: limits.reset_period };
        }
        return store[key];
    }

    function canUseAbility(unitName, abilityName) {
        const usage = getUnitAbilityUsage(unitName, abilityName);
        return !usage || usage.used < usage.maxUses;
    }
    
    function useAbility(unitName, abilityName) {
        const usage = getUnitAbilityUsage(unitName, abilityName);
        if (usage) {
            usage.used++;
            console.log(`Used ${abilityName} (${usage.used}/${usage.maxUses})`);
            refreshAbilityButtons();
        }
    }

    function targetsEnemy(ability) {
        return (ability.targeting?.type || '').toLowerCase().includes('enemy');
    }

    // Solo has no enemy units to pick, so abilities aimed at them are only marked as used.
    // Those without a limit of their own come back next turn, as each phase happens once per turn.
    function limitEnemyAbilities(factionData) {
        const unitAbilities = (factionData.units || []).flatMap(unit => unit.abilities || []);
        [
            ...unitAbilities,
            ...(factionData.armyRules || []),
            ...(factionData.regimentAbilities || []),
            ...(factionData.enhancements || [])
        ].forEach(ability => {
            if (targetsEnemy(ability) && !ability.usage) {
                ability.usage = { max_uses: 1, reset_period: 'per_turn' };
            }
        });
    }

    // An ability can be on a unit card and in the phase rules, so both must show the new count
    function refreshAbilityButtons() {
        refreshUnitAbilityButtons();
        if (gameState.factionData) populatePhaseRules(gameState.factionData);
    }

    // Unit cards are only drawn once, so their Use buttons must be brought up to date after any change
    function refreshUnitAbilityButtons() {
        unitCardsContainer.querySelectorAll('.ability-activate-btn').forEach(button => {
            const { unitName, abilityName } = button.dataset;
            const canUse = canUseAbility(unitName, abilityName);
            const usage = getUnitAbilityUsage(unitName, abilityName);
            button.disabled = !canUse;
            button.classList.toggle('disabled', !canUse);
            button.textContent = canUse ? 'Use' : 'Used';
            button.previousElementSibling.textContent =
                abilityName + (usage ? ` (${usage.used}/${usage.maxUses})` : '');
        });
    }
    
    function resetAbilityUsage(resetPeriod) {
        [
            gameState.abilityUsage,
            gameState.enhancementUsage,
            gameState.regimentAbilityUsage,
            gameState.armyRuleUsage
        ].forEach(store => {
            Object.values(store).forEach(usage => {
                if (usage.resetPeriod === resetPeriod) usage.used = 0;
            });
        });
        refreshAbilityButtons();
    }
    
    // --- PHASE ABILITY USAGE TRACKING ---
    function getEnhancementUsageKey(abilityName) {
        return `enhancement_${abilityName}`;
    }
    
    function getRegimentAbilityUsageKey(abilityName) {
        return `regiment_${abilityName}`;
    }
    
    function getArmyRuleUsageKey(abilityName) {
        return `army_rule_${abilityName}`;
    }
    
    function canUseEnhancementAbility(abilityName, maxUses) {
        const key = getEnhancementUsageKey(abilityName);
        const usage = gameState.enhancementUsage[key];
        if (!usage) return true;
        return usage.used < maxUses;
    }
    
    function canUseRegimentAbility(abilityName, maxUses) {
        const key = getRegimentAbilityUsageKey(abilityName);
        const usage = gameState.regimentAbilityUsage[key];
        if (!usage) return true;
        return usage.used < maxUses;
    }
    
    function canUseArmyRule(abilityName, maxUses) {
        const key = getArmyRuleUsageKey(abilityName);
        const usage = gameState.armyRuleUsage[key];
        if (!usage) return true;
        return usage.used < maxUses;
    }
    
    function trackEnhancementUsage(abilityName, maxUses, resetPeriod) {
        const key = getEnhancementUsageKey(abilityName);
        if (!gameState.enhancementUsage[key]) {
            gameState.enhancementUsage[key] = { used: 0, maxUses, resetPeriod };
        }
        gameState.enhancementUsage[key].used++;
    }
    
    function trackRegimentAbilityUsage(abilityName, maxUses, resetPeriod) {
        const key = getRegimentAbilityUsageKey(abilityName);
        if (!gameState.regimentAbilityUsage[key]) {
            gameState.regimentAbilityUsage[key] = { used: 0, maxUses, resetPeriod };
        }
        gameState.regimentAbilityUsage[key].used++;
    }
    
    function trackArmyRuleUsage(abilityName, maxUses, resetPeriod) {
        const key = getArmyRuleUsageKey(abilityName);
        if (!gameState.armyRuleUsage[key]) {
            gameState.armyRuleUsage[key] = { used: 0, maxUses, resetPeriod };
        }
        gameState.armyRuleUsage[key].used++;
    }
    
    function canUsePhaseAbility(phaseAbility) {
        if (!phaseAbility.usage) return true;
        
        const source = phaseAbility.source;
        const abilityName = phaseAbility.name;
        const maxUses = phaseAbility.usage.max_uses;
        
        if (source === 'Enhancement') {
            return canUseEnhancementAbility(abilityName, maxUses);
        } else if (source === 'Regiment Ability') {
            return canUseRegimentAbility(abilityName, maxUses);
        } else if (source === 'Army Rule') {
            return canUseArmyRule(abilityName, maxUses);
        }
        return true;
    }
    
    function getUsageText(phaseAbility) {
        if (!phaseAbility.usage) return '';
        
        const source = phaseAbility.source;
        const abilityName = phaseAbility.name;
        let usage;
        
        if (source === 'Enhancement') {
            usage = gameState.enhancementUsage[getEnhancementUsageKey(abilityName)];
        } else if (source === 'Regiment Ability') {
            usage = gameState.regimentAbilityUsage[getRegimentAbilityUsageKey(abilityName)];
        } else if (source === 'Army Rule') {
            usage = gameState.armyRuleUsage[getArmyRuleUsageKey(abilityName)];
        }
        
        if (!usage) return ` (0/${phaseAbility.usage.max_uses})`;
        return ` (${usage.used}/${usage.maxUses})`;
    }
    
    // --- PHASE ABILITY EVENT LISTENERS ---
    function attachPhaseAbilityListeners() {
        document.querySelectorAll('.phase-ability-use-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const abilityName = btn.dataset.abilityName;
                const source = btn.dataset.abilitySource;
                
                // Find the ability data
                const abilityData = findPhaseAbilityData(abilityName, source);
                if (!abilityData) {
                    console.error('Ability data not found:', abilityName);
                    return;
                }
                
                // Show targeting modal
                showPhaseAbilityTargetingModal(abilityData, source);
            });
        });
    }
    
    function findPhaseAbilityData(abilityName, source) {
        const factionData = gameState.factionData;
        if (!factionData) return null;
        
        if (source === 'Enhancement') {
            return factionData.enhancements?.find(e => e.name === abilityName);
        } else if (source === 'Regiment Ability') {
            return factionData.regimentAbilities?.find(r => r.name === abilityName);
        } else if (source === 'Army Rule') {
            return factionData.armyRules?.find(a => a.name === abilityName);
        }
        return null;
    }
    
    // --- PHASE ABILITY TARGETING SYSTEM ---
    function showPhaseAbilityTargetingModal(abilityData, source) {
        if (targetsEnemy(abilityData)) {
            const { max_uses: maxUses, reset_period: resetPeriod } = abilityData.usage;
            trackPhaseAbilityUsage(abilityData.name, source, maxUses, resetPeriod);
            refreshAbilityButtons();
            return;
        }

        // Create caster object (use general or first unit)
        let caster;
        if (source === 'Enhancement' || source === 'Army Rule') {
            // Use general as caster
            caster = gameState.factionData?.units?.find(u => u.keywords?.includes('HERO')) || 
                     gameState.factionData?.units[0] || 
                     { name: 'General', keywords: [] };
        } else {
            // Regiment ability - use any unit
            caster = { name: 'Regiment', keywords: [] };
        }
        
        // Create temporary ability object compatible with targeting system
        const abilityForTargeting = {
            name: abilityData.name,
            description: abilityData.description,
            targeting: abilityData.targeting,
            effects: abilityData.effects
        };
        
        // Store context for later
        currentPhaseAbility = { abilityData, source, caster };
        
        // Get valid targets
        const validTargets = targetingSystem.getValidTargets(abilityForTargeting, caster);
        
        if (validTargets.length === 0) {
            // Otherwise the next target picked would be applied to this ability instead
            currentPhaseAbility = null;
            alert('No valid targets for this ability');
            return;
        }
        
        // Show targeting modal (reuse existing)
        showTargetingModal(abilityForTargeting, caster);
    }
    
    function applyPhaseAbilityEffects(abilityData, target, source, caster) {
        // Apply effects
        getLastingEffects(abilityData).forEach(effectData => {
            const effect = new AbilityEffect(
                { name: abilityData.name, effects: [effectData] },
                target,
                caster,
                effectData.duration,
                effectData.active_phases
            );
            effectManager.addEffect(effect);
        });
        
        // Track usage
        if (abilityData.usage) {
            trackPhaseAbilityUsage(abilityData.name, source, abilityData.usage.max_uses, abilityData.usage.reset_period);
        }
        
        // Update display
        effectManager.updateEffectDisplay();
        refreshAbilityButtons();
        
        // Close modal
        closeTargetingModal();
        
        console.log(`Applied ${source} ability: ${abilityData.name} to ${target.name}`);
    }
    
    function trackPhaseAbilityUsage(abilityName, source, maxUses, resetPeriod) {
        let usageStore;
        let key;
        
        if (source === 'Enhancement') {
            usageStore = gameState.enhancementUsage;
            key = getEnhancementUsageKey(abilityName);
        } else if (source === 'Regiment Ability') {
            usageStore = gameState.regimentAbilityUsage;
            key = getRegimentAbilityUsageKey(abilityName);
        } else if (source === 'Army Rule') {
            usageStore = gameState.armyRuleUsage;
            key = getArmyRuleUsageKey(abilityName);
        }
        
        if (!usageStore[key]) {
            usageStore[key] = { used: 0, maxUses, resetPeriod };
        }
        usageStore[key].used++;
        
        console.log(`Tracked usage for ${abilityName}:`, {
            key: key,
            used: usageStore[key].used,
            maxUses: usageStore[key].maxUses,
            usageStore: usageStore
        });
    }
    
    // Ability activation function with targeting modal
    function activateAbility(ability, caster) {
        console.log(`Activating ability: ${ability.name} from ${caster.name}`);
        
        // Check if ability can be used
        if (!canUseAbility(caster.name, ability.name)) {
            console.log(`Cannot use ${ability.name} - usage limit reached`);
            // Could show a message to the user here
            return;
        }
        
        if (targetsEnemy(ability)) {
            useAbility(caster.name, ability.name);
            return;
        }
        
        // Check if ability has targeting
        if (ability.targeting) {
            console.log('Ability requires targeting - showing targeting modal');
            const validTargets = targetingSystem.getValidTargets(ability, caster);
            console.log('Valid targets:', validTargets.map(t => t.name));
            
            if (validTargets.length > 0) {
                // Show targeting modal
                showTargetingModal(ability, caster);
            } else {
                console.log('No valid targets found for this ability');
                // Could show a message to the user here
            }
        } else {
            // Non-targeting ability - apply directly to caster
            applyAbilityEffects(ability, caster, caster);
        }
    }
    
    // Only effects with a duration are shown on units. Instant ones resolve at once, and entries
    // without a duration (e.g. addAbility) describe how an enhancement changes the unit card.
    function getLastingEffects(ability) {
        return (ability.effects || []).filter(effect => effect.duration && effect.duration !== 'instant');
    }

    function applyAbilityEffects(ability, target, caster) {
        if (!ability.effects) {
            // Nothing to show on the target, but the use still counts
            useAbility(caster.name, ability.name);
            return;
        }
        
        // Validate effect data
        if (!effectManager.validateEffectData({ ability, target, caster })) {
            console.error('Invalid effect data, skipping effect application');
            return;
        }
        
        // Track ability usage
        useAbility(caster.name, ability.name);
        
        getLastingEffects(ability).forEach(effectData => {
            try {
                const effect = new AbilityEffect(
                    { ...ability, effects: [effectData] },
                    target,
                    caster,
                    effectData.duration,
                    effectData.active_phases
                );
                
                effectManager.addEffect(effect);
                console.log(`Applied effect: ${effectData.description} to ${target.name}`);
                
                // Update the display immediately
                effectManager.updateEffectDisplay();
            } catch (error) {
                console.error('Error applying effect:', error, { ability, target, caster, effectData });
            }
        });
    }
    
    // Test function for development (can be called from browser console)
    function testAbilityTargeting() {
        console.log('=== Testing Ability Targeting System ===');
        
        if (!gameState.factionData) {
            console.log('No faction data loaded yet');
            return;
        }
        
        // Find the Saurus Oldblood on Carnosaur
        const caster = gameState.factionData.units.find(u => u.name === 'Saurus Oldblood on Carnosaur');
        if (!caster) {
            console.log('Saurus Oldblood on Carnosaur not found');
            return;
        }
        
        // Find the Ancient Warlord ability
        const ability = caster.abilities.find(a => a.name === 'Ancient Warlord');
        if (!ability) {
            console.log('Ancient Warlord ability not found');
            return;
        }
        
        console.log('Testing ability:', ability.name);
        console.log('Caster:', caster.name);
        
        // Test targeting system
        const validTargets = targetingSystem.getValidTargets(ability, caster);
        console.log('Valid targets found:', validTargets.length);
        validTargets.forEach(target => {
            console.log(`- ${target.name} (${target.keywords.join(', ')})`);
        });
        
        // Test ability activation (this will now show the targeting modal)
        if (validTargets.length > 0) {
            console.log('Activating ability (will show targeting modal)...');
            activateAbility(ability, caster);
        }
        
        console.log('Active effects:', effectManager.activeEffects.length);
        effectManager.activeEffects.forEach(effect => {
            console.log(`- ${effect.ability.name} on ${effect.target.name} (${effect.duration})`);
        });
    }
    
    // Enhanced testing and debugging tools
    function debugEffects() {
        console.log('=== Active Effects Debug ===');
        console.log('Total active effects:', effectManager.activeEffects.length);
        console.log('Current phase:', gameState.phaseNames[gameState.currentPhase]);
        console.log('Current turn:', gameState.currentTurn);
        console.log('Current round:', gameState.currentRound);
        
        effectManager.activeEffects.forEach((effect, index) => {
            console.log(`Effect ${index + 1}:`, {
                ability: effect.ability.name,
                target: effect.target.name,
                caster: effect.caster.name,
                duration: effect.duration,
                activePhases: effect.activePhases,
                isActive: effect.isActive,
                isExpired: effect.isExpired(),
                isActiveInCurrentPhase: effect.isActiveInCurrentPhase(),
                appliedAt: effect.appliedAt
            });
        });
    }
    
    function clearAllEffects() {
        console.log('Clearing all active effects...');
        const count = effectManager.activeEffects.length;
        effectManager.activeEffects.forEach(effect => {
            effectManager.removeEffect(effect.id);
        });
        console.log(`Cleared ${count} effects`);
        effectManager.updateEffectDisplay();
    }
    
    function testEffectPhases() {
        console.log('=== Testing Effect Phase Visibility ===');
        const originalPhase = gameState.currentPhase;
        
        gameState.phaseNames.forEach((phaseName, phaseIndex) => {
            gameState.currentPhase = phaseIndex;
            console.log(`\n--- ${phaseName} ---`);
            
            effectManager.activeEffects.forEach(effect => {
                const isActive = effect.isActiveInCurrentPhase();
                console.log(`${effect.ability.name} on ${effect.target.name}: ${isActive ? 'ACTIVE' : 'inactive'}`);
            });
        });
        
        // Restore original phase
        gameState.currentPhase = originalPhase;
        effectManager.updateEffectDisplay();
        console.log('\nRestored to original phase:', gameState.phaseNames[originalPhase]);
    }
    
    function testEffectStacking() {
        console.log('=== Testing Effect Stacking ===');
        
        if (!gameState.factionData) {
            console.log('No faction data loaded');
            return;
        }
        
        // Find a unit to test stacking on
        const target = gameState.factionData.units.find(u => u.name === 'Saurus Warriors');
        if (!target) {
            console.log('Saurus Warriors not found');
            return;
        }
        
        // Apply multiple effects to the same unit
        const caster1 = gameState.factionData.units.find(u => u.name === 'Saurus Oldblood on Carnosaur');
        const caster2 = gameState.factionData.units.find(u => u.name === 'Saurus Warriors');
        
        if (caster1 && caster2) {
            console.log('Applying multiple effects to test stacking...');
            
            // Create test effects
            const effect1 = new AbilityEffect(
                { name: 'Test Effect 1', effects: [{ stat: 'charge_roll', symbol: '⚡' }] },
                target,
                caster1,
                'until_end_of_turn',
                ['charge_phase']
            );
            
            const effect2 = new AbilityEffect(
                { name: 'Test Effect 2', effects: [{ stat: 'charge_roll', symbol: '⚡' }] },
                target,
                caster2,
                'until_end_of_turn',
                ['charge_phase']
            );
            
            effectManager.addEffect(effect1);
            effectManager.addEffect(effect2);
            
            console.log('Applied 2 charge effects to Saurus Warriors');
            console.log('Check the unit card for stacked effect symbols');
        }
    }
    
    // Make debug functions available globally
    window.debugEffects = debugEffects;
    window.clearAllEffects = clearAllEffects;
    window.testEffectPhases = testEffectPhases;
    window.testEffectStacking = testEffectStacking;
    window.testAbilityTargeting = testAbilityTargeting;
    
    // Test function for Saurus Warriors Battle Cry ability
    function testBattleCry() {
        console.log('=== Testing Battle Cry Ability ===');
        
        if (!gameState.factionData) {
            console.log('No faction data loaded yet');
            return;
        }
        
        // Find the Saurus Warriors
        const caster = gameState.factionData.units.find(u => u.name === 'Saurus Warriors');
        if (!caster) {
            console.log('Saurus Warriors not found');
            return;
        }
        
        // Find the Battle Cry ability
        const ability = caster.abilities.find(a => a.name === 'Battle Cry');
        if (!ability) {
            console.log('Battle Cry ability not found');
            return;
        }
        
        console.log('Testing ability:', ability.name);
        console.log('Caster:', caster.name);
        
        // Test ability activation (this will show the targeting modal)
        activateAbility(ability, caster);
    }
    
    // Test function for effect display
    function testEffectDisplay() {
        console.log('=== Testing Effect Display System ===');
        
        if (!gameState.factionData) {
            console.log('No faction data loaded yet');
            return;
        }
        
        console.log('Current phase:', gameState.phaseNames[gameState.currentPhase]);
        console.log('Active effects:', effectManager.activeEffects.length);
        effectManager.activeEffects.forEach(effect => {
            console.log(`- ${effect.ability.name} on ${effect.target.name}:`, {
                duration: effect.duration,
                activePhases: effect.activePhases,
                isActiveInCurrentPhase: effect.isActiveInCurrentPhase(),
                appliedAt: effect.appliedAt,
                symbol: effect.ability.effects[0]?.symbol
            });
        });
        
        // Check unit cards
        const unitCards = document.querySelectorAll('.unit-card');
        console.log('Unit cards found:', unitCards.length);
        unitCards.forEach(card => {
            const unitName = card.querySelector('h3')?.textContent;
            const effectSymbols = card.querySelector('.effect-symbols');
            console.log(`Unit: ${unitName}, Has effect symbols: ${!!effectSymbols}`);
        });
        
        // Force update effect display
        effectManager.updateEffectDisplay();
        console.log('Effect display updated');
    }
    
    // Test function to change phase for testing effects
    function testChangePhase(phaseIndex) {
        if (phaseIndex >= 0 && phaseIndex < gameState.phases.length) {
            gameState.currentPhase = phaseIndex;
            console.log(`Changed to phase: ${gameState.phaseNames[gameState.currentPhase]}`);
            effectManager.updateEffectDisplay();
            updateGameDisplay();
        } else {
            console.log('Available phases:', gameState.phaseNames.map((name, index) => `${index}: ${name}`));
        }
    }
    
    // Test function to check tooltip functionality
    function testTooltips() {
        console.log('=== Testing Tooltip System ===');
        
        const abilityNames = document.querySelectorAll('.ability-name');
        console.log('Found ability-name elements:', abilityNames.length);
        
        abilityNames.forEach((span, index) => {
            const description = span.getAttribute('data-description');
            const timing = span.getAttribute('data-timing');
            const frequency = span.getAttribute('data-frequency');
            
            console.log(`Element ${index}:`, {
                text: span.textContent,
                description: description,
                timing: timing,
                frequency: frequency,
                hasTooltipListeners: span.onmouseover !== null
            });
        });
        
        // Check for temporary effects specifically
        const tempEffects = document.querySelectorAll('.temp-effect');
        console.log('Found temporary effect elements:', tempEffects.length);
        tempEffects.forEach((span, index) => {
            console.log(`Temp effect ${index}:`, {
                text: span.textContent,
                description: span.getAttribute('data-description'),
                hasTooltipListeners: span.onmouseover !== null
            });
        });
    }
    
    // Test function for ability usage tracking
    function testAbilityUsage() {
        console.log('=== Testing Ability Usage System ===');
        
        console.log('Current ability usage:', gameState.abilityUsage);
        
        // Test specific abilities
        const testAbilities = [
            { unit: 'Saurus Oldblood on Carnosaur', ability: 'Ancient Warlord' },
            { unit: 'Saurus Warriors', ability: 'Battle Cry' },
            { unit: 'Saurus Warriors', ability: 'Desperate Stand' }
        ];
        
        testAbilities.forEach(({ unit, ability }) => {
            const canUse = canUseAbility(unit, ability);
            const usage = gameState.abilityUsage[getAbilityUsageKey(unit, ability)];
            console.log(`${unit} - ${ability}:`, {
                canUse: canUse,
                usage: usage
            });
        });
    }
    
    // Make test functions available globally for console testing
    window.testAbilityTargeting = testAbilityTargeting;
    window.testBattleCry = testBattleCry;
    window.testEffectDisplay = testEffectDisplay;
    window.testChangePhase = testChangePhase;
    window.testTooltips = testTooltips;
    window.testAbilityUsage = testAbilityUsage;
    
    // --- TARGETING MODAL SYSTEM ---
    const targetingModal = document.getElementById('targeting-modal');
    const targetingModalTitle = document.getElementById('targeting-modal-title');
    const targetingAbilityName = document.getElementById('targeting-ability-name');
    const targetingAbilityDescription = document.getElementById('targeting-ability-description');
    const targetingRange = document.getElementById('targeting-range');
    const targetingKeywords = document.getElementById('targeting-keywords');
    const targetingUnitsGrid = document.getElementById('targeting-units-grid');
    const cancelTargetingBtn = document.getElementById('cancel-targeting-btn');
    
    let currentTargetingAbility = null;
    let currentTargetingCaster = null;
    let selectedTarget = null;
    let currentCommandCard = null; // Track command ability context
    let currentPhaseAbility = null; // Track phase ability context
    
    function showTargetingModal(ability, caster) {
        currentTargetingAbility = ability;
        currentTargetingCaster = caster;
        selectedTarget = null;
        
        // Populate modal with ability information
        targetingModalTitle.textContent = `Select Target for ${ability.name}`;
        targetingAbilityName.textContent = ability.name;
        targetingAbilityDescription.textContent = ability.description;
        
        // Show targeting criteria
        if (ability.targeting) {
            targetingRange.textContent = `Range: ${ability.targeting.range}`;
            const { keywords = [], any_keywords: anyKeywords = [] } = ability.targeting.targeting_criteria;
            targetingKeywords.textContent =
                `Keywords: ${keywords.join(', ') || anyKeywords.join(' or ') || 'Any'}`;
        }
        
        // Get valid targets and populate the grid
        const validTargets = targetingSystem.getValidTargets(ability, caster);
        populateTargetingGrid(validTargets);
        
        // Show modal
        targetingModal.style.display = 'flex';
        
        // Add event listeners
        cancelTargetingBtn.onclick = closeTargetingModal;
        
        // Close modal when clicking outside
        window.onclick = function(event) {
            if (event.target === targetingModal) {
                closeTargetingModal();
            }
        };
    }
    
    function populateTargetingGrid(validTargets) {
        targetingUnitsGrid.innerHTML = '';
        
        if (validTargets.length === 0) {
            targetingUnitsGrid.innerHTML = '<p style="text-align: center; color: var(--text-muted); grid-column: 1 / -1;">No valid targets found</p>';
            return;
        }
        
        validTargets.forEach(unit => {
            const unitCard = createTargetingUnitCard(unit);
            targetingUnitsGrid.appendChild(unitCard);
        });
    }
    
    function createTargetingUnitCard(unit) {
        const card = document.createElement('div');
        card.className = 'targeting-unit-card';
        card.dataset.unitName = unit.name;
        
        // Check if unit is valid target
        const isValid = targetingSystem.isValidTarget(unit, currentTargetingAbility.targeting.targeting_criteria, currentTargetingCaster);
        if (!isValid) {
            card.classList.add('invalid');
        }
        
        card.innerHTML = `
            <div class="targeting-unit-name">${unit.name}</div>
            <div class="targeting-unit-keywords">${unit.keywords.join(', ')}</div>
            <div class="targeting-unit-stats">
                <div class="targeting-unit-stat">
                    <span class="stat-label">Move:</span>
                    <span>${unit.stats.move}</span>
                </div>
                <div class="targeting-unit-stat">
                    <span class="stat-label">Health:</span>
                    <span>${unit.stats.health}</span>
                </div>
                <div class="targeting-unit-stat">
                    <span class="stat-label">Control:</span>
                    <span>${unit.stats.control}</span>
                </div>
                <div class="targeting-unit-stat">
                    <span class="stat-label">Save:</span>
                    <span>${unit.stats.save}</span>
                </div>
            </div>
        `;
        
        // Add click handler
        card.addEventListener('click', () => {
            if (card.classList.contains('invalid')) return;
            
            // Remove previous selection
            document.querySelectorAll('.targeting-unit-card.selected').forEach(c => {
                c.classList.remove('selected');
            });
            
            // Select this card
            card.classList.add('selected');
            selectedTarget = unit;
            
            // Check context: command, phase ability, or regular ability
            if (currentCommandCard) {
                // Apply command effects
                applyCommandEffects(currentCommandCard, selectedTarget);
                currentCommandCard = null; // Clear context
            } else if (currentPhaseAbility) {
                // Apply phase ability effects
                applyPhaseAbilityEffects(
                    currentPhaseAbility.abilityData,
                    selectedTarget,
                    currentPhaseAbility.source,
                    currentPhaseAbility.caster
                );
                currentPhaseAbility = null; // Clear context
            } else {
                // Apply regular ability effects
                applyAbilityEffects(currentTargetingAbility, selectedTarget, currentTargetingCaster);
                closeTargetingModal();
            }
        });
        
        return card;
    }
    
    function closeTargetingModal() {
        targetingModal.style.display = 'none';
        currentTargetingAbility = null;
        currentTargetingCaster = null;
        selectedTarget = null;
        currentCommandCard = null; // Clear command context
        currentPhaseAbility = null; // Clear phase ability context
    }
    
    // --- COMMAND ABILITY TARGETING ---
    function showCommandTargetingModal(card) {
        // Store current command context
        currentCommandCard = card;
        
        // Create temporary ability object compatible with targeting system
        const commandAsAbility = {
            name: card.command.name,
            description: card.command.effect,
            targeting: card.command.targeting,
            effects: card.command.effects
        };
        
        // Create temporary caster (use general or first unit)
        const caster = gameState.factionData?.units[0] || { name: 'Command', keywords: [] };
        
        // Get valid targets
        const validTargets = targetingSystem.getValidTargets(commandAsAbility, caster);
        
        if (validTargets.length === 0) {
            // Otherwise the next target picked would mark this card as used
            currentCommandCard = null;
            alert('No valid targets for this command ability');
            return;
        }
        
        // Show targeting modal (reuse existing modal)
        showTargetingModal(commandAsAbility, caster);
    }
    
    function applyCommandEffects(card, target) {
        // Create caster object
        const caster = { name: card.command.name, keywords: [] };
        
        // Apply effects using existing effect manager
        getLastingEffects(card.command).forEach(effectData => {
            const effect = new AbilityEffect(
                { name: card.command.name, effects: [effectData] },
                target,
                caster,
                effectData.duration,
                effectData.active_phases
            );
            
            effectManager.addEffect(effect);
            console.log(`Applied command effect: ${effectData.description} to ${target.name}`);
        });
        
        // Mark card as used
        markCommandAsUsed(card.cardNumber);
        
        // Close targeting modal
        closeTargetingModal();
        
        // Close tactic modal, forgetting the window it was opened from so that it cannot reopen later
        tacticModal.style.display = 'none';
        tacticModal.classList.remove('modal-stack-top');
        previousModal = null;
        
        // Update effect display
        effectManager.updateEffectDisplay();
    }
    
    function markCommandAsUsed(cardNumber) {
        setCardStatus(cardNumber, 'Used');
        useCommandBtn.textContent = 'Command Used';
        useCommandBtn.disabled = true;
        
        // Update card display
        if (showingAllCards) {
            displayAllDrawnCards();
        } else {
            displayCurrentCards();
        }
    }
    
    // --- TURN ORDER SELECTION ---
    const turnOrderSelection = document.getElementById('turn-order-selection');
    const roundNumberSpan = document.getElementById('round-number');
    const playerFirstBtn = document.getElementById('player-first-btn');
    const opponentFirstBtn = document.getElementById('opponent-first-btn');
    
    // --- CARD DISPLAY ---
    const cardDisplay = document.getElementById('card-display');
    const currentCards = document.getElementById('current-cards');
    const cardTitle = document.getElementById('card-title');
    const toggleCardsBtn = document.getElementById('toggle-cards-btn');
    
    let showingAllCards = false;

    // --- MODALS ---
    const turnModal = document.getElementById('turn-modal');
    const yourTurnBtn = document.getElementById('your-turn-btn');
    const enemyTurnBtn = document.getElementById('enemy-turn-btn');
    const gameOverModal = document.getElementById('game-over-modal');
    const newGameBtn = document.getElementById('new-game-btn');
    const closeGameBtn = document.getElementById('close-game-btn');
    
    // --- BATTLE TACTIC MODAL ---
    const tacticModal = document.getElementById('tactic-modal');
    const closeTacticBtn = document.getElementById('close-tactic-btn');
    const useCommandBtn = document.getElementById('use-command-btn');
    
    // --- SCORING MODAL ---
    const scoringModal = document.getElementById('scoring-modal');
    const confirmScoringBtn = document.getElementById('confirm-scoring-btn');
    const battleTacticsScoring = document.getElementById('battle-tactics-scoring');
    const primaryScoreSpan = document.getElementById('primary-score');
    const tacticScoreSpan = document.getElementById('tactic-score');
    const roundTotalSpan = document.getElementById('round-total');
    const gameTotalSpan = document.getElementById('game-total');
    
    // --- CARD DRAWING MODAL ---
    const cardDrawingModal = document.getElementById('card-drawing-modal');
    const confirmCardDrawingBtn = document.getElementById('confirm-card-drawing-btn');
    const cardManagementCards = document.getElementById('card-management-cards');

    // --- CARD FUNCTIONS ---
    function loadBattleTactics() {
        fetch('data/battle_tactics.json')
            .then(response => response.json())
            .then(data => {
                gameState.battleTactics = data.battleTactics;
                console.log('Battle tactics loaded:', gameState.battleTactics);
            })
            .catch(error => {
                console.error('Error loading battle tactics:', error);
            });
    }

    // --- TWIST FUNCTIONS ---
    let twistsData = null;
    let activeTwistDeck = null;
    let twistModalReturn = null;

    function getCurrentTwistMaxPoints() {
        const max = Number(gameState.currentTwist?.maxPoints);
        return Number.isFinite(max) && max > 0 ? max : 0;
    }

    function getTwistScoringTiming(twist = gameState.currentTwist) {
        return twist?.scoringTiming === 'end_of_battle_round'
            ? 'end_of_battle_round'
            : 'end_of_turn';
    }

    function twistScoresAtEndOfTurn() {
        return Boolean(
            gameState.currentTwist &&
            getCurrentTwistMaxPoints() > 0 &&
            getTwistScoringTiming() === 'end_of_turn'
        );
    }

    function twistScoresAtEndOfBattleRound() {
        return Boolean(
            gameState.currentTwist &&
            getCurrentTwistMaxPoints() > 0 &&
            getTwistScoringTiming() === 'end_of_battle_round'
        );
    }

    function loadTwistDecks() {
        fetch('data/twists.json')
            .then((response) => {
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                return response.json();
            })
            .then((data) => {
                twistsData = data;
                console.log('Loaded twist decks for solo play', Object.keys(data.rulesets || {}));
                renderTwistDeckPicker(gameState.twistDeckId);
            })
            .catch((error) => {
                console.error('Error loading twists.json:', error);
                twistsData = { rulesets: {} };
                renderTwistDeckPicker(null);
            });
    }

    function getFireAndJadeTwistDecks() {
        return twistsData?.rulesets?.['fire-and-jade']?.decks || [];
    }

    function selectTwistDeck(deckId) {
        const decks = getFireAndJadeTwistDecks();
        const deck = decks.find((item) => item.id === deckId) || null;
        activeTwistDeck = deck;
        gameState.twistDeckId = deck ? deck.id : null;
        gameState.twistDeckName = deck ? deck.name : '';
        console.log('Solo twist deck selected', gameState.twistDeckId, gameState.twistDeckName);
    }

    function renderTwistDeckPicker(preferredDeckId) {
        const optionsEl = document.getElementById('solo-twist-deck-options');
        if (!optionsEl) return;

        const decks = getFireAndJadeTwistDecks();
        optionsEl.innerHTML = '';

        if (!decks.length) {
            optionsEl.innerHTML = '<p class="solo-twist-deck-intro">Twist decks are still loading.</p>';
            return;
        }

        const selectedId = preferredDeckId && decks.some((d) => d.id === preferredDeckId)
            ? preferredDeckId
            : decks[0].id;

        decks.forEach((deck) => {
            const label = document.createElement('label');
            label.className = 'solo-twist-deck-option';
            const input = document.createElement('input');
            input.type = 'radio';
            input.name = 'solo-twist-deck';
            input.value = deck.id;
            input.checked = deck.id === selectedId;
            const body = document.createElement('span');
            body.className = 'solo-twist-deck-option-body';
            body.innerHTML = `
                <span class="solo-twist-deck-option-title">${escapeHtml(deck.name)}</span>
                <span class="solo-twist-deck-option-desc">${(deck.twists || []).length} twist cards</span>
            `;
            input.addEventListener('change', () => {
                if (!input.checked) return;
                optionsEl.querySelectorAll('.solo-twist-deck-option').forEach((el) => {
                    el.classList.remove('selected');
                });
                label.classList.add('selected');
                selectTwistDeck(deck.id);
            });
            label.appendChild(input);
            label.appendChild(body);
            optionsEl.appendChild(label);
            if (input.checked) label.classList.add('selected');
        });

        selectTwistDeck(selectedId);
    }

    function drawTwistForRound() {
        if (!activeTwistDeck) {
            gameState.currentTwist = null;
            renderCurrentTwistSlot();
            return;
        }

        if (gameState.twistByRound[gameState.currentRound]) {
            gameState.currentTwist = gameState.twistByRound[gameState.currentRound];
            renderCurrentTwistSlot();
            console.log('Reusing twist for round', gameState.currentRound, gameState.currentTwist?.name);
            return;
        }

        const pool = (activeTwistDeck.twists || []).filter(
            (twist) => !gameState.drawnTwistIds.includes(twist.id)
        );
        const source = pool.length ? pool : [...(activeTwistDeck.twists || [])];
        if (!source.length) {
            console.warn('Twist deck is empty; no card drawn');
            gameState.currentTwist = null;
            renderCurrentTwistSlot();
            return;
        }

        const drawn = source[Math.floor(Math.random() * source.length)];
        gameState.currentTwist = drawn;
        gameState.twistByRound[gameState.currentRound] = drawn;
        if (drawn.id && !gameState.drawnTwistIds.includes(drawn.id)) {
            gameState.drawnTwistIds.push(drawn.id);
        }
        renderCurrentTwistSlot();
        console.log(`Drew twist for round ${gameState.currentRound}:`, drawn.name, {
            maxPoints: drawn.maxPoints,
            scoringTiming: getTwistScoringTiming(drawn)
        });
    }

    function renderCurrentTwistSlot() {
        const slot = document.getElementById('solo-twist-slot');
        if (!slot) return;

        const twist = gameState.currentTwist;
        if (!twist) {
            slot.className = 'solo-twist-slot is-empty';
            slot.title = 'No twist drawn yet';
            slot.innerHTML = '<div class="no-cards-message">No twist yet</div>';
            slot.onclick = null;
            return;
        }

        const maxPts = getCurrentTwistMaxPoints();
        slot.className = 'solo-twist-slot is-active';
        slot.title = `${twist.name} (click for details)`;
        slot.innerHTML = `
            <div class="solo-twist-slot-deck">${escapeHtml(gameState.twistDeckName || 'Twist')}</div>
            <div class="solo-twist-slot-name">${escapeHtml(twist.name)}</div>
            <div class="solo-twist-slot-meta">${maxPts > 0 ? `Up to ${maxPts} VP` : 'No VP'}</div>
        `;
        slot.onclick = () => openTwistModal(twist);
    }

    function openTwistModal(twist, fromModal = null) {
        const modal = document.getElementById('solo-twist-modal');
        if (!twist || !modal) return;

        if (fromModal) {
            twistModalReturn = fromModal;
            fromModal.style.display = 'none';
        } else {
            twistModalReturn = null;
        }

        document.getElementById('solo-twist-modal-title').textContent = twist.name || 'Twist';
        document.getElementById('solo-twist-modal-deck').textContent = gameState.twistDeckName || '';
        document.getElementById('solo-twist-modal-flavor').textContent = twist.flavor || '';
        const rulesEl = document.getElementById('solo-twist-modal-rules');
        const rules = Array.isArray(twist.rules) ? twist.rules : [];
        rulesEl.innerHTML = rules.length
            ? `<ul>${rules.map((rule) => `<li>${escapeHtml(rule)}</li>`).join('')}</ul>`
            : '<p>No extra rules listed.</p>';
        document.getElementById('solo-twist-modal-max').textContent = String(getCurrentTwistMaxPoints());
        modal.style.display = 'flex';
        console.log('Opened twist details', twist.name);
    }

    function closeTwistModal() {
        const modal = document.getElementById('solo-twist-modal');
        if (modal) modal.style.display = 'none';
        if (twistModalReturn) {
            twistModalReturn.style.display = 'flex';
            twistModalReturn = null;
        }
    }

    function setPendingTwistPoints(value) {
        const max = getCurrentTwistMaxPoints();
        gameState.pendingTwistPoints = Math.max(0, Math.min(max, Number(value) || 0));
        const input = document.getElementById('solo-twist-points-input');
        if (input) input.value = String(gameState.pendingTwistPoints);
        updateModalScoreDisplay();
    }

    function setupTwistScoringControls() {
        const section = document.getElementById('solo-twist-scoring-section');
        if (!section) return;

        // End-of-battle-round twists are scored after both turns, not here
        if (!gameState.currentTwist || getTwistScoringTiming() !== 'end_of_turn') {
            section.style.display = 'none';
            gameState.pendingTwistPoints = 0;
            return;
        }

        const maxPts = getCurrentTwistMaxPoints();
        section.style.display = 'block';
        document.getElementById('solo-twist-scoring-name').textContent = gameState.currentTwist.name || 'Twist';
        document.getElementById('solo-twist-points-max').textContent = String(maxPts);
        const controls = document.getElementById('solo-twist-points-controls');
        const hint = document.getElementById('solo-twist-scoring-hint');
        if (controls) controls.style.display = maxPts > 0 ? 'flex' : 'none';
        if (hint) {
            hint.textContent = maxPts > 0
                ? 'Add up to the maximum twist points for this card. Scoring does not discard the twist.'
                : 'This twist awards no victory points this round.';
        }

        const existing = gameState.scores.rounds[gameState.currentRound]?.twist;
        gameState.pendingTwistPoints = typeof existing === 'number' ? existing : 0;
        const input = document.getElementById('solo-twist-points-input');
        if (input) input.value = String(gameState.pendingTwistPoints);
    }

    function applyTwistPointsToRound(twistPoints) {
        if (!gameState.scores.rounds[gameState.currentRound]) {
            gameState.scores.rounds[gameState.currentRound] = {
                primary: 0,
                tactics: 0,
                twist: 0,
                total: 0
            };
        }
        const round = gameState.scores.rounds[gameState.currentRound];
        round.twist = Math.max(0, Number(twistPoints) || 0);
        round.total = (round.primary || 0) + (round.tactics || 0) + (round.twist || 0);
        gameState.scores.gameTotal = Object.values(gameState.scores.rounds)
            .reduce((sum, item) => sum + (item.total || 0), 0);
        console.log('Applied twist points to round', gameState.currentRound, round);
    }

    function showEndRoundTwistModal() {
        const modal = document.getElementById('solo-end-round-twist-modal');
        if (!modal || !gameState.currentTwist) {
            proceedAfterRoundTwists();
            return;
        }
        const maxPts = getCurrentTwistMaxPoints();
        document.getElementById('solo-end-round-twist-title').textContent =
            `End of Round ${gameState.currentRound} — Twist Scoring`;
        document.getElementById('solo-end-round-twist-name').textContent =
            `${gameState.currentTwist.name} (up to ${maxPts} VP)`;
        document.getElementById('solo-end-round-twist-max').textContent = String(maxPts);
        const existing = gameState.scores.rounds[gameState.currentRound]?.twist;
        gameState.pendingEndRoundTwistPoints = typeof existing === 'number' ? existing : 0;
        document.getElementById('solo-end-round-twist-input').value =
            String(gameState.pendingEndRoundTwistPoints);
        modal.style.display = 'flex';
        console.log('Opened end-of-round twist scoring', gameState.currentTwist.name);
    }

    function setPendingEndRoundTwistPoints(value) {
        const max = getCurrentTwistMaxPoints();
        gameState.pendingEndRoundTwistPoints = Math.max(0, Math.min(max, Number(value) || 0));
        const input = document.getElementById('solo-end-round-twist-input');
        if (input) input.value = String(gameState.pendingEndRoundTwistPoints);
    }

    function confirmEndRoundTwistScoring() {
        applyTwistPointsToRound(gameState.pendingEndRoundTwistPoints);
        gameState.endRoundTwistScored[gameState.currentRound] = true;
        const modal = document.getElementById('solo-end-round-twist-modal');
        if (modal) modal.style.display = 'none';
        updateGameDisplay();
        proceedAfterRoundTwists();
    }

    function finishCurrentRound() {
        if (twistScoresAtEndOfBattleRound() && !gameState.endRoundTwistScored[gameState.currentRound]) {
            showEndRoundTwistModal();
            return;
        }
        proceedAfterRoundTwists();
    }

    function proceedAfterRoundTwists() {
        // After round 4 there is no next round to keep cards for
        if (gameState.currentRound >= 4) {
            startNextRound();
            return;
        }
        showCardDrawingModal();
    }

    // Card status management functions
    function getCardStatus(cardNumber) {
        return gameState.cardStates[cardNumber] || 'Pending';
    }

    function setCardStatus(cardNumber, status) {
        const validStatuses = ['Pending', 'Used', 'Scored', 'Kept', 'Discarded'];
        if (!validStatuses.includes(status)) {
            console.error(`Invalid card status: ${status}`);
            return;
        }
        
        // Update the centralized status
        gameState.cardStates[cardNumber] = status;
        
        // Update the current cards display if this card is in the current round
        if (gameState.currentRoundCards.includes(cardNumber)) {
            updateCurrentCardsDisplay();
        }
        
        // Update legacy arrays for backward compatibility
        const cardNum = parseInt(cardNumber);
        
        // Remove from all legacy arrays first
        gameState.usedCards = gameState.usedCards.filter(c => c !== cardNum);
        gameState.keptCards = gameState.keptCards.filter(c => c !== cardNum);
        gameState.scoredCards = gameState.scoredCards.filter(c => c !== cardNum);
        
        // Add to appropriate legacy array
        switch (status) {
            case 'Used':
                if (!gameState.usedCards.includes(cardNum)) {
                    gameState.usedCards.push(cardNum);
                }
                break;
            case 'Scored':
                if (!gameState.scoredCards.includes(cardNum)) {
                    gameState.scoredCards.push(cardNum);
                }
                break;
            case 'Kept':
                if (!gameState.keptCards.includes(cardNum)) {
                    gameState.keptCards.push(cardNum);
                }
                break;
        }
        
        console.log(`Card ${cardNumber} status set to: ${status}`);
    }

    // Modal logic controller
    function determineModalAndButtonState(isEndOfRound, isPlayerTurn) {
        const startingPlayer = gameState.startingPlayer || 'player';
        
        // Determine if modal should appear
        let showModal = false;
        let showPrimary = false;
        let availableButtons = [];
        
        if (isEndOfRound) {
            if (startingPlayer === 'player') {
                if (isPlayerTurn) {
                    // Player starts, end of player's turn
                    showModal = true;
                    showPrimary = true;
                    availableButtons = ['score', 'keep'];
                } else {
                    // Player starts, end of enemy's turn  
                    showModal = true;
                    showPrimary = false;
                    availableButtons = ['keep', 'discard'];
                }
            } else {
                // Enemy starts
                if (isPlayerTurn) {
                    // Enemy starts, end of player's turn
                    showModal = true;
                    showPrimary = true;
                    availableButtons = ['score', 'discard', 'keep'];
                } else {
                    // Enemy starts, end of enemy's turn
                    showModal = false;
                    showPrimary = false;
                    availableButtons = [];
                }
            }
        }
        
        return {
            showModal,
            showPrimary,
            allowedActions: availableButtons
        };
    }
    
    function drawCardsForRound() {
        // Start with kept cards from previous round
        const cardsForThisRound = [...gameState.keptCards];
        
        // Set kept cards status back to Pending for the new round
        gameState.keptCards.forEach(cardNumber => {
            setCardStatus(cardNumber, 'Pending');
        });
        gameState.keptCards = []; // Clear kept cards
        
        // Clear any cards that weren't kept (used, scored, or binned)
        gameState.currentRoundCards = [];
        
        // Get available cards (not yet drawn and not kept)
        const availableCards = gameState.allCards.filter(card => 
            !gameState.drawnCards.includes(card) && !cardsForThisRound.includes(card)
        );
        
        // Draw additional cards to reach 3 total
        const cardsToDraw = 3 - cardsForThisRound.length;
        for (let i = 0; i < cardsToDraw && availableCards.length > 0; i++) {
            const randomIndex = Math.floor(Math.random() * availableCards.length);
            const drawnCard = availableCards.splice(randomIndex, 1)[0];
            cardsForThisRound.push(drawnCard);
            gameState.drawnCards.push(drawnCard);
            
            // Set new cards as Pending
            setCardStatus(drawnCard, 'Pending');
        }
        
        // Track which round these cards were drawn in
        gameState.cardsByRound[gameState.currentRound] = cardsForThisRound;
        gameState.currentRoundCards = cardsForThisRound;
        displayCurrentCards();
        updateCurrentCardsDisplay(); // Update the new current cards display
    }
    
    function displayCurrentCards() {
        currentCards.innerHTML = '';
        
        // Get all cards for the current round (regardless of status)
        const currentRoundCards = gameState.cardsByRound[gameState.currentRound] || [];
        
        if (currentRoundCards.length === 0) {
            currentCards.innerHTML = '<p style="color: white; font-style: italic;">No cards drawn for this round</p>';
            return;
        }
        
        currentRoundCards.forEach(cardNumber => {
            const cardElement = document.createElement('div');
            cardElement.className = 'card';
            cardElement.dataset.cardNumber = cardNumber;
            
            // Use the centralized card status system
            const cardStatus = getCardStatus(cardNumber);
            cardElement.classList.add(cardStatus.toLowerCase());
            
            // Find the battle tactic for this card
            const tactic = gameState.battleTactics.find(t => t.cardNumber === cardNumber);
            if (tactic) {
                // Display the tactic name
                cardElement.textContent = tactic.name;
                cardElement.title = `${tactic.name}: ${tactic.requirement} [Status: ${cardStatus}]`; // Show name, requirement, and status on hover
            } else {
                cardElement.textContent = cardNumber;
                cardElement.title = `Card ${cardNumber} [Status: ${cardStatus}]`;
            }
            
            // Add click event
            cardElement.addEventListener('click', () => showTacticDetails(cardNumber));
            currentCards.appendChild(cardElement);
        });
    }
    
    function displayAllDrawnCards() {
        currentCards.innerHTML = '';
        
        if (gameState.drawnCards.length === 0) {
            currentCards.innerHTML = '<p style="color: white; font-style: italic;">No cards drawn yet</p>';
            return;
        }
        
        // Create container for round-organized cards
        const roundsContainer = document.createElement('div');
        roundsContainer.className = 'rounds-container';
        
        // Display cards by round
        Object.keys(gameState.cardsByRound).forEach(roundNumber => {
            const roundCards = gameState.cardsByRound[roundNumber];
            
            // Create round section
            const roundSection = document.createElement('div');
            roundSection.className = 'round-section';
            
            // Add round label
            const roundLabel = document.createElement('div');
            roundLabel.className = 'round-label';
            roundLabel.textContent = `Round ${roundNumber}`;
            roundSection.appendChild(roundLabel);
            
            // Add cards for this round
            const cardsContainer = document.createElement('div');
            cardsContainer.className = 'cards-container';
            
            roundCards.forEach(cardNumber => {
                const cardElement = document.createElement('div');
                cardElement.className = 'card drawn';
                cardElement.dataset.cardNumber = cardNumber;
                
                // Use the centralized card status system
                const cardStatus = getCardStatus(cardNumber);
                cardElement.classList.add(cardStatus.toLowerCase());
                
                // Find the battle tactic for this card
                const tactic = gameState.battleTactics.find(t => t.cardNumber === cardNumber);
                if (tactic) {
                    // Display the tactic name
                    cardElement.textContent = tactic.name;
                    cardElement.title = `${tactic.name}: ${tactic.requirement} [Status: ${cardStatus}]`; // Show name, requirement, and status on hover
                } else {
                    cardElement.textContent = cardNumber;
                    cardElement.title = `Card ${cardNumber} [Status: ${cardStatus}]`;
                }
                
                // Add click event
                cardElement.addEventListener('click', () => showTacticDetails(cardNumber));
                cardsContainer.appendChild(cardElement);
            });
            
            roundSection.appendChild(cardsContainer);
            roundsContainer.appendChild(roundSection);
        });
        
        currentCards.appendChild(roundsContainer);
    }
    
    function showTacticDetails(cardNumber, fromModal = null) {
        const tactic = gameState.battleTactics.find(t => t.cardNumber === cardNumber);
        if (!tactic) return;
        
        // Track which modal was open before this one
        if (fromModal) {
            previousModal = fromModal;
        }
        
        const tacticTitle = document.getElementById('tactic-title');
        const tacticDescription = document.getElementById('tactic-description');
        const tacticRequirement = document.getElementById('tactic-requirement');
        const commandName = document.getElementById('command-name');
        const commandTiming = document.getElementById('command-timing');
        const commandDeclare = document.getElementById('command-declare');
        const commandEffect = document.getElementById('command-effect');
        
        tacticTitle.textContent = tactic.name;
        document.getElementById('tactic-number').textContent = cardNumber;
        tacticDescription.textContent = tactic.description;
        tacticRequirement.textContent = tactic.requirement;
        commandName.textContent = tactic.command.name;
        commandTiming.textContent = tactic.command.timing;
        commandDeclare.textContent = tactic.command.declare;
        commandEffect.textContent = tactic.command.effect;
        
        // Store the current card number for the use command button
        tacticModal.dataset.currentCard = cardNumber;
        
        // Check if card is from current round and its status
        const currentRoundCards = gameState.cardsByRound[gameState.currentRound] || [];
        const isCurrentRoundCard = currentRoundCards.includes(cardNumber);
        const cardStatus = getCardStatus(cardNumber);
        
        if (!isCurrentRoundCard) {
            useCommandBtn.textContent = 'Not Current Round';
            useCommandBtn.disabled = true;
        } else if (cardStatus === 'Used') {
            useCommandBtn.textContent = 'Command Used';
            useCommandBtn.disabled = true;
        } else if (cardStatus === 'Scored') {
            useCommandBtn.textContent = 'Card Scored';
            useCommandBtn.disabled = true;
        } else if (cardStatus === 'Kept') {
            useCommandBtn.textContent = 'Card Kept';
            useCommandBtn.disabled = true;
        } else if (cardStatus === 'Discarded') {
            useCommandBtn.textContent = 'Card Discarded';
            useCommandBtn.disabled = true;
        } else {
            useCommandBtn.textContent = 'Use Command';
            useCommandBtn.disabled = false;
        }
        
        tacticModal.style.display = 'flex';
        tacticModal.classList.add('modal-stack-top');
    }
    
    function toggleCardView() {
        showingAllCards = !showingAllCards;
        
        if (showingAllCards) {
            cardTitle.textContent = 'All Drawn Cards';
            toggleCardsBtn.textContent = 'Show Current Round';
            displayAllDrawnCards();
        } else {
            cardTitle.textContent = 'Round Cards';
            toggleCardsBtn.textContent = 'Show All Drawn';
            displayCurrentCards();
        }
    }

        // --- SCORING FUNCTIONS ---
    function showScoringModal() {
        console.log('showScoringModal called');
        console.log('gameState.currentTurn:', gameState.currentTurn);
        
        // Only show scoring modal on player turns
        if (gameState.currentTurn !== 'player') {
            console.log('Not player turn, skipping scoring modal');
            // If it's enemy turn, skip scoring and go to next turn
            continueToNextTurn();
            return;
        }
        
        console.log('Showing scoring modal for player turn');
        
        // Reset primary checkboxes
        document.getElementById('primary-1').checked = false;
        document.getElementById('primary-2').checked = false;
        document.getElementById('primary-3').checked = false;
        
        // Clear previous battle tactics
        battleTacticsScoring.innerHTML = '';
        
        // Get available battle tactics (only cards with Pending status from current round).
        // INTENTIONAL (not a bug): Used cards are excluded — using the command forgoes scoring.
        // Do not treat Used as scoreable.
        const currentRoundCards = gameState.cardsByRound[gameState.currentRound] || [];
        const availableTactics = currentRoundCards.filter(cardNumber => 
            getCardStatus(cardNumber) === 'Pending'
        );
        
        // Create battle tactic cards for scoring (only score option)
        availableTactics.forEach(cardNumber => {
            const tactic = gameState.battleTactics.find(t => t.cardNumber === cardNumber);
            if (!tactic) return;
            
            const tacticCard = document.createElement('div');
            tacticCard.className = 'tactic-scoring-card';
            tacticCard.dataset.cardNumber = cardNumber;
            
            tacticCard.innerHTML = `
                <div class="tactic-card-info" role="button" tabindex="0" title="View card details">
                    <div class="tactic-card-name">${tactic.name}</div>
                    <div class="tactic-card-requirement">${tactic.requirement}</div>
                </div>
                <div class="tactic-card-actions">
                    <button class="tactic-action-btn score-btn" data-action="score">Score</button>
                </div>
            `;
            
            const infoEl = tacticCard.querySelector('.tactic-card-info');
            const openDetails = () => {
                scoringModal.style.display = 'none';
                showTacticDetails(cardNumber, scoringModal);
                useCommandBtn.disabled = true;
                useCommandBtn.textContent = 'Close to Score';
            };
            infoEl.addEventListener('click', openDetails);
            infoEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDetails();
                }
            });

            // Add event listener for score button
            const scoreBtn = tacticCard.querySelector('.tactic-action-btn');
            scoreBtn.addEventListener('click', () => handleTacticAction(cardNumber, 'score', tacticCard));
            
            battleTacticsScoring.appendChild(tacticCard);
        });
        
        // Remove any existing event listeners and add new ones for primary objective checkboxes
        const primary1 = document.getElementById('primary-1');
        const primary2 = document.getElementById('primary-2');
        const primary3 = document.getElementById('primary-3');
        
        // Clone elements to remove all event listeners
        const newPrimary1 = primary1.cloneNode(true);
        const newPrimary2 = primary2.cloneNode(true);
        const newPrimary3 = primary3.cloneNode(true);
        
        primary1.parentNode.replaceChild(newPrimary1, primary1);
        primary2.parentNode.replaceChild(newPrimary2, primary2);
        primary3.parentNode.replaceChild(newPrimary3, primary3);
        
        // Add fresh event listeners
        newPrimary1.addEventListener('change', () => {
            console.log('primary-1 changed, checked:', newPrimary1.checked);
            updateModalScoreDisplay();
        });
        newPrimary2.addEventListener('change', () => {
            console.log('primary-2 changed, checked:', newPrimary2.checked);
            updateModalScoreDisplay();
        });
        newPrimary3.addEventListener('change', () => {
            console.log('primary-3 changed, checked:', newPrimary3.checked);
            updateModalScoreDisplay();
        });
        
        // Show twist scoring when this round's twist scores at end of turn
        setupTwistScoringControls();

        // Initialize score display
        updateModalScoreDisplay();
        
        // Update the round title
        const scoringRoundTitle = document.getElementById('scoring-round-title');
        if (scoringRoundTitle) {
            scoringRoundTitle.textContent = `Score Round ${gameState.currentRound} - Your Turn`;
        }
        
        // Show modal
        scoringModal.style.display = 'flex';
    }
    
    function handleTacticAction(cardNumber, action, tacticCard) {
        if (action === 'score') {
            setCardStatus(cardNumber, 'Scored');
            // Add to scores for the current round
            if (!gameState.scores.rounds[gameState.currentRound]) {
                gameState.scores.rounds[gameState.currentRound] = {
                    primary: 0,
                    tactics: 0,
                    twist: 0,
                    total: 0
                };
            }
            gameState.scores.rounds[gameState.currentRound].tactics++;
            tacticCard.remove();
            
            // Update the card display to reflect new status
            displayCurrentCards();
            updateModalScoreDisplay();
        }
    }
    
    function updateModalScoreDisplay() {
        // Calculate primary score
        let primaryScore = 0;
        const primary1 = document.getElementById('primary-1');
        const primary2 = document.getElementById('primary-2');
        const primary3 = document.getElementById('primary-3');
        
        console.log('updateModalScoreDisplay called');
        console.log('primary1:', primary1, 'checked:', primary1?.checked);
        console.log('primary2:', primary2, 'checked:', primary2?.checked);
        console.log('primary3:', primary3, 'checked:', primary3?.checked);
        
        if (primary1 && primary1.checked) primaryScore++;
        if (primary2 && primary2.checked) primaryScore++;
        if (primary3 && primary3.checked) primaryScore++;
        
        console.log('calculated primaryScore:', primaryScore);
        
        // Get current round tactic score
        const tacticScore = (gameState.scores.rounds[gameState.currentRound] || { tactics: 0 }).tactics;

        // Twist points: preview pending end-of-turn points, otherwise keep stored round twist
        const twistScore = twistScoresAtEndOfTurn()
            ? gameState.pendingTwistPoints
            : (gameState.scores.rounds[gameState.currentRound]?.twist || 0);
        
        // Calculate round total
        const roundTotal = primaryScore + tacticScore + twistScore;
        
        // Calculate game total without double-counting the current round
        let gameTotal = 0;
        Object.entries(gameState.scores.rounds).forEach(([roundNumber, roundScore]) => {
            if (parseInt(roundNumber, 10) !== gameState.currentRound) {
                gameTotal += roundScore.total;
            }
        });
        gameTotal += roundTotal; // Add preview of current round
        
        // Update display
        console.log('Updating modal display with scores:', { primaryScore, tacticScore, twistScore, roundTotal, gameTotal });
        primaryScoreSpan.textContent = primaryScore;
        tacticScoreSpan.textContent = tacticScore;
        const twistScoreSpan = document.getElementById('solo-twist-score');
        if (twistScoreSpan) twistScoreSpan.textContent = twistScore;
        roundTotalSpan.textContent = roundTotal;
        gameTotalSpan.textContent = gameTotal;
        
        console.log('Modal display elements after update:');
        console.log('primaryScoreSpan.textContent:', primaryScoreSpan.textContent);
        console.log('tacticScoreSpan.textContent:', tacticScoreSpan.textContent);
        console.log('roundTotalSpan.textContent:', roundTotalSpan.textContent);
        console.log('gameTotalSpan.textContent:', gameTotalSpan.textContent);
    }
    
    function confirmScoring() {
        // Calculate final scores for this round
        let primaryScore = 0;
        const primary1 = document.getElementById('primary-1');
        const primary2 = document.getElementById('primary-2');
        const primary3 = document.getElementById('primary-3');
        
        console.log('confirmScoring called');
        console.log('primary1:', primary1, 'checked:', primary1?.checked);
        console.log('primary2:', primary2, 'checked:', primary2?.checked);
        console.log('primary3:', primary3, 'checked:', primary3?.checked);
        
        if (primary1 && primary1.checked) primaryScore++;
        if (primary2 && primary2.checked) primaryScore++;
        if (primary3 && primary3.checked) primaryScore++;
        
        console.log('final primaryScore for round:', primaryScore);
        
        const tacticScore = (gameState.scores.rounds[gameState.currentRound] || { tactics: 0 }).tactics;
        const existingTwist = gameState.scores.rounds[gameState.currentRound]?.twist || 0;
        const twistScore = twistScoresAtEndOfTurn() ? gameState.pendingTwistPoints : existingTwist;
        const roundTotal = primaryScore + tacticScore + twistScore;
        
        // Store the round scores
        gameState.scores.rounds[gameState.currentRound] = {
            primary: primaryScore,
            tactics: tacticScore,
            twist: twistScore,
            total: roundTotal
        };
        
        // Update game total
        gameState.scores.gameTotal = Object.values(gameState.scores.rounds).reduce((sum, round) => sum + (round.total || 0), 0);
        console.log('Confirmed solo scoring', gameState.scores.rounds[gameState.currentRound]);
        
        // Update main page display
        updateGameDisplay();
        
        // Close scoring modal
        scoringModal.style.display = 'none';
        
        // Check if this is the end of the round
        // If enemy goes first, then when player finishes their turn, it's the end of the round
        if (gameState.startingPlayer === 'enemy') {
            // Enemy goes first, so when player finishes their turn, it's the end of the round
            finishCurrentRound();
        } else {
            // Player goes first, so continue to enemy turn
            continueToNextTurn();
        }
    }
    
    // --- CARD DRAWING MODAL FUNCTIONS ---
    function showCardDrawingModal() {
        // Clear previous cards
        cardManagementCards.innerHTML = '';
        
        // Get all cards from current round that haven't been scored
        const currentRoundCards = gameState.cardsByRound[gameState.currentRound] || [];
        const availableCards = currentRoundCards.filter(cardNumber => 
            getCardStatus(cardNumber) === 'Pending'
        );
        
        // Create card management cards
        availableCards.forEach(cardNumber => {
            const tactic = gameState.battleTactics.find(t => t.cardNumber === cardNumber);
            if (!tactic) return;
            
            const cardElement = document.createElement('div');
            cardElement.className = 'tactic-scoring-card';
            cardElement.dataset.cardNumber = cardNumber;
            
            cardElement.innerHTML = `
                <div class="tactic-card-info" role="button" tabindex="0" title="View card details">
                    <div class="tactic-card-name">${tactic.name}</div>
                    <div class="tactic-card-requirement">${tactic.requirement}</div>
                </div>
                <div class="tactic-card-actions">
                    <button class="tactic-action-btn keep-btn" data-action="keep">Keep</button>
                    <button class="tactic-action-btn bin-btn" data-action="discard">Discard</button>
                </div>
            `;
            
            // Click the card body to inspect full details (Keep/Discard stay on the buttons)
            const infoEl = cardElement.querySelector('.tactic-card-info');
            const openDetails = () => {
                cardDrawingModal.style.display = 'none';
                showTacticDetails(cardNumber, cardDrawingModal);
                // Keep/discard flow — don't allow using the command from this peek
                useCommandBtn.disabled = true;
                useCommandBtn.textContent = 'Close to Keep or Discard';
            };
            infoEl.addEventListener('click', openDetails);
            infoEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDetails();
                }
            });

            const keepBtn = cardElement.querySelector('.keep-btn');
            const discardBtn = cardElement.querySelector('.bin-btn');
            
            keepBtn.addEventListener('click', () => handleCardManagementAction(cardNumber, 'keep', cardElement));
            discardBtn.addEventListener('click', () => handleCardManagementAction(cardNumber, 'discard', cardElement));
            
            cardManagementCards.appendChild(cardElement);
        });
        
        // Show modal
        cardDrawingModal.style.display = 'flex';
    }
    
    function handleCardManagementAction(cardNumber, action, cardElement) {
        if (action === 'keep') {
            setCardStatus(cardNumber, 'Kept');
        } else if (action === 'discard') {
            setCardStatus(cardNumber, 'Discarded');
        }
        
        cardElement.remove();
    }
    
    function confirmCardDrawing() {
        // Discard any cards that were neither kept nor discarded
        (gameState.cardsByRound[gameState.currentRound] || []).forEach(cardNumber => {
            if (getCardStatus(cardNumber) === 'Pending') setCardStatus(cardNumber, 'Discarded');
        });

        // Close card drawing modal
        cardDrawingModal.style.display = 'none';
        startNextRound();
    }

    /** Moves on to choosing who goes first, or ends the game after round 4. */
    function startNextRound() {
        gameState.currentRound++;
        
        // Clean up effects that expire at round change
        effectManager.cleanupExpiredEffects();
        effectManager.updateEffectDisplay();
        
        // Draw new cards for the new round
        if (gameState.currentRound <= 4) {
            drawCardsForRound();
        }
        
        // Check if game is over
        if (gameState.currentRound > 4) {
            endGame();
            return;
        }
        
        // Show turn order selection for the new round
        showTurnOrderSelection();
    }

    // --- GAME FUNCTIONS ---
    function nextPhase() {
        if (!gameState.isGameActive) {
            console.warn('Cannot advance phase because the game is not active');
            return;
        }

        const endRoundTwistModal = document.getElementById('solo-end-round-twist-modal');
        // Blocking modals must be confirmed — advancing while they are open desyncs turn state
        if (
            scoringModal.style.display === 'flex' ||
            cardDrawingModal.style.display === 'flex' ||
            endRoundTwistModal?.style.display === 'flex'
        ) {
            console.warn('Cannot advance phase while scoring or card management modal is open');
            return;
        }

        console.log('nextPhase called');
        console.log('Current phase before increment:', gameState.currentPhase);
        gameState.currentPhase++;
        console.log('Current phase after increment:', gameState.currentPhase);
        
        // Clean up effects that expire at phase change
        effectManager.cleanupExpiredEffects();
        
        // Update effect display for new phase
        effectManager.updateEffectDisplay();
        
        // If we've completed all phases for this turn
        if (gameState.currentPhase >= gameState.phases.length) {
            console.log('End of turn reached');
            console.log('gameState.currentPhase:', gameState.currentPhase);
            console.log('gameState.phases.length:', gameState.phases.length);
            console.log('gameState.currentTurn:', gameState.currentTurn);
            
            // Show scoring modal only on player turns
            if (gameState.currentTurn === 'player') {
                console.log('Calling showScoringModal for player turn');
                showScoringModal();
            } else {
                console.log('Enemy turn ended, continuing to next turn');
                // Enemy turn ended, continue to next turn (which will handle round end logic)
                continueToNextTurn();
            }
            return; // Don't continue until scoring is confirmed or we advanced turn
        }
        
        updateGameDisplay();
        highlightCurrentPhase();
    }
    
    	function continueToNextTurn() {
		// Increment turns completed in this round
		gameState.roundTurnsCompleted++;
		
		// Switch turns
		gameState.currentTurn = gameState.currentTurn === 'player' ? 'enemy' : 'player';
		gameState.currentPhase = 0;
		
		// Clean up effects that expire at turn change
		effectManager.cleanupExpiredEffects();
		
		// Reset per-turn ability usage
		resetAbilityUsage('per_turn');
		
		// Update effect display for new turn
		effectManager.updateEffectDisplay();
		
		// If we've completed 2 turns in this round, the round is over
		if (gameState.roundTurnsCompleted >= 2) {
			// Score end-of-round twists, then manage cards
			finishCurrentRound();
			return;
		}
		
		updateGameDisplay();
		highlightCurrentPhase();
	}

    function updateGameDisplay() {
        currentRoundSpan.textContent = gameState.currentRound;
        currentPhaseSpan.textContent = gameState.phaseNames[gameState.currentPhase];
        updateTurnDisplay();
        updateScoreDisplay();
        updateCurrentCardsDisplay();
    }
    
    function updateScoreDisplay() {
        // Calculate total score from all sources
        let totalScore = 0;
        let primaryScore = 0;
        let tacticScore = 0;
        let twistScore = 0;
        
        // Add scored cards (battle tactics)
        gameState.scoredCards.forEach(cardId => {
            const card = gameState.battleTactics.find(c => c.cardNumber === cardId);
            if (card) {
                tacticScore += card.victoryPoints || 1; // Default to 1 VP if not specified
            }
        });
        
        // Add primary objectives and twist points from all completed rounds
        Object.values(gameState.scores.rounds).forEach(roundScore => {
            primaryScore += roundScore.primary || 0;
            twistScore += roundScore.twist || 0;
        });
        
        totalScore = primaryScore + tacticScore + twistScore;
        
        console.log('Main page updateScoreDisplay - totalScore:', totalScore);
        console.log('Primary score:', primaryScore);
        console.log('Tactic score:', tacticScore);
        console.log('Twist score:', twistScore);
        console.log('Scored cards:', gameState.scoredCards);
        console.log('Round scores:', gameState.scores.rounds);
        
        // Update main score display
        currentScoreSpan.textContent = totalScore;
        
        // Update breakdown displays
        const mainPrimaryScoreSpan = document.getElementById('main-primary-score');
        const mainTacticScoreSpan = document.getElementById('main-tactic-score');
        const mainTwistScoreSpan = document.getElementById('main-twist-score');
        
        if (mainPrimaryScoreSpan) {
            mainPrimaryScoreSpan.textContent = primaryScore;
        }
        if (mainTacticScoreSpan) {
            mainTacticScoreSpan.textContent = tacticScore;
        }
        if (mainTwistScoreSpan) {
            mainTwistScoreSpan.textContent = twistScore;
        }
    }
    
    function updateCurrentCardsDisplay() {
        if (gameState.currentRoundCards.length === 0) {
            currentCardsDisplay.innerHTML = '<div class="no-cards-message">No cards drawn yet</div>';
            return;
        }
        
        // Clear existing content
        currentCardsDisplay.innerHTML = '';
        
        gameState.currentRoundCards.forEach(cardId => {
            const card = gameState.battleTactics.find(c => c.cardNumber === cardId);
            if (!card) return;
            
            const status = gameState.cardStates[cardId] || 'Pending';
            const statusClass = status === 'Scored' ? 'scored' : status === 'Used' ? 'used' : 'active';
            
            const cardElement = document.createElement('div');
            cardElement.className = `current-card-item ${statusClass}`;
            cardElement.innerHTML = `
                <div class="card-number">${cardId}</div>
                <div class="card-name">${card.name}</div>
                <div class="card-status">${status}</div>
            `;
            
            // Add click event listener
            cardElement.addEventListener('click', () => {
                showTacticDetails(cardId);
            });
            
            // Add cursor pointer style
            cardElement.style.cursor = 'pointer';
            
            currentCardsDisplay.appendChild(cardElement);
        });
    }
    
    function showAllCardsModal() {
        // Clear existing content
        allCardsGrid.innerHTML = '';
        
        // Display all battle tactics cards
        gameState.battleTactics.forEach(card => {
            const cardElement = document.createElement('div');
            
            // Determine card status
            let status = 'Not Drawn';
            let statusClass = 'not-drawn';
            let cardClass = 'library-card-item not-drawn';
            
            if (gameState.drawnCards.includes(card.cardNumber)) {
                status = gameState.cardStates[card.cardNumber] || 'Pending';
                statusClass = status.toLowerCase();
                cardClass = 'library-card-item';
            }
            
            cardElement.className = cardClass;
            cardElement.innerHTML = `
                <div class="library-card-header">
                    <div class="library-card-number">${card.cardNumber}</div>
                    <div class="library-card-status ${statusClass}">${status}</div>
                </div>
                <div class="library-card-name">${card.name}</div>
                <div class="library-card-description">${card.description}</div>
                <div class="library-card-requirement">${card.requirement}</div>
            `;
            
            // Add click event listener
            cardElement.addEventListener('click', () => {
                allCardsModal.style.display = 'none';
                showTacticDetails(card.cardNumber, allCardsModal);
            });
            
            allCardsGrid.appendChild(cardElement);
        });
        
        // Show the modal
        allCardsModal.style.display = 'flex';
    }

    function highlightCurrentPhase() {
        // Remove active class from all phases
        document.querySelectorAll('.phase-section').forEach(section => {
            section.classList.remove('active');
        });
        
        // Add active class to current phase
        const currentPhaseSection = document.querySelector(`[data-phase="${gameState.phases[gameState.currentPhase]}"]`);
        if (currentPhaseSection) {
            currentPhaseSection.classList.add('active');
            currentPhaseSection.open = true; // Open the current phase
        }
    }

    function endGame() {
        gameState.isGameActive = false;

        // Ensure game total is up to date for the final screen
        gameState.scores.gameTotal = Object.values(gameState.scores.rounds)
            .reduce((sum, round) => sum + (round.total || 0), 0);

        const gameOverMessage = document.getElementById('game-over-message');
        const gameOverFinalScore = document.getElementById('game-over-final-score');
        if (gameOverMessage) {
            gameOverMessage.textContent = gameState.currentRound > 4
                ? 'All 4 rounds have been completed.'
                : 'Game ended early.';
        }
        if (gameOverFinalScore) {
            gameOverFinalScore.textContent = String(gameState.scores.gameTotal);
        }

        // Close other blocking modals so Game Over is the only overlay
        scoringModal.style.display = 'none';
        cardDrawingModal.style.display = 'none';
        tacticModal.style.display = 'none';
        const endRoundTwistModal = document.getElementById('solo-end-round-twist-modal');
        if (endRoundTwistModal) endRoundTwistModal.style.display = 'none';
        closeTwistModal();

        gameOverModal.style.display = 'flex';
        console.log('Game over. Final score:', gameState.scores.gameTotal);
    }

    	function resetGame() {
		gameState.isGameActive = false;
		gameState.currentRound = 1;
		gameState.currentTurn = 'player';
		gameState.startingPlayer = null;
		gameState.currentPhase = 0;
		gameState.roundTurnsCompleted = 0;
		
		// Reset card system
		gameState.drawnCards = [];
		gameState.currentRoundCards = [];
		gameState.cardsByRound = {};
		gameState.usedCards = [];
		gameState.keptCards = [];
		gameState.scoredCards = [];
		gameState.cardStates = {}; // Reset card status storage

		// Reset twists for a fresh game; keep the chosen deck
		gameState.currentTwist = null;
		gameState.twistByRound = {};
		gameState.drawnTwistIds = [];
		gameState.endRoundTwistScored = {};
		gameState.pendingTwistPoints = 0;
		gameState.pendingEndRoundTwistPoints = 0;
		
		// Reset scoring system
		gameState.scores = {
			rounds: {},
			gameTotal: 0
		};

		// Reset ability usage and lingering effects
		gameState.abilityUsage = {};
		gameState.enhancementUsage = {};
		gameState.regimentAbilityUsage = {};
		gameState.armyRuleUsage = {};
		effectManager.activeEffects = [];
		effectManager.updateEffectDisplay();
		refreshAbilityButtons();
		
		gameSetup.style.display = 'flex';
		gameInProgress.style.display = 'none';
		cardDisplay.style.display = 'none';
        turnOrderSelection.style.display = 'none';
		gameOverModal.style.display = 'none';
        tacticModal.style.display = 'none';
        scoringModal.style.display = 'none';
        cardDrawingModal.style.display = 'none';
        const endRoundTwistModal = document.getElementById('solo-end-round-twist-modal');
        if (endRoundTwistModal) endRoundTwistModal.style.display = 'none';
        closeTwistModal();

        // Restore the pre-game chrome so a new game does not inherit round 4 labels
        if (currentRoundSpan) currentRoundSpan.textContent = '1';
        if (currentPhaseSpan) currentPhaseSpan.textContent = gameState.phaseNames[0];
        updateTurnDisplay();
        updateScoreDisplay();
        if (currentCardsDisplay) {
            currentCardsDisplay.innerHTML = '<div class="no-cards-message">No cards drawn yet</div>';
        }
        if (currentCards) currentCards.innerHTML = '';
        renderCurrentTwistSlot();

        const gameOverFinalScore = document.getElementById('game-over-final-score');
        if (gameOverFinalScore) gameOverFinalScore.textContent = '0';
		
		// Remove active highlighting
		document.querySelectorAll('.phase-section').forEach(section => {
			section.classList.remove('active');
            section.open = false;
		});

        console.log('Solo game reset to a clean start state');
	}

    // --- TURN ORDER FUNCTIONS ---
    function showTurnOrderSelection() {
        // Update round number display
        roundNumberSpan.textContent = gameState.currentRound;
        
        // Show turn order selection
        turnOrderSelection.style.display = 'block';
        gameSetup.style.display = 'none';
        gameInProgress.style.display = 'none';
    }
    
    function startRoundWithTurnOrder(startingPlayer) {
        // Set the starting player for this round
        gameState.startingPlayer = startingPlayer;
        gameState.currentTurn = startingPlayer;
        gameState.roundTurnsCompleted = 0; // Reset turn counter for new round
        
        // Now that it is known whose hero phase this is, end the effects that last until it
        effectManager.cleanupExpiredEffects();
        effectManager.updateEffectDisplay();
        
        // Hide turn order selection
        turnOrderSelection.style.display = 'none';

        // One twist is drawn at the start of each battle round
        drawTwistForRound();
        
        // Start the game/round
        if (!gameState.isGameActive) {
            startGame();
        } else {
            // Continue with the existing round after first-player selection
            updateTurnDisplay();
            updateGameDisplay();
            highlightCurrentPhase();
            gameInProgress.style.display = 'flex';
            renderCurrentTwistSlot();
        }
    }
    
    
    function startGame() {
        gameState.isGameActive = true;
        gameState.currentRound = 1;
        gameState.currentPhase = 0;
        gameState.roundTurnsCompleted = 0;
        gameSetup.style.display = 'none';
        
        // Draw initial cards and the round 1 twist (drawTwistForRound is idempotent per round)
        drawCardsForRound();
        drawTwistForRound();
        
        // Show game in progress
        gameInProgress.style.display = 'flex';
        
        updateGameDisplay();
        highlightCurrentPhase();
        effectManager.updateEffectDisplay();
        console.log('Solo game started with twist deck', gameState.twistDeckId);
    }
    
    function updateTurnDisplay() {
        if (gameState.currentTurn === 'player') {
            currentTurnSpan.textContent = 'Your Turn';
            turnIndicator.className = 'turn-indicator player-turn';
        } else {
            currentTurnSpan.textContent = 'Opponent\'s Turn';
            turnIndicator.className = 'turn-indicator enemy-turn';
        }
    }

    // --- EVENT LISTENERS ---
    startGameBtn.addEventListener('click', () => {
        if (!gameState.twistDeckId) {
            const decks = getFireAndJadeTwistDecks();
            if (decks.length) {
                selectTwistDeck(decks[0].id);
            } else {
                console.warn('Cannot start solo game until twist decks have loaded');
                return;
            }
        }
        // Show turn order selection for round 1
        showTurnOrderSelection();
    });
    
    // Turn order selection event listeners
    playerFirstBtn.addEventListener('click', () => {
        startRoundWithTurnOrder('player');
    });
    
    opponentFirstBtn.addEventListener('click', () => {
        startRoundWithTurnOrder('opponent');
    });
    
    toggleCardsBtn.addEventListener('click', toggleCardView);
    
    function closeTacticModal() {
        tacticModal.style.display = 'none';
        tacticModal.classList.remove('modal-stack-top');
        // Restore previous modal if it exists (e.g. opened from scoring / card management)
        if (previousModal) {
            previousModal.style.display = 'flex';
            previousModal = null;
        }
    }

    closeTacticBtn.addEventListener('click', closeTacticModal);
    const tacticModalCloseX = document.getElementById('tactic-modal-close-x');
    if (tacticModalCloseX) {
        tacticModalCloseX.addEventListener('click', (e) => {
            e.stopPropagation();
            closeTacticModal();
        });
    }
    
    useCommandBtn.addEventListener('click', () => {
        const cardNumber = parseInt(tacticModal.dataset.currentCard);
        const currentRoundCards = gameState.cardsByRound[gameState.currentRound] || [];
        if (cardNumber && currentRoundCards.includes(cardNumber) && getCardStatus(cardNumber) === 'Pending') {
            // Find the card data
            const card = gameState.battleTactics.find(c => c.cardNumber === cardNumber);
            
            if (!card) return;
            
            // Check if command has targeting requirements
            if (card.command.targeting && card.command.effects) {
                // Show targeting modal for command ability
                showCommandTargetingModal(card);
            } else {
                // Instant command - mark as used immediately
                markCommandAsUsed(cardNumber);
            }
        }
    });

    yourTurnBtn.addEventListener('click', () => {
        gameState.currentTurn = 'player';
        gameState.startingPlayer = 'player';
        turnModal.style.display = 'none';
        startGame();
    });

    enemyTurnBtn.addEventListener('click', () => {
        gameState.currentTurn = 'enemy';
        gameState.startingPlayer = 'enemy';
        turnModal.style.display = 'none';
        startGame();
    });

    nextPhaseBtn.addEventListener('click', nextPhase);

    document.getElementById('solo-twist-points-minus')?.addEventListener('click', () => {
        setPendingTwistPoints(gameState.pendingTwistPoints - 1);
    });
    document.getElementById('solo-twist-points-plus')?.addEventListener('click', () => {
        setPendingTwistPoints(gameState.pendingTwistPoints + 1);
    });
    document.getElementById('solo-twist-scoring-view-btn')?.addEventListener('click', () => {
        if (gameState.currentTwist) openTwistModal(gameState.currentTwist, scoringModal);
    });
    document.getElementById('solo-end-round-twist-minus')?.addEventListener('click', () => {
        setPendingEndRoundTwistPoints(gameState.pendingEndRoundTwistPoints - 1);
    });
    document.getElementById('solo-end-round-twist-plus')?.addEventListener('click', () => {
        setPendingEndRoundTwistPoints(gameState.pendingEndRoundTwistPoints + 1);
    });
    document.getElementById('solo-end-round-twist-view-btn')?.addEventListener('click', () => {
        const modal = document.getElementById('solo-end-round-twist-modal');
        if (gameState.currentTwist) openTwistModal(gameState.currentTwist, modal);
    });
    document.getElementById('solo-confirm-end-round-twist-btn')?.addEventListener('click', confirmEndRoundTwistScoring);
    document.getElementById('solo-close-twist-btn')?.addEventListener('click', closeTwistModal);
    document.getElementById('solo-twist-modal-close-x')?.addEventListener('click', closeTwistModal);

    endGameBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to end the game?')) {
            endGame();
        }
    });
    
    viewAllCardsBtn.addEventListener('click', () => {
        showAllCardsModal();
    });

    newGameBtn.addEventListener('click', () => {
        gameOverModal.style.display = 'none';
        resetGame();
    });

    closeGameBtn.addEventListener('click', () => {
        gameOverModal.style.display = 'none';
    });

    // Close non-blocking modals when clicking outside.
    // Scoring and card-management modals must NOT dismiss on backdrop —
    // that left phase/round state advanced with no confirm and desynced play.
    window.addEventListener('click', (event) => {
        if (event.target === turnModal) {
            turnModal.style.display = 'none';
        }
        if (event.target === gameOverModal) {
            gameOverModal.style.display = 'none';
        }
        if (event.target === tacticModal) {
            closeTacticModal();
        }
        if (event.target === document.getElementById('solo-twist-modal')) {
            closeTwistModal();
        }
    });

    // Escape closes the open tactic card details
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && tacticModal.style.display === 'flex') {
            closeTacticModal();
        }
        if (event.key === 'Escape' && document.getElementById('solo-twist-modal')?.style.display === 'flex') {
            closeTwistModal();
        }
    });
    
    // Confirm scoring button
    confirmScoringBtn.addEventListener('click', confirmScoring);
    
    // Confirm card drawing button
    confirmCardDrawingBtn.addEventListener('click', confirmCardDrawing);

    // --- Mobile solo tabs: Cards / Units / Phases ---
    const soloTabButtons = document.querySelectorAll('[data-solo-tab]');
    const soloPanels = document.querySelectorAll('[data-solo-panel]');

    function setSoloTab(tabId) {
        if (!tabId) return;
        document.body.dataset.soloTab = tabId;
        soloPanels.forEach((panel) => {
            panel.classList.toggle('is-active', panel.dataset.soloPanel === tabId);
        });
        soloTabButtons.forEach((btn) => {
            const active = btn.dataset.soloTab === tabId;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
            btn.tabIndex = active ? 0 : -1;
        });
        try {
            sessionStorage.setItem('soloMobileTab', tabId);
        } catch (err) {
            console.warn('Could not persist solo mobile tab', err);
        }
        console.log('Solo mobile tab set to', tabId);
    }

    soloTabButtons.forEach((btn) => {
        btn.addEventListener('click', () => setSoloTab(btn.dataset.soloTab));
    });

    let savedSoloTab = 'cards';
    try {
        savedSoloTab = sessionStorage.getItem('soloMobileTab') || 'cards';
    } catch (err) {
        /* ignore */
    }
    setSoloTab(savedSoloTab);

}); 