
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    EmbedBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');
const packInventory = require('../utils/packinventory');

const activeTrades = new Set();
const tradeSessions = new Map();
const PAGE_SIZE = 25;

function getAssetOptions(userId) {
    const user = economy.getUser(userId);
    const options = [];

    for (const card of cardSystem.getAllCards()) {
        const amount = user.cards[card.id] || 0;
        const name = card.displayName || card.name;

        for (let i = 1; i <= amount; i++) {
            options.push({
                label: `${name} ×${i}`.slice(0, 100),
                value: `card::${card.id}::${i}`,
                description: `${card.category.toUpperCase()} — ${amount} owned`
            });
        }
    }

    for (const pack of packInventory.getPacks(userId)) {
        options.push({
            label: `📦 ${pack.name || pack.packId}`.slice(0, 100),
            value: `pack::${pack.id}`,
            description: `${pack.amount} cards inside`
        });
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
    const cards = {};
    const packs = [];

    for (const value of values) {
        if (value.startsWith('pack::')) {
            packs.push(value.slice('pack::'.length));
            continue;
        }

        if (!value.startsWith('card::')) continue;

        const cardValue = value.slice('card::'.length);
        const separator = cardValue.lastIndexOf('::');

        if (separator === -1) continue;

        const cardId = cardValue.substring(0, separator);
        const amount = Number(cardValue.substring(separator + 2));

        if (!Number.isInteger(amount) || amount < 1) continue;

        cards[cardId] = Math.max(cards[cardId] || 0, amount);
    }

    return {
        cards: Object.entries(cards).map(([cardName, amount]) => ({
            cardName,
            amount
        })),
        packs
    };
}

function describeOffer(offer, coins) {
    const lines = [];

    for (const card of offer.cards) {
        const info = cardSystem.getCardById(card.cardName);
        const name = info
            ? info.displayName || info.name
            : card.cardName;

        lines.push(`• 🃏 **${name}** ×${card.amount}`);
    }

    for (const packId of offer.packs) {
        const pack = packInventory.getPack(
            offer.ownerId,
            packId
        );

        lines.push(
            `• 📦 **${pack?.name || 'Unopened Pack'}**`
        );
    }

    if (coins > 0) {
        lines.push(`• 🪙 **${coins.toLocaleString()} MossCoins**`);
    }

    if (lines.length === 0) return '*Nothing offered yet.*';

    const result = lines.join('\n');

    return result.length > 950
        ? result.slice(0, 947) + '...'
        : result;
}

function createTradeEmbed(trade) {
    return new EmbedBuilder()
        .setColor(0x79BFA1)
        .setTitle('🌼 MOSSBOT CARD & PACK TRADE')
        .setDescription(
            'Choose cards and unopened packs using your own dropdown menu.\n' +
            'Use Previous and Next to browse your items.\n' +
            'Press Set Coins to enter your MossCoin offer.\n\n' +
            'Gifts cannot be traded.\n' +
            'Both players must confirm before the trade completes.'
        )
        .addFields(
            {
                name: `${trade.user1Name}'s Offer`,
                value: describeOffer(
                    { ...trade.offer1, ownerId: trade.user1 },
                    trade.coins1
                ),
                inline: true
            },
            {
                name: `${trade.user2Name}'s Offer`,
                value: describeOffer(
                    { ...trade.offer2, ownerId: trade.user2 },
                    trade.coins2
                ),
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

    const allOptions = getAssetOptions(userId);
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
                    .setPlaceholder(`${userName}: Choose cards and packs`)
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
                .setCustomId(`trade_money${playerNumber}`)
                .setLabel(
                    `Set Coins (${(
                        playerNumber === 1
                            ? trade.coins1
                            : trade.coins2
                    ).toLocaleString()})`
                )
                .setStyle(ButtonStyle.Primary),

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

function resetConfirmations(trade) {
    trade.confirm1 = false;
    trade.confirm2 = false;
}

function makeMoneyModal(trade, playerNumber) {
    const currentAmount = playerNumber === 1
        ? trade.coins1
        : trade.coins2;

    const modal = new ModalBuilder()
        .setCustomId(`trade_money_modal_${trade.messageId}_${playerNumber}`)
        .setTitle('Set your MossCoin offer');

    const amountInput = new TextInputBuilder()
        .setCustomId('coin_amount')
        .setLabel('MossCoins to offer (enter 0 to remove)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('e.g. 500')
        .setValue(String(currentAmount))
        .setRequired(true)
        .setMaxLength(15);

    modal.addComponents(
        new ActionRowBuilder().addComponents(amountInput)
    );

    return modal;
}

async function handleTradeModal(interaction) {
    const match = interaction.customId.match(
        /^trade_money_modal_(\d+)_(1|2)$/
    );

    if (!match) return false;

    const messageId = match[1];
    const playerNumber = Number(match[2]);
    const session = tradeSessions.get(messageId);

    if (!session) {
        await interaction.reply({
            content: 'This trade is no longer active.',
            ephemeral: true
        });
        return true;
    }

    const { trade } = session;
    const expectedUser = playerNumber === 1
        ? trade.user1
        : trade.user2;

    if (interaction.user.id !== expectedUser) {
        await interaction.reply({
            content: 'You cannot change the other player’s money offer.',
            ephemeral: true
        });
        return true;
    }

    const rawAmount = interaction.fields
        .getTextInputValue('coin_amount')
        .trim();

    if (!/^\d+$/.test(rawAmount)) {
        await interaction.reply({
            content: 'Enter a valid whole number of MossCoins.',
            ephemeral: true
        });
        return true;
    }

    const amount = Number(rawAmount);

    if (!Number.isSafeInteger(amount) || amount < 0) {
        await interaction.reply({
            content: 'That amount is too large or invalid.',
            ephemeral: true
        });
        return true;
    }

    const user = economy.getUser(expectedUser);

    if (amount > user.coins) {
        await interaction.reply({
            content:
                `You only have **${user.coins.toLocaleString()} MossCoins**.`,
            ephemeral: true
        });
        return true;
    }

    if (playerNumber === 1) {
        trade.coins1 = amount;
    } else {
        trade.coins2 = amount;
    }

    resetConfirmations(trade);

    await interaction.update({
        embeds: [createTradeEmbed(trade)],
        components: createTradeComponents(trade)
    });

    return true;
}

function exchangePacks(trade) {
    const packs1 = trade.offer1.packs;
    const packs2 = trade.offer2.packs;

    if (
        !packInventory.hasPacks(trade.user1, packs1) ||
        !packInventory.hasPacks(trade.user2, packs2)
    ) {
        throw new Error('One or more players no longer own their selected packs.');
    }

    let moved1 = false;
    let moved2 = false;

    try {
        if (packs1.length > 0) {
            packInventory.transferPacks(
                trade.user1,
                trade.user2,
                packs1
            );
            moved1 = true;
        }

        if (packs2.length > 0) {
            packInventory.transferPacks(
                trade.user2,
                trade.user1,
                packs2
            );
            moved2 = true;
        }
    } catch (error) {
        if (moved2) {
            packInventory.transferPacks(
                trade.user1,
                trade.user2,
                packs2
            );
        }

        if (moved1) {
            packInventory.transferPacks(
                trade.user2,
                trade.user1,
                packs1
            );
        }

        throw error;
    }
}

function rollbackPacks(trade) {
    if (trade.offer2.packs.length > 0) {
        packInventory.transferPacks(
            trade.user1,
            trade.user2,
            trade.offer2.packs
        );
    }

    if (trade.offer1.packs.length > 0) {
        packInventory.transferPacks(
            trade.user2,
            trade.user1,
            trade.offer1.packs
        );
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('trade')
        .setDescription('Trade cards, unopened packs and MossCoins.')
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('Who do you want to trade with?')
                .setRequired(true)
        ),

    handleModal: handleTradeModal,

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
                `🌼 **${creator.username}** wants to trade with **${target.username}**!\n\n` +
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
                messageId: inviteMessage.id,

                offer1: { cards: [], packs: [] },
                offer2: { cards: [], packs: [] },

                selected1: [],
                selected2: [],

                coins1: 0,
                coins2: 0,

                page1: 0,
                page2: 0,

                confirm1: false,
                confirm2: false
            };

            tradeSessions.set(inviteMessage.id, {
                trade,
                message: inviteMessage
            });

            await i.update({
                content: '🌼 **Trade accepted!** Build your offers below.',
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

                if (button.customId.startsWith('trade_money')) {
                    const playerNumber = Number(button.customId.slice(-1));
                    const correctUser = playerNumber === 1
                        ? trade.user1
                        : trade.user2;

                    if (button.user.id !== correctUser) {
                        return button.reply({
                            content: 'You cannot change the other player’s money offer!',
                            ephemeral: true
                        });
                    }

                    return button.showModal(
                        makeMoneyModal(trade, playerNumber)
                    );
                }

                if (button.customId.startsWith('trade_page')) {
                    const playerNumber = button.customId.includes('page1') ? 1 : 2;
                    const correctUser = playerNumber === 1
                        ? trade.user1
                        : trade.user2;

                    if (button.user.id !== correctUser) {
                        return button.reply({
                            content: 'You cannot control the other player’s pages!',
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

                if (
                    button.customId === 'trade_offer1' ||
                    button.customId === 'trade_offer2'
                ) {
                    const playerNumber = button.customId === 'trade_offer1' ? 1 : 2;
                    const correctUser = playerNumber === 1
                        ? trade.user1
                        : trade.user2;

                    if (button.user.id !== correctUser) {
                        return button.reply({
                            content: 'You cannot edit the other player’s offer!',
                            ephemeral: true
                        });
                    }

                    const currentPage = playerNumber === 1
                        ? trade.page1
                        : trade.page2;

                    const currentOptions = getPage(
                        getAssetOptions(correctUser),
                        currentPage
                    ).options;

                    const pageValues = currentOptions.map(option => option.value);

                    const previousSelection = playerNumber === 1
                        ? trade.selected1
                        : trade.selected2;

                    const keptSelection = previousSelection.filter(
                        value => !pageValues.includes(value)
                    );

                    const newSelection = [
                        ...keptSelection,
                        ...button.values
                    ];

                    const parsed = parseOffer(newSelection);

                    if (playerNumber === 1) {
                        trade.selected1 = newSelection;
                        trade.offer1 = parsed;
                    } else {
                        trade.selected2 = newSelection;
                        trade.offer2 = parsed;
                    }

                    resetConfirmations(trade);

                    return button.update({
                        embeds: [createTradeEmbed(trade)],
                        components: createTradeComponents(trade)
                    });
                }

                if (
                    button.customId === 'trade_confirm1' ||
                    button.customId === 'trade_confirm2'
                ) {
                    const playerNumber = button.customId === 'trade_confirm1' ? 1 : 2;
                    const correctUser = playerNumber === 1
                        ? trade.user1
                        : trade.user2;

                    if (button.user.id !== correctUser) {
                        return button.reply({
                            content: 'You cannot confirm the other player’s trade!',
                            ephemeral: true
                        });
                    }

                    const hasOffer1 =
                        trade.offer1.cards.length > 0 ||
                        trade.offer1.packs.length > 0 ||
                        trade.coins1 > 0;

                    const hasOffer2 =
                        trade.offer2.cards.length > 0 ||
                        trade.offer2.packs.length > 0 ||
                        trade.coins2 > 0;

                    if (!hasOffer1 || !hasOffer2) {
                        return button.reply({
                            content: 'Both players must offer at least one card, pack or MossCoin!',
                            ephemeral: true
                        });
                    }

                    if (playerNumber === 1) {
                        trade.confirm1 = true;
                    } else {
                        trade.confirm2 = true;
                    }

                    if (trade.confirm1 && trade.confirm2) {
                        let packsMoved = false;

                        try {
                            exchangePacks(trade);
                            packsMoved = true;

                            const hasCardOrCoinOffers =
                                trade.offer1.cards.length > 0 ||
                                trade.offer2.cards.length > 0 ||
                                trade.coins1 > 0 ||
                                trade.coins2 > 0;

                            let success = true;

                            if (hasCardOrCoinOffers) {
                                success = economy.tradeAssets(
                                    trade.user1,
                                    trade.user2,
                                    trade.offer1.cards,
                                    trade.offer2.cards,
                                    trade.coins1,
                                    trade.coins2
                                );
                            }

                            if (!success) {
                                if (packsMoved) rollbackPacks(trade);

                                tradeCollector.stop('invalid');

                                return button.update({
                                    content:
                                        '❌ Trade cancelled! One or both players no longer have the cards, packs or MossCoins they offered.',
                                    embeds: [],
                                    components: []
                                });
                            }

                            tradeCollector.stop('completed');

                            return button.update({
                                content:
                                    `🌼 **TRADE COMPLETED!**\n\n` +
                                    `**${trade.user1Name} gave:**\n` +
                                    `${describeOffer(
                                        { ...trade.offer1, ownerId: trade.user2 },
                                        trade.coins1
                                    )}\n\n` +
                                    `**${trade.user2Name} gave:**\n` +
                                    `${describeOffer(
                                        { ...trade.offer2, ownerId: trade.user1 },
                                        trade.coins2
                                    )}`,
                                embeds: [],
                                components: []
                            });
                        } catch (error) {
                            console.error('Trade completion error:', error);

                            if (packsMoved) {
                                try {
                                    rollbackPacks(trade);
                                } catch (rollbackError) {
                                    console.error('Pack rollback error:', rollbackError);
                                }
                            }

                            tradeCollector.stop('error');

                            return button.update({
                                content:
                                    '❌ The trade could not be completed. No further changes should be made until the inventory has been checked.',
                                embeds: [],
                                components: []
                            });
                        }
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
                tradeSessions.delete(inviteMessage.id);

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
