
const fs = require('fs');
const path = require('path');

const dataFolder = path.join(__dirname, '..', 'data');
const dataFile = path.join(dataFolder, 'economy.json');

// Create the data folder and database if they don't exist.
if (!fs.existsSync(dataFolder)) {
    fs.mkdirSync(dataFolder, { recursive: true });
}

if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(
        dataFile,
        JSON.stringify({ users: {} }, null, 2)
    );
}

// Load the database.
function loadData() {
    return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
}

// Save the database.
function saveData(data) {
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

// Get a player's data.
function getUser(userId) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = {
            coins: 0,
            cards: {},
            lastDaily: 0
        };

        saveData(data);
    }

    return data.users[userId];
}

// Add or remove MossCoins.
function addCoins(userId, amount) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = {
            coins: 0,
            cards: {},
            lastDaily: 0
        };
    }

    data.users[userId].coins += amount;

    saveData(data);

    return data.users[userId].coins;
}

// Add a card to a player's collection.
function addCard(userId, cardName) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = {
            coins: 0,
            cards: {},
            lastDaily: 0
        };
    }

    data.users[userId].cards[cardName] =
        (data.users[userId].cards[cardName] || 0) + 1;

    saveData(data);
}

// Claim daily coins.
function claimDaily(userId, reward) {
    const data = loadData();

    if (!data.users[userId]) {
        data.users[userId] = {
            coins: 0,
            cards: {},
            lastDaily: 0
        };
    }

    const user = data.users[userId];
    const now = Date.now();
    const cooldown = 24 * 60 * 60 * 1000;

    if (now - user.lastDaily < cooldown) {
        return {
            success: false,
            remaining: cooldown - (now - user.lastDaily)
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
    claimDaily
};
