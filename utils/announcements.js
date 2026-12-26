
const fs = require('node:fs');
const path = require('node:path');
const { EmbedBuilder } = require('discord.js');

const dataFolder = path.join(__dirname, '..', 'data');
const configFile = path.join(dataFolder, 'announcements.json');

function readConfig() {
    fs.mkdirSync(dataFolder, { recursive: true });

    if (!fs.existsSync(configFile)) {
        const initial = { guilds: {} };
        saveConfig(initial);
        return initial;
    }

    try {
        const config = JSON.parse(
            fs.readFileSync(configFile, 'utf8')
        );

        // Support migration from the old single-channel format.
        if (!config.guilds || typeof config.guilds !== 'object') {
            config.guilds = {};
        }

        return config;
    } catch {
        throw new Error('announcements.json contains invalid JSON.');
    }
}

function saveConfig(config) {
    fs.mkdirSync(dataFolder, { recursive: true });

    const temporary = `${configFile}.tmp`;

    fs.writeFileSync(
        temporary,
        JSON.stringify(config, null, 2)
    );

    fs.renameSync(temporary, configFile);

    return config;
}

// Set the announcement channel for one server.
function setChannel(guildId, channelId) {
    if (!/^\d{17,20}$/.test(guildId)) {
        throw new Error('Please provide a valid Discord server ID.');
    }

    if (!/^\d{17,20}$/.test(channelId)) {
        throw new Error('Please enter a valid Discord channel ID.');
    }

    const config = readConfig();

    config.guilds[guildId] = {
        channelId
    };

    saveConfig(config);

    return channelId;
}

// Get the configured channel for one server.
function getChannel(guildId) {
    const config = readConfig();

    return config.guilds[guildId]?.channelId || null;
}

// Send an announcement to one specific server.
async function sendAnnouncement(client, guildId, title, message) {
    const channelId = getChannel(guildId);

    if (!channelId) {
        throw new Error(
            'No announcement channel has been configured for this server.'
        );
    }

    const channel = await client.channels.fetch(channelId);

    if (
        !channel ||
        !channel.isTextBased() ||
        !channel.send ||
        channel.guildId !== guildId
    ) {
        throw new Error(
            'The configured announcement channel is unavailable or belongs to another server.'
        );
    }

    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle(title.slice(0, 256))
        .setDescription(message.slice(0, 4000))
        .setFooter({ text: 'MossBot Announcements' })
        .setTimestamp();

    await channel.send({
        embeds: [embed]
    });

    return true;
}

// Send an announcement to every server with a configured channel.
async function sendToAllServers(client, title, message) {
    const config = readConfig();
    const results = [];

    for (const [guildId, settings] of Object.entries(config.guilds)) {
        if (!settings.channelId) continue;

        try {
            await sendAnnouncement(
                client,
                guildId,
                title,
                message
            );

            results.push({
                guildId,
                success: true
            });
        } catch (error) {
            console.error(
                `Announcement failed for server ${guildId}:`,
                error.message
            );

            results.push({
                guildId,
                success: false,
                error: error.message
            });
        }
    }

    return results;
}

module.exports = {
    readConfig,
    saveConfig,
    setChannel,
    getChannel,
    sendAnnouncement,
    sendToAllServers
};
