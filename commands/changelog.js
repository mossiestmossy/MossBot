
const fs = require('fs');
const path = require('path');
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder
} = require('discord.js');

const CHANGELOG_PATH = path.join(__dirname, '..', 'data', 'changelogs.json');

function loadChangelogs() {
    const file = fs.readFileSync(CHANGELOG_PATH, 'utf8');
    const data = JSON.parse(file);

    if (!Array.isArray(data.updates)) {
        throw new Error('The changelogs.json file must contain an updates array.');
    }

    return data.updates;
}

function createUpdateEmbed(update) {
    const embed = new EmbedBuilder()
        .setColor(0x8DBF91)
        .setTitle(`🌿 ${update.version} — ${update.title}`)
        .setDescription(update.summary || 'No summary available.')
        .setFooter({ text: 'MossBot • Update History' });

    for (const section of update.sections || []) {
        const items = (section.items || [])
            .map(item => `• ${item}`)
            .join('\n');

        if (!items) continue;

        // Discord embed fields have a 1024-character limit.
        const chunks = [];
        let current = '';

        for (const line of items.split('\n')) {
            if ((current + '\n' + line).length > 1000) {
                chunks.push(current);
                current = line;
            } else {
                current += (current ? '\n' : '') + line;
            }
        }

        if (current) chunks.push(current);

        chunks.forEach((chunk, index) => {
            embed.addFields({
                name: index === 0
                    ? section.name
                    : `${section.name} (continued)`,
                value: chunk
            });
        });
    }

    return embed;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('changelog')
        .setDescription('Browse MossBot updates and their full changelogs!'),

    async execute(interaction) {
        let updates;

        try {
            updates = loadChangelogs();
        } catch (error) {
            console.error('Failed to load changelogs:', error);

            return interaction.reply({
                content: 'I couldn’t load the changelog. Please check the changelogs.json file.',
                ephemeral: true
            });
        }

        if (updates.length === 0) {
            return interaction.reply({
                content: 'There are no updates in the changelog yet!',
                ephemeral: true
            });
        }

        if (updates.length > 25) {
            return interaction.reply({
                content: 'There are too many updates to display in the dropdown!',
                ephemeral: true
            });
        }

        const menu = new StringSelectMenuBuilder()
            .setCustomId('changelog_select')
            .setPlaceholder('Choose an update to view...')
            .addOptions(
                updates.map((update, index) => ({
                    label: `${update.version} — ${update.title}`.slice(0, 100),
                    description: (update.summary || 'View this update').slice(0, 100),
                    value: String(index)
                }))
            );

        const row = new ActionRowBuilder()
            .addComponents(menu);

        const response = await interaction.reply({
            embeds: [
                new EmbedBuilder()
                    .setColor(0x8DBF91)
                    .setTitle('🌿 MossBot Changelog')
                    .setDescription(
                        'Welcome to the MossBot update history!\n\n' +
                        'Choose an update from the dropdown below to see everything included in that release.'
                    )
                    .addFields({
                        name: '📜 Available Updates',
                        value: updates.map(update =>
                            `• **${update.version}** — ${update.title}`
                        ).join('\n')
                    })
                    .setFooter({ text: 'MossBot • Update History' })
            ],
            components: [row],
            ephemeral: true,
            fetchReply: true
        });

        const collector = response.createMessageComponentCollector({
            time: 180000,
            filter: i =>
                i.customId === 'changelog_select' &&
                i.user.id === interaction.user.id
        });

        collector.on('collect', async i => {
            const index = Number(i.values[0]);
            const selectedUpdate = updates[index];

            if (!selectedUpdate) {
                return i.reply({
                    content: 'That update could not be found.',
                    ephemeral: true
                });
            }

            await i.update({
                embeds: [createUpdateEmbed(selectedUpdate)],
                components: [row]
            });
        });

        collector.on('end', async () => {
            const disabledMenu = StringSelectMenuBuilder.from(menu)
                .setDisabled(true);

            const disabledRow = new ActionRowBuilder()
                .addComponents(disabledMenu);

            await interaction.editReply({
                components: [disabledRow]
            }).catch(() => {});
        });
    }
};
