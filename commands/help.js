
const {
    SlashCommandBuilder,
    EmbedBuilder
} = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('View MossBot commands and information!'),

    async execute(interaction) {
        const embed = new EmbedBuilder()
            .setColor(0x8DBF91)
            .setTitle('🌿 MossBot Help Centre')
            .setDescription(
                'Welcome to MossBot!\n' +
                'Here is everything you need to know about using me.'
            )

            .addFields({
                name: '🪙 ECONOMY',
                value:
                    '`/daily` — Claim 200 MossCoins every 24 hours.\n' +
                    '`/balance` — Check your MossCoin balance.'
            })

            .addFields({
                name: '🎴 CARD COLLECTION',
                value:
                    '`/shop` — Browse and buy standard card packs.\n' +
                    '`/specialshop` — Browse the Special Shop.\n' +
                    '`/collection` — View your card collection.\n' +
                    '`/display` — Show off a card you own.\n' +
                    '`/trade` — Trade cards with another player.'
            })

            .addFields({
                name: '📦 STANDARD PACKS & ODDS',
                value:
                    '**🟢 Common — 100 MossCoins**\n' +
                    '2 cards per pack. 100% Normal.\n\n' +

                    '**🔵 Rare — 250 MossCoins**\n' +
                    '3 cards per pack. 95% Normal, 5% Mains.\n\n' +

                    '**🟣 Main — 500 MossCoins**\n' +
                    '5 cards per pack. 100% Mains.\n\n' +

                    '**🟡 God — 1,000 MossCoins**\n' +
                    '4 cards per pack. 49% Normal, 49% Mains, 2% Lethals.'
            })

            .addFields({
                name: '💬 FUN COMMANDS',
                value:
                    '`/mossysays` — Make Mossy say something.\n' +
                    '`/millssays` — Make Mills say something.\n' +
                    '`/ohmygoodness` — Create an image meme.\n' +
                    '`/mossyrate` — Get a random rating.'
            })

            .addFields({
                name: '🔒 ADMIN COMMANDS',
                value:
                    '`/adminpanel` — Manage cards, packs and shop settings.\n' +
                    '`/givemoney` — Give someone MossCoins.\n' +
                    '`/givecard` — Give someone a card.\n\n' +
                    '*Administrator permissions required.*'
            })

            .addFields({
                name: 'ℹ️ IMPORTANT INFORMATION',
                value:
                    '• Pack odds are calculated independently for each card.\n' +
                    '• Duplicate cards are possible.\n' +
                    '• Card categories include Normal, Mains, Lethals and Special.\n' +
                    '• Rare is a pack type, not a card category.\n' +
                    '• Special Shop packs are managed by administrators.'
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
