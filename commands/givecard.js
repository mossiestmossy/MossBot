
const {
    SlashCommandBuilder,
    PermissionFlagsBits
} = require('discord.js');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('givecard')
        .setDescription('Give a user a Dandy\'s World Toon card.')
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
                .setDescription('Which Toon card should they receive?')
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
        const focused = interaction.options.getFocused().toLowerCase();

        const cards = cardSystem.getAllCards();

        const choices = cards
            .filter(card => card.name.toLowerCase().includes(focused))
            .slice(0, 25)
            .map(card => ({
                name: `${card.name} (${card.category})`,
                value: card.id
            }));

        await interaction.respond(choices);
    },

    async execute(interaction) {
        if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ You need Administrator permissions to use this command.',
                ephemeral: true
            });
        }

        const target = interaction.options.getUser('user');
        const cardId = interaction.options.getString('toon');
        const amount = interaction.options.getInteger('amount');

        const card = cardSystem.getAllCards()
            .find(card => card.id === cardId);

        if (!card) {
            return interaction.reply({
                content: '❌ That Toon card could not be found.',
                ephemeral: true
            });
        }

        for (let i = 0; i < amount; i++) {
            economy.addCard(target.id, card.id);
        }

        await interaction.reply({
            content:
                `🌼 Successfully gave **${amount}x ${card.name}** to **${target.username}**!\n\n` +
                `📁 Category: **${card.category.toUpperCase()}**`,
            ephemeral: false
        });
    }
};
