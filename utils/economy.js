
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const packInventory = require('./packinventory');
const packSystem = require('./packs');

const dataFolder = path.join(__dirname, '..', 'data');
const dataFile = path.join(dataFolder, 'economy.json');

if (!fs.existsSync(dataFolder)) {
    fs.mkdirSync(dataFolder, { recursive: true });
}

if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify({ users: {} }, null, 2));
}

function loadData() {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));

    if (!data.users || typeof data.users !== 'object') {
        data.users = {};
    }

    return data;
}

function saveData(data) {
    const tempFile = `${dataFile}.tmp`;

    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
    fs.renameSync(tempFile, dataFile);
}

function createUser() {
    return {
        coins: 0,
        cards: {},
        packs: {},
        gifts: [],
        lastDaily: 0
    };
}

function normaliseUser(user) {
    let changed = false;

    if (!user.cards || typeof user.cards !== 'object') {
        user.cards = {};
        changed = true;
    }

    if (!user.packs || typeof user.packs !== 'object') {
        user.packs = {};
        changed = true;
    }

    if (!Array.isArray(user.gifts)) {
        user.gifts = [];
        changed = true;
    }

    if (!Number.isSafeInteger(user.coins) || user.coins < 0) {
        user.coins = 0;
        changed = true;
    }

    if (!Number.isFinite(user.lastDaily)) {
        user.lastDaily = 0;
        changed = true;
    }

    return changed;
}

function getUser(userId) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
        saveData(data);
    } else if (normaliseUser(data.users[userId])) {
        saveData(data);
    }

    return data.users[userId];
}

// Move any older pack-count inventory into individual pack instances.
// This preserves packs purchased before the new pack inventory system.
function migrateLegacyPacks(userId) {
    const data = loadData();
    const user = data.users[userId];

    if (!user) return;

    normaliseUser(user);

    const legacyPacks = { ...user.packs };
    let changed = false;

    for (const [packId, amount] of Object.entries(legacyPacks)) {
        if (!Number.isSafeInteger(amount) || amount < 1) {
            delete user.packs[packId];
            changed = true;
            continue;
        }

        const instances = [];

        for (let i = 0; i < amount; i++) {
            const instance = packSystem.createPackInstance(packId);

            if (!instance) break;

            instances.push(instance);
        }

        for (const instance of instances) {
            packInventory.addPack(userId, instance);
        }

        if (instances.length === amount) {
            delete user.packs[packId];
            changed = true;
        } else if (instances.length > 0) {
            user.packs[packId] -= instances.length;
            changed = true;
        }
    }

    if (changed) saveData(data);
}

function addCoins(userId, amount) {
    if (!Number.isSafeInteger(amount)) {
        throw new Error('Invalid MossCoin amount.');
    }

    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    normaliseUser(data.users[userId]);

    data.users[userId].coins += amount;
    saveData(data);

    return data.users[userId].coins;
}

function addCard(userId, cardName) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    normaliseUser(data.users[userId]);

    const cards = data.users[userId].cards;
    cards[cardName] = (cards[cardName] || 0) + 1;

    saveData(data);
}

function removeCard(userId, cardName, amount = 1) {
    const data = loadData();
    const user = data.users[userId];

    if (!user || !Number.isSafeInteger(amount) || amount < 1) {
        return false;
    }

    normaliseUser(user);

    if ((user.cards[cardName] || 0) < amount) {
        return false;
    }

    user.cards[cardName] -= amount;

    if (user.cards[cardName] <= 0) {
        delete user.cards[cardName];
    }

    saveData(data);
    return true;
}

// Packs are individual instances; gifts remain in economy.json.
function getInventory(userId) {
    migrateLegacyPacks(userId);

    const user = getUser(userId);

    return {
        packs: packInventory.getPacks(userId),
        gifts: user.gifts.map(gift => ({
            ...gift,
            contents: JSON.parse(JSON.stringify(gift.contents))
        }))
    };
}

