
const {
    SlashCommandBuilder,
    EmbedBuilder
} = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('View all MossBot commands, features and pack odds!'),

    async execute(interaction) {
        const embed = new EmbedBuilder()
            .setColor(0x8DBF91)
            .setTitle('🌿 MossBot Help Centre')
            .setDescription(
                'Welcome to MossBot!\n' +
                'Here is everything you need to know about using me.'
            )

            // ECONOMY
            .addFields({
                name: '🪙 ECONOMY',
                value:
                    '`/daily` — Claim 200 MossCoins every 24 hours.\n' +
                    '`/balance` — Check your MossCoin balance.'
            })

            // CARD COMMANDS
            .addFields({
                name: '🎴 CARD COLLECTION',
                value:
                    '`/shop` — Browse and purchase card packs.\n' +
                    '`/collection` — View your card collection.\n' +
                    '`/trade` — Trade cards with another player.'
            })

            // PACK ODDS
            .addFields({
                name: '📦 CARD PACKS & ODDS',
                value:
                    '**🟢 Common Pack — 100 MossCoins**\n' +
                    '2 cards per pack.\n' +
                    '• 100% Normal\n' +
                    '• 0% Mains\n' +
                    '• 0% Lethals\n\n' +

                    '**🔵 Rare Pack — 250 MossCoins**\n' +
                    '3 cards per pack.\n' +
                    '• 95% Normal\n' +
                    '• 5% Mains\n' +
                    '• 0% Lethals\n\n' +

                    '**🟣 Main Pack — 500 MossCoins**\n' +
                    '5 cards per pack.\n' +
                    '• 0% Normal\n' +
                    '• 100% Mains\n' +
                    '• 0% Lethals\n\n' +

                    '**🟡 God Pack — 1,000 MossCoins**\n' +
                    '4 cards per pack.\n' +
                    '• 49% Normal\n' +
                    '• 49% Mains\n' +
                    '• 2% Lethals'
            })

            // FUN COMMANDS
            .addFields({
                name: '💬 FUN COMMANDS',
                value:
                    '`/mossysays` — Make Mossy say something.\n' +
                    '`/millssays` — Make Mills say something.\n' +
                    '`/ohmygoodness` — Create an image meme.\n' +
                    '`/mossyrate` — Get a random rating.'
            })

            // ADMIN COMMANDS
            .addFields({
                name: '🔒 ADMIN COMMANDS',
                value:
                    '`/givemoney` — Give someone MossCoins.\n' +
                    '`/givecard` — Give someone a Toon card.\n\n' +
                    '*Administrator permissions required.*'
            })

            .addFields({
                name: 'ℹ️ IMPORTANT INFORMATION',
                value:
                    '• Pack odds are calculated independently for each card.\n' +
                    '• Duplicate cards are possible.\n' +
                    '• There are three card categories: Normal, Mains and Lethals.\n' +
                    '• Rare is a pack type, not a card category.'
            })

            .setFooter({
                text: 'MossBot • Thanks for using me!'
            })
            .setTimestamp();

        await interaction.reply({
            embeds: [embed]
        });
    }
};
