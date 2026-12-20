
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    UserSelectMenuBuilder,
    StringSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    PermissionFlagsBits
} = require('discord.js');

const admin = require('../utils/admin');
const economy = require('../utils/economy');
const cards = require('../utils/cards');

const sessions = new Map();

function getSession(userId) {
    if (!sessions.has(userId)) {
        sessions.set(userId, {
            player: null,
            card: null,
            pack: null
        });
    }

    return sessions.get(userId);
}

function isAdmin(interaction) {
    return interaction.memberPermissions?.has(
        PermissionFlagsBits.Administrator
    );
}

function makeButton(id, label, style = ButtonStyle.Secondary) {
    return new ButtonBuilder()
        .setCustomId(id)
        .setLabel(label)
        .setStyle(style);
}

function dashboard() {
    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle('🌿 MossBot Admin Panel')
        .setDescription(
            'Welcome to the administration dashboard!\n\n' +
            'Choose a section to manage MossBot.\n\n' +
            '🔒 Only administrators can use this panel.'
        );

    return {
        embeds: [embed],
        components: [
            new ActionRowBuilder().addComponents(
                makeButton('admin:economy', 'Economy', ButtonStyle.Primary),
                makeButton('admin:cards', 'Cards', ButtonStyle.Primary),
                makeButton('admin:packs', 'Packs', ButtonStyle.Primary)
            ),
            new ActionRowBuilder().addComponents(
                makeButton('admin:odds', 'Odds'),
                makeButton('admin:shop', 'Special Shop')
            )
        ]
    };
}

function sectionEmbed(title, description) {
    return new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle(`🌿 ${title}`)
        .setDescription(description);
}

function backButton() {
    return new ActionRowBuilder().addComponents(
        makeButton('admin:home', 'Back to Dashboard')
    );
}

function modalInput(id, label, value = '', style = TextInputStyle.Short) {
    const input = new TextInputBuilder()
        .setCustomId(id)
        .setLabel(label)
        .setStyle(style)
        .setRequired(true);

    if (value !== undefined && value !== null) {
        input.setValue(String(value).slice(0, 4000));
    }

    return new ActionRowBuilder().addComponents(input);
}

function makeModal(id, title, inputs) {
    return new ModalBuilder()
        .setCustomId(id)
        .setTitle(title)
        .addComponents(...inputs);
}

function getPlayerName(guild, userId) {
    const member = guild.members.cache.get(userId);

    return member?.displayName || `Unknown player`;
}

function getCardLabel(card) {
    return `${card.displayName} [${card.category}]`;
}

function cardSelectRow(userId) {
    const allCards = admin.getAllCards();

    const options = allCards.slice(0, 25).map(card => ({
        label: card.displayName.slice(0, 100),
        description: `${card.category} • ${card.id}`.slice(0, 100),
        value: card.id
    }));

    if (!options.length) return [];

    return [
        new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
                .setCustomId('admin:selectcard')
                .setPlaceholder('Choose a card')
                .addOptions(options)
        )
    ];
}

function packSelectRow() {
    const packs = admin.getPacks().packs || {};
    const options = Object.entries(packs).slice(0, 25).map(([id, pack]) => ({
        label: String(pack.name).slice(0, 100),
        description: `ID: ${id}`.slice(0, 100),
        value: id
    }));

    if (!options.length) return [];

    return [
        new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
                .setCustomId('admin:selectpack')
                .setPlaceholder('Choose a pack')
                .addOptions(options)
        )
    ];
}

function playerSelectRow() {
    return new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder()
            .setCustomId('admin:selectplayer')
            .setPlaceholder('Choose a Discord player')
            .setMinValues(1)
            .setMaxValues(1)
    );
}