function addPack(userId, packId, amount = 1) {
    if (
        !userId ||
        !packId ||
        !Number.isSafeInteger(amount) ||
        amount < 1
    ) {
        return false;
    }

    const instances = [];

    for (let i = 0; i < amount; i++) {
        const instance = packSystem.createPackInstance(packId);

        if (!instance) return false;

        instances.push(instance);
    }

    for (const instance of instances) {
        if (!packInventory.addPack(userId, instance)) {
            return false;
        }
    }

    return instances.length;
}

function removePack(userId, packId, amount = 1) {
    if (
        !userId ||
        !packId ||
        !Number.isSafeInteger(amount) ||
        amount < 1
    ) {
        return false;
    }

    const instances = packInventory.getPacks(userId)
        .filter(pack => pack.packId === packId);

    if (instances.length < amount) return false;

    for (const instance of instances.slice(0, amount)) {
        if (!packInventory.removePack(userId, instance.id)) {
            return false;
        }
    }

    return true;
}

function purchasePack(userId, packId, price, amount = 1) {
    if (
        !userId ||
        !packId ||
        !Number.isSafeInteger(price) ||
        price < 0 ||
        !Number.isSafeInteger(amount) ||
        amount < 1 ||
        !Number.isSafeInteger(price * amount)
    ) {
        return { success: false, reason: 'invalid' };
    }

    const instances = [];

    for (let i = 0; i < amount; i++) {
        const instance = packSystem.createPackInstance(packId);

        if (!instance) {
            return { success: false, reason: 'pack_unavailable' };
        }

        instances.push(instance);
    }

    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    const user = data.users[userId];
    normaliseUser(user);

    const totalPrice = price * amount;

    if (user.coins < totalPrice) {
        return {
            success: false,
            reason: 'funds',
            balance: user.coins
        };
    }

    for (const instance of instances) {
        if (!packInventory.addPack(userId, instance)) {
            return { success: false, reason: 'inventory_error' };
        }
    }

    user.coins -= totalPrice;
    saveData(data);

    return {
        success: true,
        balance: user.coins,
        packs: amount
    };
}

// Create a gift containing snapshots of its pack contents.
// Later Admin Panel edits will not change these snapshots.
function addGift(userId, gift) {
    if (
        !userId ||
        !gift ||
        typeof gift.name !== 'string' ||
        !gift.name.trim() ||
        !gift.contents ||
        typeof gift.contents !== 'object'
    ) {
        throw new Error('Invalid gift.');
    }

    const cards = Array.isArray(gift.contents.cards)
        ? gift.contents.cards.map(card => ({ ...card }))
        : [];

    const packEntries = Array.isArray(gift.contents.packs)
        ? gift.contents.packs
        : [];

    const coins = gift.contents.coins ?? 0;

    if (!Number.isSafeInteger(coins) || coins < 0) {
        throw new Error('Invalid gift MossCoin amount.');
    }

    for (const card of cards) {
        if (
            !card.cardId ||
            !Number.isSafeInteger(card.amount) ||
            card.amount < 1
        ) {
            throw new Error('Invalid card in gift.');
        }
    }

    const packs = [];

    for (const entry of packEntries) {
        if (
            !entry.packId ||
            !Number.isSafeInteger(entry.amount) ||
            entry.amount < 1
        ) {
            throw new Error('Invalid pack in gift.');
        }

        const instances = [];

        for (let i = 0; i < entry.amount; i++) {
            const instance = packSystem.createPackInstance(entry.packId);

            if (!instance) {
                throw new Error(`Pack unavailable: ${entry.packId}`);
            }

            instances.push(instance);
        }

        packs.push({
            packId: entry.packId,
            amount: entry.amount,
            instances
        });
    }

    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    const user = data.users[userId];
    normaliseUser(user);

    const newGift = {
        id: randomUUID(),
        name: gift.name.trim(),
        contents: {
            cards,
            packs,
            coins
        },
        sentBy: gift.sentBy || null,
        createdAt: Date.now()
    };

    user.gifts.push(newGift);

    saveData(data);
    return newGift;
}

