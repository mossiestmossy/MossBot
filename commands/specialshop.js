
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

function drawCard(pack) {
    if (!Array.isArray(pack.odds) || pack.odds.length === 0) {
        throw new Error('This pack has no card odds configured.');
    }

    const roll = Math.random() * 100;
    let total = 0;

    for (const entry of pack.odds) {
        total += entry.chance;

        if (roll < total) {
            if (entry.cardId) {
                const card = cards.getCardById(entry.cardId);

                if (!card) {
                    throw new Error(`Card not found: ${entry.cardId}`);
                }

                return card;
            }

            if (entry.category) {
                const card = cards.getRandomCard(entry.category);

                if (!card) {
                    throw new Error(`No cards found in category: ${entry.category}`);
                }

                return card;
            }

            throw new Error('Invalid pack odds entry.');
        }
    }

    throw new Error('Pack odds do not cover the full 100%.');
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('specialshop')
        .setDescription('Browse and purchase special packs!'),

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
                content: '🌼 There are no special packs available right now!',
                ephemeral: true
            });
        }

        const packs = admin.getPacks();

        const availableItems = shop.items
            .map(item => {
                const pack = packs.packs[item.packId];

                if (!pack || !pack.enabled) return null;

                if (
                    !Number.isSafeInteger(item.price) ||
                    item.price < 0
                ) {
                    return null;
                }

                return {
                    packId: item.packId,
                    pack,
                    price: item.price
                };
            })
            .filter(Boolean)
            .slice(0, 25);

        if (availableItems.length === 0) {
            return interaction.reply({
                content: '🌼 There are currently no valid special packs!',
                ephemeral: true
            });
        }

        const menu = new StringSelectMenuBuilder()
            .setCustomId('specialshop_select')
            .setPlaceholder('Choose a special pack...')
            .addOptions(
                availableItems.map(item => ({
                    label: item.pack.name.slice(0, 100),
                    description:
                        `${item.price.toLocaleString()} MossCoins • ${item.pack.amount} cards`,
                    value: item.packId
                }))
            );

        const selectRow = new ActionRowBuilder()
            .addComponents(menu);

        const buyButton = new ButtonBuilder()
            .setCustomId('specialshop_buy')
            .setLabel('Purchase Pack')
            .setEmoji('🪙')
            .setStyle(ButtonStyle.Success);

        const buttonRow = new ActionRowBuilder()
            .addComponents(buyButton);

        await interaction.reply({
            content:
                '✨ **MOSSBOT SPECIAL SHOP** ✨\n\n' +
                'Welcome to the Special Shop!\n' +
                'Choose a pack, then press Purchase Pack.\n\n' +
                'Your purchase results will be announced publicly!',
            components: [selectRow, buttonRow],
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        let selectedPackId = null;
        let purchased = false;
        let purchaseInProgress = false;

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

            if (purchaseInProgress) {
                return i.reply({
                    content: 'Your purchase is already being processed!',
                    ephemeral: true
                });
            }

            if (purchased) {
                return i.reply({
                    content: 'You have already purchased from this shop session!',
                    ephemeral: true
                });
            }

            if (i.customId === 'specialshop_select') {
                selectedPackId = i.values[0];

                const selected = availableItems.find(
                    item => item.packId === selectedPackId
                );

                if (!selected) {
                    return i.reply({
                        content: 'That pack is no longer available.',
                        ephemeral: true
                    });
                }

                return i.update({
                    content:
                        '✨ **MOSSBOT SPECIAL SHOP** ✨\n\n' +
                        `Selected: **${selected.pack.name}**\n` +
                        `Cards per opening: **${selected.pack.amount}**\n` +
                        `Price: **${selected.price.toLocaleString()} MossCoins**\n\n` +
                        'Press Purchase Pack when ready!\n' +
                        'Your results will be public.',
                    components: [selectRow, buttonRow]
                });
            }

            if (i.customId !== 'specialshop_buy') return;

            if (!selectedPackId) {
                return i.reply({
                    content: 'Please select a pack first!',
                    ephemeral: true
                });
            }

            purchaseInProgress = true;
            await i.deferUpdate();

            let purchaseCompleted = false;

            try {
                const currentShop = admin.getSpecialShop();

                if (!currentShop.enabled) {
                    collector.stop();

                    return message.edit({
                        content: '🔒 The Special Shop has closed!',
                        components: []
                    });
                }

                const item = currentShop.items.find(
                    entry => entry.packId === selectedPackId
                );

                const currentPacks = admin.getPacks();
                const pack = currentPacks.packs[selectedPackId];

                if (!item || !pack || !pack.enabled) {
                    selectedPackId = null;

                    return message.edit({
                        content: 'That pack is no longer available!',
                        components: [selectRow, buttonRow]
                    });
                }

                if (
                    !Number.isSafeInteger(item.price) ||
                    item.price < 0 ||
                    !Number.isSafeInteger(pack.amount) ||
                    pack.amount < 1 ||
                    pack.amount > 20
                ) {
                    throw new Error('Invalid pack price or amount.');
                }

                const user = economy.getUser(i.user.id);

                if (user.coins < item.price) {
                    return message.edit({
                        content:
                            `❌ You need **${item.price.toLocaleString()} MossCoins**!\n` +
                            `You currently have **${user.coins.toLocaleString()} MossCoins**.`,
                        components: [selectRow, buttonRow]
                    });
                }

                // Draw every card before charging the player.
                const rewards = [];

                for (let count = 0; count < pack.amount; count++) {
                    rewards.push(drawCard(pack));
                }

                // Prepare the reveal before completing the purchase.
                const attachments = [];
                const descriptions = [];

                for (let index = 0; index < rewards.length; index++) {
                    const card = rewards[index];

                    const imagePath = cards.getCardImage(card);

                    attachments.push(
                        new AttachmentBuilder(imagePath, {
                            name: `card_${index + 1}.png`
                        })
                    );

                    descriptions.push(
                        `**${index + 1}. ${card.displayName || card.name}** — ${card.category.toUpperCase()}`
                    );
                }

                // Safely charge the player and add the first card.
                const purchase = economy.purchaseDailyShopCard(
                    i.user.id,
                    rewards[0].id,
                    item.price
                );

                if (!purchase.success) {
                    return message.edit({
                        content:
                            purchase.reason === 'funds'
                                ? `❌ You need **${item.price.toLocaleString()} MossCoins** to buy this pack!`
                                : '❌ The purchase could not be completed. No cards were awarded.',
                        components: [selectRow, buttonRow]
                    });
                }

                purchaseCompleted = true;

                // Add the remaining cards to the collection.
                for (let index = 1; index < rewards.length; index++) {
                    economy.addCard(i.user.id, rewards[index].id);
                }

                purchased = true;
                collector.stop();

                await interaction.channel.send({
                    content:
                        `🌼 **${i.user.username} opened ${pack.name}!**\n\n` +
                        descriptions.join('\n') +
                        `\n\n🪙 Spent: **${item.price.toLocaleString()} MossCoins**`,
                    files: attachments
                });

                await interaction.deleteReply().catch(error => {
                    console.error('Could not delete private shop:', error);
                });

            } catch (error) {
                console.error('Special Shop purchase error:', error);

                if (purchaseCompleted) {
                    purchased = true;
                    collector.stop();

                    await message.edit({
                        content:
                            '⚠️ Your purchase was completed and your cards were added to /collection, but the public reveal could not be sent.',
                        components: []
                    }).catch(() => {});

                } else {
                    await message.edit({
                        content:
                            '❌ Something went wrong while opening the pack. No purchase was completed.\n' +
                            'Please try again or contact an administrator.',
                        components: [selectRow, buttonRow]
                    }).catch(() => {});
                }

            } finally {
                purchaseInProgress = false;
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