async function showSection(interaction, section) {
    const session = getSession(interaction.user.id);

    if (section === 'economy') {
        const playerText = session.player
            ? `**Selected player:** ${getPlayerName(interaction.guild, session.player)}`
            : 'No player selected yet.';

        return interaction.update({
            embeds: [
                sectionEmbed(
                    'Economy Manager',
                    `${playerText}\n\nChoose a player, then choose an action.`
                )
            ],
            components: [
                playerSelectRow(),
                new ActionRowBuilder().addComponents(
                    makeButton('admin:coins:give', 'Give Coins', ButtonStyle.Success),
                    makeButton('admin:coins:remove', 'Remove Coins', ButtonStyle.Danger),
                    makeButton('admin:coins:set', 'Set Balance')
                ),
                backButton()
            ]
        });
    }

    if (section === 'cards') {
        const selected = session.card
            ? admin.getAllCards().find(card => card.id === session.card)
            : null;

        return interaction.update({
            embeds: [
                sectionEmbed(
                    'Card Manager',
                    'Create, edit and delete cards.\n\n' +
                    `**Selected card:** ${selected ? getCardLabel(selected) : 'None'}\n\n` +
                    'Card lists show up to 25 entries at a time.'
                )
            ],
            components: [
                new ActionRowBuilder().addComponents(
                    makeButton('admin:card:create', 'Create Card', ButtonStyle.Success),
                    makeButton('admin:card:edit', 'Edit Selected'),
                    makeButton('admin:card:delete', 'Delete Selected', ButtonStyle.Danger)
                ),
                ...cardSelectRow(interaction.user.id),
                backButton()
            ]
        });
    }

    if (section === 'packs' || section === 'odds') {
        const packs = admin.getPacks().packs || {};
        const selected = session.pack ? packs[session.pack] : null;

        const description =
            `**Selected pack:** ${selected ? selected.name : 'None'}\n\n` +
            Object.entries(packs).map(([id, pack]) =>
                `• **${pack.name}** — ${pack.price} MossCoins, ${pack.amount} cards, ${pack.enabled ? 'Enabled' : 'Disabled'}\nID: \`${id}\``
            ).join('\n');

        const actions = section === 'packs'
            ? new ActionRowBuilder().addComponents(
                makeButton('admin:pack:create', 'Create Pack', ButtonStyle.Success),
                makeButton('admin:pack:edit', 'Edit Selected'),
                makeButton('admin:pack:delete', 'Delete Selected', ButtonStyle.Danger)
            )
            : new ActionRowBuilder().addComponents(
                makeButton('admin:odds:edit', 'Edit Selected Pack Odds', ButtonStyle.Primary)
            );

        return interaction.update({
            embeds: [
                sectionEmbed(
                    section === 'packs' ? 'Pack Manager' : 'Odds Manager',
                    description || 'No packs have been created.'
                )
            ],
            components: [
                ...packSelectRow(),
                actions,
                backButton()
            ]
        });
    }

    if (section === 'shop') {
        const shop = admin.getSpecialShop();

        return interaction.update({
            embeds: [
                sectionEmbed(
                    'Special Shop Manager',
                    `**Status:** ${shop.enabled ? 'Enabled' : 'Disabled'}\n\n` +
                    (shop.items.length
                        ? shop.items.map(item => {
                            const card = cards.getCardById(item.cardId);
                            return `• ${card?.displayName || item.cardId} — ${item.price} MossCoins`;
                        }).join('\n')
                        : 'No cards are currently listed.')
                )
            ],
            components: [
                new ActionRowBuilder().addComponents(
                    makeButton(
                        'admin:shop:toggle',
                        shop.enabled ? 'Disable Shop' : 'Enable Shop',
                        shop.enabled ? ButtonStyle.Danger : ButtonStyle.Success
                    ),
                    makeButton('admin:shop:add', 'Add Selected Card'),
                    makeButton('admin:shop:remove', 'Remove Selected Card')
                ),
                ...cardSelectRow(interaction.user.id),
                backButton()
            ]
        });
    }
}

