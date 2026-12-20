
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const admin = require('../utils/admin');

const GREEN = 0x78A878;

function isAdmin(interaction) {
    return interaction.memberPermissions?.has(
        PermissionFlagsBits.Administrator
    );
}

function button(id, label, style = ButtonStyle.Secondary) {
    return new ButtonBuilder()
        .setCustomId(id)
        .setLabel(label)
        .setStyle(style);
}

function row(...buttons) {
    return new ActionRowBuilder().addComponents(...buttons);
}

function dashboard() {
    return {
        embeds: [
            new EmbedBuilder()
                .setColor(GREEN)
                .setTitle('🌿 MossBot Admin Panel')
                .setDescription(
                    'Welcome to the administration dashboard!\n\n' +
                    'Choose a section to manage MossBot.\n\n' +
                    '🔒 This panel is private to you.'
                )
        ],
        components: [
            row(
                button('admin_section_economy', 'Economy', ButtonStyle.Primary),
                button('admin_section_cards', 'Cards', ButtonStyle.Primary),
                button('admin_section_packs', 'Packs', ButtonStyle.Primary)
            ),
            row(
                button('admin_section_odds', 'Odds'),
                button('admin_section_specialshop', 'Special Shop')
            )
        ]
    };
}

function section(sectionName) {
    const descriptions = {
        economy:
            'Manage player balances and collections.\n\n' +
            'Choose an operation below.',
        cards:
            'Manage the card database.\n\n' +
            'Create, edit and delete collectible cards.',
        packs:
            'Manage all standard and special packs.\n\n' +
            'Create packs, edit prices and quantities, and control availability.',
        odds:
            'Manage the probability of receiving individual cards.\n\n' +
            'Odds must total exactly 100%.',
        specialshop:
            'Manage the special card shop.\n\n' +
            'Control availability and card prices.'
    };

    const embeds = {
        economy: '💰 Economy Manager',
        cards: '🃏 Card Manager',
        packs: '📦 Pack Manager',
        odds: '🎲 Odds Manager',
        specialshop: '🛍️ Special Shop Manager'
    };

    let components = [];

    if (sectionName === 'economy') {
        components = [
            row(
                button('admin_action_givecoins', 'Give Coins'),
                button('admin_action_removecoins', 'Remove Coins')
            ),
            row(
                button('admin_action_setcoins', 'Set Balance'),
                button('admin_action_givecard', 'Give Card')
            ),
            row(
                button('admin_action_removecard', 'Remove Card')
            )
        ];
    }

    if (sectionName === 'cards') {
        components = [
            row(
                button('admin_action_createcard', 'Create Card', ButtonStyle.Success),
                button('admin_action_editcard', 'Edit Card')
            ),
            row(
                button('admin_action_deletecard', 'Delete Card', ButtonStyle.Danger)
            )
        ];
    }

    if (sectionName === 'packs') {
        components = [
            row(
                button('admin_action_createpack', 'Create Pack', ButtonStyle.Success),
                button('admin_action_editpack', 'Edit Pack')
            ),
            row(
                button('admin_action_deletepack', 'Delete Pack', ButtonStyle.Danger)
            )
        ];
    }

    if (sectionName === 'odds') {
        components = [
            row(
                button('admin_action_editodds', 'Edit Pack Odds', ButtonStyle.Primary)
            )
        ];
    }

    if (sectionName === 'specialshop') {
        components = [
            row(
                button('admin_action_toggle_shop', 'Enable / Disable Shop')
            ),
            row(
                button('admin_action_addshopitem', 'Add Shop Card', ButtonStyle.Success),
                button('admin_action_removeshopitem', 'Remove Shop Card')
            ),
            row(
                button('admin_action_editshopprice', 'Change Card Price')
            )
        ];
    }

    components.push(
        row(button('admin_back', 'Back to Dashboard'))
    );

    const embed = new EmbedBuilder()
        .setColor(GREEN)
        .setTitle(embeds[sectionName])
        .setDescription(descriptions[sectionName]);

    try {
        if (sectionName === 'cards') {
            const allCards = admin.getAllCards();

            embed.addFields({
                name: `Registered Cards (${allCards.length})`,
                value: allCards.slice(0, 15)
                    .map(card => `• ${card.displayName} — \`${card.id}\``)
                    .join('\n') || 'No cards registered.'
            });
        }

        if (sectionName === 'packs' || sectionName === 'odds') {
            const packs = admin.getPacks().packs;

            embed.addFields({
                name: 'Registered Packs',
                value: Object.entries(packs)
                    .map(([id, pack]) =>
                        `• **${pack.name}** (\`${id}\`)\n` +
                        `${pack.enabled ? 'Enabled' : 'Disabled'} · ` +
                        `${pack.price} MossCoins · ${pack.amount} cards`
                    )
                    .join('\n\n') || 'No packs registered.'
            });
        }

        if (sectionName === 'specialshop') {
            const shop = admin.getSpecialShop();

            embed.addFields({
                name: 'Shop Status',
                value: shop.enabled ? 'Enabled' : 'Disabled'
            });

            embed.addFields({
                name: 'Available Cards',
                value: shop.items.slice(0, 15)
                    .map(item =>
                        `• \`${item.cardId}\` — ${item.price} MossCoins`
                    )
                    .join('\n') || 'No cards listed.'
            });
        }
    } catch (error) {
        embed.addFields({
            name: 'Loading error',
            value: error.message.slice(0, 1000)
        });
    }

    return {
        embeds: [embed],
        components
    };
}

