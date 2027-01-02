
const crypto = require('node:crypto');

const cards = require('./cards');
const categories = require('./categories');

function validateOdds(odds) {
    if (!Array.isArray(odds) || odds.length === 0) {
        throw new Error('This pack has no odds configured.');
    }

    let total = 0;

    for (const entry of odds) {
        if (
            !Number.isFinite(entry.chance) ||
            entry.chance < 0
        ) {
            throw new Error('Pack odds contain an invalid chance.');
        }

        if (entry.cardId) {
            if (!cards.getCardById(entry.cardId)) {
                throw new Error(
                    `Pack odds reference a missing card: ${entry.cardId}`
                );
            }
        } else if (entry.category) {
            if (!categories.categoryExists(entry.category)) {
                throw new Error(
                    `Pack odds reference an unknown category: ${entry.category}`
                );
            }

            if (cards.getCardsByCategory(entry.category).length === 0) {
                throw new Error(
                    `There are no cards in the "${entry.category}" category.`
                );
            }
        } else {
            throw new Error(
                'Every odds entry must have a category or card ID.'
            );
        }

        total += entry.chance;
    }

    if (Math.abs(total - 100) > 0.000001) {
        throw new Error(
            `Pack odds must total exactly 100%. Current total: ${total}%.`
        );
    }

    return true;
}

function getPackDefinition(packId) {
    // Require admin lazily to prevent a circular dependency
    // between admin.js, economy.js and packs.js.
    const admin = require('./admin');

    const data = admin.getPacks();
    const pack = data.packs?.[packId];

    if (!pack) {
        throw new Error(`Pack "${packId}" does not exist.`);
    }

    if (!pack.enabled) {
        throw new Error('This pack is currently disabled.');
    }

    validateOdds(pack.odds);

    if (
        !Number.isSafeInteger(pack.amount) ||
        pack.amount < 1 ||
        pack.amount > 20
    ) {
        throw new Error('This pack has an invalid cards-per-pack amount.');
    }

    return {
        packId,
        name: pack.name,
        amount: pack.amount,
        odds: JSON.parse(JSON.stringify(pack.odds))
    };
}

function createPackInstance(packId) {
    const definition = getPackDefinition(packId);

    return {
        id: crypto.randomUUID(),
        packId: definition.packId,
        name: definition.name,
        amount: definition.amount,
        odds: definition.odds,
        createdAt: Date.now()
    };
}

function rollCard(packSnapshot) {
    if (!packSnapshot || !Array.isArray(packSnapshot.odds)) {
        throw new Error('Invalid pack data.');
    }

    validateOdds(packSnapshot.odds);

    const roll = Math.random() * 100;
    let total = 0;

    for (const entry of packSnapshot.odds) {
        total += entry.chance;

        if (roll < total) {
            let card;

            if (entry.cardId) {
                card = cards.getCardById(entry.cardId);
            } else if (entry.category) {
                card = cards.getRandomCard(entry.category);
            }

            if (!card) {
                throw new Error(
                    'A card in this pack could not be found.'
                );
            }

            return card;
        }
    }

    throw new Error('Pack odds must total 100%.');
}

function rollPack(packSnapshot) {
    if (
        !Number.isSafeInteger(packSnapshot?.amount) ||
        packSnapshot.amount < 1 ||
        packSnapshot.amount > 20
    ) {
        throw new Error('Invalid cards-per-pack amount.');
    }

    validateOdds(packSnapshot.odds);

    const rewards = [];

    for (let i = 0; i < packSnapshot.amount; i++) {
        rewards.push(rollCard(packSnapshot));
    }

    return rewards;
}

module.exports = {
    getPackDefinition,
    createPackInstance,
    rollCard,
    rollPack
};
