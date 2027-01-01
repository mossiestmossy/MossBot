
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const economy = require('./economy');

const dataFolder = path.join(__dirname, '..', 'data');
const dataFile = path.join(dataFolder, 'gifts.json');

if (!fs.existsSync(dataFolder)) {
    fs.mkdirSync(dataFolder, { recursive: true });
}

if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(
        dataFile,
        JSON.stringify({ gifts: [], deliveries: [] }, null, 2)
    );
}

function loadData() {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));

    if (!Array.isArray(data.gifts)) data.gifts = [];
    if (!Array.isArray(data.deliveries)) data.deliveries = [];

    return data;
}

function saveData(data) {
    const tempFile = `${dataFile}.tmp`;

    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
    fs.renameSync(tempFile, dataFile);
}

function validateContents(contents) {
    if (!contents || typeof contents !== 'object' || Array.isArray(contents)) {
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
            typeof card.cardId !== 'string' ||
            !Number.isSafeInteger(card.amount) ||
            card.amount < 1
        ) {
            return false;
        }
    }

    for (const pack of packs) {
        if (
            !pack.packId ||
            typeof pack.packId !== 'string' ||
            !Number.isSafeInteger(pack.amount) ||
            pack.amount < 1
        ) {
            return false;
        }
    }

    return cards.length > 0 || packs.length > 0 || coins > 0;
}

// ------------------------------
// GIFT TEMPLATE MANAGER
// ------------------------------

function getGifts() {
    return loadData().gifts;
}

function getGift(giftId) {
    return loadData().gifts.find(
        gift => gift.id === giftId
    ) || null;
}

