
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

function ensureFolder() {
    fs.mkdirSync(dataFolder, { recursive: true });
}

function defaultSchedule() {
    return DAYS.map(() => ({
        type: 'coins',
        amount: 100
    }));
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

function getConfig() {
    const config = readJSON(configFile, {
        rewards: defaultSchedule()
    });

    if (!Array.isArray(config.rewards) || config.rewards.length !== 7) {
        config.rewards = defaultSchedule();
        writeJSON(configFile, config);
    }

    return config;
}

function getClaims() {
    return readJSON(claimsFile, {
        weeks: {}
    });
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
        weekStart: sunday.toISOString().slice(0, 10),
        date: today.toISOString().slice(0, 10)
    };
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

    if (reward.type === 'coins') {
        if (
            !Number.isSafeInteger(reward.amount) ||
            reward.amount < 1
        ) {
            throw new Error('Coin rewards must be a positive whole number.');
        }
    }

    if (reward.type === 'card') {
        if (!reward.cardId || !cards.getCardById(reward.cardId)) {
            throw new Error('That card does not exist.');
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
    getSchedule,
    getCurrentWeek,
    getRewardText,
    setReward,
    claimReward
};
