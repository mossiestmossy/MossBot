
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    EmbedBuilder
} = require('discord.js');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

const activeTrades = new Set();
const PAGE_SIZE = 25;

function getCardOptions(userId) {
    const user = economy.getUser(userId);
    const options = [];

    for (const card of cardSystem.getAllCards()) {
        const amount = user.cards[card.id] || 0;
        const name = card.displayName || card.name;

        for (let i = 1; i <= amount; i++) {
            options.push({
                label: `${name} ×${i}`.slice(0, 100),
                value: `${card.id}::${i}`,
                description: `${card.category.toUpperCase()} — ${amount} owned`
            });
        }
    }

    return options;
}

function getPage(options, page) {
    const pages = Math.max(1, Math.ceil(options.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(page, 0), pages - 1);

    return {
        options: options.slice(
            safePage * PAGE_SIZE,
            (safePage + 1) * PAGE_SIZE
        ),
        pages,
        page: safePage
    };
}

function parseOffer(values) {
    const selected = {};

    for (const value of values) {
        const separator = value.lastIndexOf('::');
        if (separator === -1) continue;

        const cardId = value.substring(0, separator);
        const amount = Number(value.substring(separator + 2));

        if (!Number.isInteger(amount) || amount < 1) continue;

        selected[cardId] = Math.max(
            selected[cardId] || 0,
            amount
        );
    }

    return Object.entries(selected).map(([cardName, amount]) => ({
        cardName,
        amount
    }));
}

function describeOffer(offer) {
    if (!offer.length) return '*Nothing selected yet.*';

    const text = offer.map(card => {
        const info = cardSystem.getCardById(card.cardName);
        const name = info
            ? info.displayName || info.name
            : card.cardName;

        return `• **${name}** ×${card.amount}`;
    }).join('\n');

    return text.length > 950
        ? text.slice(0, 947) + '...'
        : text;
}

function createTradeEmbed(trade) {
    return new EmbedBuilder()
        .setColor(0x79BFA1)
        .setTitle('🌼 MOSSBOT CARD TRADE')
        .setDescription(
            'Choose your cards using the dropdown menus.\n' +
            'Use the Previous and Next buttons to browse more cards.\n\n' +
            'Both players must confirm before the trade is completed.'
        )
        .addFields(
            {
                name: `${trade.user1Name}'s Offer`,
                value: describeOffer(trade.offer1),
                inline: true
            },
            {
                name: `${trade.user2Name}'s Offer`,
                value: describeOffer(trade.offer2),
                inline: true
            },
            {
                name: 'Confirmation',
                value:
                    `${trade.confirm1 ? '✅' : '⏳'} ${trade.user1Name}\n` +
                    `${trade.confirm2 ? '✅' : '⏳'} ${trade.user2Name}`
            }
        )
        .setFooter({
            text: 'Trade expires after 2 minutes.'
        });
}

function createPlayerComponents(trade, playerNumber) {
    const userId = playerNumber === 1 ? trade.user1 : trade.user2;
    const userName = playerNumber === 1
        ? trade.user1Name
        : trade.user2Name;

    const page = playerNumber === 1 ? trade.page1 : trade.page2;
    const selected = playerNumber === 1
        ? trade.selected1
        : trade.selected2;

    const allOptions = getCardOptions(userId);
    const result = getPage(allOptions, page);

    if (playerNumber === 1) {
        trade.page1 = result.page;
    } else {
        trade.page2 = result.page;
    }

    const rows = [];

    if (result.options.length > 0) {
        rows.push(
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`trade_offer${playerNumber}`)
                    .setPlaceholder(`${userName}: Choose your cards`)
                    .setMinValues(0)
                    .setMaxValues(result.options.length)
                    .addOptions(
                        result.options.map(option => ({
                            ...option,
                            default: selected.includes(option.value)
                        }))
                    )
            )
        );
    }

    rows.push(
        new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`trade_page${playerNumber}_prev`)
                .setLabel('◀ Previous')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(result.page === 0),

            new ButtonBuilder()
                .setCustomId(`trade_page${playerNumber}_next`)
                .setLabel('Next ▶')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(result.page >= result.pages - 1)
        )
    );

    return rows;
}

