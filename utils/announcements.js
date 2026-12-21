
const fs = require('node:fs');
const path = require('node:path');
const { EmbedBuilder } = require('discord.js');

const dataFolder = path.join(__dirname, '..', 'data');
const configFile = path.join(dataFolder, 'announcements.json');

function readConfig() {
    fs.mkdirSync(dataFolder, { recursive: true });

    if (!fs.existsSync(configFile)) {
        const initial = { channelId: null };
        saveConfig(initial);
        return initial;
    }

    try {
        return JSON.parse(fs.readFileSync(configFile, 'utf8'));
    } catch {
        throw new Error('announcements.json contains invalid JSON.');
    }
}

function saveConfig(config) {
    fs.mkdirSync(dataFolder, { recursive: true });

    const temporary = `${configFile}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(config, null, 2));
    fs.renameSync(temporary, configFile);

    return config;
}

function setChannel(channelId) {
    if (!/^\d{17,20}$/.test(channelId)) {
        throw new Error('Please enter a valid Discord channel ID.');
    }

    saveConfig({ ...readConfig(), channelId });
    return channelId;
}

async function sendAnnouncement(client, title, message) {
    const config = readConfig();

    if (!config.channelId) {
        throw new Error('No announcement channel has been configured.');
    }

    const channel = await client.channels.fetch(config.channelId);

    if (!channel || !channel.isTextBased() || !channel.send) {
        throw new Error('The configured announcement channel is unavailable.');
    }

    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle(title.slice(0, 256))
        .setDescription(message.slice(0, 4000))
        .setFooter({ text: 'MossBot Announcements' })
        .setTimestamp();

    await channel.send({ embeds: [embed] });

    return true;
}

module.exports = {
    readConfig,
    setChannel,
    sendAnnouncement
};
