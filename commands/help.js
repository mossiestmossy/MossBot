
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
                    '`/daily` — Claim 200 MossCoins every day. Resets at midnight UTC.\n' +
                    '`/weekly` — View and claim your scheduled weekly reward.\n' +
                    '`/balance` — Check your MossCoin balance.\n\n' +
                    '**Weekly Rewards:**\n' +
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
                    '`/collection` — View your card collection.\n' +
                    '`/cardopedia` — Explore every card, filter by ownership and discover facts about cards you own!\n' +
                    '`/display` — Show off a card you own.\n' +
                    '`/inventory` — View your unopened packs and gifts.\n\n' +
                    '**Inventory:**\n' +
                    '• Open packs whenever you want.\n' +
                    '• Claim gifts to receive everything inside them.\n' +
                    '• Gifts can contain cards, packs and MossCoins.'
            })

            .addFields({
                name: '🛍️ SHOPS',
                value:
                    '`/shop` — Browse and buy standard card packs.\n' +
                    '`/specialshop` — Browse and buy special packs.\n' +
                    '`/cardshop` — Browse and buy individual cards.\n' +
                    '`/dailyshop` — Browse and buy the six cards available each day.\n\n' +
                    '**Daily Shop information:**\n' +
                    '• Each card has limited stock.\n' +
                    '• Prices are 20% higher than current market value.\n' +
                    '• The shop refreshes at midnight UTC.'
            })

            .addFields({
                name: '📈 CARD MARKET',
                value:
                    '`/stocks` — Check card values and global ownership.\n' +
                    '`/sell` — Sell cards for 80% of their current market value.\n' +
                    '`/trade` — Trade cards, packs and MossCoins with another player.\n\n' +
                    '**Market information:**\n' +
                    '• Card values are determined by rarity and global ownership.\n' +
                    '• Lower supply generally means higher market value.\n' +
                    '• Higher supply generally means lower market value.'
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
                name: '📜 UPDATE HISTORY',
                value:
                    '`/changelog` — Browse MossBot updates and view the full changelog for each version!'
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
                name: '📢 ANNOUNCEMENTS',
                value:
                    '• Daily announcements include the Daily Shop, Weekly Reward, a daily reminder and a random Toon fact.\n' +
                    '• Newly added Special Shop packs can be announced automatically.'
            })

            .addFields({
                name: 'ℹ️ IMPORTANT INFORMATION',
                value:
                    '• Pack odds are calculated independently for each card.\n' +
                    '• Duplicate cards are possible.\n' +
                    '• Card categories include Normal, Mains, Lethals and Special.\n' +
                    '• Rare is a pack type, not a card category.\n' +
                    '• Special Shop packs are separate from regular Shop packs.\n' +
                    '• Weekly Rewards are shared across all servers.\n\n' +
                    '*Administrators have access to additional management tools.*'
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