async function handleButton(interaction) {
    const session = getSession(interaction.user.id);
    const id = interaction.customId;

    if (id === 'admin:home') {
        return interaction.update(dashboard());
    }

    if (['admin:economy', 'admin:cards', 'admin:packs', 'admin:odds', 'admin:shop'].includes(id)) {
        const section = id.split(':')[1];
        return showSection(interaction, section);
    }

    if (id.startsWith('admin:coins:')) {
        if (!session.player) {
            return interaction.reply({
                content: 'Choose a player first.',
                ephemeral: true
            });
        }

        const action = id.split(':')[2];
        const modal = makeModal(
            `adminmodal:coins:${action}`,
            `${action.toUpperCase()} MossCoins`,
            [
                modalInput('amount', 'Amount of MossCoins', '100')
            ]
        );

        return interaction.showModal(modal);
    }

    if (id === 'admin:card:create') {
        return interaction.showModal(
            makeModal('adminmodal:card:create', 'Create a Card', [
                modalInput('name', 'Card name'),
                modalInput('displayName', 'Display name'),
                modalInput('category', 'Category: normal, mains, lethals or special'),
                modalInput('edition', 'Edition (e.g. standard or fullart)')
            ])
        );
    }

    if (id === 'admin:card:edit') {
        const card = cards.getCardById(session.card);

        if (!card) {
            return interaction.reply({
                content: 'Select a card first.',
                ephemeral: true
            });
        }

        return interaction.showModal(
            makeModal('adminmodal:card:edit', 'Edit Card', [
                modalInput('name', 'Card name', card.name),
                modalInput('displayName', 'Display name', card.displayName),
                modalInput('category', 'Category', card.category),
                modalInput('edition', 'Edition', card.edition),
                modalInput('image', 'Image path', card.image)
            ])
        );
    }

    if (id === 'admin:card:delete') {
        if (!session.card) {
            return interaction.reply({
                content: 'Select a card first.',
                ephemeral: true
            });
        }

        try {
            admin.deleteCard(session.card);
            session.card = null;

            return interaction.reply({
                content: 'Card deleted successfully.',
                ephemeral: true
            });
        } catch (error) {
            return interaction.reply({
                content: error.message,
                ephemeral: true
            });
        }
    }

    if (id === 'admin:pack:create') {
        return interaction.showModal(
            makeModal('adminmodal:pack:create', 'Create Pack', [
                modalInput('id', 'Pack ID (letters, numbers, _ or -)'),
                modalInput('name', 'Pack display name'),
                modalInput('price', 'Price in MossCoins', '0'),
                modalInput('amount', 'Cards per opening', '1')
            ])
        );
    }

    if (id === 'admin:pack:edit') {
        const pack = admin.getPacks().packs[session.pack];

        if (!pack) {
            return interaction.reply({
                content: 'Select a pack first.',
                ephemeral: true
            });
        }

        return interaction.showModal(
            makeModal('adminmodal:pack:edit', 'Edit Pack', [
                modalInput('name', 'Pack name', pack.name),
                modalInput('price', 'Price', pack.price),
                modalInput('amount', 'Cards per opening', pack.amount),
                modalInput('enabled', 'Enabled? Type true or false', pack.enabled)
            ])
        );
    }

    if (id === 'admin:pack:delete') {
        if (!session.pack) {
            return interaction.reply({
                content: 'Select a pack first.',
                ephemeral: true
            });
        }

        try {
            admin.deletePack(session.pack);
            session.pack = null;

            return interaction.reply({
                content: 'Pack deleted.',
                ephemeral: true
            });
        } catch (error) {
            return interaction.reply({
                content: error.message,
                ephemeral: true
            });
        }
    }

    if (id === 'admin:odds:edit') {
        const pack = admin.getPacks().packs[session.pack];

        if (!pack) {
            return interaction.reply({
                content: 'Select a pack first.',
                ephemeral: true
            });
        }

        const cardList = admin.getAllCards()
            .map(card => `${card.id} = ${card.displayName}`)
            .join('\n');

        const currentOdds = (pack.odds || []).map(entry =>
            `${entry.cardId || `category:${entry.category}`}=${entry.chance}`
        ).join('\n');

        return interaction.showModal(
            makeModal('adminmodal:odds:edit', 'Edit Pack Odds', [
                modalInput(
                    'entries',
                    'One entry per line: cardId=chance',
                    currentOdds,
                    TextInputStyle.Paragraph
                )
            ])
        );
    }

    if (id === 'admin:shop:toggle') {
        const enabled = !admin.getSpecialShop().enabled;
        admin.setSpecialShopEnabled(enabled);

        return interaction.reply({
            content: `Special Shop ${enabled ? 'enabled' : 'disabled'}.`,
            ephemeral: true
        });
    }

    if (id === 'admin:shop:add') {
        if (!session.card) {
            return interaction.reply({
                content: 'Select a card first.',
                ephemeral: true
            });
        }

        return interaction.showModal(
            makeModal('adminmodal:shop:add', 'Add Special Shop Card', [
                modalInput('price', 'Price in MossCoins', '1000')
            ])
        );
    }

    if (id === 'admin:shop:remove') {
        if (!session.card) {
            return interaction.reply({
                content: 'Select a card first.',
                ephemeral: true
            });
        }

        try {
            admin.removeSpecialShopItem(session.card);

            return interaction.reply({
                content: 'Card removed from Special Shop.',
                ephemeral: true
            });
        } catch (error) {
            return interaction.reply({
                content: error.message,
                ephemeral: true
            });
        }
    }
}

