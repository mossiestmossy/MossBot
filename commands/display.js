
const {
    SlashCommandBuilder,
    EmbedBuilder,
    AttachmentBuilder
} = require('discord.js');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('display')
        .setDescription('Show off a card from your collection!')
        .addStringOption(option =>
            option
                .setName('card')
                .setDescription('Choose a card you own')
                .setRequired(true)
                .setAutocomplete(true)
        ),

    async autocomplete(interaction) {
        const user = economy.getUser(interaction.user.id);
        const focused = interaction.options
            .getFocused()
            .toLowerCase();

        const choices = cardSystem.getAllCards()
            .filter(card => {
                const amount = user.cards[card.id] || 0;
                const name = card.displayName || card.name;

                return amount > 0 &&
                    name.toLowerCase().includes(focused);
            })
            .slice(0, 25)
            .map(card => {
                const name = card.displayName || card.name;
                const amount = user.cards[card.id] || 0;

                return {
                    name: `${name} ×${amount}`.slice(0, 100),
                    value: card.id
                };
            });

        await interaction.respond(choices);
    },

    async execute(interaction) {
        const cardId = interaction.options.getString('card');
        const card = cardSystem.getCardById(cardId);

        if (!card) {
            return interaction.reply({
                content: '❌ I could not find that card.',
                ephemeral: true
            });
        }

        const user = economy.getUser(interaction.user.id);
        const amount = user.cards[card.id] || 0;

        if (amount < 1) {
            return interaction.reply({
                content: '❌ You do not own that card!',
                ephemeral: true
            });
        }

        try {
            const image = new AttachmentBuilder(
                cardSystem.getCardImage(card),
                { name: 'card.png' }
            );

            const categoryNames = {
                normal: 'Normal',
                mains: 'Mains',
                lethals: 'Lethals',
                special: 'Special'
            };

            const embed = new EmbedBuilder()
                .setColor(0x8DBF91)
                .setTitle(`🎴 ${card.displayName || card.name}`)
                .setDescription(
                    `**Owner:** ${interaction.user.username}`
                )
                .addFields(
                    {
                        name: '📁 Category',
                        value: categoryNames[card.category] || card.category,
                        inline: true
                    },
                    {
                        name: '🃏 Owned',
                        value: `×${amount}`,
                        inline: true
                    }
                )
                .setImage('attachment://card.png')
                .setFooter({
                    text: 'MossBot • Card Showcase'
                })
                .setTimestamp();

            await interaction.reply({
                embeds: [embed],
                files: [image]
            });

        } catch (error) {
            console.error('Display command error:', error);

            await interaction.reply({
                content: '❌ I could not display that card image.',
                ephemeral: true
            });
        }
    }
};
