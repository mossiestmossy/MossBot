
const admin = require('./admin');
const cards = require('./cards');

function getPackDefinition(packId) {
    const data = admin.getPacks();
    const pack = data.packs?.[packId];

    if (!pack) {
        throw new Error(`Pack "${packId}" does not exist.`);
    }

    if (!pack.enabled) {
        throw new Error('This pack is currently disabled.');
    }

    if (!Array.isArray(pack.odds) || pack.odds.length === 0) {
        throw new Error('This pack has no odds configured.');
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
        id: require('node:crypto').randomUUID(),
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
                throw new Error('A card in this pack could not be found.');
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
