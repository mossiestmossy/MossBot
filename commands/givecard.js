
const {
    SlashCommandBuilder,
    PermissionFlagsBits
} = require('discord.js');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('givecard')
        .setDescription('Give a user a Dandy\'s World card.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('Who should receive the card?')
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName('toon')
                .setDescription('Which card should they receive?')
                .setRequired(true)
                .setAutocomplete(true)
        )

        .addIntegerOption(option =>
            option
                .setName('amount')
                .setDescription('How many copies should they receive?')
                .setMinValue(1)
                .setMaxValue(100)
                .setRequired(true)
        ),

    async autocomplete(interaction) {
        const focused = interaction.options
            .getFocused()
            .toLowerCase();

        const cards = cardSystem.getAllCards();

        const choices = cards
            .filter(card => {
                const name = card.displayName || card.name;

                return name.toLowerCase().includes(focused);
            })
            .slice(0, 25)
            .map(card => {
                const name = card.displayName || card.name;

                let category = card.category.toUpperCase();

                if (card.category === 'special') {
                    category = card.edition.toUpperCase();
                }

                return {
                    name: `${name} (${category})`.slice(0, 100),
                    value: card.id
                };
            });

        await interaction.respond(choices);
    },

    async execute(interaction) {
        if (!interaction.memberPermissions.has(
            PermissionFlagsBits.Administrator
        )) {
            return interaction.reply({
                content: '❌ You need Administrator permissions to use this command.',
                ephemeral: true
            });
        }

        const target = interaction.options.getUser('user');
        const cardId = interaction.options.getString('toon');
        const amount = interaction.options.getInteger('amount');

        const card = cardSystem.getCardById(cardId);

        if (!card) {
            return interaction.reply({
                content: '❌ That card could not be found.',
                ephemeral: true
            });
        }

        for (let i = 0; i < amount; i++) {
            economy.addCard(target.id, card.id);
        }

        const displayName = card.displayName || card.name;

        const category = card.category === 'special'
            ? `SPECIAL - ${card.edition.toUpperCase()}`
            : card.category.toUpperCase();

        await interaction.reply({
            content:
                `🌼 Successfully gave **${amount}x ${displayName}** to **${target.username}**!\n\n` +
                `📁 Category: **${category}**`,
            ephemeral: false
        });
    }
};
