
const {
    SlashCommandBuilder,
    EmbedBuilder
} = require('discord.js');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('collection')
        .setDescription('View your Dandy\'s World card collection!')
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('View another player\'s collection')
                .setRequired(false)
        ),

    async execute(interaction) {
        const target = interaction.options.getUser('user') || interaction.user;

        const user = economy.getUser(target.id);
        const allCards = cardSystem.getAllCards();

        const ownedCards = allCards
            .map(card => ({
                ...card,
                amount: user.cards[card.id] || 0
            }))
            .filter(card => card.amount > 0);

        const totalCards = ownedCards.reduce(
            (total, card) => total + card.amount,
            0
        );

        if (ownedCards.length === 0) {
            return interaction.reply({
                content: `🌼 **${target.username}'s Collection**\n\nThis player hasn't collected any cards yet!`,
                ephemeral: true
            });
        }

        // Group cards by category.
        const grouped = {
            normal: ownedCards.filter(card => card.category === 'normal'),
            mains: ownedCards.filter(card => card.category === 'mains'),
            lethals: ownedCards.filter(card => card.category === 'lethals'),
            special: ownedCards.filter(card => card.category === 'special')
        };

        const embed = new EmbedBuilder()
            .setColor(0x79BFA1)
            .setTitle(`🌼 ${target.username}'s Collection`)
            .setThumbnail(target.displayAvatarURL())
            .setDescription(
                `**Total cards:** ${totalCards}\n` +
                `**Unique Cards:** ${ownedCards.length}`
            );

        const categoryNames = {
            normal: '🌱 Normal Toons',
            mains: '⭐ Main Toons',
            lethals: '💀 Lethals',
            special: '✨ Special Editions'
        };

        for (const [category, cards] of Object.entries(grouped)) {
            if (cards.length === 0) continue;

            const description = cards
                .map(card => {
                    const name = card.displayName || card.name;
                    return `• **${name}** ×${card.amount}`;
                })
                .join('\n');

            embed.addFields({
                name: categoryNames[category],
                value: description
            });
        }

        await interaction.reply({
            embeds: [embed]
        });
    }
};
