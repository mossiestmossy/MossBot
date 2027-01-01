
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
                    '`/daily` — Claim 200 MossCoins every day. Resets at midnight UTC+0.\n' +
                    '`/weekly` — View and claim your scheduled weekly reward.\n' +
                    '`/balance` — Check your MossCoin balance.\n\n' +
                    '• Weekly rewards can be MossCoins or cards.\n' +
                    '• Sunday, Monday and Tuesday: 50–200 MossCoins.\n' +
                    '• Wednesday: Random Normal or Main card.\n' +
                    '• Thursday and Friday: 100–300 MossCoins.\n' +
                    '• Saturday: Random Main or Lethal card.\n' +
                    '• Coin rewards always end in 0.\n' +
                    '• A new random schedule is generated every Sunday.\n' +
                    '• Missed days cannot be claimed later.'
            })

            .addFields({
                name: '🎴 CARD COLLECTION',
                value:
                    '`/shop` — Browse and buy standard card packs.\n' +
                    '`/specialshop` — Browse the Special Shop.\n' +
                    '`/inventory` — View your unopened packs and gifts.\n' +
                    '`/collection` — View your card collection.\n' +
                    '`/cardopedia` — Explore every card in MossBot, filter by ownership and discover facts about cards you own!\n' +
                    '`/display` — Show off a card you own.\n' +
                    '`/sell` — Sell cards for 80% of their current market value.\n' +
                    '`/trade` — Trade cards, packs and MossCoins with another player.\n\n' +
                    '**Inventory:**\n' +
                    '• Open packs to receive their cards.\n' +
                    '• Claim gifts to receive everything inside them.\n' +
                    '• Gifts can contain cards, packs and MossCoins.'
            })

            .addFields({
                name: '🛍️ DAILY SHOP',
                value:
                    '`/dailyshop` — Browse and buy the six cards available each day.\n' +
                    '• Each card has limited stock.\n' +
                    '• Prices are 20% higher than current market value.\n' +
                    '• The shop refreshes at midnight UTC+0.'
            })

            .addFields({
                name: '📈 CARD MARKET',
                value:
                    '`/cardshop` — Browse and buy individual cards.\n' +
                    '`/stocks` — Check card values and global ownership.\n\n' +
                    '**Market information:**\n' +
                    '• Card values are determined by rarity and global ownership.\n' +
                    '• Lower supply generally means higher market value.\n' +
                    '• Higher supply generally means lower market value.\n' +
                    '• Selling a card pays 80% of its current market value.'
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
                name: '📢 ANNOUNCEMENTS',
                value:
                    '• Every day at midnight UTC+0, MossBot announces the Daily Shop, today’s Weekly Reward, a `/daily` reminder and a random Toon fact with a source.\n' +
                    '• Newly added Special Shop packs are automatically announced, including their price, cards per pack and individual card odds.\n' +
                    '• Global announcements can be sent by administrators to every server with a configured announcement channel.'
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
                name: '🔒 ADMIN FEATURES',
                value:
                    '`/admin` — Open the administration panel.\n' +
                    '• Manage cards, packs and pack odds.\n' +
                    '• Manage Card Shop and Daily Shop settings.\n' +
                    '• Configure announcement channels.\n' +
                    '• Send global announcements.\n' +
                    '• Edit Weekly Rewards.\n' +
                    '• Manage Special Shop packs and gift templates.\n' +
                    '• Deliver gifts to individual players, servers or everyone.\n' +
                    '• Retry failed gift deliveries.\n\n' +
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
                    '• Special Shop packs are managed by administrators.\n' +
                    '• Card Shop listings and base prices are managed by administrators.\n' +
                    '• Daily Shop stock refreshes at midnight UTC+0.\n' +
                    '• Weekly Rewards are shared across all servers.'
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
