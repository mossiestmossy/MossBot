
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const economy = require('../utils/economy');
const market = require('../utils/market');

const PAGE_SIZE = 25;

function getPage(listings, page) {
    const start = page * PAGE_SIZE;
    return listings.slice(start, start + PAGE_SIZE);
}

function createMenu(listings, page, selectedId) {
    const pageItems = getPage(listings, page);

    const menu = new StringSelectMenuBuilder()
        .setCustomId('cardshop_select')
        .setPlaceholder('Choose a card to purchase...')
        .addOptions(
            pageItems.map(item => ({
                label: (item.card.displayName || item.card.name).slice(0, 100),
                description:
                    `${item.marketValue.toLocaleString()} MossCoins • ${item.supply} owned`,
                value: item.cardId,
                default: item.cardId === selectedId
            }))
        );

    return new ActionRowBuilder().addComponents(menu);
}

function createButtons(page, totalPages, selectedId) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('cardshop_previous')
            .setLabel('Previous')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page <= 0),

        new ButtonBuilder()
            .setCustomId('cardshop_next')
            .setLabel('Next')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page >= totalPages - 1),

        new ButtonBuilder()
            .setCustomId('cardshop_buy')
            .setLabel('Buy Card')
            .setEmoji('🪙')
            .setStyle(ButtonStyle.Success)
            .setDisabled(!selectedId)
    );
}

function createEmbed(listings, page, selectedId) {
    const totalPages = Math.max(
        1,
        Math.ceil(listings.length / PAGE_SIZE)
    );

    const selected = listings.find(
        item => item.cardId === selectedId
    );

    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle('🌿 MossBot Card Shop')
        .setDescription(
            'Buy individual cards using MossCoins!\n' +
            'Prices change depending on how many copies players own.'
        );

    if (selected) {
        embed.addFields({
            name: `Selected: ${selected.card.displayName || selected.card.name}`,
            value:
                `**Current value:** ${selected.marketValue.toLocaleString()} MossCoins\n` +
                `**Base price:** ${selected.basePrice.toLocaleString()} MossCoins\n` +
                `**Global supply:** ${selected.supply} copies\n` +
                `**Category:** ${selected.card.category}`
        });
    } else {
        embed.addFields({
            name: 'How to buy',
            value: 'Select a card below, then press **Buy Card**.'
        });
    }

    embed.setFooter({
        text: `Page ${page + 1} of ${totalPages} • ${listings.length} cards available`
    });

    return embed;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('cardshop')
        .setDescription('Browse and purchase individual cards.'),

    async execute(interaction) {
        const config = market.readMarket();

        if (!config.enabled) {
            return interaction.reply({
                content: '🔒 The Card Shop is currently closed.',
                ephemeral: true
            });
        }

        const listings = market.getListings();

        if (listings.length === 0) {
            return interaction.reply({
                content: '🌿 The Card Shop has no cards available yet.',
                ephemeral: true
            });
        }

        let page = 0;
        let selectedId = null;
        let processing = false;

        const totalPages = Math.max(
            1,
            Math.ceil(listings.length / PAGE_SIZE)
        );

        const getPayload = () => ({
            embeds: [createEmbed(listings, page, selectedId)],
            components: [
                createMenu(listings, page, selectedId),
                createButtons(page, totalPages, selectedId)
            ]
        });

        await interaction.reply({
            ...getPayload(),
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 120000
        });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({
                    content: 'This Card Shop belongs to someone else!',
                    ephemeral: true
                });
            }

            if (i.customId === 'cardshop_select') {
                selectedId = i.values[0];
                return i.update(getPayload());
            }

            if (i.customId === 'cardshop_previous') {
                page = Math.max(0, page - 1);
                selectedId = null;
                return i.update(getPayload());
            }

            if (i.customId === 'cardshop_next') {
                page = Math.min(totalPages - 1, page + 1);
                selectedId = null;
                return i.update(getPayload());
            }

            if (i.customId === 'cardshop_buy') {
                if (processing) {
                    return i.reply({
                        content: 'Your purchase is already being processed.',
                        ephemeral: true
                    });
                }

                if (!selectedId) {
                    return i.reply({
                        content: 'Please select a card first.',
                        ephemeral: true
                    });
                }

                processing = true;
                await i.deferUpdate();

                try {
                    const currentConfig = market.readMarket();

                    if (!currentConfig.enabled) {
                        collector.stop();

                        return message.edit({
                            content: '🔒 The Card Shop has closed.',
                            embeds: [],
                            components: []
                        });
                    }

                    const listing = market.getListing(selectedId);

                    if (!listing) {
                        throw new Error('That card is no longer available.');
                    }

                    const price = listing.marketValue;

                    // Deduct the coins and add the card atomically.
                    const purchase = economy.purchaseDailyShopCard(
                        i.user.id,
                        listing.cardId,
                        price
                    );

                    if (!purchase.success) {
                        if (purchase.reason === 'funds') {
                            processing = false;

                            return message.edit({
                                ...getPayload(),
                                content:
                                    `❌ You need **${price.toLocaleString()} MossCoins**.\n` +
                                    `Your balance is **${purchase.balance.toLocaleString()} MossCoins**.`
                            });
                        }

                        throw new Error(
                            'The purchase could not be completed. Your balance has not been charged.'
                        );
                    }

                    collector.stop();

                    await interaction.channel.send({
                        content:
                            `🛍️ **${i.user.username} purchased a card!**\n\n` +
                            `🎴 **${listing.card.displayName || listing.card.name}**\n` +
                            `🪙 Paid: **${price.toLocaleString()} MossCoins**\n` +
                            `📦 Previous global supply: **${listing.supply}**\n\n` +
                            'The card has been added to their collection!'
                    });

                    await interaction.deleteReply().catch(() => {});

                } catch (error) {
                    console.error('Card Shop purchase error:', error);
                    processing = false;

                    await message.edit({
                        content: `❌ ${error.message}`,
                        embeds: [],
                        components: []
                    }).catch(() => {});
                }
            }
        });

        collector.on('end', async () => {
            await message.edit({
                content: '⏳ Card Shop session expired.',
                embeds: [],
                components: []
            }).catch(() => {});
        });
    }
};
