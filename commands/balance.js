
const { SlashCommandBuilder } = require('discord.js');
const economy = require('../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('balance')
        .setDescription('Check your MossCoin balance!')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('Whose balance would you like to check?')
                .setRequired(false)
        ),

    async execute(interaction) {
        const target = interaction.options.getUser('user') || interaction.user;

        const user = economy.getUser(target.id);

        await interaction.reply({
            content: `🌿 **${target.username}'s Balance**\n\n🪙 **${user.coins.toLocaleString()} MossCoins**`
        });
    }
};
