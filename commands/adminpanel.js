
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
const announcements = require('../utils/announcements');
const dailyshop = require('../utils/dailyshop');
const cards = require('../utils/cards');
const weekly = require('../utils/weeklyrewards');
const gifts = require('../utils/gifts');
const categories = require('../utils/categories');

const GREEN = 0x78A878;
const BLUE = 0x3977D5;
const PURPLE = 0x9665C9;
const YELLOW = 0xD6A62C;
const RED = 0xD54444;
const PAGE_SIZE = 15;

function isAdmin(interaction) {
    return interaction.memberPermissions?.has(
        PermissionFlagsBits.Administrator
    );
}

function button(id, label, style = ButtonStyle.Secondary, disabled = false) {
    return new ButtonBuilder()
        .setCustomId(id)
        .setLabel(label)
        .setStyle(style)
        .setDisabled(disabled);
}

function row(...buttons) {
    return new ActionRowBuilder().addComponents(...buttons);
}

function safeJSON(value) {
    return JSON.stringify(value, null, 2);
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
                .addFields({
                    name: 'Section colours',
                    value:
                        '🟩 Shops · 🟦 Cards · 🟪 Packs · 🟨 Economy\n' +
                        '🟥 Destructive actions · ⬜ Navigation'
                })
        ],
        components: [
            row(
                button('admin_section_economy', 'Economy', ButtonStyle.Success),
                button('admin_section_cards', 'Cards', ButtonStyle.Primary),
                button('admin_section_packs', 'Packs', ButtonStyle.Primary)
            ),
            row(
                button('admin_section_odds', 'Odds', ButtonStyle.Primary),
                button('admin_section_specialshop', 'Special Shop', ButtonStyle.Success),
                button('admin_section_cardshop', 'Card Shop', ButtonStyle.Success)
            ),
            row(
                button('admin_section_announcements', 'Announcements'),
                button('admin_section_dailyshop', 'Daily Shop', ButtonStyle.Success),
                button('admin_section_weekly', 'Weekly Rewards')
            ),
            row(
                button('admin_section_gifts', 'Gift Manager', ButtonStyle.Success),
                button('admin_section_categories', 'Categories', ButtonStyle.Primary)
            )
        ]
    };
}

function categoryDescription() {
    const allCategories = categories.getCategories();

    const lines = allCategories.map(category =>
        `${category.emoji || '🎴'} **${category.name}** (\`${category.id}\`)\n` +
        `Binder: \`${category.binderSection}\` · ` +
        `Base price: ${Number(category.basePrice).toLocaleString('en-GB')} MossCoins · ` +
        `Colour: \`${category.colour}\``
    );

    return {
        lines,
        allCategories
    };
}

