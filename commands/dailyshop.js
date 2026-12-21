
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const dailyshop = require('../utils/dailyshop');
const cards = require('../utils/cards');
const economy = require('../utils/economy');

function getCardName(cardId) {
    const card = cards.getCardById(cardId);

    return card
        ? (card.displayName || card.name)
        : cardId;
}

function createEmbed(shop, selectedId) {
    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle('🌿 MossBot Daily Shop')
        .setDescription(
            `Today's cards are available until **midnight UTC**.\n` +
            `The shop contains ${shop.items.length} cards. Stock does not refill during the day.`
        );

    for (const item of shop.items) {
        const name = getCardName(item.cardId);

        embed.addFields({
            name: `${name} • ${item.category.toUpperCase()}`,
            value:
                `🪙 **${item.price.toLocaleString()} MossCoins**\n` +
                `📦 Stock: **${item.stock}/${item.initialStock}**`
        });
    }

    const selected = shop.items.find(
        item => item.cardId === selectedId
    );

    if (selected) {
        embed.addFields({
            name: 'Selected card',
            value:
                `**${getCardName(selected.cardId)}**\n` +
                `Price: **${selected.price.toLocaleString()} MossCoins**\n` +
                `Remaining: **${selected.stock}**`
        });
    } else {
        embed.addFields({
            name: 'How to buy',
            value: 'Choose a card from the menu, then press **Buy Card**.'
        });
    }

    embed.setFooter({
        text: `Shop date: ${shop.date} UTC`
    });

    return embed;
}

function createComponents(shop, selectedId) {
    const available = shop.items.filter(
        item => item.stock > 0
    );

    const menu = new StringSelectMenuBuilder()
        .setCustomId('dailyshop_select')
        .setPlaceholder('Choose a card...')
        .setDisabled(available.length === 0);

    if (available.length > 0) {
        menu.addOptions(
            available.map(item => ({
                label: getCardName(item.cardId).slice(0, 100),
                description:
                    `${item.price.toLocaleString()} MossCoins • ${item.stock} left`,
                value: item.cardId,
                default: item.cardId === selectedId
            }))
        );
    } else {
        menu.addOptions({
            label: 'Everything is sold out',
            value: 'soldout'
        });
    }

    const menuRow = new ActionRowBuilder()
        .addComponents(menu);

    const selected = shop.items.find(
        item => item.cardId === selectedId
    );

    const buyButton = new ButtonBuilder()
        .setCustomId('dailyshop_buy')
        .setLabel('Buy Card')
        .setEmoji('🪙')
        .setStyle(ButtonStyle.Success)
        .setDisabled(!selected || selected.stock <= 0);

    return [
        menuRow,
        new ActionRowBuilder().addComponents(buyButton)
    ];
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('dailyshop')
        .setDescription('Browse and buy cards from the Daily Shop.'),

    async execute(interaction) {
        let shop;

        try {
            shop = dailyshop.getShop();
        } catch (error) {
            console.error('Daily Shop error:', error);

            return interaction.reply({
                content: '❌ The Daily Shop could not be loaded.',
                ephemeral: true
            });
        }

        let selectedId = null;
        let processing = false;

        const getPayload = () => ({
            embeds: [createEmbed(shop, selectedId)],
            components: createComponents(shop, selectedId)
        });

        await interaction.reply({
            ...getPayload(),
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 120000
        });

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) {
                return i.reply({
                    content: 'This Daily Shop belongs to someone else!',
                    ephemeral: true
                });
            }

            if (i.customId === 'dailyshop_select') {
                selectedId = i.values[0];

                return i.update(getPayload());
            }

            if (i.customId !== 'dailyshop_buy') return;

            if (processing) {
                return i.reply({
                    content: 'Your purchase is already being processed.',
                    ephemeral: true
                });
            }

            if (!selectedId) {
                return i.reply({
                    content: 'Please select a card first.',
                    ephemeral: true
                });
            }

            processing = true;
            await i.deferUpdate();

            try {
                const result = dailyshop.purchase(
                    i.user.id,
                    selectedId
                );

                if (!result.success) {
                    processing = false;

                    let messageText = '❌ The purchase could not be completed.';

                    if (result.reason === 'funds') {
                        messageText =
                            `❌ You don't have enough MossCoins. Your balance is **${(result.balance || 0).toLocaleString()}**.`;
                    } else if (result.reason === 'soldout') {
                        messageText = '❌ That card has sold out!';
                    } else if (result.reason === 'unavailable') {
                        messageText = '❌ That card is not in the shop.';
                    } else if (result.reason === 'missing') {
                        messageText = '❌ That card no longer exists.';
                    }

                    shop = dailyshop.getShop();

                    return message.edit({
                        content: messageText,
                        ...getPayload()
                    });
                }

                shop = dailyshop.getShop();

                await message.edit({
                    content:
                        `✅ You bought **${result.card.displayName || result.card.name}** for **${result.card ? result.card.name && result.balance !== undefined ? '' : '' : ''}${result.card ? '' : ''}**!\n` +
                        `🪙 Your remaining balance: **${result.balance.toLocaleString()} MossCoins**\n` +
                        `📦 Shop stock remaining: **${result.remaining}**`,
                    ...getPayload()
                });

                processing = false;
            } catch (error) {
                console.error('Daily Shop purchase error:', error);
                processing = false;

                await message.edit({
                    content: '❌ Something went wrong while processing that purchase.',
                    ...getPayload()
                }).catch(() => {});
            }
        });

        collector.on('end', async () => {
            await message.edit({
                content: '⏳ Daily Shop session expired.',
                components: []
            }).catch(() => {});
        });
    }
};
