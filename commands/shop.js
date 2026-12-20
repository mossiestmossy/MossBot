
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    AttachmentBuilder
} = require('discord.js');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

const packs = {
    common: {
        name: 'Common Pack',
        price: 100,
        amount: 2
    },
    rare: {
        name: 'Rare Pack',
        price: 250,
        amount: 3
    },
    main: {
        name: 'Main Pack',
        price: 500,
        amount: 5
    },
    god: {
        name: 'God Pack',
        price: 1000,
        amount: 4
    }
};

function getRandomCategory(pack) {
    const roll = Math.random() * 100;

    if (pack === 'common') return 'normal';

    if (pack === 'rare') {
        return roll < 5 ? 'mains' : 'normal';
    }

    if (pack === 'main') return 'mains';

    if (pack === 'god') {
        if (roll < 2) return 'lethals';
        if (roll < 51) return 'normal';
        return 'mains';
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('shop')
        .setDescription('Browse and purchase Dandy\'s World card packs!'),

    async execute(interaction) {
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('pack_common')
                .setLabel('Common - 100')
                .setStyle(ButtonStyle.Secondary),

            new ButtonBuilder()
                .setCustomId('pack_rare')
                .setLabel('Rare - 250')
                .setStyle(ButtonStyle.Primary),

            new ButtonBuilder()
                .setCustomId('pack_main')
                .setLabel('Main - 500')
                .setStyle(ButtonStyle.Success),

            new ButtonBuilder()
                .setCustomId('pack_god')
                .setLabel('God - 1000')
                .setStyle(ButtonStyle.Danger)
        );

        await interaction.reply({
            content:
                '🌼 **MOSSBOT CARD SHOP**\n\n' +
                'Choose a pack to purchase!\n\n' +
                '🟢 Common Pack — 2 cards — 100 MossCoins\n' +
                '🔵 Rare Pack — 3 cards — 250 MossCoins\n' +
                '🟣 Main Pack — 5 cards — 500 MossCoins\n' +
                '🟡 God Pack — 4 cards — 1,000 MossCoins\n\n' +
                '⏳ This shop disappears after 60 seconds.',
            components: [row],
            ephemeral: true
        });

        const shopMessage = await interaction.fetchReply();

        const collector = shopMessage.createMessageComponentCollector({
            time: 60000
        });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({
                    content: 'This shop belongs to someone else!',
                    ephemeral: true
                });
            }

            const packKey = i.customId.replace('pack_', '');
            const pack = packs[packKey];

            if (!pack) return;

            const user = economy.getUser(i.user.id);

            if (user.coins < pack.price) {
                return i.reply({
                    content:
                        `You need **${pack.price} MossCoins**!\n` +
                        `You currently have **${user.coins} MossCoins**.`,
                    ephemeral: true
                });
            }

            await i.deferUpdate();

            try {
                const selectedCards = [];

                // Select all cards before charging the player.
                for (let index = 0; index < pack.amount; index++) {
                    const category = getRandomCategory(packKey);
                    const card = cardSystem.getRandomCard(category);
                    selectedCards.push(card);
                }

                // Deduct coins and add cards.
                economy.addCoins(i.user.id, -pack.price);

                const attachments = [];
                const descriptions = [];

                for (let index = 0; index < selectedCards.length; index++) {
                    const card = selectedCards[index];

                    economy.addCard(i.user.id, card.id);

                    const imagePath = cardSystem.getCardImage(card);

                    attachments.push(
                        new AttachmentBuilder(imagePath, {
                            name: `card_${index + 1}.png`
                        })
                    );

                    descriptions.push(
                        `**${index + 1}. ${card.name}** — ${card.category.toUpperCase()}`
                    );
                }

                // Public card reveal!
                await i.channel.send({
                    content:
                        `🌼 **${i.user.username} opened a ${pack.name}!**\n\n` +
                        descriptions.join('\n') +
                        `\n\n🪙 Spent: **${pack.price} MossCoins**`,
                    files: attachments
                });

            } catch (error) {
                console.error('Shop error:', error);

                await i.followUp({
                    content: 'Something went wrong opening this pack. Please contact an administrator.',
                    ephemeral: true
                });
            }
        });

        collector.on('end', async () => {
            // Remove the shop completely.
            await shopMessage.delete().catch(() => {});
        });
    }
};