function makeInput(id, label, style = TextInputStyle.Short, required = true) {
    return new ActionRowBuilder().addComponents(
        new TextInputBuilder()
            .setCustomId(id)
            .setLabel(label)
            .setStyle(style)
            .setRequired(required)
            .setMaxLength(4000)
    );
}

function makeModal(action, title, fields) {
    const modal = new ModalBuilder()
        .setCustomId(`adminmodal_${action}`)
        .setTitle(title);

    modal.addComponents(...fields);
    return modal;
}

function getModal(action) {
    const short = (id, label, required = true) =>
        makeInput(id, label, TextInputStyle.Short, required);

    const paragraph = (id, label) =>
        makeInput(id, label, TextInputStyle.Paragraph);

    const modals = {
        givecoins: () => makeModal('givecoins', 'Give MossCoins', [
            short('userId', 'Discord user ID'),
            short('amount', 'Amount')
        ]),
        removecoins: () => makeModal('removecoins', 'Remove MossCoins', [
            short('userId', 'Discord user ID'),
            short('amount', 'Amount')
        ]),
        setcoins: () => makeModal('setcoins', 'Set Player Balance', [
            short('userId', 'Discord user ID'),
            short('amount', 'New balance')
        ]),
        givecard: () => makeModal('givecard', 'Give a Card', [
            short('userId', 'Discord user ID'),
            short('cardId', 'Card ID'),
            short('amount', 'Amount')
        ]),
        removecard: () => makeModal('removecard', 'Remove a Card', [
            short('userId', 'Discord user ID'),
            short('cardId', 'Card ID'),
            short('amount', 'Amount')
        ]),
        createcard: () => makeModal('createcard', 'Create a Card', [
            paragraph(
                'details',
                'Card JSON: name, displayName, category, edition, image'
            )
        ]),
        editcard: () => makeModal('editcard', 'Edit a Card', [
            short('cardId', 'Existing card ID'),
            paragraph('changes', 'JSON containing fields to change')
        ]),
        deletecard: () => makeModal('deletecard', 'Delete a Card', [
            short('cardId', 'Card ID')
        ]),
        createpack: () => makeModal('createpack', 'Create a Pack', [
            short('packId', 'New pack ID'),
            paragraph('details', 'JSON: name, price, amount')
        ]),
        editpack: () => makeModal('editpack', 'Edit a Pack', [
            short('packId', 'Pack ID'),
            paragraph('changes', 'JSON: name, price, amount, enabled')
        ]),
        deletepack: () => makeModal('deletepack', 'Delete a Pack', [
            short('packId', 'Pack ID')
        ]),
        editodds: () => makeModal('editodds', 'Edit Pack Odds', [
            short('packId', 'Pack ID'),
            paragraph(
                'odds',
                'JSON array: [{"cardId":"normal:blot","chance":100}]'
            )
        ]),
        toggle_shop: () => makeModal('toggle_shop', 'Change Shop Status', [
            short('enabled', 'Enter true or false')
        ]),
        addshopitem: () => makeModal('addshopitem', 'Add Special Shop Card', [
            short('cardId', 'Card ID'),
            short('price', 'Price in MossCoins')
        ]),
        removeshopitem: () => makeModal('removeshopitem', 'Remove Shop Card', [
            short('cardId', 'Card ID')
        ]),
        editshopprice: () => makeModal('editshopprice', 'Change Shop Price', [
            short('cardId', 'Card ID'),
            short('price', 'New price')
        ])
    };

    return modals[action]?.() || null;
}

function getText(interaction, id) {
    return interaction.fields.getTextInputValue(id).trim();
}

function getNumber(interaction, id, minimum = 0) {
    const value = Number(getText(interaction, id));

    if (!Number.isSafeInteger(value) || value < minimum) {
        throw new Error('Please enter a valid whole number.');
    }

    return value;
}

function getJSON(interaction, id) {
    try {
        return JSON.parse(getText(interaction, id));
    } catch {
        throw new Error('The JSON you entered is invalid.');
    }
}

