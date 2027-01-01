
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const economy = require('../utils/economy');
const packInventory = require('../utils/packinventory');
const cardSystem = require('../utils/cards');

const PAGE_SIZE = 8;

module.exports = {
    data: new SlashCommandBuilder()
        .setName('inventory')
        .setDescription('View your unopened packs and gifts!'),

    async execute(interaction) {
        const userId = interaction.user.id;

        let currentTab = 'packs';
        let currentPage = 0;

        function getInventoryItems() {
            if (currentTab === 'packs') {
                return packInventory.getPacks(userId);
            }

            return economy.getInventory(userId).gifts || [];
        }

        function getGiftPreview(gift) {
            const contents = gift.contents || {};
            const parts = [];

            for (const item of contents.cards || []) {
                const card = cardSystem.getCardById(item.cardId);
                const name = card
                    ? (card.displayName || card.name)
                    : item.cardId;

                parts.push(`🃏 ${name} ×${item.amount}`);
            }

            for (const item of contents.packs || []) {
                parts.push(`📦 ${item.packId} ×${item.amount}`);
            }

            if (contents.coins > 0) {
                parts.push(`🪙 ${contents.coins.toLocaleString()} MossCoins`);
            }

            return parts.length > 0
                ? parts.join('\n')
                : 'No contents listed.';
        }

        function createEmbed() {
            const items = getInventoryItems();
            const totalPages = Math.max(
                1,
                Math.ceil(items.length / PAGE_SIZE)
            );

            currentPage = Math.min(currentPage, totalPages - 1);

            const start = currentPage * PAGE_SIZE;
            const pageItems = items.slice(start, start + PAGE_SIZE);

            const embed = new EmbedBuilder()
                .setColor(0x79BFA1)
                .setTitle(
                    currentTab === 'packs'
                        ? '📦 Your Pack Inventory'
                        : '🎁 Your Gifts'
                )
                .setThumbnail(interaction.user.displayAvatarURL());

            if (items.length === 0) {
                embed.setDescription(
                    currentTab === 'packs'
                        ? 'You don\'t have any unopened packs yet!'
                        : 'You haven\'t received any gifts yet!'
                );
            } else if (currentTab === 'packs') {
                embed.setDescription(
                    `You have **${items.length} unopened pack(s)**.`
                );

                for (const [index, pack] of pageItems.entries()) {
                    embed.addFields({
                        name: `📦 ${pack.name || pack.packId}`,
                        value:
                            `**Pack ID:** \`${pack.packId}\`\n` +
                            `**Cards inside:** ${pack.amount}`,
                        inline: false
                    });
                }
            } else {
                embed.setDescription(
                    `You have **${items.length} unopened gift(s)**.`
                );

                for (const gift of pageItems) {
                    embed.addFields({
                        name: `🎁 ${gift.name || 'Unnamed Gift'}`,
                        value: getGiftPreview(gift),
                        inline: false
                    });
                }
            }

            embed.setFooter({
                text: `Page ${currentPage + 1}/${totalPages}`
            });

            return embed;
        }

        function createButtons() {
            const items = getInventoryItems();
            const totalPages = Math.max(
                1,
                Math.ceil(items.length / PAGE_SIZE)
            );

            return new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('inventory_packs')
                    .setLabel('Packs')
                    .setEmoji('📦')
                    .setStyle(
                        currentTab === 'packs'
                            ? ButtonStyle.Primary
                            : ButtonStyle.Secondary
                    ),

                new ButtonBuilder()
                    .setCustomId('inventory_gifts')
                    .setLabel('Gifts')
                    .setEmoji('🎁')
                    .setStyle(
                        currentTab === 'gifts'
                            ? ButtonStyle.Primary
                            : ButtonStyle.Secondary
                    ),

                new ButtonBuilder()
                    .setCustomId('inventory_previous')
                    .setLabel('Previous')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(currentPage === 0),

                new ButtonBuilder()
                    .setCustomId('inventory_next')
                    .setLabel('Next')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(currentPage >= totalPages - 1)
            );
        }

        await interaction.reply({
            embeds: [createEmbed()],
            components: [createButtons()],
            ephemeral: true,
            fetchReply: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 10 * 60 * 1000,
            filter: button => button.user.id === userId
        });

        collector.on('collect', async button => {
            try {
                switch (button.customId) {
                    case 'inventory_packs':
                        currentTab = 'packs';
                        currentPage = 0;
                        break;

                    case 'inventory_gifts':
                        currentTab = 'gifts';
                        currentPage = 0;
                        break;

                    case 'inventory_previous':
                        currentPage = Math.max(0, currentPage - 1);
                        break;

                    case 'inventory_next':
                        currentPage++;
                        break;
                }

                await button.update({
                    embeds: [createEmbed()],
                    components: [createButtons()]
                });
            } catch (error) {
                console.error('Inventory button error:', error);

                if (!button.replied && !button.deferred) {
                    await button.reply({
                        content: 'Something went wrong updating your inventory.',
                        ephemeral: true
                    }).catch(() => {});
                }
            }
        });

        collector.on('end', async () => {
            await interaction.editReply({
                components: []
            }).catch(() => {});
        });
    }
};