function createTradeComponents(trade) {
    const rows = [
        ...createPlayerComponents(trade, 1),
        ...createPlayerComponents(trade, 2)
    ];

    rows.push(
        new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('trade_confirm1')
                .setLabel(`${trade.user1Name}: Confirm`)
                .setStyle(ButtonStyle.Success)
                .setDisabled(trade.confirm1),

            new ButtonBuilder()
                .setCustomId('trade_confirm2')
                .setLabel(`${trade.user2Name}: Confirm`)
                .setStyle(ButtonStyle.Success)
                .setDisabled(trade.confirm2)
        )
    );

    return rows;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('trade')
        .setDescription('Trade Dandy\'s World cards with another player!')
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('Who do you want to trade with?')
                .setRequired(true)
        ),

    async execute(interaction) {
        const target = interaction.options.getUser('user');
        const creator = interaction.user;

        if (target.bot) {
            return interaction.reply({
                content: 'You cannot trade with bots!',
                ephemeral: true
            });
        }

        if (target.id === creator.id) {
            return interaction.reply({
                content: 'You cannot trade with yourself!',
                ephemeral: true
            });
        }

        if (activeTrades.has(creator.id) || activeTrades.has(target.id)) {
            return interaction.reply({
                content: 'One of these players is already in a trade!',
                ephemeral: true
            });
        }

        const inviteRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('trade_accept')
                .setLabel('Accept Trade')
                .setStyle(ButtonStyle.Success),

            new ButtonBuilder()
                .setCustomId('trade_decline')
                .setLabel('Decline')
                .setStyle(ButtonStyle.Danger)
        );

        await interaction.reply({
            content:
                `🌼 **${creator.username}** wants to trade cards with **${target.username}**!\n\n` +
                `${target}, do you accept?`,
            components: [inviteRow]
        });

        const inviteMessage = await interaction.fetchReply();

        const inviteCollector = inviteMessage.createMessageComponentCollector({
            time: 120000
        });

        inviteCollector.on('collect', async i => {
            if (i.user.id !== target.id) {
                return i.reply({
                    content: 'This invitation is not for you!',
                    ephemeral: true
                });
            }

            if (i.customId === 'trade_decline') {
                inviteCollector.stop('declined');

                return i.update({
                    content: `❌ ${target.username} declined the trade.`,
                    components: []
                });
            }

            if (i.customId !== 'trade_accept') return;

            if (activeTrades.has(creator.id) || activeTrades.has(target.id)) {
                inviteCollector.stop('busy');

                return i.update({
                    content: 'One of these players is already in another trade!',
                    components: []
                });
            }

            inviteCollector.stop('accepted');

            activeTrades.add(creator.id);
            activeTrades.add(target.id);

            const trade = {
                user1: creator.id,
                user2: target.id,
                user1Name: creator.username,
                user2Name: target.username,

                offer1: [],
                offer2: [],

                selected1: [],
                selected2: [],

                page1: 0,
                page2: 0,

                confirm1: false,
                confirm2: false
            };

            await i.update({
                content: '🌼 **Trade accepted!** Choose your cards below.',
                embeds: [createTradeEmbed(trade)],
                components: createTradeComponents(trade)
            });

            const tradeCollector = inviteMessage.createMessageComponentCollector({
                time: 120000
            });

            tradeCollector.on('collect', async button => {
                const isPlayer1 = button.user.id === trade.user1;
                const isPlayer2 = button.user.id === trade.user2;

                if (!isPlayer1 && !isPlayer2) {
                    return button.reply({
                        content: 'You are not part of this trade!',
                        ephemeral: true
                    });
                }

                // Handle pagination.
                if (button.customId.startsWith('trade_page')) {
                    const playerNumber = button.customId.includes('page1') ? 1 : 2;
                    const correctPlayer = playerNumber === 1
                        ? trade.user1
                        : trade.user2;

                    if (button.user.id !== correctPlayer) {
                        return button.reply({
                            content: 'You cannot control the other player\'s pages!',
                            ephemeral: true
                        });
                    }

                    const direction = button.customId.endsWith('_next') ? 1 : -1;

                    if (playerNumber === 1) {
                        trade.page1 += direction;
                    } else {
                        trade.page2 += direction;
                    }

                    return button.update({
                        embeds: [createTradeEmbed(trade)],
                        components: createTradeComponents(trade)
                    });
                }

                // Handle card selection.
                if (
                    button.customId === 'trade_offer1' ||
                    button.customId === 'trade_offer2'
                ) {
                    const playerNumber = button.customId === 'trade_offer1' ? 1 : 2;
                    const correctPlayer = playerNumber === 1
                        ? trade.user1
                        : trade.user2;

                    if (button.user.id !== correctPlayer) {
                        return button.reply({
                            content: 'You cannot edit the other player\'s offer!',
                            ephemeral: true
                        });
                    }

                    const currentPage = playerNumber === 1
                        ? trade.page1
                        : trade.page2;

                    const currentOptions = getPage(
                        getCardOptions(correctPlayer),
                        currentPage
                    ).options;

                    const pageValues = currentOptions.map(option => option.value);

                    const previousSelection = playerNumber === 1
                        ? trade.selected1
                        : trade.selected2;

                    // Keep selections from other pages.
                    const keptSelection = previousSelection.filter(
                        value => !pageValues.includes(value)
                    );

                    const newSelection = [
                        ...keptSelection,
                        ...button.values
                    ];

                    if (playerNumber === 1) {
                        trade.selected1 = newSelection;
                        trade.offer1 = parseOffer(newSelection);
                    } else {
                        trade.selected2 = newSelection;
                        trade.offer2 = parseOffer(newSelection);
                    }

                    trade.confirm1 = false;
                    trade.confirm2 = false;

                    return button.update({
                        embeds: [createTradeEmbed(trade)],
                        components: createTradeComponents(trade)
                    });
                }

                // Handle confirmation.
                if (button.customId === 'trade_confirm1' && !isPlayer1) {
                    return button.reply({
                        content: 'Only the first player can confirm this offer!',
                        ephemeral: true
                    });
                }

                if (button.customId === 'trade_confirm2' && !isPlayer2) {
                    return button.reply({
                        content: 'Only the second player can confirm this offer!',
                        ephemeral: true
                    });
                }

                if (
                    button.customId === 'trade_confirm1' ||
                    button.customId === 'trade_confirm2'
                ) {
                    if (trade.offer1.length === 0 || trade.offer2.length === 0) {
                        return button.reply({
                            content: 'Both players must offer at least one card!',
                            ephemeral: true
                        });
                    }

                    if (button.customId === 'trade_confirm1') {
                        trade.confirm1 = true;
                    } else {
                        trade.confirm2 = true;
                    }

                    if (trade.confirm1 && trade.confirm2) {
                        const success = economy.tradeCards(
                            trade.user1,
                            trade.user2,
                            trade.offer1,
                            trade.offer2
                        );

                        tradeCollector.stop(success ? 'completed' : 'invalid');

                        if (!success) {
                            return button.update({
                                content: '❌ Trade cancelled! One or both players no longer own the offered cards.',
                                embeds: [],
                                components: []
                            });
                        }

                        return button.update({
                            content:
                                `🌼 **TRADE COMPLETED!**\n\n` +
                                `**${trade.user1Name} gave:**\n` +
                                `${describeOffer(trade.offer1)}\n\n` +
                                `**${trade.user2Name} gave:**\n` +
                                `${describeOffer(trade.offer2)}`,
                            embeds: [],
                            components: []
                        });
                    }

                    return button.update({
                        embeds: [createTradeEmbed(trade)],
                        components: createTradeComponents(trade)
                    });
                }
            });

            tradeCollector.on('end', async (collected, reason) => {
                activeTrades.delete(creator.id);
                activeTrades.delete(target.id);

                if (reason === 'time') {
                    await inviteMessage.edit({
                        content: '⌛ This trade expired.',
                        embeds: [],
                        components: []
                    }).catch(() => {});
                }
            });
        });

        inviteCollector.on('end', async (collected, reason) => {
            if (reason === 'time') {
                await inviteMessage.edit({
                    content: '⌛ This trade invitation expired.',
                    components: []
                }).catch(() => {});
            }
        });
    }
};