async function handleModal(interaction) {
    if (!isAdmin(interaction)) {
        return interaction.reply({
            content: 'Administrator permissions required.',
            ephemeral: true
        });
    }

    const session = getSession(interaction.user.id);
    const id = interaction.customId;

    const value = field => interaction.fields.getTextInputValue(field).trim();

    try {
        if (id.startsWith('adminmodal:coins:')) {
            if (!session.player) {
                throw new Error('Choose a player again.');
            }

            const action = id.split(':')[2];
            const amount = Number(value('amount'));

            if (!Number.isSafeInteger(amount) || amount < 0) {
                throw new Error('Enter a valid whole number.');
            }

            if (action === 'give') admin.giveCoins(session.player, amount);
            if (action === 'remove') admin.removeCoins(session.player, amount);
            if (action === 'set') admin.setCoins(session.player, amount);

            const user = await interaction.client.users.fetch(session.player);

            return interaction.reply({
                content: `Updated **${user.username}**'s MossCoin balance.`,
                ephemeral: true
            });
        }

        if (id === 'adminmodal:card:create') {
            const card = admin.createCard({
                name: value('name'),
                displayName: value('displayName'),
                category: value('category').toLowerCase(),
                edition: value('edition'),
                image: null
            });

            session.card = card.id;

            return interaction.reply({
                content: `Created **${card.displayName}**. It will use its category placeholder until artwork is uploaded.`,
                ephemeral: true
            });
        }

        if (id === 'adminmodal:card:edit') {
            if (!session.card) throw new Error('Select a card again.');

            admin.editCard(session.card, {
                name: value('name'),
                displayName: value('displayName'),
                category: value('category').toLowerCase(),
                edition: value('edition'),
                image: value('image')
            });

            return interaction.reply({
                content: 'Card updated successfully.',
                ephemeral: true
            });
        }

        if (id === 'adminmodal:pack:create') {
            const pack = admin.createPack(value('id'), {
                name: value('name'),
                price: Number(value('price')),
                amount: Number(value('amount'))
            });

            session.pack = value('id');

            return interaction.reply({
                content: `Created pack **${pack.name}**. It starts disabled until you enable it.`,
                ephemeral: true
            });
        }

        if (id === 'adminmodal:pack:edit') {
            if (!session.pack) throw new Error('Select a pack again.');

            const enabledText = value('enabled').toLowerCase();

            if (!['true', 'false'].includes(enabledText)) {
                throw new Error('Enabled must be true or false.');
            }

            admin.editPack(session.pack, {
                name: value('name'),
                price: Number(value('price')),
                amount: Number(value('amount')),
                enabled: enabledText === 'true'
            });

            return interaction.reply({
                content: 'Pack updated successfully.',
                ephemeral: true
            });
        }

        if (id === 'adminmodal:odds:edit') {
            if (!session.pack) throw new Error('Select a pack again.');

            const entries = value('entries')
                .split('\n')
                .map(line => line.trim())
                .filter(Boolean)
                .map(line => {
                    const separator = line.lastIndexOf('=');

                    if (separator === -1) {
                        throw new Error(`Invalid odds line: ${line}`);
                    }

                    const key = line.slice(0, separator).trim();
                    const chance = Number(line.slice(separator + 1).trim());

                    if (key.startsWith('category:')) {
                        return {
                            category: key.slice(9),
                            chance
                        };
                    }

                    return {
                        cardId: key,
                        chance
                    };
                });

            admin.setPackOdds(session.pack, entries);

            return interaction.reply({
                content: 'Pack odds saved successfully. The total must equal 100%.',
                ephemeral: true
            });
        }

        if (id === 'adminmodal:shop:add') {
            if (!session.card) throw new Error('Select a card again.');

            admin.addSpecialShopItem(
                session.card,
                Number(value('price'))
            );

            return interaction.reply({
                content: 'Card added to the Special Shop.',
                ephemeral: true
            });
        }

        return interaction.reply({
            content: 'Unknown admin form.',
            ephemeral: true
        });

    } catch (error) {
        console.error('Admin panel error:', error);

        return interaction.reply({
            content: `❌ ${error.message}`,
            ephemeral: true
        });
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('admin')
        .setDescription('Open the MossBot administration panel.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        if (!isAdmin(interaction)) {
            return interaction.reply({
                content: 'You need administrator permissions.',
                ephemeral: true
            });
        }

        getSession(interaction.user.id);

        await interaction.reply({
            ...dashboard(),
            ephemeral: true
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 10 * 60 * 1000,
            filter: component =>
                component.user.id === interaction.user.id &&
                component.customId.startsWith('admin:')
        });

        collector.on('collect', async component => {
            try {
                if (!isAdmin(component)) {
                    return component.reply({
                        content: 'Administrator permissions required.',
                        ephemeral: true
                    });
                }

                if (component.isUserSelectMenu()) {
                    const session = getSession(component.user.id);
                    session.player = component.values[0];

                    const user = await component.client.users.fetch(session.player);

                    return component.update({
                        embeds: [
                            sectionEmbed(
                                'Economy Manager',
                                `**Selected player:** ${user.username}\n\nChoose an action.`
                            )
                        ],
                        components: [
                            playerSelectRow(),
                            new ActionRowBuilder().addComponents(
                                makeButton('admin:coins:give', 'Give Coins', ButtonStyle.Success),
                                makeButton('admin:coins:remove', 'Remove Coins', ButtonStyle.Danger),
                                makeButton('admin:coins:set', 'Set Balance')
                            ),
                            backButton()
                        ]
                    });
                }

                if (component.isStringSelectMenu()) {
                    const session = getSession(component.user.id);

                    if (component.customId === 'admin:selectcard') {
                        session.card = component.values[0];
                    }

                    if (component.customId === 'admin:selectpack') {
                        session.pack = component.values[0];
                    }

                    return component.deferUpdate();
                }

                if (component.isButton()) {
                    return handleButton(component);
                }

            } catch (error) {
                console.error('Admin component error:', error);

                if (!component.replied && !component.deferred) {
                    await component.reply({
                        content: `❌ ${error.message}`,
                        ephemeral: true
                    }).catch(() => {});
                }
            }
        });

        collector.on('end', () => {
            sessions.delete(interaction.user.id);

            message.edit({
                components: []
            }).catch(() => {});
        });
    },

    handleModal
};
