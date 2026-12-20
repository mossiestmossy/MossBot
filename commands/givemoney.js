
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const economy = require('../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('givemoney')
        .setDescription('Give a user MossCoins.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('Who should receive the MossCoins?')
                .setRequired(true)
        )
        .addIntegerOption(option =>
            option
                .setName('amount')
                .setDescription('How many MossCoins should they receive?')
                .setMinValue(1)
                .setRequired(true)
        ),

    async execute(interaction) {
        if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ You need Administrator permissions to use this command.',
                ephemeral: true
            });
        }

        const target = interaction.options.getUser('user');
        const amount = interaction.options.getInteger('amount');

        const newBalance = economy.addCoins(target.id, amount);

        await interaction.reply({
            content: `🌼 Successfully gave **${amount.toLocaleString()} MossCoins** to **${target.username}**!\n\nTheir new balance is **${newBalance.toLocaleString()} MossCoins**.`,
            ephemeral: false
        });
    }
};
