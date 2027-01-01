
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dataFolder = path.join(__dirname, '..', 'data');
const file = path.join(dataFolder, 'packinventory.json');

fs.mkdirSync(dataFolder, { recursive: true });

function loadData() {
    if (!fs.existsSync(file)) {
        saveData({});
        return {};
    }

    try {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));

        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error();
        }

        return data;
    } catch {
        throw new Error('Could not read data/packinventory.json.');
    }
}

function saveData(data) {
    const temporary = `${file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2));
    fs.renameSync(temporary, file);
}

function getPacks(userId) {
    const data = loadData();

    if (!Array.isArray(data[userId])) return [];

    return data[userId];
}

function addPack(userId, packInstance) {
    if (!userId || !packInstance || !packInstance.packId) {
        throw new Error('Invalid pack or user.');
    }

    const data = loadData();

    if (!Array.isArray(data[userId])) {
        data[userId] = [];
    }

    const instance = {
        ...JSON.parse(JSON.stringify(packInstance)),
        id: crypto.randomUUID(),
        acquiredAt: Date.now()
    };

    data[userId].push(instance);
    saveData(data);

    return instance;
}

function removePack(userId, instanceId) {
    const data = loadData();
    const packs = data[userId];

    if (!Array.isArray(packs)) return null;

    const index = packs.findIndex(pack => pack.id === instanceId);

    if (index === -1) return null;

    const [removed] = packs.splice(index, 1);

    if (packs.length === 0) {
        delete data[userId];
    }

    saveData(data);

    return removed;
}

function getPack(userId, instanceId) {
    return getPacks(userId).find(
        pack => pack.id === instanceId
    ) || null;
}

function hasPacks(userId, instanceIds) {
    if (!Array.isArray(instanceIds)) return false;

    const packs = getPacks(userId);
    const ownedIds = new Set(packs.map(pack => pack.id));
    const requestedIds = new Set(instanceIds);

    return (
        requestedIds.size === instanceIds.length &&
        instanceIds.every(id => ownedIds.has(id))
    );
}

function transferPacks(fromUserId, toUserId, instanceIds) {
    if (fromUserId === toUserId) {
        throw new Error('You cannot trade packs with yourself.');
    }

    if (!Array.isArray(instanceIds) || instanceIds.length === 0) {
        throw new Error('No packs were selected.');
    }

    const requestedIds = new Set(instanceIds);

    if (requestedIds.size !== instanceIds.length) {
        throw new Error('A pack was selected more than once.');
    }

    const data = loadData();
    const senderPacks = data[fromUserId];

    if (!Array.isArray(senderPacks)) {
        throw new Error('You do not own those packs.');
    }

    const selectedPacks = [];

    for (const id of instanceIds) {
        const pack = senderPacks.find(item => item.id === id);

        if (!pack) {
            throw new Error('One or more selected packs are no longer owned by you.');
        }

        selectedPacks.push(pack);
    }

    const remainingPacks = senderPacks.filter(
        pack => !requestedIds.has(pack.id)
    );

    if (remainingPacks.length === 0) {
        delete data[fromUserId];
    } else {
        data[fromUserId] = remainingPacks;
    }

    if (!Array.isArray(data[toUserId])) {
        data[toUserId] = [];
    }

    data[toUserId].push(...selectedPacks);

    saveData(data);

    return selectedPacks;
}

// Kept for compatibility with existing code.
function transferPack(fromUserId, toUserId, instanceId) {
    return transferPacks(fromUserId, toUserId, [instanceId])[0];
}

module.exports = {
    getPacks,
    getPack,
    addPack,
    removePack,
    hasPacks,
    transferPack,
    transferPacks
};