function getGift(userId, giftId) {
    const user = getUser(userId);

    const gift = user.gifts.find(item => item.id === giftId);

    return gift
        ? JSON.parse(JSON.stringify(gift))
        : null;
}

function removeGift(userId, giftId) {
    const data = loadData();
    const user = data.users[userId];

    if (!user) return false;

    normaliseUser(user);

    const index = user.gifts.findIndex(
        gift => gift.id === giftId
    );

    if (index === -1) return false;

    user.gifts.splice(index, 1);
    saveData(data);

    return true;
}

function claimGift(userId, giftId) {
    const data = loadData();
    const user = data.users[userId];

    if (!user) {
        return { success: false, reason: 'not_found' };
    }

    normaliseUser(user);

    const giftIndex = user.gifts.findIndex(
        gift => gift.id === giftId
    );

    if (giftIndex === -1) {
        return { success: false, reason: 'not_found' };
    }

    const gift = user.gifts[giftIndex];
    const contents = gift.contents || {};

    const cards = Array.isArray(contents.cards)
        ? contents.cards
        : [];

    const packs = Array.isArray(contents.packs)
        ? contents.packs
        : [];

    const coins = contents.coins ?? 0;

    if (!Number.isSafeInteger(coins) || coins < 0) {
        return { success: false, reason: 'invalid_gift' };
    }

    for (const card of cards) {
        if (
            !card.cardId ||
            !Number.isSafeInteger(card.amount) ||
            card.amount < 1
        ) {
            return { success: false, reason: 'invalid_gift' };
        }
    }

    const packInstances = [];

    for (const entry of packs) {
        if (
            !entry.packId ||
            !Number.isSafeInteger(entry.amount) ||
            entry.amount < 1
        ) {
            return { success: false, reason: 'invalid_gift' };
        }

        // New gifts already contain saved pack snapshots.
        if (
            Array.isArray(entry.instances) &&
            entry.instances.length === entry.amount
        ) {
            for (const instance of entry.instances) {
                if (
                    !instance ||
                    !instance.packId ||
                    !instance.name ||
                    !Number.isSafeInteger(instance.amount) ||
                    !instance.odds
                ) {
                    return { success: false, reason: 'invalid_gift' };
                }

                packInstances.push(instance);
            }
        } else {
            // Support gifts created before pack snapshots were added.
            for (let i = 0; i < entry.amount; i++) {
                const instance = packSystem.createPackInstance(entry.packId);

                if (!instance) {
                    return { success: false, reason: 'pack_unavailable' };
                }

                packInstances.push(instance);
            }
        }
    }

    // Add pack snapshots to the separate pack inventory.
    for (const instance of packInstances) {
        if (!packInventory.addPack(userId, instance)) {
            return { success: false, reason: 'inventory_error' };
        }
    }

    // Cards go directly into the user's collection data.
    for (const card of cards) {
        user.cards[card.cardId] =
            (user.cards[card.cardId] || 0) + card.amount;
    }

    user.coins += coins;
    user.gifts.splice(giftIndex, 1);

    saveData(data);

    return {
        success: true,
        giftName: gift.name,
        cards,
        packs: packInstances,
        coins,
        balance: user.coins
    };
}

function purchaseDailyShopCard(userId, cardId, price) {
    if (
        !userId ||
        !cardId ||
        !Number.isSafeInteger(price) ||
        price < 0
    ) {
        return { success: false, reason: 'invalid' };
    }

    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    const user = data.users[userId];
    normaliseUser(user);

    if (user.coins < price) {
        return {
            success: false,
            reason: 'funds',
            balance: user.coins
        };
    }

    user.coins -= price;
    user.cards[cardId] = (user.cards[cardId] || 0) + 1;

    saveData(data);

    return {
        success: true,
        balance: user.coins
    };
}

