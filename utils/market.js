
const fs = require('node:fs');
const path = require('node:path');

const economy = require('./economy');
const cards = require('./cards');
const categorySystem = require('./categories');

const dataFolder = path.join(__dirname, '..', 'data');
const marketFile = path.join(dataFolder, 'cardshop.json');

const DEFAULT_BASE_PRICES = {
    normal: 50,
    mains: 275,
    lethals: 1000,
    special: 1250
};

const TARGET_SUPPLY = 10;
const MIN_MULTIPLIER = 0.5;
const MAX_MULTIPLIER = 2.5;

function readMarket() {
    fs.mkdirSync(dataFolder, { recursive: true });

    if (!fs.existsSync(marketFile)) {
        const initial = {
            enabled: true,
            items: []
        };

        fs.writeFileSync(
            marketFile,
            JSON.stringify(initial, null, 2)
        );

        return initial;
    }

    try {
        const data = JSON.parse(fs.readFileSync(marketFile, 'utf8'));

        if (!data || !Array.isArray(data.items)) {
            throw new Error();
        }

        return data;
    } catch {
        throw new Error('cardshop.json contains invalid JSON.');
    }
}

function saveMarket(data) {
    const temporary = `${marketFile}.tmp`;

    fs.writeFileSync(
        temporary,
        JSON.stringify(data, null, 2)
    );

    fs.renameSync(temporary, marketFile);

    return data;
}

function validatePrice(price) {
    if (
        !Number.isSafeInteger(price) ||
        price < 1 ||
        price > 1000000000
    ) {
        throw new Error(
            'Price must be a whole number between 1 and 1 billion.'
        );
    }
}

function getGlobalSupply(cardId) {
    const data = economy.loadData();
    let total = 0;

    for (const user of Object.values(data.users || {})) {
        const amount = user.cards?.[cardId] || 0;

        if (Number.isSafeInteger(amount) && amount > 0) {
            total += amount;
        }
    }

    return total;
}

function getMarketValue(basePrice, supply) {
    const multiplier = Math.max(
        MIN_MULTIPLIER,
        Math.min(
            MAX_MULTIPLIER,
            Math.sqrt(TARGET_SUPPLY / (supply + 1))
        )
    );

    return Math.max(1, Math.round(basePrice * multiplier));
}

function getListing(cardId) {
    const market = readMarket();

    const item = market.items.find(
        entry => entry.cardId === cardId
    );

    if (!item) return null;

    const card = cards.getCardById(cardId);

    if (!card) return null;

    const supply = getGlobalSupply(cardId);

    return {
        ...item,
        card,
        supply,
        marketValue: getMarketValue(item.basePrice, supply)
    };
}

function getListings() {
    const market = readMarket();

    return market.items
        .map(item => getListing(item.cardId))
        .filter(Boolean);
}

function addListing(cardId, basePrice) {
    validatePrice(basePrice);

    const card = cards.getCardById(cardId);

    if (!card) {
        throw new Error('That card does not exist.');
    }

    const market = readMarket();

    if (market.items.some(item => item.cardId === cardId)) {
        throw new Error('That card is already in the Card Shop.');
    }

    market.items.push({
        cardId,
        basePrice
    });

    saveMarket(market);

    return getListing(cardId);
}

function editBasePrice(cardId, basePrice) {
    validatePrice(basePrice);

    const market = readMarket();

    const item = market.items.find(
        entry => entry.cardId === cardId
    );

    if (!item) {
        throw new Error('That card is not in the Card Shop.');
    }

    item.basePrice = basePrice;

    saveMarket(market);

    return getListing(cardId);
}

function removeListing(cardId) {
    const market = readMarket();

    const before = market.items.length;

    market.items = market.items.filter(
        item => item.cardId !== cardId
    );

    if (market.items.length === before) {
        throw new Error('That card is not in the Card Shop.');
    }

    saveMarket(market);

    return true;
}

function setEnabled(enabled) {
    const market = readMarket();

    market.enabled = Boolean(enabled);

    saveMarket(market);

    return market.enabled;
}

function getBasePriceForCategory(categoryId) {
    const category = categorySystem.getCategory(categoryId);

    if (category) {
        if (
            Number.isSafeInteger(category.basePrice) &&
            category.basePrice > 0
        ) {
            return category.basePrice;
        }

        const section = category.binderSection || category.id;

        return DEFAULT_BASE_PRICES[section] || 100;
    }

    return DEFAULT_BASE_PRICES[categoryId] || 100;
}

module.exports = {
    readMarket,
    saveMarket,
    getGlobalSupply,
    getMarketValue,
    getListing,
    getListings,
    addListing,
    editBasePrice,
    removeListing,
    setEnabled,
    getBasePriceForCategory
};
