
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder
} = require('discord.js');

const market = require('../utils/market');
const cards = require('../utils/cards');

const PAGE_SIZE = 10;

function rarityName(category) {
    const names = {
        normal: 'Normal',
        mains: 'Main',
        lethals: 'Lethal',
        special: 'Special'
    };

    return names[category] || category;
}

function getStockData(mode) {
    const listings = market.getListings();
    const listingMap = new Map(
        listings.map(item => [item.cardId, item])
    );

    let stockCards;

    if (mode === 'market') {
        stockCards = listings.map(item => ({
            card: item.card,
            basePrice: item.basePrice,
            supply: item.supply,
            marketValue: item.marketValue,
            listed: true
        }));
    } else {
        stockCards = cards.getAllCards().map(card => {
            const listing = listingMap.get(card.id);
            const basePrice = listing
                ? listing.basePrice
                : market.getBasePriceForCategory(card.category);

            const supply = market.getGlobalSupply(card.id);

            return {
                card,
                basePrice,
                supply,
                marketValue: market.getMarketValue(
                    basePrice,
                    supply
                ),
                listed: Boolean(listing)
            };
        });
    }

    return stockCards.sort(
        (a, b) => b.marketValue - a.marketValue
    );
}

function createEmbed(stockCards, mode, page) {
    const totalPages = Math.max(
        1,
        Math.ceil(stockCards.length / PAGE_SIZE)
    );

    const pageItems = stockCards.slice(
        page * PAGE_SIZE,
        (page + 1) * PAGE_SIZE
    );

    const title = mode === 'market'
        ? '📈 Card Market Stocks'
        : '📊 All Card Stocks';

    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle(title)
        .setDescription(
            mode === 'market'
                ? 'Cards currently listed in the Card Shop.'
                : 'Every registered card, including cards not listed in the Card Shop.'
        );

    if (pageItems.length === 0) {
        embed.addFields({
            name: 'No cards found',
            value: mode === 'market'
                ? 'No cards have been added to the Card Shop yet.'
                : 'There are no registered cards.'
        });
    } else {
        embed.addFields(
            pageItems.map(item => ({
                name:
                    `${item.card.displayName || item.card.name} ` +
                    `• ${rarityName(item.card.category)}`,
                value:
                    `**Base price:** ${item.basePrice.toLocaleString()} MossCoins\n` +
                    `**Market value:** ${item.marketValue.toLocaleString()} MossCoins\n` +
                    `**Copies owned:** ${item.supply.toLocaleString()}\n` +
                    `**Card Shop:** ${item.listed ? 'Listed' : 'Not listed'}`
            }))
        );
    }

    embed.setFooter({
        text:
            `Page ${page + 1}/${totalPages} • ` +
            `${stockCards.length} cards`
    });

    return embed;
}

function createComponents(mode, page, totalPages) {
    const menu = new StringSelectMenuBuilder()
        .setCustomId('stocks_mode')
        .setPlaceholder('Choose which stocks to view')
        .addOptions(
            {
                label: 'Market',
                description: 'Cards available in the Card Shop',
                value: 'market',
                default: mode === 'market'
            },
            {
                label: 'All',
                description: 'Every registered card',
                value: 'all',
                default: mode === 'all'
            }
        );

    const menuRow = new ActionRowBuilder()
        .addComponents(menu);

    const buttonRow = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('stocks_previous')
                .setLabel('Previous')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(page <= 0),

            new ButtonBuilder()
                .setCustomId('stocks_next')
                .setLabel('Next')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(page >= totalPages - 1)
        );

    return [menuRow, buttonRow];
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stocks')
        .setDescription('View card market values and global stock.'),

    async execute(interaction) {
        let mode = 'market';
        let page = 0;

        const getPayload = () => {
            const stockCards = getStockData(mode);
            const totalPages = Math.max(
                1,
                Math.ceil(stockCards.length / PAGE_SIZE)
            );

            page = Math.min(page, totalPages - 1);

            return {
                embeds: [
                    createEmbed(stockCards, mode, page)
                ],
                components: createComponents(
                    mode,
                    page,
                    totalPages
                )
            };
        };

        await interaction.reply({
            ...getPayload(),
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 120000,
            filter: i => i.user.id === interaction.user.id
        });

        collector.on('collect', async i => {
            if (i.customId === 'stocks_mode') {
                mode = i.values[0];
                page = 0;
            } else if (i.customId === 'stocks_previous') {
                page = Math.max(0, page - 1);
            } else if (i.customId === 'stocks_next') {
                page++;
            } else {
                return;
            }

            await i.update(getPayload());
        });

        collector.on('end', async () => {
            await message.edit({
                components: []
            }).catch(() => {});
        });
    }
};
