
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
                content: `You've already claimed your daily MossCoins! Come back in **${hours}h ${minutes}m**.`,
                ephemeral: true
            });
        }

        await interaction.reply({
            content: `🌿 **Daily claimed!**\n\nYou received **${reward} MossCoins**!\nYour new balance is **${result.balance} MossCoins**.`
        });
    }
};
