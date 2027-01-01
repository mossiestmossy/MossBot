
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const dataFolder = path.join(__dirname, '..', 'data');
const dataFile = path.join(dataFolder, 'gifts.json');

if (!fs.existsSync(dataFolder)) {
    fs.mkdirSync(dataFolder, { recursive: true });
}

if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(
        dataFile,
        JSON.stringify({ gifts: [] }, null, 2)
    );
}

function loadData() {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));

    if (!Array.isArray(data.gifts)) {
        data.gifts = [];
    }

    return data;
}

function saveData(data) {
    const tempFile = `${dataFile}.tmp`;

    fs.writeFileSync(
        tempFile,
        JSON.stringify(data, null, 2)
    );

    fs.renameSync(tempFile, dataFile);
}

function validateContents(contents) {
    if (!contents || typeof contents !== 'object') {
        return false;
    }

    const cards = contents.cards ?? [];
    const packs = contents.packs ?? [];
    const coins = contents.coins ?? 0;

    if (
        !Array.isArray(cards) ||
        !Array.isArray(packs) ||
        !Number.isSafeInteger(coins) ||
        coins < 0
    ) {
        return false;
    }

    for (const card of cards) {
        if (
            !card.cardId ||
            !Number.isSafeInteger(card.amount) ||
            card.amount < 1
        ) {
            return false;
        }
    }

    for (const pack of packs) {
        if (
            !pack.packId ||
            !Number.isSafeInteger(pack.amount) ||
            pack.amount < 1
        ) {
            return false;
        }
    }

    return cards.length > 0 ||
        packs.length > 0 ||
        coins > 0;
}

function cleanContents(contents) {
    return {
        cards: (contents.cards ?? []).map(card => ({
            cardId: card.cardId,
            amount: card.amount
        })),

        packs: (contents.packs ?? []).map(pack => ({
            packId: pack.packId,
            amount: pack.amount
        })),

        coins: contents.coins ?? 0
    };
}

// Get every saved gift template.
function getGifts() {
    return loadData().gifts;
}

// Get one gift template by ID.
function getGift(giftId) {
    return loadData().gifts.find(
        gift => gift.id === giftId
    ) || null;
}

// Create a new gift template.
function createGift(name, contents) {
    if (
        typeof name !== 'string' ||
        !name.trim() ||
        !validateContents(contents)
    ) {
        return {
            success: false,
            reason: 'invalid'
        };
    }

    const data = loadData();

    const gift = {
        id: randomUUID(),
        name: name.trim(),
        contents: cleanContents(contents),
        createdAt: Date.now(),
        updatedAt: Date.now()
    };

    data.gifts.push(gift);
    saveData(data);

    return {
        success: true,
        gift
    };
}

// Edit an existing gift template.
function editGift(giftId, changes) {
    if (!giftId || !changes || typeof changes !== 'object') {
        return {
            success: false,
            reason: 'invalid'
        };
    }

    const data = loadData();

    const gift = data.gifts.find(
        item => item.id === giftId
    );

    if (!gift) {
        return {
            success: false,
            reason: 'not_found'
        };
    }

    if (changes.name !== undefined) {
        if (
            typeof changes.name !== 'string' ||
            !changes.name.trim()
        ) {
            return {
                success: false,
                reason: 'invalid_name'
            };
        }

        gift.name = changes.name.trim();
    }

    if (changes.contents !== undefined) {
        if (!validateContents(changes.contents)) {
            return {
                success: false,
                reason: 'invalid_contents'
            };
        }

        gift.contents = cleanContents(changes.contents);
    }

    gift.updatedAt = Date.now();

    saveData(data);

    return {
        success: true,
        gift
    };
}

// Delete a gift template.
function deleteGift(giftId) {
    const data = loadData();

    const index = data.gifts.findIndex(
        gift => gift.id === giftId
    );

    if (index === -1) {
        return false;
    }

    data.gifts.splice(index, 1);
    saveData(data);

    return true;
}

// Create a safe copy of a template for delivery.
function getGiftForDelivery(giftId) {
    const gift = getGift(giftId);

    if (!gift) return null;

    return {
        name: gift.name,
        contents: JSON.parse(
            JSON.stringify(gift.contents)
        )
    };
}

module.exports = {
    getGifts,
    getGift,
    createGift,
    editGift,
    deleteGift,
    getGiftForDelivery
};
