
const fs = require('node:fs');
const path = require('node:path');

const economy = require('./economy');
const cards = require('./cards');
const market = require('./market');
const categories = require('./categories');

const root = path.join(__dirname, '..');
const dataFolder = path.join(root, 'data');
const packsFile = path.join(dataFolder, 'packs.json');
const specialShopFile = path.join(dataFolder, 'specialshop.json');
const economyFile = path.join(dataFolder, 'economy.json');

fs.mkdirSync(dataFolder, { recursive: true });

function readJSON(file, fallback) {
    if (!fs.existsSync(file)) {
        writeJSON(file, fallback);
        return fallback;
    }

    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
        throw new Error(
            `Could not read ${path.basename(file)}. Check its JSON format.`
        );
    }
}

function writeJSON(file, data) {
    const temporary = `${file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2));
    fs.renameSync(temporary, file);
}

function validateCategory(categoryId) {
    const category = categories.getCategory(categoryId);

    if (!category) {
        throw new Error(`Invalid category: ${categoryId}`);
    }

    return category;
}

// DEFAULT PACKS

const defaultPacks = {
    packs: {
        common: {
            name: 'Common Pack',
            price: 100,
            amount: 2,
            enabled: true,
            odds: [{ category: 'normal', chance: 100 }]
        },
        rare: {
            name: 'Rare Pack',
            price: 250,
            amount: 3,
            enabled: true,
            odds: [
                { category: 'normal', chance: 95 },
                { category: 'mains', chance: 5 }
            ]
        },
        main: {
            name: 'Main Pack',
            price: 500,
            amount: 5,
            enabled: true,
            odds: [{ category: 'mains', chance: 100 }]
        },
        god: {
            name: 'God Pack',
            price: 1000,
            amount: 4,
            enabled: true,
            odds: [
                { category: 'normal', chance: 49 },
                { category: 'mains', chance: 49 },
                { category: 'lethals', chance: 2 }
            ]
        }
    }
};

function getPacks() {
    const saved = readJSON(packsFile, defaultPacks);

    return {
        ...saved,
        packs: {
            ...defaultPacks.packs,
            ...(saved.packs || {})
        }
    };
}

function savePacks(data) {
    writeJSON(packsFile, data);
    return data;
}

function getSpecialShop() {
    return readJSON(specialShopFile, {
        enabled: false,
        items: []
    });
}

function saveSpecialShop(data) {
    writeJSON(specialShopFile, data);
    return data;
}

// ECONOMY MANAGEMENT

function giveCoins(userId, amount) {
    validateAmount(amount);
    return economy.addCoins(userId, amount);
}

function removeCoins(userId, amount) {
    validateAmount(amount);

    const user = economy.getUser(userId);

    if (user.coins < amount) {
        throw new Error('That player does not have enough MossCoins.');
    }

    return economy.addCoins(userId, -amount);
}

function setCoins(userId, amount) {
    validateAmount(amount);

    const data = economy.loadData();

    if (!data.users[userId]) {
        data.users[userId] = {
            coins: 0,
            cards: {},
            lastDaily: 0
        };
    }

    data.users[userId].coins = amount;
    writeJSON(economyFile, data);

    return amount;
}

function validateAmount(amount, minimum = 0, maximum = 1000000000) {
    if (
        !Number.isSafeInteger(amount) ||
        amount < minimum ||
        amount > maximum
    ) {
        throw new Error(
            `Amount must be a whole number between ${minimum} and ${maximum}.`
        );
    }
}

// CARD MANAGEMENT

function giveCard(userId, cardId, amount = 1) {
    validateAmount(amount, 1, 100);

    const card = cards.getCardById(cardId);

    if (!card) {
        throw new Error('Card not found.');
    }

    for (let i = 0; i < amount; i++) {
        economy.addCard(userId, card.id);
    }

    return card;
}

function removePlayerCard(userId, cardId, amount = 1) {
    validateAmount(amount, 1, 100);

    const card = cards.getCardById(cardId);

    if (!card) {
        throw new Error('Card not found.');
    }

    if (!economy.removeCard(userId, card.id, amount)) {
        throw new Error('The player does not own enough copies of that card.');
    }

    return card;
}

function getAllCards() {
    return cards.getAllCards();
}

function createCard(details) {
    if (!details || !details.name || !details.category) {
        throw new Error('Card name and category are required.');
    }

    const category = String(details.category).trim().toLowerCase();
    validateCategory(category);

    const name = String(details.name).trim();

    if (!name) {
        throw new Error('Card name cannot be empty.');
    }

    const image = details.image || `${category}/placeholder.png`;

    return cards.addCardDefinition({
        name,
        displayName: details.displayName?.trim() || name,
        category,
        edition: details.edition?.trim() || 'standard',
        image
    });
}

function editCard(cardId, changes) {
    const existing = cards.getCardById(cardId);

    if (!existing) {
        throw new Error('Card not found.');
    }

    const allowed = {};

    if (changes.name !== undefined) {
        allowed.name = String(changes.name).trim();
    }

    if (changes.displayName !== undefined) {
        allowed.displayName = String(changes.displayName).trim();
    }

    if (changes.category !== undefined) {
        const category = String(changes.category).trim().toLowerCase();
        validateCategory(category);
        allowed.category = category;
    }

    if (changes.edition !== undefined) {
        allowed.edition = String(changes.edition).trim();
    }

    if (changes.image !== undefined) {
        allowed.image = String(changes.image).trim();
    }

    for (const value of Object.values(allowed)) {
        if (!value) {
            throw new Error('Card details cannot be empty.');
        }
    }

    return cards.updateCardDefinition(cardId, allowed);
}

function deleteCard(cardId) {
    const card = cards.getCardById(cardId);

    if (!card) {
        throw new Error('Card not found.');
    }

    const data = economy.loadData();

    for (const user of Object.values(data.users || {})) {
        if ((user.cards || {})[cardId] > 0) {
            throw new Error(
                'A player owns this card. Remove all copies before deleting it.'
            );
        }
    }

    const packs = getPacks();

    for (const pack of Object.values(packs.packs || {})) {
        pack.odds = (pack.odds || []).filter(
            entry => entry.cardId !== cardId
        );
    }

    savePacks(packs);

    try {
        market.removeListing(cardId);
    } catch {
        // It may not have been listed.
    }

    return cards.removeCardDefinition(cardId);
}

// CATEGORY MANAGEMENT

function getCategories() {
    return categories.getCategories();
}

function getCategory(id) {
    return categories.getCategory(id);
}

function getBinderSections() {
    return categories.getSections();
}

function createCategory(details) {
    return categories.createCategory(details);
}

function editCategory(id, changes) {
    return categories.editCategory(id, changes);
}

function deleteCategory(id) {
    return categories.deleteCategory(id);
}

// PACK MANAGEMENT

function createPack(id, details = {}) {
    if (!/^[a-z0-9_-]{2,30}$/i.test(id)) {
        throw new Error(
            'Pack ID must be 2–30 letters, numbers, underscores or hyphens.'
        );
    }

    const data = getPacks();

    if (data.packs[id]) {
        throw new Error('A pack with that ID already exists.');
    }

    data.packs[id] = {
        name: details.name || id,
        price: details.price ?? 0,
        amount: details.amount ?? 1,
        enabled: false,
        odds: [
            { category: 'normal', chance: 50 },
            { category: 'special', chance: 50 }
        ]
    };

    validateAmount(data.packs[id].price);
    validateAmount(data.packs[id].amount, 1, 20);

    savePacks(data);
    return data.packs[id];
}

function editPack(id, changes) {
    const data = getPacks();
    const pack = data.packs[id];

    if (!pack) {
        throw new Error('Pack not found.');
    }

    if (changes.name !== undefined) {
        if (!String(changes.name).trim()) {
            throw new Error('Pack name cannot be empty.');
        }

        pack.name = String(changes.name).trim();
    }

    if (changes.price !== undefined) {
        validateAmount(changes.price);
        pack.price = changes.price;
    }

    if (changes.amount !== undefined) {
        validateAmount(changes.amount, 1, 20);
        pack.amount = changes.amount;
    }

    if (changes.enabled !== undefined) {
        pack.enabled = Boolean(changes.enabled);
    }

    savePacks(data);
    return pack;
}

function deletePack(id) {
    const data = getPacks();

    if (!data.packs[id]) {
        throw new Error('Pack not found.');
    }

    delete data.packs[id];
    savePacks(data);

    const shop = getSpecialShop();

    shop.items = shop.items.filter(
        item => item.packId !== id
    );

    saveSpecialShop(shop);

    return true;
}

// ODDS MANAGEMENT

function setPackOdds(id, entries) {
    const data = getPacks();
    const pack = data.packs[id];

    if (!pack) {
        throw new Error('Pack not found.');
    }

    if (!Array.isArray(entries) || entries.length === 0) {
        throw new Error('Add at least one odds entry.');
    }

    let total = 0;

    const cleaned = entries.map(entry => {
        if (
            !Number.isFinite(entry.chance) ||
            entry.chance < 0
        ) {
            throw new Error(
                'Every chance must be a valid non-negative number.'
            );
        }

        if (entry.cardId) {
            if (!cards.getCardById(entry.cardId)) {
                throw new Error(`Card not found: ${entry.cardId}`);
            }
        } else {
            validateCategory(entry.category);
        }

        total += entry.chance;

        return {
            ...(entry.cardId ? { cardId: entry.cardId } : {}),
            ...(entry.category ? { category: entry.category } : {}),
            chance: entry.chance
        };
    });

    if (Math.abs(total - 100) > 0.000001) {
        throw new Error(
            `Odds must total exactly 100%. Current total: ${total}%.`
        );
    }

    pack.odds = cleaned;
    savePacks(data);

    return pack.odds;
}

// SPECIAL SHOP MANAGEMENT

function setSpecialShopEnabled(enabled) {
    const shop = getSpecialShop();

    shop.enabled = Boolean(enabled);

    saveSpecialShop(shop);

    return shop.enabled;
}

function addSpecialShopPack(packId, price) {
    validateAmount(price);

    const packs = getPacks();
    const pack = packs.packs[packId];

    if (!pack) {
        throw new Error('Pack not found.');
    }

    if (!pack.enabled) {
        throw new Error(
            'Enable this pack in the Pack Manager before adding it to the Special Shop.'
        );
    }

    const shop = getSpecialShop();

    if (shop.items.some(item => item.packId === packId)) {
        throw new Error('That pack is already in the Special Shop.');
    }

    shop.items.push({ packId, price });
    saveSpecialShop(shop);

    return true;
}

function removeSpecialShopPack(packId) {
    const shop = getSpecialShop();

    const before = shop.items.length;

    shop.items = shop.items.filter(
        item => item.packId !== packId
    );

    if (shop.items.length === before) {
        throw new Error('Special Shop pack not found.');
    }

    saveSpecialShop(shop);

    return true;
}

function editSpecialShopPackPrice(packId, price) {
    validateAmount(price);

    const shop = getSpecialShop();

    const item = shop.items.find(
        entry => entry.packId === packId
    );

    if (!item) {
        throw new Error('Special Shop pack not found.');
    }

    item.price = price;
    saveSpecialShop(shop);

    return true;
}

// CARD SHOP MANAGEMENT

function getCardShop() {
    const data = market.readMarket();

    return {
        enabled: data.enabled !== false,
        listings: market.getListings()
    };
}

function setCardShopEnabled(enabled) {
    return market.setEnabled(enabled);
}

function validateCardShopPrice(card, basePrice) {
    validateAmount(basePrice, 1, 1000000000);

    const category = validateCategory(card.category);
    const minimumPrice = category.basePrice;

    if (basePrice < minimumPrice) {
        throw new Error(
            `${category.name} cards must have a base price of at least ${minimumPrice.toLocaleString('en-GB')} MossCoins.`
        );
    }
}

function addCardShopListing(cardId, basePrice) {
    const card = cards.getCardById(cardId);

    if (!card) {
        throw new Error(
            'Card not found. Create it in the Cards section first.'
        );
    }

    validateCardShopPrice(card, basePrice);

    return market.addListing(cardId, basePrice);
}

function editCardShopPrice(cardId, basePrice) {
    const card = cards.getCardById(cardId);

    if (!card) {
        throw new Error('Card not found.');
    }

    validateCardShopPrice(card, basePrice);

    return market.editBasePrice(cardId, basePrice);
}

function removeCardShopListing(cardId) {
    return market.removeListing(cardId);
}

// EXPORTS

module.exports = {
    getPacks,
    savePacks,
    getSpecialShop,
    saveSpecialShop,

    giveCoins,
    removeCoins,
    setCoins,

    giveCard,
    removePlayerCard,

    getAllCards,
    createCard,
    editCard,
    deleteCard,

    getCategories,
    getCategory,
    getBinderSections,
    createCategory,
    editCategory,
    deleteCategory,

    createPack,
    editPack,
    deletePack,
    setPackOdds,

    setSpecialShopEnabled,
    addSpecialShopPack,
    removeSpecialShopPack,
    editSpecialShopPackPrice,

    getCardShop,
    setCardShopEnabled,
    addCardShopListing,
    editCardShopPrice,
    removeCardShopListing
};
