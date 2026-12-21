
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
        embed.addFields({
            name: `${getCardName(item.cardId)} • ${item.category.toUpperCase()}`,
            value:
                `🪙 **${item.price.toLocaleString()} MossCoins**\n` +
                `📦 Stock: **${item.stock}/${item.initialStock}**`
        });
    }

    const selected = shop.items.find(
        item => item.cardId === selectedId
    );

    embed.addFields({
        name: selected ? 'Selected card' : 'How to buy',
        value: selected
            ? `**${getCardName(selected.cardId)}**\n` +
              `Price: **${selected.price.toLocaleString()} MossCoins**\n` +
              `Remaining: **${selected.stock}**`
            : 'Choose a card from the menu, then press **Buy Card**.'
    });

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
        new ActionRowBuilder().addComponents(menu),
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
                const card = cards.getCardById(selectedId);

                if (!card) {
                    processing = false;

                    return message.edit({
                        content: '❌ That card no longer exists.',
                        ...getPayload()
                    });
                }

                const result = dailyshop.purchaseCard(
                    i.user.id,
                    selectedId
                );

                if (!result.success) {
                    processing = false;

                    let messageText =
                        '❌ The purchase could not be completed.';

                    if (result.reason === 'funds') {
                        messageText =
                            `❌ You don't have enough MossCoins. Your balance is **${(result.balance || 0).toLocaleString()}**.`;
                    } else if (result.reason === 'sold_out') {
                        messageText = '❌ That card has sold out!';
                    } else if (result.reason === 'not_found') {
                        messageText = '❌ That card is not in the shop.';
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
                        `✅ You bought **${card.displayName || card.name}** for **${result.price.toLocaleString()} MossCoins**!\n` +
                        `🪙 Your remaining balance: **${result.balance.toLocaleString()} MossCoins**\n` +
                        `📦 Shop stock remaining: **${result.remainingStock}**`,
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
