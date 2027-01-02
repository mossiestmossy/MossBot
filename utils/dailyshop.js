
const fs = require('node:fs');
const path = require('node:path');

const cards = require('./cards');
const market = require('./market');
const economy = require('./economy');
const categorySystem = require('./categories');

const dataFolder = path.join(__dirname, '..', 'data');
const shopFile = path.join(dataFolder, 'dailyshop.json');

const DAILY_CARD_COUNT = 6;

const BASE_STOCK = {
    normal: 10,
    mains: 6,
    lethals: 3,
    special: 2
};

function getUTCDate() {
    return new Date().toISOString().slice(0, 10);
}

function saveShop(shop) {
    fs.mkdirSync(dataFolder, { recursive: true });

    const temporary = `${shopFile}.tmp`;

    fs.writeFileSync(
        temporary,
        JSON.stringify(shop, null, 2)
    );

    fs.renameSync(temporary, shopFile);

    return shop;
}

function readShop() {
    fs.mkdirSync(dataFolder, { recursive: true });

    if (!fs.existsSync(shopFile)) {
        return saveShop({
            date: null,
            items: []
        });
    }

    try {
        const data = JSON.parse(fs.readFileSync(shopFile, 'utf8'));

        if (!data || !Array.isArray(data.items)) {
            throw new Error();
        }

        return data;
    } catch {
        throw new Error('dailyshop.json contains invalid JSON.');
    }
}

function getCardMarketData(card) {
    const listing = market.getListing(card.id);

    const basePrice = listing
        ? listing.basePrice
        : market.getBasePriceForCategory(card.category);

    const supply = market.getGlobalSupply(card.id);
    const marketValue = market.getMarketValue(basePrice, supply);

    return {
        basePrice,
        supply,
        marketValue
    };
}

function getCategorySection(categoryId) {
    const category = categorySystem.getCategory(categoryId);

    return category
        ? category.binderSection || category.id
        : categoryId;
}

function getStockLimit(categoryId, basePrice, marketValue) {
    const section = getCategorySection(categoryId);
    const startingStock = BASE_STOCK[section] || 1;

    const valueMultiplier = Math.sqrt(
        basePrice / Math.max(1, marketValue)
    );

    let stock = Math.max(
        1,
        Math.floor(startingStock * valueMultiplier)
    );

    if (section === 'special') {
        stock = Math.min(stock, 2);
    }

    return stock;
}

function pickWeightedCard(availableCards) {
    const weightedCards = availableCards.map(card => {
        const data = getCardMarketData(card);

        const weight = 1 / Math.sqrt(data.marketValue);

        return {
            card,
            ...data,
            weight
        };
    });

    const totalWeight = weightedCards.reduce(
        (total, item) => total + item.weight,
        0
    );

    let random = Math.random() * totalWeight;

    for (const item of weightedCards) {
        random -= item.weight;

        if (random <= 0) {
            return item;
        }
    }

    return weightedCards[weightedCards.length - 1];
}

function refreshShop() {
    const allCards = cards.getAllCards();

    if (allCards.length === 0) {
        throw new Error('There are no cards available for the Daily Shop.');
    }

    const availableCards = [...allCards];
    const items = [];

    const count = Math.min(
        DAILY_CARD_COUNT,
        availableCards.length
    );

    for (let i = 0; i < count; i++) {
        const selected = pickWeightedCard(availableCards);

        const stock = getStockLimit(
            selected.card.category,
            selected.basePrice,
            selected.marketValue
        );

        // Daily Shop price is 20% above market value.
        const shopPrice = Math.ceil(selected.marketValue * 1.2);

        items.push({
            cardId: selected.card.id,
            price: shopPrice,
            marketValue: selected.marketValue,
            stock,
            initialStock: stock,
            category: selected.card.category
        });

        const index = availableCards.findIndex(
            card => card.id === selected.card.id
        );

        availableCards.splice(index, 1);
    }

    return saveShop({
        date: getUTCDate(),
        items
    });
}

function getShop() {
    const shop = readShop();

    if (shop.date !== getUTCDate()) {
        return refreshShop();
    }

    return shop;
}

function getItem(cardId) {
    return getShop().items.find(
        item => item.cardId === cardId
    ) || null;
}

// Purchase one card from the Daily Shop.
function purchaseCard(userId, cardId) {
    const shop = getShop();

    const item = shop.items.find(
        entry => entry.cardId === cardId
    );

    if (!item) {
        return {
            success: false,
            reason: 'not_found'
        };
    }

    if (item.stock <= 0) {
        return {
            success: false,
            reason: 'sold_out'
        };
    }

    const result = economy.purchaseDailyShopCard(
        userId,
        item.cardId,
        item.price
    );

    if (!result.success) {
        return result;
    }

    item.stock -= 1;
    saveShop(shop);

    return {
        success: true,
        balance: result.balance,
        remainingStock: item.stock,
        price: item.price
    };
}

module.exports = {
    DAILY_CARD_COUNT,
    getUTCDate,
    readShop,
    saveShop,
    refreshShop,
    getShop,
    getItem,
    getCardMarketData,
    getStockLimit,
    purchaseCard
};