async function handleModal(interaction) {
    if (!interaction.customId.startsWith('adminmodal_')) return false;

    if (!isAdmin(interaction)) {
        await interaction.reply({
            content: 'You need administrator permissions.',
            ephemeral: true
        });
        return true;
    }

    await interaction.deferReply({ ephemeral: true });

    const action = interaction.customId.replace('adminmodal_', '');

    try {
        let result = 'Operation completed successfully.';

        switch (action) {
            case 'givecoins':
                result = `New balance: ${admin.giveCoins(
                    getText(interaction, 'userId'),
                    getNumber(interaction, 'amount', 1)
                )} MossCoins`;
                break;

            case 'removecoins':
                result = `New balance: ${admin.removeCoins(
                    getText(interaction, 'userId'),
                    getNumber(interaction, 'amount', 1)
                )} MossCoins`;
                break;

            case 'setcoins':
                result = `New balance: ${admin.setCoins(
                    getText(interaction, 'userId'),
                    getNumber(interaction, 'amount')
                )} MossCoins`;
                break;

            case 'givecard':
                admin.giveCard(
                    getText(interaction, 'userId'),
                    getText(interaction, 'cardId'),
                    getNumber(interaction, 'amount', 1)
                );
                break;

            case 'removecard':
                admin.removePlayerCard(
                    getText(interaction, 'userId'),
                    getText(interaction, 'cardId'),
                    getNumber(interaction, 'amount', 1)
                );
                break;

            case 'createcard': {
                const details = getJSON(interaction, 'details');
                admin.createCard(details);
                result = `Created **${details.displayName || details.name}**.`;
                break;
            }

            case 'editcard':
                admin.editCard(
                    getText(interaction, 'cardId'),
                    getJSON(interaction, 'changes')
                );
                break;

            case 'deletecard':
                admin.deleteCard(getText(interaction, 'cardId'));
                break;

            case 'createpack': {
                const details = getJSON(interaction, 'details');
                const pack = admin.createPack(
                    getText(interaction, 'packId'),
                    details
                );
                result = `Created **${pack.name}**. It is disabled until configured.`;
                break;
            }

            case 'editpack':
                admin.editPack(
                    getText(interaction, 'packId'),
                    getJSON(interaction, 'changes')
                );
                break;

            case 'deletepack':
                admin.deletePack(getText(interaction, 'packId'));
                break;

            case 'editodds':
                admin.setPackOdds(
                    getText(interaction, 'packId'),
                    getJSON(interaction, 'odds')
                );
                break;

            case 'toggle_shop': {
                const value = getText(interaction, 'enabled').toLowerCase();

                if (!['true', 'false'].includes(value)) {
                    throw new Error('Enter true or false.');
                }

                admin.setSpecialShopEnabled(value === 'true');
                result = `Special shop ${value === 'true' ? 'enabled' : 'disabled'}.`;
                break;
            }

            case 'addshopitem':
                admin.addSpecialShopItem(
                    getText(interaction, 'cardId'),
                    getNumber(interaction, 'price')
                );
                break;

            case 'removeshopitem':
                admin.removeSpecialShopItem(getText(interaction, 'cardId'));
                break;

            case 'editshopprice':
                admin.editSpecialShopPrice(
                    getText(interaction, 'cardId'),
                    getNumber(interaction, 'price')
                );
                break;

            default:
                throw new Error('Unknown admin operation.');
        }

        await interaction.editReply(`✅ ${result}`);
    } catch (error) {
        console.error('Admin panel error:', error);

        await interaction.editReply(
            `❌ ${error.message || 'Something went wrong.'}`
        );
    }

    return true;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('admin')
        .setDescription('Open the MossBot administration panel.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    handleModal,

    async execute(interaction) {
        if (!isAdmin(interaction)) {
            return interaction.reply({
                content: 'You need administrator permissions.',
                ephemeral: true
            });
        }

        await interaction.reply({
            ...dashboard(),
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 15 * 60 * 1000,
            filter: i => i.user.id === interaction.user.id
        });

        collector.on('collect', async i => {
            if (!isAdmin(i)) {
                return i.reply({
                    content: 'You need administrator permissions.',
                    ephemeral: true
                });
            }

            if (i.customId === 'admin_back') {
                return i.update(dashboard());
            }

            if (i.customId.startsWith('admin_section_')) {
                const name = i.customId.replace('admin_section_', '');
                return i.update(section(name));
            }

            if (i.customId.startsWith('admin_action_')) {
                const action = i.customId.replace('admin_action_', '');
                const modal = getModal(action);

                if (!modal) {
                    return i.reply({
                        content: 'Unknown admin action.',
                        ephemeral: true
                    });
                }

                return i.showModal(modal);
            }
        });

        collector.on('end', async () => {
            try {
                await message.edit({ components: [] });
            } catch (error) {
                console.error('Could not close admin panel:', error);
            }
        });
    }
};
