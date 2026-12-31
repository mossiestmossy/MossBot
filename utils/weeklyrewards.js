
const fs = require('node:fs');
const path = require('node:path');

const economy = require('./economy');
const cards = require('./cards');

const dataFolder = path.join(__dirname, '..', 'data');
const configFile = path.join(dataFolder, 'weekly-rewards.json');
const claimsFile = path.join(dataFolder, 'weekly-claims.json');

const DAYS = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
];

const COIN_RANGES = {
    0: { min: 50, max: 200 },
    1: { min: 50, max: 200 },
    2: { min: 50, max: 200 },
    4: { min: 100, max: 300 },
    5: { min: 100, max: 300 }
};

const CARD_CATEGORIES = {
    3: ['normal', 'mains'],
    6: ['mains', 'lethals']
};

function ensureFolder() {
    fs.mkdirSync(dataFolder, { recursive: true });
}

function readJSON(file, fallback) {
    ensureFolder();

    if (!fs.existsSync(file)) {
        fs.writeFileSync(file, JSON.stringify(fallback, null, 2));
        return fallback;
    }

    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
        throw new Error(`${path.basename(file)} contains invalid JSON.`);
    }
}

function writeJSON(file, data) {
    ensureFolder();

    const temporary = `${file}.tmp`;

    fs.writeFileSync(temporary, JSON.stringify(data, null, 2));
    fs.renameSync(temporary, file);
}

function getCurrentWeek() {
    const now = new Date();

    const today = new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate()
    ));

    const day = today.getUTCDay();

    const sunday = new Date(today);
    sunday.setUTCDate(today.getUTCDate() - day);

    return {
        day,
        date: today.toISOString().slice(0, 10),
        weekStart: sunday.toISOString().slice(0, 10)
    };
}

function randomCoinAmount(dayIndex) {
    const range = COIN_RANGES[dayIndex];

    if (!range) {
        throw new Error('This day does not have a coin reward.');
    }

    const steps = (range.max - range.min) / 10;

    return range.min + Math.floor(Math.random() * (steps + 1)) * 10;
}

function getEligibleCards(dayIndex) {
    const categories = CARD_CATEGORIES[dayIndex];

    if (!categories) {
        return [];
    }

    return cards.getAllCards().filter(card =>
        categories.includes(String(card.category).toLowerCase()) &&
        card.id
    );
}

function randomCard(dayIndex, previousReward = null) {
    let available = getEligibleCards(dayIndex);

    if (available.length === 0) {
        throw new Error(
            `No eligible cards exist for ${DAYS[dayIndex]}.`
        );
    }

    if (previousReward?.type === 'card') {
        const differentCards = available.filter(
            card => card.id !== previousReward.cardId
        );

        if (differentCards.length > 0) {
            available = differentCards;
        }
    }

    return {
        type: 'card',
        cardId: available[
            Math.floor(Math.random() * available.length)
        ].id
    };
}

function generateReward(dayIndex, previousReward = null) {
    if (CARD_CATEGORIES[dayIndex]) {
        return randomCard(dayIndex, previousReward);
    }

    const amount = randomCoinAmount(dayIndex);

    if (
        previousReward?.type === 'coins' &&
        previousReward.amount === amount
    ) {
        const range = COIN_RANGES[dayIndex];
        const possibleAmounts = [];

        for (
            let value = range.min;
            value <= range.max;
            value += 10
        ) {
            if (value !== previousReward.amount) {
                possibleAmounts.push(value);
            }
        }

        if (possibleAmounts.length > 0) {
            return {
                type: 'coins',
                amount: possibleAmounts[
                    Math.floor(Math.random() * possibleAmounts.length)
                ]
            };
        }
    }

    return {
        type: 'coins',
        amount
    };
}

function generateSchedule(previousRewards = []) {
    return DAYS.map((day, index) =>
        generateReward(index, previousRewards[index] || null)
    );
}

function getConfig() {
    const config = readJSON(configFile, {
        weekStart: null,
        rewards: []
    });

    const current = getCurrentWeek();

    if (
        config.weekStart !== current.weekStart ||
        !Array.isArray(config.rewards) ||
        config.rewards.length !== 7
    ) {
        const previousRewards = Array.isArray(config.rewards)
            ? config.rewards
            : [];

        config.rewards = generateSchedule(previousRewards);
        config.weekStart = current.weekStart;

        writeJSON(configFile, config);
    }

    return config;
}

