
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const economy = require('../utils/economy');
const packInventory = require('../utils/packinventory');
const packSystem = require('../utils/packs');
const cardSystem = require('../utils/cards');

const PAGE_SIZE = 10;

module.exports = {
    data: new SlashCommandBuilder()
        .setName('inventory')
        .setDescription('View and open your packs and gifts!'),

    async execute(interaction) {
        const userId = interaction.user.id;

        let currentTab = 'packs';
        let currentPage = 0;
        let notice = null;

        function getItems() {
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
                parts.push(
                    `🪙 ${contents.coins.toLocaleString()} MossCoins`
                );
            }

            return parts.length > 0
                ? parts.join('\n')
                : 'No contents listed.';
        }

        function createEmbed() {
            const items = getItems();
            const totalPages = Math.max(
                1,
                Math.ceil(items.length / PAGE_SIZE)
            );

            currentPage = Math.min(currentPage, totalPages - 1);

            const pageItems = items.slice(
                currentPage * PAGE_SIZE,
                (currentPage + 1) * PAGE_SIZE
            );

            const embed = new EmbedBuilder()
                .setColor(0x79BFA1)
                .setTitle(
                    currentTab === 'packs'
                        ? '📦 Your Pack Inventory'
                        : '🎁 Your Gifts'
                )
                .setThumbnail(interaction.user.displayAvatarURL());

            let description = '';

            if (notice) {
                description += `${notice}\n\n`;
            }

            if (items.length === 0) {
                description += currentTab === 'packs'
                    ? 'You don\'t have any unopened packs yet!'
                    : 'You haven\'t received any gifts yet!';
            } else {
                description += currentTab === 'packs'
                    ? `You have **${items.length} unopened pack(s)**.\n\nSelect a pack below to open it!`
                    : `You have **${items.length} unopened gift(s)**.\n\nSelect a gift below to claim it!`;
            }

            embed.setDescription(description);

            for (const [index, item] of pageItems.entries()) {
                if (currentTab === 'packs') {
                    embed.addFields({
                        name: `${index + 1}. 📦 ${item.name || item.packId}`,
                        value:
                            `**Pack ID:** \`${item.packId}\`\n` +
                            `**Cards inside:** ${item.amount}`,
                        inline: true
                    });
                } else {
                    embed.addFields({
                        name: `${index + 1}. 🎁 ${item.name || 'Unnamed Gift'}`,
                        value: getGiftPreview(item),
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
            const items = getItems();
            const totalPages = Math.max(
                1,
                Math.ceil(items.length / PAGE_SIZE)
            );

            const pageItems = items.slice(
                currentPage * PAGE_SIZE,
                (currentPage + 1) * PAGE_SIZE
            );

            const rows = [];

            rows.push(
                new ActionRowBuilder().addComponents(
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
                        )
                )
            );

            for (let i = 0; i < pageItems.length; i += 5) {
                const row = new ActionRowBuilder();

                for (const item of pageItems.slice(i, i + 5)) {
                    const isPack = currentTab === 'packs';

                    row.addComponents(
                        new ButtonBuilder()
                            .setCustomId(
                                isPack
                                    ? `inventory_open_pack:${item.id}`
                                    : `inventory_claim_gift:${item.id}`
                            )
                            .setLabel(
                                (
                                    isPack
                                        ? item.name || item.packId
                                        : item.name || 'Claim Gift'
                                ).slice(0, 80)
                            )
                            .setEmoji(isPack ? '📦' : '🎁')
                            .setStyle(ButtonStyle.Success)
                    );
                }

                rows.push(row);
            }

            rows.push(
                new ActionRowBuilder().addComponents(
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
                )
            );

            return rows;
        }

        function formatPackRewards(rewards) {
            const counts = new Map();

            for (const card of rewards) {
                const name = card.displayName || card.name || card.id;
                counts.set(name, (counts.get(name) || 0) + 1);
            }

            return [...counts.entries()]
                .map(([name, amount]) =>
                    `🃏 **${name}**${amount > 1 ? ` ×${amount}` : ''}`
                )
                .join('\n');
        }

        async function openPack(button, instanceId) {
            const pack = packInventory.getPack(userId, instanceId);

            if (!pack) {
                notice = 'That pack is no longer in your inventory.';
                return;
            }

            // Roll the pack before removing it.
            const rewards = packSystem.rollPack(pack);

            if (!packInventory.removePack(userId, instanceId)) {
                notice = 'The pack could not be removed. Please try again.';
                return;
            }

            for (const card of rewards) {
                economy.addCard(userId, card.id);
            }

            notice =
                `✨ **${pack.name || pack.packId} opened!**\n\n` +
                formatPackRewards(rewards);
        }

        async function claimGift(button, giftId) {
            const gift = economy.getGift(userId, giftId);

            if (!gift) {
                notice = 'That gift is no longer in your inventory.';
                return;
            }

            const result = economy.claimGift(userId, giftId);

            if (!result.success) {
                notice = result.reason === 'not_found'
                    ? 'That gift is no longer in your inventory.'
                    : 'The gift could not be claimed. Please try again.';
                return;
            }

            const rewards = [];

            for (const card of result.cards || []) {
                const cardData = cardSystem.getCardById(card.cardId);
                const name = cardData
                    ? (cardData.displayName || cardData.name)
                    : card.cardId;

                rewards.push(`🃏 **${name}** ×${card.amount}`);
            }

            for (const pack of result.packs || []) {
                rewards.push(
                    `📦 **${pack.name || pack.packId}**`
                );
            }

            if (result.coins > 0) {
                rewards.push(
                    `🪙 **${result.coins.toLocaleString()} MossCoins**`
                );
            }

            notice =
                `🎉 **${result.giftName} claimed!**\n\n` +
                (rewards.length > 0
                    ? rewards.join('\n')
                    : 'Your gift was claimed!');
        }

        await interaction.reply({
            embeds: [createEmbed()],
            components: createButtons(),
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 10 * 60 * 1000,
            filter: button => button.user.id === userId
        });

        collector.on('collect', async button => {
            try {
                notice = null;

                if (button.customId === 'inventory_packs') {
                    currentTab = 'packs';
                    currentPage = 0;
                } else if (button.customId === 'inventory_gifts') {
                    currentTab = 'gifts';
                    currentPage = 0;
                } else if (button.customId === 'inventory_previous') {
                    currentPage = Math.max(0, currentPage - 1);
                } else if (button.customId === 'inventory_next') {
                    currentPage++;
                } else if (
                    button.customId.startsWith('inventory_open_pack:')
                ) {
                    const instanceId = button.customId.split(':')[1];

                    try {
                        await openPack(button, instanceId);
                    } catch (error) {
                        console.error('Pack opening error:', error);
                        notice = 'Something went wrong opening that pack. It has not been removed if the pack roll failed.';
                    }
                } else if (
                    button.customId.startsWith('inventory_claim_gift:')
                ) {
                    const giftId = button.customId.split(':')[1];

                    try {
                        await claimGift(button, giftId);
                    } catch (error) {
                        console.error('Gift claiming error:', error);
                        notice = 'Something went wrong claiming that gift. Please contact an admin before retrying.';
                    }
                }

                await button.update({
                    embeds: [createEmbed()],
                    components: createButtons()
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