function transferCard(fromUser, toUser, cardName, amount = 1) {
    return tradeCards(
        fromUser,
        toUser,
        [{ cardName, amount }],
        []
    );
}

function tradeAssets(
    fromUser,
    toUser,
    offeredCards,
    requestedCards,
    offeredCoins = 0,
    requestedCoins = 0
) {
    if (
        fromUser === toUser ||
        !Array.isArray(offeredCards) ||
        !Array.isArray(requestedCards) ||
        !Number.isSafeInteger(offeredCoins) ||
        !Number.isSafeInteger(requestedCoins) ||
        offeredCoins < 0 ||
        requestedCoins < 0
    ) {
        return false;
    }

    // Pack-only trades are handled by packinventory.
    // This function handles any cards and coins included in a trade.
    if (
        offeredCards.length === 0 &&
        requestedCards.length === 0 &&
        offeredCoins === 0 &&
        requestedCoins === 0
    ) {
        return true;
    }

    const data = loadData();

    const sender = data.users[fromUser];
    const receiver = data.users[toUser];

    if (!sender || !receiver) return false;

    normaliseUser(sender);
    normaliseUser(receiver);

    if (
        !Number.isSafeInteger(sender.coins) ||
        !Number.isSafeInteger(receiver.coins) ||
        sender.coins < offeredCoins ||
        receiver.coins < requestedCoins
    ) {
        return false;
    }

    function validCards(cards, user) {
        const totals = {};

        for (const card of cards) {
            if (
                !card.cardName ||
                !Number.isInteger(card.amount) ||
                card.amount < 1
            ) {
                return false;
            }

            totals[card.cardName] =
                (totals[card.cardName] || 0) + card.amount;
        }

        for (const [name, amount] of Object.entries(totals)) {
            if ((user.cards[name] || 0) < amount) {
                return false;
            }
        }

        return true;
    }

    if (!validCards(offeredCards, sender)) return false;
    if (!validCards(requestedCards, receiver)) return false;

    const senderCards = { ...sender.cards };
    const receiverCards = { ...receiver.cards };

    function moveCards(from, to, cards) {
        for (const card of cards) {
            from[card.cardName] -= card.amount;

            if (from[card.cardName] <= 0) {
                delete from[card.cardName];
            }

            to[card.cardName] =
                (to[card.cardName] || 0) + card.amount;
        }
    }

    moveCards(senderCards, receiverCards, offeredCards);
    moveCards(receiverCards, senderCards, requestedCards);

    sender.cards = senderCards;
    receiver.cards = receiverCards;

    sender.coins = sender.coins - offeredCoins + requestedCoins;
    receiver.coins = receiver.coins - requestedCoins + offeredCoins;

    saveData(data);
    return true;
}

function tradeCards(fromUser, toUser, offeredCards, requestedCards) {
    return tradeAssets(
        fromUser,
        toUser,
        offeredCards,
        requestedCards,
        0,
        0
    );
}

function claimDaily(userId, reward) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    const user = data.users[userId];
    normaliseUser(user);

    const now = Date.now();
    const todayUTC = new Date(now).toISOString().slice(0, 10);

    const lastClaimDate = user.lastDaily
        ? new Date(user.lastDaily).toISOString().slice(0, 10)
        : null;

    if (lastClaimDate === todayUTC) {
        const nextMidnight = Date.UTC(
            new Date(now).getUTCFullYear(),
            new Date(now).getUTCMonth(),
            new Date(now).getUTCDate() + 1
        );

        return {
            success: false,
            remaining: nextMidnight - now
        };
    }

    user.coins += reward;
    user.lastDaily = now;

    saveData(data);

    return {
        success: true,
        balance: user.coins
    };
}

module.exports = {
    loadData,
    getUser,
    addCoins,
    addCard,
    removeCard,
    getInventory,
    addPack,
    removePack,
    purchasePack,
    addGift,
    getGift,
    removeGift,
    claimGift,
    transferCard,
    tradeCards,
    tradeAssets,
    claimDaily,
    purchaseDailyShopCard
};
