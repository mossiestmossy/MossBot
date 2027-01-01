
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const economy = require('../utils/economy');
const admin = require('../utils/admin');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('specialshop')
        .setDescription('Browse and purchase special packs!'),

    async execute(interaction) {
        try {
            const shop = admin.getSpecialShop();

            if (!shop.enabled) {
                return interaction.reply({
                    content: '🔒 The Special Shop is currently closed!',
                    ephemeral: true
                });
            }

            if (!Array.isArray(shop.items) || shop.items.length === 0) {
                return interaction.reply({
                    content: '🌼 There are no special packs available right now!',
                    ephemeral: true
                });
            }

            const packs = admin.getPacks();

            const availableItems = shop.items
                .map(item => {
                    const pack = packs.packs[item.packId];

                    if (
                        !pack ||
                        !pack.enabled ||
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
                            `${item.price.toLocaleString()} MossCoins`,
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
                    'Choose a special pack and press Purchase Pack.\n\n' +
                    'Purchased packs will be added unopened to your `/inventory`!',
                components: [selectRow, buttonRow],
                ephemeral: true
            });

            const message = await interaction.fetchReply();

            let selectedPackId = null;
            let purchaseInProgress = false;
            let purchased = false;

            const collector = message.createMessageComponentCollector({
                time: 120000,
                filter: i => i.user.id === interaction.user.id
            });

            collector.on('collect', async i => {
                if (purchaseInProgress) {
                    return i.reply({
                        content: 'Your purchase is already processing!',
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
                            content: 'That pack is no longer available!',
                            ephemeral: true
                        });
                    }

                    return i.update({
                        content:
                            '✨ **MOSSBOT SPECIAL SHOP** ✨\n\n' +
                            `**Selected:** ${selected.pack.name}\n` +
                            `**Cards inside:** ${selected.pack.amount}\n` +
                            `**Price:** ${selected.price.toLocaleString()} MossCoins\n\n` +
                            'Press Purchase Pack when ready!',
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
                        return message.edit({
                            content: 'That pack is no longer available!',
                            components: [selectRow, buttonRow]
                        });
                    }

                    const purchase = economy.purchasePack(
                        i.user.id,
                        selectedPackId,
                        item.price,
                        1
                    );

                    if (!purchase.success) {
                        const errors = {
                            funds: `You need ${item.price.toLocaleString()} MossCoins to buy this pack!`,
                            pack_unavailable: 'This pack is no longer available.',
                            inventory_error: 'The pack could not be added to your inventory.',
                            invalid: 'The purchase details are invalid.'
                        };

                        return message.edit({
                            content: `❌ ${errors[purchase.reason] || 'The purchase could not be completed.'}`,
                            components: [selectRow, buttonRow]
                        });
                    }

                    purchased = true;
                    collector.stop();

                    await message.edit({
                        content:
                            `🎉 **Purchase successful!**\n\n` +
                            `You bought **${pack.name}** for **${item.price.toLocaleString()} MossCoins**.\n\n` +
                            '📦 Your pack has been added **unopened** to `/inventory`!\n' +
                            'Open your inventory whenever you are ready to reveal your cards.',
                        components: []
                    });

                } catch (error) {
                    console.error('Special Shop purchase error:', error);

                    await message.edit({
                        content:
                            '❌ Something went wrong with your purchase. Please try again or contact an administrator.',
                        components: [selectRow, buttonRow]
                    }).catch(() => {});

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

        } catch (error) {
            console.error('Special Shop command error:', error);

            if (interaction.replied || interaction.deferred) {
                return interaction.followUp({
                    content: '❌ The Special Shop encountered an error.',
                    ephemeral: true
                }).catch(() => {});
            }

            return interaction.reply({
                content: '❌ The Special Shop encountered an error.',
                ephemeral: true
            }).catch(() => {});
        }
    }
};
