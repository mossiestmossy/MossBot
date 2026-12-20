
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits
} = require('discord.js');

const sections = {
    economy: {
        title: 'Economy Manager',
        description:
            'Manage player currencies and economy settings.\n\n' +
            'Planned tools:\n' +
            '• Give MossCoins\n' +
            '• Remove MossCoins\n' +
            '• Set player balances\n' +
            '• View player balances'
    },

    cards: {
        title: 'Card Manager',
        description:
            'Manage MossBot collectible cards.\n\n' +
            'Planned tools:\n' +
            '• Create new cards\n' +
            '• Upload card artwork\n' +
            '• Edit card details\n' +
            '• Remove cards\n' +
            '• Give cards to players'
    },

    packs: {
        title: 'Pack Manager',
        description:
            'Create and manage card packs.\n\n' +
            'Planned tools:\n' +
            '• Create packs\n' +
            '• Edit pack names and prices\n' +
            '• Set cards per opening\n' +
            '• Enable or disable packs'
    },

    odds: {
        title: 'Odds Manager',
        description:
            'Control the probability of receiving each card.\n\n' +
            'Planned tools:\n' +
            '• Select a pack\n' +
            '• Change individual card odds\n' +
            '• Check probability totals\n' +
            '• Save pack odds'
    },

    specialshop: {
        title: 'Special Shop Manager',
        description:
            'Control which special packs appear in the shop.\n\n' +
            'Planned tools:\n' +
            '• Add special packs\n' +
            '• Remove special packs\n' +
            '• Change availability\n' +
            '• Change special shop prices'
    }
};

function createMainMenu() {
    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle('🌿 MossBot Admin Panel')
        .setDescription(
            'Welcome to the MossBot administration dashboard!\n\n' +
            'Choose a section below to manage your bot.\n\n' +
            '🔒 Only administrators can use this panel.'
        );

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('admin_economy')
            .setLabel('Economy')
            .setEmoji('💰')
            .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
            .setCustomId('admin_cards')
            .setLabel('Cards')
            .setEmoji('🃏')
            .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
            .setCustomId('admin_packs')
            .setLabel('Packs')
            .setEmoji('📦')
            .setStyle(ButtonStyle.Primary)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('admin_odds')
            .setLabel('Odds')
            .setEmoji('🎲')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('admin_specialshop')
            .setLabel('Special Shop')
            .setEmoji('🛍️')
            .setStyle(ButtonStyle.Secondary)
    );

    return {
        embeds: [embed],
        components: [row1, row2]
    };
}

function createSection(section) {
    const info = sections[section];

    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle(`🌿 ${info.title}`)
        .setDescription(info.description);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('admin_back')
            .setLabel('Back to Dashboard')
            .setEmoji('⬅️')
            .setStyle(ButtonStyle.Secondary)
    );

    return {
        embeds: [embed],
        components: [row]
    };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('admin')
        .setDescription('Open the MossBot administration panel.')
        .setDefaultMemberPermissions(
            PermissionFlagsBits.Administrator
        ),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
        )) {
            return interaction.reply({
                content: 'You need administrator permissions to use this.',
                ephemeral: true
            });
        }

        await interaction.reply({
            ...createMainMenu(),
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 10 * 60 * 1000,
            filter: button =>
                button.user.id === interaction.user.id &&
                button.customId.startsWith('admin_')
        });

        collector.on('collect', async button => {
            if (!button.memberPermissions?.has(
                PermissionFlagsBits.Administrator
            )) {
                return button.reply({
                    content: 'You need administrator permissions.',
                    ephemeral: true
                });
            }

            if (button.customId === 'admin_back') {
                return button.update(createMainMenu());
            }

            const section = button.customId.replace('admin_', '');

            if (!sections[section]) {
                return button.reply({
                    content: 'Unknown admin section.',
                    ephemeral: true
                });
            }

            await button.update(createSection(section));
        });

        collector.on('end', async () => {
            try {
                await message.edit({ components: [] });
            } catch (error) {
                console.error('Could not close admin panel:', error);
            }
        });
    }
};