function getClaims() {
    return readJSON(claimsFile, {
        weeks: {}
    });
}

function getSchedule(userId = null) {
    const config = getConfig();
    const current = getCurrentWeek();
    const claims = getClaims();

    const weekClaims = claims.weeks[current.weekStart] || {};
    const playerClaims = userId
        ? weekClaims[userId] || []
        : [];

    return {
        days: DAYS.map((name, index) => ({
            name,
            index,
            reward: config.rewards[index],
            status:
                index < current.day
                    ? 'past'
                    : index === current.day
                        ? 'today'
                        : 'future',
            claimed: playerClaims.includes(String(index))
        })),
        currentDay: current.day,
        weekStart: current.weekStart
    };
}

function setReward(dayIndex, reward) {
    if (
        !Number.isInteger(dayIndex) ||
        dayIndex < 0 ||
        dayIndex > 6
    ) {
        throw new Error('Invalid day selected.');
    }

    if (!reward || !['coins', 'card'].includes(reward.type)) {
        throw new Error('Reward must be either coins or card.');
    }

    if (COIN_RANGES[dayIndex] && reward.type !== 'coins') {
        throw new Error(`${DAYS[dayIndex]} must have a MossCoin reward.`);
    }

    if (CARD_CATEGORIES[dayIndex] && reward.type !== 'card') {
        throw new Error(`${DAYS[dayIndex]} must have a card reward.`);
    }

    if (reward.type === 'coins') {
        const range = COIN_RANGES[dayIndex];

        if (
            !range ||
            !Number.isSafeInteger(reward.amount) ||
            reward.amount < range.min ||
            reward.amount > range.max ||
            reward.amount % 10 !== 0
        ) {
            throw new Error(
                `${DAYS[dayIndex]} must be between ${range?.min || 0} and ${range?.max || 0} MossCoins, in steps of 10.`
            );
        }
    }

    if (reward.type === 'card') {
        const card = cards.getCardById(reward.cardId);

        if (!card) {
            throw new Error('That card does not exist.');
        }

        const allowed = CARD_CATEGORIES[dayIndex] || [];

        if (!allowed.includes(String(card.category).toLowerCase())) {
            throw new Error(
                `${DAYS[dayIndex]} only allows ${allowed.join(' or ')} cards.`
            );
        }
    }

    const config = getConfig();

    config.rewards[dayIndex] = reward.type === 'coins'
        ? {
            type: 'coins',
            amount: reward.amount
        }
        : {
            type: 'card',
            cardId: reward.cardId
        };

    writeJSON(configFile, config);

    return config.rewards[dayIndex];
}

function getRewardText(reward) {
    if (!reward) {
        return 'No reward configured';
    }

    if (reward.type === 'coins') {
        return `${reward.amount.toLocaleString('en-GB')} MossCoins`;
    }

    const card = cards.getCardById(reward.cardId);

    return card
        ? `${card.displayName || card.name} card`
        : 'Unknown card';
}

function claimReward(userId) {
    if (!userId) {
        throw new Error('A player ID is required.');
    }

    const current = getCurrentWeek();
    const config = getConfig();
    const claims = getClaims();

    if (!claims.weeks[current.weekStart]) {
        claims.weeks[current.weekStart] = {};
    }

    const weekClaims = claims.weeks[current.weekStart];
    const dayKey = String(current.day);

    if (weekClaims[userId]?.includes(dayKey)) {
        return {
            success: false,
            reason: 'already_claimed'
        };
    }

    const reward = config.rewards[current.day];

    if (!reward) {
        throw new Error('No reward is configured for today.');
    }

    let balance = null;

    if (reward.type === 'coins') {
        balance = economy.addCoins(userId, reward.amount);
    } else if (reward.type === 'card') {
        if (!cards.getCardById(reward.cardId)) {
            throw new Error('Today’s reward card no longer exists.');
        }

        economy.addCard(userId, reward.cardId);
    } else {
        throw new Error('Today’s reward has an invalid type.');
    }

    if (!weekClaims[userId]) {
        weekClaims[userId] = [];
    }

    weekClaims[userId].push(dayKey);

    writeJSON(claimsFile, claims);

    return {
        success: true,
        reward,
        rewardText: getRewardText(reward),
        balance
    };
}

module.exports = {
    DAYS,
    COIN_RANGES,
    CARD_CATEGORIES,
    getSchedule,
    getCurrentWeek,
    getRewardText,
    setReward,
    claimReward
};
