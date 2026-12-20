
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle,
    AttachmentBuilder,
    EmbedBuilder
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
                return cards.getRandomCard(entry.category);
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
                ) return null;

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

        // The shop is private while the user chooses.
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

            if (i.customId === 'specialshop_buy') {
                // Acknowledge the click immediately.
                await i.deferUpdate();

                if (purchased) return;

                if (!selectedPackId) {
                    return message.edit({
                        content: 'Please select a pack first!',
                        components: [selectRow, buttonRow]
                    });
                }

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
                        collector.stop();

                        return message.edit({
                            content: 'That pack is no longer available!',
                            components: []
                        });
                    }

                    const user = economy.getUser(i.user.id);

                    if (user.coins < item.price) {
                        return message.edit({
                            content:
                                `❌ You need **${item.price.toLocaleString()} MossCoins**!\n` +
                                `You currently have **${user.coins.toLocaleString()} MossCoins**.`,
                            components: []
                        });
                    }

                    // Draw all cards before charging.
                    const rewards = [];

                    for (let count = 0; count < pack.amount; count++) {
                        rewards.push(drawCard(pack));
                    }

                    // Charge the player.
                    economy.addCoins(i.user.id, -item.price);

                    // Add the cards to their collection.
                    for (const card of rewards) {
                        economy.addCard(i.user.id, card.id);
                    }

                    purchased = true;
                    collector.stop();

                    // Prepare the public card reveals.
                    const attachments = [];
                    const embeds = [];

                    for (let index = 0; index < rewards.length; index++) {
                        const card = rewards[index];
                        const cardName = card.displayName || card.name;

                        try {
                            const imagePath = cards.getCardImage(card);
                            const fileName = `revealed_card_${index + 1}.png`;

                            attachments.push(
                                new AttachmentBuilder(imagePath, {
                                    name: fileName
                                })
                            );

                            embeds.push(
                                new EmbedBuilder()
                                    .setColor(0x8B72C7)
                                    .setTitle(`🎴 ${cardName}`)
                                    .setImage(`attachment://${fileName}`)
                            );
                        } catch (imageError) {
                            console.error(
                                `Could not load image for ${cardName}:`,
                                imageError
                            );

                            embeds.push(
                                new EmbedBuilder()
                                    .setColor(0x8B72C7)
                                    .setTitle(`🎴 ${cardName}`)
                                    .setDescription('Card image unavailable.')
                            );
                        }
                    }

                    const rewardNames = rewards.map(
                        (card, index) =>
                            `**${index + 1}.** ${card.displayName || card.name}`
                    ).join('\n');

                    // Announce the opening publicly in the channel.
                    await interaction.channel.send({
                        content:
                            `🎉 **${interaction.user.username} opened ${pack.name}!**\n\n` +
                            `🪙 Cost: **${item.price.toLocaleString()} MossCoins**\n\n` +
                            `**Cards revealed:**\n${rewardNames}\n\n` +
                            'All cards have been added to their collection!',
                        embeds,
                        files: attachments
                    });

                    // Delete the private shop after the public reveal.
                    await interaction.deleteReply().catch(error => {
                        console.error('Could not delete private shop:', error);
                    });

                } catch (error) {
                    console.error('Special Shop purchase error:', error);

                    await message.edit({
                        content:
                            `❌ Something went wrong while opening the pack.\n` +
                            `Error: ${error.message}\n\n` +
                            'Please contact an administrator.',
                        components: []
                    }).catch(console.error);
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
