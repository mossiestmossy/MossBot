
const fs = require('fs');
const path = require('path');

const dataFolder = path.join(__dirname, '..', 'data');
const dataFile = path.join(dataFolder, 'economy.json');

if (!fs.existsSync(dataFolder)) {
    fs.mkdirSync(dataFolder, { recursive: true });
}

if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(
        dataFile,
        JSON.stringify({ users: {} }, null, 2)
    );
}

function loadData() {
    return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
}

function saveData(data) {
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

function createUser() {
    return {
        coins: 0,
        cards: {},
        lastDaily: 0
    };
}

function getUser(userId) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
        saveData(data);
    }

    return data.users[userId];
}

function addCoins(userId, amount) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    data.users[userId].coins += amount;
    saveData(data);

    return data.users[userId].coins;
}

function addCard(userId, cardName) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    const cards = data.users[userId].cards;
    cards[cardName] = (cards[cardName] || 0) + 1;

    saveData(data);
}

function removeCard(userId, cardName, amount = 1) {
    const data = loadData();
    const user = data.users[userId];

    if (
        !user ||
        !Number.isInteger(amount) ||
        amount < 1 ||
        (user.cards[cardName] || 0) < amount
    ) {
        return false;
    }

    user.cards[cardName] -= amount;

    if (user.cards[cardName] <= 0) {
        delete user.cards[cardName];
    }

    saveData(data);
    return true;
}

// Purchases a Daily Shop card using coins.
function purchaseDailyShopCard(userId, cardId, price) {
    if (
        !userId ||
        !cardId ||
        !Number.isSafeInteger(price) ||
        price < 0
    ) {
        return {
            success: false,
            reason: 'invalid'
        };
    }

    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = createUser();
    }

    const user = data.users[userId];

    if (
        !Number.isSafeInteger(user.coins) ||
        user.coins < price
    ) {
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

    const hasOffer1 = offeredCards.length > 0 || offeredCoins > 0;
    const hasOffer2 = requestedCards.length > 0 || requestedCoins > 0;

    if (!hasOffer1 || !hasOffer2) return false;

    const data = loadData();

    const sender = data.users[fromUser];
    const receiver = data.users[toUser];

    if (!sender || !receiver) return false;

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
    transferCard,
    tradeCards,
    tradeAssets,
    claimDaily,
    purchaseDailyShopCard
};