function createGift(name, contents) {
    if (
        typeof name !== 'string' ||
        !name.trim() ||
        !validateContents(contents)
    ) {
        return { success: false, reason: 'invalid' };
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

    return { success: true, gift };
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

function editGift(giftId, changes) {
    if (
        !giftId ||
        !changes ||
        typeof changes !== 'object' ||
        Array.isArray(changes)
    ) {
        return { success: false, reason: 'invalid' };
    }

    const data = loadData();

    const gift = data.gifts.find(item => item.id === giftId);

    if (!gift) {
        return { success: false, reason: 'not_found' };
    }

    if (changes.name !== undefined) {
        if (
            typeof changes.name !== 'string' ||
            !changes.name.trim()
        ) {
            return { success: false, reason: 'invalid_name' };
        }

        gift.name = changes.name.trim();
    }

    if (changes.contents !== undefined) {
        if (!validateContents(changes.contents)) {
            return { success: false, reason: 'invalid_contents' };
        }

        gift.contents = cleanContents(changes.contents);
    }

    gift.updatedAt = Date.now();
    saveData(data);

    return { success: true, gift };
}

function deleteGift(giftId) {
    const data = loadData();

    const index = data.gifts.findIndex(
        gift => gift.id === giftId
    );

    if (index === -1) return false;

    data.gifts.splice(index, 1);
    saveData(data);

    return true;
}

function getGiftForDelivery(giftId) {
    const gift = getGift(giftId);

    if (!gift) return null;

    return {
        name: gift.name,
        contents: JSON.parse(JSON.stringify(gift.contents))
    };
}

// ------------------------------
// DELIVERY RECORDS
// ------------------------------

function getDeliveries() {
    return loadData().deliveries;
}

function getDelivery(deliveryId) {
    return loadData().deliveries.find(
        delivery => delivery.id === deliveryId
    ) || null;
}

function createDelivery(giftId, target, sentBy = null) {
    if (
        !giftId ||
        !target ||
        typeof target !== 'object' ||
        !['user', 'server', 'global'].includes(target.type)
    ) {
        return { success: false, reason: 'invalid_target' };
    }

    const gift = getGiftForDelivery(giftId);

    if (!gift) {
        return { success: false, reason: 'gift_not_found' };
    }

    if (
        target.type === 'user' &&
        (typeof target.userId !== 'string' || !target.userId)
    ) {
        return { success: false, reason: 'invalid_user' };
    }

    if (
        target.type === 'server' &&
        (typeof target.guildId !== 'string' || !target.guildId)
    ) {
        return { success: false, reason: 'invalid_server' };
    }

    const data = loadData();

    const delivery = {
        id: randomUUID(),
        giftId,
        giftName: gift.name,
        contents: gift.contents,
        target: { ...target },
        sentBy,
        recipients: [],
        deliveredUserIds: [],
        failedUserIds: [],
        failedGuildIds: [],
        status: 'pending',
        createdAt: Date.now(),
        completedAt: null
    };

    data.deliveries.push(delivery);
    saveData(data);

    return { success: true, delivery };
}

async function findRecipients(client, delivery) {
    const userIds = new Set();
    const failedGuildIds = [];

    if (delivery.target.type === 'user') {
        userIds.add(delivery.target.userId);
    }

    if (delivery.target.type === 'server') {
        const guild = await client.guilds.fetch(
            delivery.target.guildId
        );

        const members = await guild.members.fetch();

        for (const member of members.values()) {
            if (!member.user.bot) userIds.add(member.id);
        }
    }

    if (delivery.target.type === 'global') {
        const guilds = [...client.guilds.cache.values()];

        for (const cachedGuild of guilds) {
            try {
                const guild = await client.guilds.fetch(cachedGuild.id);
                const members = await guild.members.fetch();

                for (const member of members.values()) {
                    if (!member.user.bot) userIds.add(member.id);
                }
            } catch (error) {
                console.error(
                    `Could not fetch members for guild ${cachedGuild.id}:`,
                    error
                );

                failedGuildIds.push(cachedGuild.id);
            }
        }
    }

    return {
        userIds: [...userIds],
        failedGuildIds
    };
}

async function processDelivery(client, deliveryId) {
    let data = loadData();

    let delivery = data.deliveries.find(
        item => item.id === deliveryId
    );

    if (!delivery) {
        return { success: false, reason: 'delivery_not_found' };
    }

    if (delivery.status === 'completed') {
        return {
            success: true,
            alreadyCompleted: true,
            delivery
        };
    }

    delivery.status = 'processing';
    saveData(data);

    let recipientResult;

    try {
        recipientResult = await findRecipients(client, delivery);
    } catch (error) {
        data = loadData();

        delivery = data.deliveries.find(
            item => item.id === deliveryId
        );

        delivery.status = 'failed';
        delivery.lastError = error.message;
        saveData(data);

        return {
            success: false,
            reason: 'recipient_fetch_failed',
            error: error.message
        };
    }

    data = loadData();

    delivery = data.deliveries.find(
        item => item.id === deliveryId
    );

    const knownRecipients = new Set(delivery.recipients || []);

    for (const userId of recipientResult.userIds) {
        knownRecipients.add(userId);
    }

    delivery.recipients = [...knownRecipients];
    delivery.failedGuildIds = recipientResult.failedGuildIds;
    delivery.lastError = null;

    saveData(data);

    const delivered = new Set(delivery.deliveredUserIds || []);
    const failed = new Set(delivery.failedUserIds || []);

    for (const userId of delivery.recipients) {
        if (delivered.has(userId)) continue;

        try {
            const gift = {
                name: delivery.giftName,
                contents: delivery.contents,
                sentBy: delivery.sentBy
            };

            // Pass the unique delivery ID to economy.js.
            // This prevents duplicate gifts on retries.
            const newGift = economy.addGift(
                userId,
                gift,
                delivery.id
            );

            if (!newGift || !newGift.id) {
                throw new Error('Could not add gift to player.');
            }

            delivered.add(userId);
            failed.delete(userId);
        } catch (error) {
            console.error(
                `Could not deliver gift to ${userId}:`,
                error
            );

            failed.add(userId);
        }

        data = loadData();

        delivery = data.deliveries.find(
            item => item.id === deliveryId
        );

        delivery.deliveredUserIds = [...delivered];
        delivery.failedUserIds = [...failed];

        saveData(data);
    }

    data = loadData();

    delivery = data.deliveries.find(
        item => item.id === deliveryId
    );

    if (
        delivery.failedUserIds.length === 0 &&
        delivery.failedGuildIds.length === 0
    ) {
        delivery.status = 'completed';
        delivery.completedAt = Date.now();
    } else if (delivery.deliveredUserIds.length > 0) {
        delivery.status = 'partial';
    } else {
        delivery.status = 'failed';
    }

    saveData(data);

    return {
        success: delivery.status === 'completed',
        delivery
    };
}

async function deliverGift(client, giftId, target, sentBy = null) {
    const created = createDelivery(giftId, target, sentBy);

    if (!created.success) return created;

    const result = await processDelivery(
        client,
        created.delivery.id
    );

    return {
        ...result,
        deliveryId: created.delivery.id
    };
}

async function retryDelivery(client, deliveryId) {
    return processDelivery(client, deliveryId);
}

module.exports = {
    getGifts,
    getGift,
    createGift,
    editGift,
    deleteGift,
    getGiftForDelivery,
    getDeliveries,
    getDelivery,
    createDelivery,
    deliverGift,
    retryDelivery
};
