
const { SlashCommandBuilder } = require('discord.js');
const economy = require('../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('daily')
        .setDescription('Claim your daily MossCoins!'),

    async execute(interaction) {
        const reward = 200;

        const result = economy.claimDaily(
            interaction.user.id,
            reward
        );

        if (!result.success) {
            const hours = Math.floor(result.remaining / 3600000);
            const minutes = Math.floor(
                (result.remaining % 3600000) / 60000
            );

            return interaction.reply({
                content:
                    `You've already claimed your daily MossCoins!\n` +
                    `Your next claim is available at **00:00 UTC** ` +
                    `(in **${hours}h ${minutes}m**).`,
                ephemeral: true
            });
        }

        await interaction.reply({
            content:
                `🌿 **Daily claimed!**\n\n` +
                `You received **${reward} MossCoins**!\n` +
                `Your new balance is **${result.balance} MossCoins**.\n\n` +
                `Your next daily resets at **00:00 UTC**.`
        });
    }
};
