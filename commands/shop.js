
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const economy = require('../utils/economy');
const admin = require('../utils/admin');
const packSystem = require('../utils/packs');
const packInventory = require('../utils/packinventory');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('shop')
        .setDescription("Browse and purchase Dandy's World card packs!"),

    async execute(interaction) {
        const packData = admin.getPacks();
        const specialShop = admin.getSpecialShop();

        const specialShopPackIds = new Set(
            (specialShop.items || []).map(item => item.packId)
        );

        const availablePacks = Object.entries(packData.packs || {})
            .filter(([id, pack]) =>
                !specialShopPackIds.has(id) &&
                pack.enabled === true &&
                Array.isArray(pack.odds) &&
                pack.odds.length > 0 &&
                Number.isSafeInteger(pack.price) &&
                pack.price >= 0 &&
                Number.isSafeInteger(pack.amount) &&
                pack.amount >= 1 &&
                pack.amount <= 20 &&
                typeof pack.name === 'string' &&
                pack.name.length > 0
            )
            .slice(0, 25)
            .map(([id, pack]) => ({ id, pack }));

        if (availablePacks.length === 0) {
            return interaction.reply({
                content: '🌼 There are no packs available in the shop right now!',
                ephemeral: true
            });
        }

        const menu = new StringSelectMenuBuilder()
            .setCustomId('shop_select_pack')
            .setPlaceholder('Choose a pack to purchase...')
            .addOptions(
                availablePacks.map(({ id, pack }) => ({
                    label: pack.name.slice(0, 100),
                    description:
                        `${pack.price.toLocaleString()} MossCoins • ${pack.amount} cards`,
                    value: id
                }))
            );

        const selectRow = new ActionRowBuilder()
            .addComponents(menu);

        const buyButton = new ButtonBuilder()
            .setCustomId('shop_buy_pack')
            .setLabel('Purchase Pack')
            .setEmoji('🪙')
            .setStyle(ButtonStyle.Success);

        const buttonRow = new ActionRowBuilder()
            .addComponents(buyButton);

        await interaction.reply({
            content:
                '🌼 **MOSSBOT CARD SHOP** 🌼\n\n' +
                'Choose a pack, then press **Purchase Pack**.\n\n' +
                '📦 Purchased packs are added to your **/inventory**.\n' +
                'You can purchase as many packs as you want!\n\n' +
                '⏳ This shop expires after 2 minutes.',
            components: [selectRow, buttonRow],
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        let selectedPackId = null;
        let purchaseInProgress = false;

        const collector = message.createMessageComponentCollector({
            time: 120000
        });

        collector.on('collect', async button => {
            if (button.user.id !== interaction.user.id) {
                return button.reply({
                    content: 'This shop belongs to someone else!',
                    ephemeral: true
                });
            }

            if (purchaseInProgress) {
                return button.reply({
                    content: 'Your purchase is already being processed!',
                    ephemeral: true
                });
            }

            if (button.customId === 'shop_select_pack') {
                selectedPackId = button.values[0];

                const selected = availablePacks.find(
                    item => item.id === selectedPackId
                );

                if (!selected) {
                    return button.reply({
                        content: 'That pack is no longer available.',
                        ephemeral: true
                    });
                }

                return button.update({
                    content:
                        '🌼 **MOSSBOT CARD SHOP** 🌼\n\n' +
                        `Selected: **${selected.pack.name}**\n` +
                        `Cards inside: **${selected.pack.amount}**\n` +
                        `Price: **${selected.pack.price.toLocaleString()} MossCoins**\n\n` +
                        'Press **Purchase Pack** when ready!\n' +
                        'Your unopened pack will be added to /inventory.',
                    components: [selectRow, buttonRow]
                });
            }

            if (button.customId !== 'shop_buy_pack') return;

            if (!selectedPackId) {
                return button.reply({
                    content: 'Please select a pack first!',
                    ephemeral: true
                });
            }

            purchaseInProgress = true;

            await button.deferUpdate();

            try {
                const currentData = admin.getPacks();
                const currentSpecialShop = admin.getSpecialShop();

                const currentPack = currentData.packs?.[selectedPackId];

                const isSpecialShopPack =
                    (currentSpecialShop.items || []).some(
                        item => item.packId === selectedPackId
                    );

                if (
                    !currentPack ||
                    isSpecialShopPack ||
                    currentPack.enabled !== true ||
                    !Array.isArray(currentPack.odds) ||
                    currentPack.odds.length === 0
                ) {
                    selectedPackId = null;

                    await message.edit({
                        content:
                            'That pack is no longer available. Please select another pack.',
                        components: [selectRow, buttonRow]
                    });

                    return;
                }

                if (
                    !Number.isSafeInteger(currentPack.price) ||
                    currentPack.price < 0 ||
                    !Number.isSafeInteger(currentPack.amount) ||
                    currentPack.amount < 1 ||
                    currentPack.amount > 20
                ) {
                    await message.edit({
                        content:
                            'That pack has invalid settings. Please contact an administrator.',
                        components: [selectRow, buttonRow]
                    });

                    return;
                }

                const user = economy.getUser(interaction.user.id);

                if (user.coins < currentPack.price) {
                    await message.edit({
                        content:
                            `❌ You need **${currentPack.price.toLocaleString()} MossCoins**!\n` +
                            `You currently have **${user.coins.toLocaleString()} MossCoins**.\n\n` +
                            'You can select another pack or try again later.',
                        components: [selectRow, buttonRow]
                    });

                    return;
                }

                const packInstance = packSystem.createPackInstance(
                    selectedPackId
                );

                packInventory.addPack(
                    interaction.user.id,
                    packInstance
                );

                economy.addCoins(
                    interaction.user.id,
                    -currentPack.price
                );

                const purchasedPackName = currentPack.name;
                const purchasedPackPrice = currentPack.price;

                selectedPackId = null;

                await interaction.channel.send({
                    content:
                        `📦 **${interaction.user.username}** purchased **${purchasedPackName}**!\n` +
                        `🪙 Spent: **${purchasedPackPrice.toLocaleString()} MossCoins**\n\n` +
                        'Their unopened pack is waiting in **/inventory**!'
                });

                await message.edit({
                    content:
                        `✅ You purchased **${purchasedPackName}**!\n` +
                        `🪙 Spent: **${purchasedPackPrice.toLocaleString()} MossCoins**\n\n` +
                        '📦 Your unopened pack has been added to **/inventory**!\n\n' +
                        '**Want another?** Select a pack below and purchase again!',
                    components: [selectRow, buttonRow]
                });

            } catch (error) {
                console.error('Shop purchase error:', error);

                await message.edit({
                    content:
                        '❌ Something went wrong while purchasing this pack.\n' +
                        'Please try again or contact an administrator.',
                    components: [selectRow, buttonRow]
                }).catch(() => {});

            } finally {
                purchaseInProgress = false;
            }
        });

        collector.on('end', async () => {
            await message.edit({
                content: '⏳ The Card Shop session has expired.',
                components: []
            }).catch(() => {});
        });
    }
};
