
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const market = require('../utils/market');

const PAGE_SIZE = 15;

function createEmbed(listings, page) {
    const totalPages = Math.max(
        1,
        Math.ceil(listings.length / PAGE_SIZE)
    );

    const pageItems = listings.slice(
        page * PAGE_SIZE,
        (page + 1) * PAGE_SIZE
    );

    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle('📈 MossBot Card Market')
        .setDescription(
            'Live card values are calculated from rarity, base price and global supply.\n' +
            'Fewer copies generally means a higher market value.'
        );

    if (pageItems.length) {
        embed.addFields({
            name: 'Card Values',
            value: pageItems.map(item =>
                `**${item.card.displayName || item.card.name}**\n` +
                `🪙 ${item.marketValue.toLocaleString()} MossCoins · ` +
                `📦 ${item.supply} owned`
            ).join('\n\n')
        });
    } else {
        embed.addFields({
            name: 'No stocks available',
            value: 'No cards have been added to the Card Shop yet.'
        });
    }

    embed.setFooter({
        text: `Page ${page + 1} of ${totalPages} • ${listings.length} listed cards`
    });

    return embed;
}

function createButtons(page, totalPages) {
    return new ActionRowBuilder().addComponents(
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
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stocks')
        .setDescription('View live card market values and global supply.'),

    async execute(interaction) {
        const listings = market.getListings()
            .sort((a, b) => b.marketValue - a.marketValue);

        if (listings.length === 0) {
            return interaction.reply({
                content: '📈 There are no cards listed on the market yet.',
                ephemeral: true
            });
        }

        let page = 0;

        const totalPages = Math.max(
            1,
            Math.ceil(listings.length / PAGE_SIZE)
        );

        const payload = () => ({
            embeds: [createEmbed(listings, page)],
            components: [createButtons(page, totalPages)]
        });

        await interaction.reply(payload());

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 120000
        });

        collector.on('collect', async i => {
            if (i.customId === 'stocks_previous') {
                page = Math.max(0, page - 1);
            } else if (i.customId === 'stocks_next') {
                page = Math.min(totalPages - 1, page + 1);
            } else {
                return;
            }

            await i.update(payload());
        });

        collector.on('end', async () => {
            await message.edit({
                components: []
            }).catch(() => {});
        });
    }
};
