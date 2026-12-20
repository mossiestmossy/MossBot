
const fs = require('fs');
const path = require('path');

const cards = require('./cards');
const economy = require('./economy');

const dataFolder = path.join(__dirname, '..', 'data');

const packsFile = path.join(dataFolder, 'packs.json');
const specialShopFile = path.join(dataFolder, 'specialshop.json');

function readJSON(file, fallback) {
    fs.mkdirSync(dataFolder, { recursive: true });

    if (!fs.existsSync(file)) {
        writeJSON(file, fallback);
        return fallback;
    }

    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJSON(file, data) {
    fs.mkdirSync(dataFolder, { recursive: true });

    const temporary = `${file}.tmp`;

    fs.writeFileSync(
        temporary,
        JSON.stringify(data, null, 2)
    );

    fs.renameSync(temporary, file);
}

function getPacks() {
    return readJSON(packsFile, {
        packs: {
            common: {
                name: 'Common Pack',
                price: 100,
                amount: 2,
                enabled: true,
                odds: []
            },
            rare: {
                name: 'Rare Pack',
                price: 250,
                amount: 3,
                enabled: true,
                odds: []
            },
            main: {
                name: 'Main Pack',
                price: 500,
                amount: 5,
                enabled: true,
                odds: []
            },
            god: {
                name: 'God Pack',
                price: 1000,
                amount: 4,
                enabled: true,
                odds: []
            }
        }
    });
}

function savePacks(data) {
    writeJSON(packsFile, data);
}

function getSpecialShop() {
    return readJSON(specialShopFile, {
        enabled: false,
        items: []
    });
}

function saveSpecialShop(data) {
    writeJSON(specialShopFile, data);
}

// ECONOMY MANAGEMENT

function giveCoins(userId, amount) {
    if (!Number.isInteger(amount) || amount < 1) {
        throw new Error('Amount must be a positive whole number.');
    }

    return economy.addCoins(userId, amount);
}

function removeCoins(userId, amount) {
    if (!Number.isInteger(amount) || amount < 1) {
        throw new Error('Amount must be a positive whole number.');
    }

    const user = economy.getUser(userId);

    if (user.coins < amount) {
        throw new Error('The player does not have enough MossCoins.');
    }

    return economy.addCoins(userId, -amount);
}

function setCoins(userId, amount) {
    if (!Number.isInteger(amount) || amount < 0) {
        throw new Error('Balance must be a non-negative whole number.');
    }

    const data = economy.loadData();

    if (!data.users[userId]) {
        data.users[userId] = {
            coins: 0,
            cards: {},
            lastDaily: 0
        };
    }

    data.users[userId].coins = amount;

    const file = path.join(dataFolder, 'economy.json');
    writeJSON(file, data);

    return amount;
}

function giveCard(userId, cardId, amount = 1) {
    if (!Number.isInteger(amount) || amount < 1) {
        throw new Error('Amount must be a positive whole number.');
    }

    if (!cards.getCardById(cardId)) {
        throw new Error('Card does not exist.');
    }

    for (let i = 0; i < amount; i++) {
        economy.addCard(userId, cardId);
    }
}

function removePlayerCard(userId, cardId, amount = 1) {
    if (!cards.getCardById(cardId)) {
        throw new Error('Card does not exist.');
    }

    if (!economy.removeCard(userId, cardId, amount)) {
        throw new Error('The player does not own enough copies.');
    }
}

// CARD MANAGEMENT

function getAllCards() {
    return cards.getAllCards();
}

function createCard(details) {
    if (!details.name || !details.category || !details.image) {
        throw new Error('Name, category and image are required.');
    }

    const allowed = ['normal', 'mains', 'lethals', 'special'];

    if (!allowed.includes(details.category)) {
        throw new Error('Invalid card category.');
    }

    return cards.addCardDefinition(details);
}

function editCard(cardId, changes) {
    if (!cards.getCardById(cardId)) {
        throw new Error('Card not found.');
    }

    return cards.updateCardDefinition(cardId, changes);
}

function deleteCard(cardId) {
    if (!cards.getCardById(cardId)) {
        throw new Error('Card not found.');
    }

    const packData = getPacks();

    for (const pack of Object.values(packData.packs)) {
        if (pack.odds) {
            pack.odds = pack.odds.filter(
                entry => entry.cardId !== cardId
            );
        }
    }

    savePacks(packData);

    const shop = getSpecialShop();

    shop.items = shop.items.filter(
        item => item.cardId !== cardId
    );

    saveSpecialShop(shop);

    return cards.removeCardDefinition(cardId);
}

// PACK MANAGEMENT

function createPack(id, details = {}) {
    if (!/^[a-z0-9_-]{1,30}$/.test(id)) {
        throw new Error('Pack ID must use lowercase letters, numbers, _ or -.');
    }

    const data = getPacks();

    if (data.packs[id]) {
        throw new Error('That pack already exists.');
    }

    data.packs[id] = {
        name: details.name || 'New Pack',
        price: details.price ?? 0,
        amount: details.amount ?? 1,
        enabled: false,
        odds: []
    };

    savePacks(data);

    return data.packs[id];
}

function editPack(id, changes) {
    const data = getPacks();
    const pack = data.packs[id];

    if (!pack) {
        throw new Error('Pack not found.');
    }

    if (changes.price !== undefined &&
        (!Number.isInteger(changes.price) || changes.price < 0)) {
        throw new Error('Invalid pack price.');
    }

    if (changes.amount !== undefined &&
        (!Number.isInteger(changes.amount) ||
         changes.amount < 1 || changes.amount > 20)) {
        throw new Error('Pack quantity must be between 1 and 20.');
    }

    Object.assign(pack, changes);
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
}

function setPackOdds(id, entries) {
    const data = getPacks();
    const pack = data.packs[id];

    if (!pack) {
        throw new Error('Pack not found.');
    }

    if (!Array.isArray(entries) || entries.length === 0) {
        throw new Error('A pack needs at least one card.');
    }

    const total = entries.reduce((sum, entry) => {
        if (!cards.getCardById(entry.cardId)) {
            throw new Error(`Unknown card: ${entry.cardId}`);
        }

        if (typeof entry.chance !== 'number' ||
            !Number.isFinite(entry.chance) ||
            entry.chance < 0) {
            throw new Error('Invalid card probability.');
        }

        return sum + entry.chance;
    }, 0);

    if (Math.abs(total - 100) > 0.000001) {
        throw new Error(`Odds must total 100%. Current total: ${total}%.`);
    }

    pack.odds = entries;
    savePacks(data);

    return pack;
}

// SPECIAL SHOP MANAGEMENT

function setSpecialShopEnabled(enabled) {
    const shop = getSpecialShop();
    shop.enabled = Boolean(enabled);
    saveSpecialShop(shop);
}

function addSpecialShopItem(cardId, price) {
    if (!cards.getCardById(cardId)) {
        throw new Error('Card not found.');
    }

    if (!Number.isInteger(price) || price < 0) {
        throw new Error('Invalid price.');
    }

    const shop = getSpecialShop();

    if (shop.items.some(item => item.cardId === cardId)) {
        throw new Error('That card is already in the special shop.');
    }

    shop.items.push({ cardId, price });
    saveSpecialShop(shop);
}

function removeSpecialShopItem(cardId) {
    const shop = getSpecialShop();

    shop.items = shop.items.filter(
        item => item.cardId !== cardId
    );

    saveSpecialShop(shop);
}

function editSpecialShopPrice(cardId, price) {
    if (!Number.isInteger(price) || price < 0) {
        throw new Error('Invalid price.');
    }

    const shop = getSpecialShop();
    const item = shop.items.find(item => item.cardId === cardId);

    if (!item) {
        throw new Error('Special shop item not found.');
    }

    item.price = price;
    saveSpecialShop(shop);
}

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

    createPack,
    editPack,
    deletePack,
    setPackOdds,

    setSpecialShopEnabled,
    addSpecialShopItem,
    removeSpecialShopItem,
    editSpecialShopPrice
};