function section(sectionName, page = 0, guildId = null) {
    const descriptions = {
        economy: 'Manage player balances and collections. User fields accept a Discord username, server display name, mention or user ID.',
        cards: 'Manage the card database. Create, edit and delete collectible cards.',
        packs: 'Manage standard and special packs. Create packs, edit prices and quantities, and control availability.',
        odds: 'Manage the probability of receiving individual cards. Odds must total exactly 100%.',
        specialshop: 'Manage the Special Shop. Adding a new pack automatically announces it across configured servers.',
        cardshop: 'Manage cards available for purchase. Set base prices, view market values and global supply.',
        announcements: 'Manage this server’s announcement channel, send local or global announcements, or send a normal message as MossBot.',
        dailyshop: 'View today’s six cards, prices and remaining stock. You can also refresh and announce the shop.',
        weekly: 'Customise the reward available for each day of the week.',
        gifts: 'Create and manage gift templates. Gifts can contain multiple cards, packs and MossCoins.',
        categories: 'Create and manage collectible categories, including their names, colours, emojis, Binder sections and base prices.'
    };

    const titles = {
        economy: '💰 Economy Manager',
        cards: '🃏 Card Manager',
        packs: '📦 Pack Manager',
        odds: '🎲 Odds Manager',
        specialshop: '🛍️ Special Shop Manager',
        cardshop: '💳 Card Shop Manager',
        announcements: '📢 Announcements Manager',
        dailyshop: '🌿 Daily Shop Manager',
        weekly: '🎁 Weekly Rewards Manager',
        gifts: '🎁 Gift Manager',
        categories: '🗂️ Toon Category Manager'
    };

    const colours = {
        economy: YELLOW,
        cards: BLUE,
        packs: PURPLE,
        odds: PURPLE,
        specialshop: GREEN,
        cardshop: GREEN,
        announcements: GREEN,
        dailyshop: GREEN,
        weekly: YELLOW,
        gifts: GREEN,
        categories: BLUE
    };

    const embed = new EmbedBuilder()
        .setColor(colours[sectionName] || GREEN)
        .setTitle(titles[sectionName] || 'MossBot Admin Panel')
        .setDescription(descriptions[sectionName] || 'Choose an operation.');

    let components = [];

    if (sectionName === 'categories') {
        try {
            const { lines, allCategories } = categoryDescription();

            embed.addFields({
                name: `Registered Categories (${allCategories.length})`,
                value: lines.join('\n\n').slice(0, 1024) || 'No categories found.'
            });

            embed.addFields({
                name: 'Category field guide',
                value:
                    '`id`: Unique internal identifier. Keep it unchanged after creation.\n' +
                    '`name`: User-facing display name. This can be edited.\n' +
                    '`colour`: Six-digit hex colour, such as `#78A878`.\n' +
                    '`emoji`: Emoji shown beside the category.\n' +
                    '`binderSection`: Binder section ID, such as `normal`, `mains`, `lethals` or `special`.\n' +
                    '`basePrice`: Positive whole-number starting price in MossCoins.'
            });

            embed.addFields({
                name: 'Editing categories',
                value:
                    'Use Edit Category and enter the existing category ID. ' +
                    'The prefilled JSON contains its current values. Change only the fields you want to update. ' +
                    'Category IDs cannot be changed because cards and pack odds may reference them.'
            });

            components = [
                row(
                    button('admin_action_createcategory', 'Create Category', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_editcategory', 'Edit Category', ButtonStyle.Primary),
                    button('admin_action_deletecategory', 'Delete Category', ButtonStyle.Danger)
                )
            ];
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'economy') {
        components = [
            row(
                button('admin_action_givecoins', 'Give Coins', ButtonStyle.Success),
                button('admin_action_removecoins', 'Remove Coins', ButtonStyle.Danger)
            ),
            row(
                button('admin_action_setcoins', 'Set Balance', ButtonStyle.Success),
                button('admin_action_givecard', 'Give Card', ButtonStyle.Primary)
            ),
            row(
                button('admin_action_removecard', 'Remove Card', ButtonStyle.Danger)
            )
        ];
    }

    if (sectionName === 'cards') {
        const allCards = admin.getAllCards();
        const totalPages = Math.max(1, Math.ceil(allCards.length / PAGE_SIZE));

        page = Math.max(0, Math.min(page, totalPages - 1));

        const pageCards = allCards.slice(
            page * PAGE_SIZE,
            page * PAGE_SIZE + PAGE_SIZE
        );

        embed.addFields({
            name: `Registered Cards (${allCards.length})`,
            value: pageCards.length
                ? pageCards.map(card =>
                    `• **${card.displayName || card.name}** — \`${card.id}\` · \`${card.category}\``
                ).join('\n').slice(0, 1024)
                : 'No cards registered.'
        });

        embed.addFields({
            name: 'Card JSON fields',
            value:
                '`name`: Internal card name.\n' +
                '`displayName`: Name shown to players.\n' +
                '`category`: Existing category ID.\n' +
                '`edition`: Edition label, such as `standard` or `fullart`.\n' +
                '`image`: Image path relative to the cards folder.\n' +
                'The card ID is generated from its category and name when created.'
        });

        embed.addFields({
            name: 'Page',
            value: `${page + 1} of ${totalPages}`
        });

        components = [
            row(
                button('admin_action_createcard', 'Create Card', ButtonStyle.Success),
                button('admin_action_editcard', 'Edit Card', ButtonStyle.Primary)
            ),
            row(
                button('admin_action_deletecard', 'Delete Card', ButtonStyle.Danger)
            ),
            row(
                button('admin_cards_previous', 'Previous Page', ButtonStyle.Secondary, page === 0),
                button('admin_cards_next', 'Next Page', ButtonStyle.Secondary, page >= totalPages - 1)
            )
        ];
    }

    if (sectionName === 'packs') {
        components = [
            row(
                button('admin_action_createpack', 'Create Pack', ButtonStyle.Success),
                button('admin_action_editpack', 'Edit Pack', ButtonStyle.Primary)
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
        try {
            const shop = admin.getSpecialShop();
            const packs = admin.getPacks().packs;

            const listedPacks = (shop.items || [])
                .map(item => {
                    const pack = packs[item.packId];
                    if (!pack) return null;

                    return (
                        `• **${pack.name}** (\`${item.packId}\`) — ` +
                        `${Number(item.price).toLocaleString('en-GB')} MossCoins`
                    );
                })
                .filter(Boolean);

            embed.addFields(
                {
                    name: 'Shop Status',
                    value: shop.enabled ? '🟢 Enabled' : '🔴 Disabled',
                    inline: true
                },
                {
                    name: 'Available Packs',
                    value: listedPacks.join('\n').slice(0, 1024) || 'No packs listed.'
                }
            );

            components = [
                row(
                    button('admin_action_toggle_shop', 'Enable / Disable Shop', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_addshoppack', 'Add Shop Pack', ButtonStyle.Success),
                    button('admin_action_removeshoppack', 'Remove Shop Pack', ButtonStyle.Danger)
                ),
                row(
                    button('admin_action_editshoppackprice', 'Change Pack Price', ButtonStyle.Primary)
                )
            ];
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'cardshop') {
        try {
            const shop = admin.getCardShop();
            const listings = shop.listings || [];
            const allCategories = categories.getCategories();

            const totalPages = Math.max(1, Math.ceil(listings.length / PAGE_SIZE));
            page = Math.max(0, Math.min(page, totalPages - 1));

            const pageListings = listings.slice(
                page * PAGE_SIZE,
                page * PAGE_SIZE + PAGE_SIZE
            );

            embed.addFields(
                {
                    name: 'Shop Status',
                    value: shop.enabled ? '🟢 Enabled' : '🔴 Disabled',
                    inline: true
                },
                {
                    name: 'Listed Cards',
                    value: String(listings.length),
                    inline: true
                }
            );

            const listingText = pageListings.map(item => {
                const card = item.card || {};
                const name = card.displayName || card.name || item.cardId;

                return (
                    `• **${name}** (\`${card.category || 'unknown'}\`)\n` +
                    `Base: ${Number(item.basePrice).toLocaleString('en-GB')} · ` +
                    `Current: **${Number(item.marketValue).toLocaleString('en-GB')}** MossCoins\n` +
                    `Global copies: ${Number(item.supply).toLocaleString('en-GB')}`
                );
            }).join('\n\n');

            embed.addFields({
                name: 'Listed Cards',
                value: listingText.slice(0, 1024) || 'No cards have been added to the Card Shop.'
            });

            embed.addFields({
                name: 'Category Base Prices',
                value: allCategories.map(category =>
                    `${category.emoji || '🎴'} **${category.name}:** ` +
                    `${Number(category.basePrice).toLocaleString('en-GB')} MossCoins`
                ).join('\n').slice(0, 1024) || 'No categories configured.'
            });

            embed.addFields({
                name: 'How pricing works',
                value:
                    'Each category has a minimum base price. ' +
                    'The market value adjusts according to global card supply. ' +
                    'Category prices are managed in the Categories section.'
            });

            embed.addFields({
                name: 'Page',
                value: `${page + 1} of ${totalPages}`
            });

            components = [
                row(
                    button('admin_action_toggle_cardshop', 'Enable / Disable Shop', ButtonStyle.Success),
                    button('admin_action_addcardshop', 'Add Card', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_editcardshopprice', 'Change Card Price', ButtonStyle.Primary),
                    button('admin_action_removecardshop', 'Remove Card', ButtonStyle.Danger)
                ),
                row(
                    button('admin_cardshop_previous', 'Previous Page', ButtonStyle.Secondary, page === 0),
                    button('admin_cardshop_next', 'Next Page', ButtonStyle.Secondary, page >= totalPages - 1)
                )
            ];
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'gifts') {
        try {
            const allGifts = gifts.getGifts();
            const totalPages = Math.max(1, Math.ceil(allGifts.length / PAGE_SIZE));

            page = Math.max(0, Math.min(page, totalPages - 1));

            const pageGifts = allGifts.slice(
                page * PAGE_SIZE,
                page * PAGE_SIZE + PAGE_SIZE
            );

            const giftText = pageGifts.map(gift => {
                const contents = gift.contents || {};

                const cardCount = (contents.cards || []).reduce(
                    (total, item) => total + Number(item.amount || 0),
                    0
                );

                const packCount = (contents.packs || []).reduce(
                    (total, item) => total + Number(item.amount || 0),
                    0
                );

                return (
                    `**${gift.name}**\n` +
                    `ID: \`${gift.id}\`\n` +
                    `Cards: ${cardCount} · Packs: ${packCount} · ` +
                    `MossCoins: ${Number(contents.coins || 0).toLocaleString('en-GB')}`
                );
            }).join('\n\n');

            embed.addFields(
                {
                    name: `Saved Gift Templates (${allGifts.length})`,
                    value: giftText.slice(0, 1024) || 'No gift templates created yet.'
                },
                {
                    name: 'Page',
                    value: `${page + 1} of ${totalPages}`
                }
            );

            const recentDeliveries = gifts.getDeliveries().slice(-5).reverse();

            embed.addFields({
                name: 'Recent Gift Deliveries',
                value: recentDeliveries.length
                    ? recentDeliveries.map(delivery =>
                        `• \`${delivery.id}\` — **${delivery.status}** ` +
                        `(${delivery.deliveredUserIds?.length || 0}/` +
                        `${delivery.recipients?.length || 0} delivered)`
                    ).join('\n').slice(0, 1024)
                    : 'No gift deliveries yet.'
            });

            embed.addFields({
                name: 'Gift contents JSON',
                value:
                    '`cards`: Array of `{ "cardId": "category:name", "amount": 1 }`.\n' +
                    '`packs`: Array of `{ "packId": "pack_id", "amount": 1 }`.\n' +
                    '`coins`: Whole-number MossCoins amount.'
            });

            components = [
                row(
                    button('admin_action_creategift', 'Create Gift', ButtonStyle.Success),
                    button('admin_action_editgift', 'Edit Gift', ButtonStyle.Primary),
                    button('admin_action_deletegift', 'Delete Gift', ButtonStyle.Danger)
                ),
                row(
                    button('admin_action_sendgiftuser', 'Send to Player', ButtonStyle.Success),
                    button('admin_action_sendgiftserver', 'Send to Server', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_sendgiftglobal', 'Send to Everyone', ButtonStyle.Primary),
                    button('admin_action_retrygiftdelivery', 'Retry Delivery')
                ),
                row(
                    button('admin_gifts_previous', 'Previous Page', ButtonStyle.Secondary, page === 0),
                    button('admin_gifts_next', 'Next Page', ButtonStyle.Secondary, page >= totalPages - 1)
                )
            ];
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'announcements') {
        try {
            const channelId = guildId
                ? announcements.getChannel(guildId)
                : null;

            embed.addFields({
                name: 'Announcement Channel for This Server',
                value: channelId
                    ? `<#${channelId}> (\`${channelId}\`)`
                    : '⚠️ No announcement channel configured for this server.'
            });

            components = [
                row(
                    button('admin_action_setannouncementchannel', 'Set Announcement Channel', ButtonStyle.Primary)
                ),
                row(
                    button('admin_action_sendannouncement', 'Send Custom Announcement', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_sendglobalannouncement', 'Send Global Announcement', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_sendbotmessage', 'Send Message as MossBot', ButtonStyle.Primary)
                )
            ];
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'dailyshop') {
        try {
            const shop = dailyshop.getShop();

            const itemText = shop.items.map((item, index) => {
                const card = cards.getCardById(item.cardId);

                if (!card) {
                    return `${index + 1}. Unknown card (\`${item.cardId}\`)`;
                }

                return (
                    `**${index + 1}. ${card.displayName || card.name}**\n` +
                    `Price: ${Number(item.price).toLocaleString('en-GB')} MossCoins\n` +
                    `Stock: ${item.stock}/${item.initialStock}`
                );
            }).join('\n\n');

            embed.addFields(
                {
                    name: 'Shop Date (UTC)',
                    value: shop.date || 'Unavailable',
                    inline: true
                },
                {
                    name: 'Cards',
                    value: String(shop.items.length),
                    inline: true
                },
                {
                    name: 'Today’s Stock',
                    value: itemText.slice(0, 1024) || 'No cards in today’s shop.'
                }
            );

            components = [
                row(
                    button('admin_action_announcedailyshop', 'Announce Daily Shop', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_refreshdailyshop', 'Refresh Daily Shop', ButtonStyle.Secondary)
                )
            ];
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'weekly') {
        try {
            const schedule = weekly.getSchedule();

            embed.addFields({
                name: 'Current Weekly Schedule (UTC)',
                value: schedule.days.map(day =>
                    `**${day.name}:** ${weekly.getRewardText(day.reward)}`
                ).join('\n').slice(0, 1024)
            });

            components = [
                row(
                    button('admin_action_editweeklyreward', 'Edit Daily Reward', ButtonStyle.Success)
                )
            ];
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'packs' || sectionName === 'odds') {
        try {
            const packs = admin.getPacks().packs;

            embed.addFields({
                name: 'Registered Packs',
                value: Object.entries(packs)
                    .map(([id, pack]) =>
                        `• **${pack.name}** (\`${id}\`)\n` +
                        `${pack.enabled ? 'Enabled' : 'Disabled'} · ` +
                        `${Number(pack.price).toLocaleString('en-GB')} MossCoins · ` +
                        `${pack.amount} cards`
                    )
                    .join('\n\n').slice(0, 1024) || 'No packs registered.'
            });

            if (sectionName === 'packs') {
                embed.addFields({
                    name: 'Pack JSON fields',
                    value:
                        '`name`: Player-facing pack name.\n' +
                        '`price`: Whole-number MossCoins price.\n' +
                        '`amount`: Cards per opening (1–20).\n' +
                        '`enabled`: `true` or `false`.\n' +
                        '`odds`: Array of category or card odds. Total chance must equal 100%.'
                });
            } else {
                embed.addFields({
                    name: 'Odds JSON format',
                    value:
                        'Use category odds:\n' +
                        '`[{ "category": "normal", "chance": 50 }, { "category": "special", "chance": 50 }]`\n\n' +
                        'Or individual cards:\n' +
                        '`[{ "cardId": "normal:boxten", "chance": 100 }]`\n\n' +
                        'All entries must total exactly 100%.'
                });
            }
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    components.push(row(
        button('admin_back', 'Back to Dashboard', ButtonStyle.Secondary)
    ));

    return {
        embeds: [embed],
        components
    };
}

function makeInput(
    id,
    label,
    style = TextInputStyle.Short,
    required = true,
    maxLength = 4000,
    value = null,
    placeholder = null
) {
    const input = new TextInputBuilder()
        .setCustomId(id)
        .setLabel(label.slice(0, 45))
        .setStyle(style)
        .setRequired(required)
        .setMaxLength(maxLength);

    if (value !== null && value !== undefined && String(value).length > 0) {
        input.setValue(String(value).slice(0, maxLength));
    }

    if (placeholder) {
        input.setPlaceholder(String(placeholder).slice(0, 100));
    }

    return new ActionRowBuilder().addComponents(input);
}

function makeModal(action, title, fields) {
    return new ModalBuilder()
        .setCustomId(`adminmodal_${action}`)
        .setTitle(title.slice(0, 45))
        .addComponents(...fields);
}

function getModal(action) {
    const short = (id, label, required = true, value = null, placeholder = null) =>
        makeInput(id, label, TextInputStyle.Short, required, 100, value, placeholder);

    const paragraph = (id, label, required = true, value = null) =>
        makeInput(id, label, TextInputStyle.Paragraph, required, 4000, value);

    const templates = admin.getTemplates();

    const modals = {
        givecoins: () => makeModal('givecoins', 'Give MossCoins', [
            short('userId', 'Username, server name, mention or ID'),
            short('amount', 'Amount')
        ]),

        removecoins: () => makeModal('removecoins', 'Remove MossCoins', [
            short('userId', 'Username, server name, mention or ID'),
            short('amount', 'Amount')
        ]),

        setcoins: () => makeModal('setcoins', 'Set Player Balance', [
            short('userId', 'Username, server name, mention or ID'),
            short('amount', 'New balance')
        ]),

        givecard: () => makeModal('givecard', 'Give a Card', [
            short('userId', 'Username, server name, mention or ID'),
            short('cardId', 'Card ID'),
            short('amount', 'Amount')
        ]),

        removecard: () => makeModal('removecard', 'Remove a Card', [
            short('userId', 'Username, server name, mention or ID'),
            short('cardId', 'Card ID'),
            short('amount', 'Amount')
        ]),

        createcard: () => makeModal('createcard', 'Create a Card', [
            paragraph(
                'details',
                'Card JSON (see template)',
                true,
                safeJSON(templates.card)
            )
        ]),

        editcard: () => makeModal('editcard', 'Edit a Card', [
            short('cardId', 'Existing card ID'),
            paragraph(
                'changes',
                'JSON fields to change',
                true,
                safeJSON({
                    name: 'New Card Name',
                    displayName: 'New Display Name',
                    category: 'normal',
                    edition: 'standard',
                    image: 'normal/New Card Name.png'
                })
            )
        ]),

        deletecard: () => makeModal('deletecard', 'Delete a Card', [
            short('cardId', 'Card ID')
        ]),

        createpack: () => makeModal('createpack', 'Create a Pack', [
            short('packId', 'New pack ID'),
            paragraph('details', 'Pack JSON template', true, safeJSON(templates.pack))
        ]),

        editpack: () => makeModal('editpack', 'Edit a Pack', [
            short('packId', 'Existing pack ID'),
            paragraph(
                'changes',
                'JSON fields to change',
                true,
                safeJSON({
                    name: 'New Pack Name',
                    price: 100,
                    amount: 3,
                    enabled: false,
                    odds: [
                        { category: 'normal', chance: 50 },
                        { category: 'special', chance: 50 }
                    ]
                })
            )
        ]),

        deletepack: () => makeModal('deletepack', 'Delete a Pack', [
            short('packId', 'Pack ID')
        ]),

        editodds: () => makeModal('editodds', 'Edit Pack Odds', [
            short('packId', 'Existing pack ID'),
            paragraph('odds', 'Odds JSON array', true, safeJSON(templates.odds))
        ]),

        toggle_shop: () => makeModal('toggle_shop', 'Change Special Shop Status', [
            short('enabled', 'Enter true or false')
        ]),

        addshoppack: () => makeModal('addshoppack', 'Add Special Shop Pack', [
            short('packId', 'Existing enabled pack ID'),
            short('price', 'Special Shop price')
        ]),

        removeshoppack: () => makeModal('removeshoppack', 'Remove Special Shop Pack', [
            short('packId', 'Pack ID')
        ]),

        editshoppackprice: () => makeModal('editshoppackprice', 'Change Special Shop Price', [
            short('packId', 'Pack ID'),
            short('price', 'New Special Shop price')
        ]),

        toggle_cardshop: () => makeModal('toggle_cardshop', 'Change Card Shop Status', [
            short('enabled', 'Enter true or false')
        ]),

        addcardshop: () => makeModal('addcardshop', 'Add Card to Card Shop', [
            short('cardId', 'Existing card ID'),
            short('basePrice', 'Base price in MossCoins')
        ]),

        editcardshopprice: () => makeModal('editcardshopprice', 'Change Card Base Price', [
            short('cardId', 'Listed card ID'),
            short('basePrice', 'New base price')
        ]),

        removecardshop: () => makeModal('removecardshop', 'Remove Card from Shop', [
            short('cardId', 'Listed card ID')
        ]),

        setannouncementchannel: () => makeModal('setannouncementchannel', 'Set Announcement Channel', [
            short('channelId', 'Discord channel ID')
        ]),

        sendannouncement: () => makeModal('sendannouncement', 'Send Announcement', [
            short('title', 'Announcement title'),
            paragraph('message', 'Announcement message')
        ]),

        sendglobalannouncement: () => makeModal('sendglobalannouncement', 'Send Global Announcement', [
            short('title', 'Announcement title'),
            paragraph('message', 'Message for every configured server')
        ]),

        sendbotmessage: () => makeModal('sendbotmessage', 'Send Message as MossBot', [
            short('channelId', 'Destination channel ID'),
            paragraph('message', 'Message MossBot should send')
        ]),

        createcategory: () => makeModal('createcategory', 'Create Toon Category', [
            paragraph(
                'details',
                'Category JSON template',
                true,
                safeJSON(templates.category)
            )
        ]),

        editcategory: () => makeModal('editcategory', 'Edit Toon Category', [
            short('categoryId', 'Existing category ID'),
            paragraph(
                'changes',
                'JSON fields to change',
                true,
                safeJSON({
                    name: 'New Display Name',
                    colour: '#78A878',
                    emoji: '🌿',
                    binderSection: 'normal',
                    basePrice: 50
                })
            )
        ]),

        deletecategory: () => makeModal('deletecategory', 'Delete Toon Category', [
            short('categoryId', 'Category ID to delete')
        ]),

        editweeklyreward: () => makeModal('editweeklyreward', 'Edit Weekly Reward', [
            short('day', 'Day (Sunday to Saturday)'),
            short('type', 'Reward type: coins or card'),
            short('value', 'Coin amount or exact card ID')
        ]),

        creategift: () => makeModal('creategift', 'Create Gift Template', [
            short('name', 'Gift name'),
            paragraph(
                'contents',
                'Gift contents JSON template',
                true,
                safeJSON(templates.gift)
            )
        ]),

        editgift: () => makeModal('editgift', 'Edit Gift Template', [
            short('giftId', 'Existing gift template ID'),
            paragraph(
                'changes',
                'JSON fields to change',
                true,
                safeJSON({
                    name: 'New Gift Name',
                    contents: templates.gift
                })
            )
        ]),

        deletegift: () => makeModal('deletegift', 'Delete Gift Template', [
            short('giftId', 'Gift template ID')
        ]),

        sendgiftuser: () => makeModal('sendgiftuser', 'Send Gift to Player', [
            short('giftId', 'Saved gift template ID'),
            short('userId', 'Username, server name, mention or ID')
        ]),

        sendgiftserver: () => makeModal('sendgiftserver', 'Send Gift to Server', [
            short('giftId', 'Saved gift template ID'),
            short('guildId', 'Server Discord ID')
        ]),

        sendgiftglobal: () => makeModal('sendgiftglobal', 'Send Gift to Everyone', [
            short('giftId', 'Saved gift template ID')
        ]),

        retrygiftdelivery: () => makeModal('retrygiftdelivery', 'Retry Gift Delivery', [
            short('deliveryId', 'Delivery ID to retry')
        ])
    };

    return modals[action]?.() || null;
}

function getText(interaction, id) {
    return interaction.fields.getTextInputValue(id).trim();
}

function getNumber(interaction, id, minimum = 0, maximum = 1000000000) {
    const value = Number(getText(interaction, id));

    if (
        !Number.isSafeInteger(value) ||
        value < minimum ||
        value > maximum
    ) {
        throw new Error(
            `Enter a whole number between ${minimum} and ${maximum}.`
        );
    }

    return value;
}

function getJSON(interaction, id) {
    let parsed;

    try {
        parsed = JSON.parse(getText(interaction, id));
    } catch {
        throw new Error('The JSON you entered is invalid. Check commas, quotes and brackets.');
    }

    if (
        parsed === null ||
        typeof parsed !== 'object'
    ) {
        throw new Error('JSON must contain an object or array.');
    }

    return parsed;
}

function formatGiftDelivery(result, fallbackId = '') {
    const delivery = result?.delivery || {};
    const deliveryId = delivery.id || result?.deliveryId || fallbackId;
    const delivered = delivery.deliveredUserIds?.length || 0;
    const recipients = delivery.recipients?.length || 0;
    const failed = delivery.failedUserIds?.length || 0;
    const failedGuilds = delivery.failedGuildIds?.length || 0;
    const status = delivery.status || (result?.success ? 'completed' : 'unknown');

    return (
        `Gift delivery status: **${status}**\n` +
        `Delivered: ${delivered}/${recipients}\n` +
        `Failed recipients: ${failed} · Failed servers: ${failedGuilds}\n` +
        `Delivery ID: \`${deliveryId || 'Unavailable'}\``
    );
}

async function getGuildMemberName(guild, userId) {
    if (!guild) return `User ${userId}`;

    try {
        const member = await guild.members.fetch(userId);
        return member.displayName || member.user.username;
    } catch {
        return `User ${userId}`;
    }
}

function buildDailyShopAnnouncement() {
    const shop = dailyshop.getShop();

    const lines = shop.items.map((item, index) => {
        const card = cards.getCardById(item.cardId);
        const name = card
            ? card.displayName || card.name
            : item.cardId;

        return (
            `**${index + 1}. ${name}**\n` +
            `Price: ${Number(item.price).toLocaleString('en-GB')} MossCoins\n` +
            `Stock: ${item.stock}/${item.initialStock}`
        );
    });

    return {
        title: '🌿 Today’s Daily Shop',
        message:
            `The Daily Shop has refreshed for **${shop.date} (UTC)**!\n\n` +
            lines.join('\n\n')
    };
}

function buildPackOddsText(pack) {
    if (!Array.isArray(pack.odds) || pack.odds.length === 0) {
        return 'Odds have not been configured.';
    }

    return pack.odds.map(entry => {
        let name = entry.category
            ? `${entry.category} cards`
            : entry.cardId;

        if (entry.cardId) {
            const card = cards.getCardById(entry.cardId);
            if (card) name = card.displayName || card.name;
        }

        return `• **${name}** — ${entry.chance}%`;
    }).join('\n');
}

function summarizeGlobalResults(results) {
    const sent = results.filter(item => item.success).length;
    const failed = results.length - sent;

    if (results.length === 0) {
        return 'No announcement channels are configured yet.';
    }

    return failed === 0
        ? `Sent successfully to all ${sent} configured server(s)!`
        : `Sent to ${sent} server(s). Failed for ${failed} server(s). Check the bot logs for details.`;
}

async function handleModal(interaction) {
    if (!interaction.customId?.startsWith('adminmodal_')) return false;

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
            case 'givecoins': {
                const userId = getText(interaction, 'userId');
                const amount = getNumber(interaction, 'amount', 1);
                const balance = admin.giveCoins(userId, amount);
                const name = await getGuildMemberName(interaction.guild, userId);

                result = `Gave ${amount.toLocaleString('en-GB')} MossCoins to **${name}**.\nNew balance: ${balance.toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'removecoins': {
                const userId = getText(interaction, 'userId');
                const amount = getNumber(interaction, 'amount', 1);
                const balance = admin.removeCoins(userId, amount);
                const name = await getGuildMemberName(interaction.guild, userId);

                result = `Removed ${amount.toLocaleString('en-GB')} MossCoins from **${name}**.\nNew balance: ${balance.toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'setcoins': {
                const userId = getText(interaction, 'userId');
                const amount = getNumber(interaction, 'amount');
                const balance = admin.setCoins(userId, amount);
                const name = await getGuildMemberName(interaction.guild, userId);

                result = `Set **${name}**'s balance to ${balance.toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'givecard': {
                const userId = getText(interaction, 'userId');
                const cardId = getText(interaction, 'cardId');
                const amount = getNumber(interaction, 'amount', 1, 100);
                const card = admin.giveCard(userId, cardId, amount);
                const name = await getGuildMemberName(interaction.guild, userId);

                result = `Gave ${amount} × **${card.displayName || card.name}** to **${name}**.`;
                break;
            }

            case 'removecard': {
                const userId = getText(interaction, 'userId');
                const cardId = getText(interaction, 'cardId');
                const amount = getNumber(interaction, 'amount', 1, 100);
                const card = admin.removePlayerCard(userId, cardId, amount);
                const name = await getGuildMemberName(interaction.guild, userId);

                result = `Removed ${amount} × **${card.displayName || card.name}** from **${name}**.`;
                break;
            }

            case 'createcard': {
                const details = getJSON(interaction, 'details');

                if (Array.isArray(details)) {
                    throw new Error('Card details must be a JSON object, not an array.');
                }

                const card = admin.createCard(details);
                result = `Created **${card.displayName || card.name}**.\nCard ID: \`${card.id}\``;
                break;
            }

            case 'editcard': {
                const cardId = getText(interaction, 'cardId');
                const changes = getJSON(interaction, 'changes');

                if (Array.isArray(changes)) {
                    throw new Error('Card changes must be a JSON object.');
                }

                const card = admin.editCard(cardId, changes);
                result = `Updated **${card.displayName || card.name}** (\`${card.id}\`).`;
                break;
            }

            case 'deletecard':
                admin.deleteCard(getText(interaction, 'cardId'));
                result = 'Card deleted. Cards owned by players or referenced by pack odds cannot be deleted.';
                break;

            case 'createpack': {
                const packId = getText(interaction, 'packId');
                const details = getJSON(interaction, 'details');

                if (Array.isArray(details)) {
                    throw new Error('Pack details must be a JSON object.');
                }

                const pack = admin.createPack(packId, details);
                result = `Created **${pack.name}**. It is disabled until enabled in the Pack Manager.`;
                break;
            }

            case 'editpack': {
                const changes = getJSON(interaction, 'changes');

                if (Array.isArray(changes)) {
                    throw new Error('Pack changes must be a JSON object.');
                }

                const pack = admin.editPack(
                    getText(interaction, 'packId'),
                    changes
                );

                result = `Updated **${pack.name}**.`;
                break;
            }

            case 'deletepack':
                admin.deletePack(getText(interaction, 'packId'));
                result = 'Pack deleted and removed from the Special Shop if it was listed.';
                break;

            case 'editodds': {
                const odds = getJSON(interaction, 'odds');

                if (!Array.isArray(odds)) {
                    throw new Error('Odds must be a JSON array.');
                }

                admin.setPackOdds(
                    getText(interaction, 'packId'),
                    odds
                );

                result = 'Pack odds updated. The total chance was validated at 100%.';
                break;
            }

            case 'toggle_shop': {
                const value = getText(interaction, 'enabled').toLowerCase();

                if (!['true', 'false'].includes(value)) {
                    throw new Error('Enter true or false.');
                }

                admin.setSpecialShopEnabled(value === 'true');
                result = `Special Shop ${value === 'true' ? 'enabled' : 'disabled'}.`;
                break;
            }

            case 'addshoppack': {
                const packId = getText(interaction, 'packId');
                const price = getNumber(interaction, 'price');

                admin.addSpecialShopPack(packId, price);

                const pack = admin.getPacks().packs[packId];

                if (!pack) {
                    throw new Error('The pack was added, but its details could not be loaded for the announcement.');
                }

                const message =
                    `A new pack has arrived in the Special Shop!\n\n` +
                    `**Pack:** ${pack.name}\n` +
                    `**Price:** ${price.toLocaleString('en-GB')} MossCoins\n` +
                    `**Cards per opening:** ${pack.amount}\n\n` +
                    `**Odds:**\n${buildPackOddsText(pack)}`;

                const results = await announcements.sendToAllServers(
                    interaction.client,
                    '🌟 NEW SPECIAL SHOP PACK!',
                    message
                );

                result =
                    `Added **${pack.name}** to the Special Shop.\n` +
                    `Global announcement: ${summarizeGlobalResults(results)}`;
                break;
            }

            case 'removeshoppack':
                admin.removeSpecialShopPack(getText(interaction, 'packId'));
                result = 'Pack removed from the Special Shop.';
                break;

            case 'editshoppackprice':
                admin.editSpecialShopPackPrice(
                    getText(interaction, 'packId'),
                    getNumber(interaction, 'price')
                );
                result = 'Special Shop pack price updated.';
                break;

            case 'toggle_cardshop': {
                const value = getText(interaction, 'enabled').toLowerCase();

                if (!['true', 'false'].includes(value)) {
                    throw new Error('Enter true or false.');
                }

                admin.setCardShopEnabled(value === 'true');
                result = `Card Shop ${value === 'true' ? 'enabled' : 'disabled'}.`;
                break;
            }

            case 'addcardshop': {
                const listing = admin.addCardShopListing(
                    getText(interaction, 'cardId'),
                    getNumber(interaction, 'basePrice', 1)
                );

                result =
                    `Added **${listing.card.displayName || listing.card.name}** to the Card Shop.\n` +
                    `Base price: ${listing.basePrice.toLocaleString('en-GB')} MossCoins.\n` +
                    `Current market value: ${listing.marketValue.toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'editcardshopprice': {
                const listing = admin.editCardShopPrice(
                    getText(interaction, 'cardId'),
                    getNumber(interaction, 'basePrice', 1)
                );

                result =
                    `Updated **${listing.card.displayName || listing.card.name}**.\n` +
                    `New base price: ${listing.basePrice.toLocaleString('en-GB')} MossCoins.\n` +
                    `Current market value: ${listing.marketValue.toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'removecardshop':
                admin.removeCardShopListing(getText(interaction, 'cardId'));
                result = 'Card removed from the Card Shop.';
                break;

            case 'setannouncementchannel': {
                const channelId = getText(interaction, 'channelId');

                announcements.setChannel(
                    interaction.guildId,
                    channelId
                );

                result = `Announcement channel for this server set to <#${channelId}>.`;
                break;
            }

            case 'createcategory': {
                const details = getJSON(interaction, 'details');

                if (Array.isArray(details)) {
                    throw new Error('Category details must be a JSON object.');
                }

                const created = admin.createCategory(details);

                result =
                    `Created ${created.emoji || '🎴'} **${created.name}** ` +
                    `(\`${created.id}\`). Base price: ` +
                    `${Number(created.basePrice).toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'editcategory': {
                const changes = getJSON(interaction, 'changes');

                if (Array.isArray(changes)) {
                    throw new Error('Category changes must be a JSON object.');
                }

                if (Object.prototype.hasOwnProperty.call(changes, 'id')) {
                    throw new Error(
                        'Category IDs cannot be edited. They are permanent internal identifiers.'
                    );
                }

                const updated = admin.editCategory(
                    getText(interaction, 'categoryId'),
                    changes
                );

                result =
                    `Updated ${updated.emoji || '🎴'} **${updated.name}**.\n` +
                    `Binder section: \`${updated.binderSection}\` · ` +
                    `Base price: ${Number(updated.basePrice).toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'deletecategory':
                admin.deleteCategory(getText(interaction, 'categoryId'));
                result = 'Category deleted. Categories used by cards or pack odds cannot be deleted.';
                break;

            case 'editweeklyreward': {
                const dayName = getText(interaction, 'day').toLowerCase();

                const dayIndex = weekly.DAYS.findIndex(
                    day => day.toLowerCase() === dayName
                );

                if (dayIndex === -1) {
                    throw new Error('Enter a day from Sunday to Saturday.');
                }

                const type = getText(interaction, 'type').toLowerCase();
                const value = getText(interaction, 'value');

                if (type === 'coins') {
                    const amount = Number(value);

                    if (!Number.isSafeInteger(amount) || amount < 0) {
                        throw new Error('Coin rewards must be a non-negative whole number.');
                    }

                    weekly.setReward(dayIndex, {
                        type: 'coins',
                        amount
                    });

                    result =
                        `${weekly.DAYS[dayIndex]} reward set to ` +
                        `${amount.toLocaleString('en-GB')} MossCoins.`;
                } else if (type === 'card') {
                    const card = cards.getCardById(value);

                    if (!card) {
                        throw new Error('That card ID does not exist.');
                    }

                    weekly.setReward(dayIndex, {
                        type: 'card',
                        cardId: value
                    });

                    result =
                        `${weekly.DAYS[dayIndex]} reward set to **${card.displayName || card.name}**.`;
                } else {
                    throw new Error('Reward type must be coins or card.');
                }

                break;
            }

            case 'creategift': {
                const contents = getJSON(interaction, 'contents');

                if (Array.isArray(contents)) {
                    throw new Error('Gift contents must be a JSON object.');
                }

                const created = gifts.createGift(
                    getText(interaction, 'name'),
                    contents
                );

                if (!created.success) {
                    throw new Error('Invalid gift. Check its name, card IDs, pack IDs, amounts and MossCoins.');
                }

                result = `Created gift template **${created.gift.name}**.\nID: \`${created.gift.id}\``;
                break;
            }

            case 'editgift': {
                const changes = getJSON(interaction, 'changes');

                if (Array.isArray(changes)) {
                    throw new Error('Gift changes must be a JSON object.');
                }

                const updated = gifts.editGift(
                    getText(interaction, 'giftId'),
                    changes
                );

                if (!updated.success) {
                    throw new Error(
                        updated.reason === 'not_found'
                            ? 'Gift template not found.'
                            : 'Invalid gift changes. Check the name and contents.'
                    );
                }

                result = `Updated gift template **${updated.gift.name}**.`;
                break;
            }

            case 'deletegift': {
                const deleted = gifts.deleteGift(
                    getText(interaction, 'giftId')
                );

                if (!deleted) {
                    throw new Error('Gift template not found.');
                }

                result = 'Gift template deleted. Already delivered gifts are unaffected.';
                break;
            }

            case 'sendgiftuser': {
                const userId = getText(interaction, 'userId');

                if (!/^\d{17,20}$/.test(userId)) {
                    throw new Error('The username could not be resolved. Try their exact server display name or Discord user ID.');
                }

                const delivery = await gifts.deliverGift(
                    interaction.client,
                    getText(interaction, 'giftId'),
                    { type: 'user', userId },
                    interaction.user.id
                );

                if (!delivery.delivery) {
                    throw new Error(delivery.reason || 'Gift delivery could not be created.');
                }

                const name = await getGuildMemberName(interaction.guild, userId);

                result = `Sent gift to **${name}**.\n${formatGiftDelivery(delivery)}`;
                break;
            }

            case 'sendgiftserver': {
                const guildId = getText(interaction, 'guildId');

                if (!/^\d{17,20}$/.test(guildId)) {
                    throw new Error('Please enter a valid Discord server ID.');
                }

                const delivery = await gifts.deliverGift(
                    interaction.client,
                    getText(interaction, 'giftId'),
                    { type: 'server', guildId },
                    interaction.user.id
                );

                if (!delivery.delivery) {
                    throw new Error(delivery.reason || 'Gift delivery could not be created.');
                }

                result = `Processed gift delivery for server \`${guildId}\`.\n${formatGiftDelivery(delivery)}`;
                break;
            }

            case 'sendgiftglobal': {
                const delivery = await gifts.deliverGift(
                    interaction.client,
                    getText(interaction, 'giftId'),
                    { type: 'global' },
                    interaction.user.id
                );

                if (!delivery.delivery) {
                    throw new Error(delivery.reason || 'Global gift delivery could not be created.');
                }

                result = `Processed global gift delivery.\n${formatGiftDelivery(delivery)}`;
                break;
            }

            case 'retrygiftdelivery': {
                const deliveryId = getText(interaction, 'deliveryId');
                const retry = await gifts.retryDelivery(
                    interaction.client,
                    deliveryId
                );

                if (!retry.delivery) {
                    throw new Error(retry.reason || 'Delivery record not found.');
                }

                result = `Retry processed.\n${formatGiftDelivery(retry, deliveryId)}`;
                break;
            }

            case 'sendannouncement': {
                const title = getText(interaction, 'title');
                const message = getText(interaction, 'message');

                if (!title || !message) {
                    throw new Error('Please provide both a title and a message.');
                }

                await announcements.sendAnnouncement(
                    interaction.client,
                    interaction.guildId,
                    title,
                    message
                );

                result = 'Your announcement has been sent to this server!';
                break;
            }

            case 'sendglobalannouncement': {
                const title = getText(interaction, 'title');
                const message = getText(interaction, 'message');

                if (!title || !message) {
                    throw new Error('Please provide both a title and a message.');
                }

                const results = await announcements.sendToAllServers(
                    interaction.client,
                    title,
                    message
                );

                result = summarizeGlobalResults(results);
                break;
            }

            case 'sendbotmessage': {
                const channelId = getText(interaction, 'channelId');
                const message = getText(interaction, 'message');

                if (!/^\d{17,20}$/.test(channelId)) {
                    throw new Error('Please enter a valid Discord channel ID.');
                }

                if (!message) {
                    throw new Error('Please enter a message to send.');
                }

                if (message.length > 2000) {
                    throw new Error('Messages cannot exceed 2,000 characters.');
                }

                const channel = await interaction.client.channels.fetch(channelId);

                if (!channel || !channel.isTextBased() || !channel.send) {
                    throw new Error('That channel is unavailable or cannot receive messages.');
                }

                await channel.send({
                    content: message,
                    allowedMentions: {
                        parse: []
                    }
                });

                result = `Your message was sent successfully to <#${channelId}>.`;
                break;
            }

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

        let currentPage = 0;
        let currentSection = 'dashboard';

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
            try {
                if (!isAdmin(i)) {
                    return i.reply({
                        content: 'You need administrator permissions.',
                        ephemeral: true
                    });
                }

                if (i.customId === 'admin_back') {
                    await i.deferUpdate();

                    currentPage = 0;
                    currentSection = 'dashboard';

                    return i.editReply(dashboard());
                }

                if (i.customId.startsWith('admin_section_')) {
                    await i.deferUpdate();

                    currentSection = i.customId.replace('admin_section_', '');
                    currentPage = 0;

                    return i.editReply(
                        section(currentSection, currentPage, i.guildId)
                    );
                }

                if (
                    i.customId === 'admin_cards_previous' ||
                    i.customId === 'admin_cardshop_previous' ||
                    i.customId === 'admin_gifts_previous'
                ) {
                    await i.deferUpdate();

                    currentPage = Math.max(0, currentPage - 1);

                    return i.editReply(
                        section(currentSection, currentPage, i.guildId)
                    );
                }

                if (
                    i.customId === 'admin_cards_next' ||
                    i.customId === 'admin_cardshop_next' ||
                    i.customId === 'admin_gifts_next'
                ) {
                    await i.deferUpdate();

                    const totalItems = currentSection === 'cards'
                        ? admin.getAllCards().length
                        : currentSection === 'cardshop'
                            ? admin.getCardShop().listings.length
                            : gifts.getGifts().length;

                    const totalPages = Math.max(
                        1,
                        Math.ceil(totalItems / PAGE_SIZE)
                    );

                    currentPage = Math.min(totalPages - 1, currentPage + 1);

                    return i.editReply(
                        section(currentSection, currentPage, i.guildId)
                    );
                }

                if (i.customId === 'admin_action_announcedailyshop') {
                    await i.deferReply({ ephemeral: true });

                    const announcement = buildDailyShopAnnouncement();

                    await announcements.sendAnnouncement(
                        i.client,
                        i.guildId,
                        announcement.title,
                        announcement.message
                    );

                    return i.editReply('✅ Daily Shop announcement sent to this server!');
                }

                if (i.customId === 'admin_action_refreshdailyshop') {
                    await i.deferUpdate();

                    dailyshop.refreshShop();

                    return i.editReply(
                        section('dailyshop', 0, i.guildId)
                    );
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
            } catch (error) {
                console.error('Admin panel interaction error:', error);

                if (!i.replied && !i.deferred) {
                    await i.reply({
                        content: `Something went wrong: ${error.message}`,
                        ephemeral: true
                    });
                } else if (i.deferred) {
                    await i.editReply(
                        `❌ Something went wrong: ${error.message}`
                    );
                }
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
