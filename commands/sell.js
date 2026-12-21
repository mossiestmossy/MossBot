
const {
    SlashCommandBuilder
} = require('discord.js');

const economy = require('../utils/economy');
const cards = require('../utils/cards');
const market = require('../utils/market');

function getCardValue(card) {
    const listing = market.getListing(card.id);

    if (listing) return listing.marketValue;

    const basePrice = market.getBasePriceForCategory(card.category);
    const supply = market.getGlobalSupply(card.id);

    return market.getMarketValue(basePrice, supply);
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('sell')
        .setDescription('Sell cards from your collection for MossCoins.')
        .addStringOption(option =>
            option
                .setName('card')
                .setDescription('Choose a card to sell.')
                .setRequired(true)
                .setAutocomplete(true)
        )
        .addIntegerOption(option =>
            option
                .setName('amount')
                .setDescription('How many copies to sell.')
                .setRequired(true)
                .setMinValue(1)
        ),

    async autocomplete(interaction) {
        const focused = interaction.options.getFocused().toLowerCase();
        const user = economy.getUser(interaction.user.id);

        const choices = cards.getAllCards()
            .filter(card => (user.cards[card.id] || 0) > 0)
            .filter(card =>
                (card.displayName || card.name)
                    .toLowerCase()
                    .includes(focused)
            )
            .slice(0, 25)
            .map(card => ({
                name:
                    `${card.displayName || card.name} ` +
                    `(${user.cards[card.id]} owned)`,
                value: card.id
            }));

        await interaction.respond(choices);
    },

    async execute(interaction) {
        const cardId = interaction.options.getString('card');
        const amount = interaction.options.getInteger('amount');

        const card = cards.getCardById(cardId);
        const user = economy.getUser(interaction.user.id);

        if (!card) {
            return interaction.reply({
                content: 'That card does not exist.',
                ephemeral: true
            });
        }

        const owned = user.cards[cardId] || 0;

        if (owned < amount) {
            return interaction.reply({
                content: `You only own ${owned} copies of that card.`,
                ephemeral: true
            });
        }

        const marketValue = getCardValue(card);
        const payoutPerCard = Math.max(
            1,
            Math.floor(marketValue * 0.8)
        );

        const totalPayout = payoutPerCard * amount;

        const removed = economy.removeCard(
            interaction.user.id,
            cardId,
            amount
        );

        if (!removed) {
            return interaction.reply({
                content: 'The sale could not be completed. Please try again.',
                ephemeral: true
            });
        }

        const newBalance = economy.addCoins(
            interaction.user.id,
            totalPayout
        );

        return interaction.reply({
            content:
                `💰 **Card sale completed!**\n\n` +
                `🎴 **${card.displayName || card.name}** ×${amount}\n` +
                `📈 Market value per card: **${marketValue.toLocaleString()} MossCoins**\n` +
                `💵 Your 80% payout per card: **${payoutPerCard.toLocaleString()} MossCoins**\n` +
                `🪙 Total received: **${totalPayout.toLocaleString()} MossCoins**\n` +
                `👛 New balance: **${newBalance.toLocaleString()} MossCoins**`,
            ephemeral: true
        });
    }
};
