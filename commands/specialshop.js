
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle,
    AttachmentBuilder
} = require('discord.js');

const economy = require('../utils/economy');
const cards = require('../utils/cards');
const admin = require('../utils/admin');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('specialshop')
        .setDescription('Browse and purchase special cards!'),

    async execute(interaction) {
        const shop = admin.getSpecialShop();

        if (!shop.enabled) {
            return interaction.reply({
                content: '🔒 The Special Shop is currently closed!',
                ephemeral: true
            });
        }

        if (!shop.items || shop.items.length === 0) {
            return interaction.reply({
                content: '🌼 The Special Shop has no cards available right now!',
                ephemeral: true
            });
        }

        const availableItems = shop.items
            .map(item => {
                const card = cards.getCardById(item.cardId);

                if (!card) return null;

                return {
                    card,
                    cardId: item.cardId,
                    price: item.price
                };
            })
            .filter(item =>
                item &&
                Number.isSafeInteger(item.price) &&
                item.price >= 0
            )
            .slice(0, 25);

        if (availableItems.length === 0) {
            return interaction.reply({
                content: '🌼 There are currently no valid cards available!',
                ephemeral: true
            });
        }

        const menu = new StringSelectMenuBuilder()
            .setCustomId('specialshop_select')
            .setPlaceholder('Choose a special card...')
            .addOptions(
                availableItems.map(item => ({
                    label: item.card.displayName.slice(0, 100),
                    description: `${item.price.toLocaleString()} MossCoins`,
                    value: item.cardId
                }))
            );

        const selectRow = new ActionRowBuilder()
            .addComponents(menu);

        const buyButton = new ButtonBuilder()
            .setCustomId('specialshop_buy')
            .setLabel('Purchase Card')
            .setEmoji('🪙')
            .setStyle(ButtonStyle.Success);

        const buttonRow = new ActionRowBuilder()
            .addComponents(buyButton);

        await interaction.reply({
            content:
                '✨ **MOSSBOT SPECIAL SHOP** ✨\n\n' +
                'Welcome to the Special Shop!\n' +
                'Choose a card from the menu, then press Purchase Card.\n\n' +
                'Your selection is private and only you can use this shop.',
            components: [selectRow, buttonRow],
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        let selectedCardId = null;
        let purchased = false;

        const collector = message.createMessageComponentCollector({
            time: 120000
        });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({
                    content: 'This shop belongs to someone else!',
                    ephemeral: true
                });
            }

            if (i.customId === 'specialshop_select') {
                selectedCardId = i.values[0];

                const selected = availableItems.find(
                    item => item.cardId === selectedCardId
                );

                if (!selected) {
                    return i.reply({
                        content: 'That card is no longer available.',
                        ephemeral: true
                    });
                }

                return i.update({
                    content:
                        '✨ **MOSSBOT SPECIAL SHOP** ✨\n\n' +
                        `Selected: **${selected.card.displayName}**\n` +
                        `Price: **${selected.price.toLocaleString()} MossCoins**\n\n` +
                        'Press Purchase Card when you are ready!',
                    components: [selectRow, buttonRow]
                });
            }

            if (i.customId === 'specialshop_buy') {
                if (purchased) {
                    return i.reply({
                        content: 'You have already purchased a card!',
                        ephemeral: true
                    });
                }

                if (!selectedCardId) {
                    return i.reply({
                        content: 'Please select a card first!',
                        ephemeral: true
                    });
                }

                const currentShop = admin.getSpecialShop();

                if (!currentShop.enabled) {
                    collector.stop();
                    return i.update({
                        content: '🔒 The Special Shop has closed!',
                        components: []
                    });
                }

                const item = currentShop.items.find(
                    entry => entry.cardId === selectedCardId
                );

                const card = cards.getCardById(selectedCardId);

                if (!item || !card) {
                    return i.reply({
                        content: 'That card is no longer available!',
                        ephemeral: true
                    });
                }

                const user = economy.getUser(i.user.id);

                if (user.coins < item.price) {
                    return i.reply({
                        content:
                            `You need **${item.price.toLocaleString()} MossCoins**!\n` +
                            `You currently have **${user.coins.toLocaleString()} MossCoins**.`,
                        ephemeral: true
                    });
                }

                try {
                    // Charge the player and award the card.
                    economy.addCoins(i.user.id, -item.price);
                    economy.addCard(i.user.id, card.id);

                    purchased = true;
                    collector.stop();

                    const imagePath = cards.getCardImage(card);

                    const attachment = new AttachmentBuilder(
                        imagePath,
                        { name: 'special_card.png' }
                    );

                    await i.update({
                        content:
                            `🎉 **Purchase successful!**\n\n` +
                            `You purchased **${card.displayName}**!\n` +
                            `🪙 Spent: **${item.price.toLocaleString()} MossCoins**\n\n` +
                            'The card has been added to your collection!',
                        components: [],
                        files: [attachment]
                    });

                } catch (error) {
                    console.error('Special Shop purchase error:', error);

                    await i.reply({
                        content:
                            'Something went wrong with your purchase. Please contact an administrator.',
                        ephemeral: true
                    });
                }
            }
        });

        collector.on('end', async () => {
            if (!purchased) {
                await message.edit({
                    content: '⏳ The Special Shop session has expired.',
                    components: []
                }).catch(() => {});
            }
        });
    }
};
