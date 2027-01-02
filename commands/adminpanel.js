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
                button('admin_section_specialshop', 'Special Shop'),
                button('admin_section_cardshop', 'Card Shop')
            ),
            row(
                button('admin_section_announcements', 'Announcements'),
                button('admin_section_dailyshop', 'Daily Shop'),
                button('admin_section_weekly', 'Weekly Rewards')
            ),
            row(
                button('admin_section_gifts', 'Gift Manager', ButtonStyle.Success),
                button('admin_section_categories', 'Categories', ButtonStyle.Primary)
            )
        ]
    };
}

function section(sectionName, page = 0, guildId = null) {
    const descriptions = {
        economy: 'Manage player balances and collections.\n\nChoose an operation below.',
        cards: 'Manage the card database.\n\nCreate, edit and delete collectible cards.',
        packs: 'Manage all standard and special packs.\n\nCreate packs, edit prices and quantities, and control availability.',
        odds: 'Manage the probability of receiving individual cards.\n\nOdds must total exactly 100%.',
        specialshop: 'Manage the Special Shop.\n\nAdding a new pack automatically announces it across all configured servers. Editing existing prices or odds does not trigger a new-pack announcement.',
        cardshop: 'Manage individual cards available for purchase.\n\nSet their base prices, view live market values and global supply, and control the Card Shop.',
        announcements: 'Manage announcements for this Discord server or send one global announcement to every configured server.\n\nEach server has its own announcement channel. You can also send a normal message as MossBot in any channel.',
        dailyshop: 'Manage the Daily Shop announcement.\n\nView today’s six cards, their prices and remaining stock.',
        weekly: 'Customise the reward available for each day of the week. Rewards can be MossCoins or a card.',
        gifts: 'Create and manage gift templates.\n\nGifts can contain multiple different cards, packs and MossCoins. Templates can be edited or deleted without changing gifts already delivered to players.',
        categories: 'Create and manage collectible categories. Each category has its own base price and appears inside one of the four Binder sections.'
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

    const embed = new EmbedBuilder()
        .setColor(GREEN)
        .setTitle(titles[sectionName])
        .setDescription(descriptions[sectionName]);

    let components = [];

    if (sectionName === 'categories') {
        try {
            const allCategories = categories.getCategories();

            const categoryLines = allCategories.map(category =>
                `${category.emoji || '🎴'} **${category.name}** (\`${category.id}\`)\n` +
                `Binder: ${category.binderSection} · Base price: ${Number(category.basePrice).toLocaleString('en-GB')} MossCoins`
            );

            embed.addFields({
                name: `Registered Categories (${allCategories.length})`,
                value: categoryLines.join('\n\n').slice(0, 1000) || 'No categories found.'
            });

            embed.addFields({
                name: 'Field guide',
                value: '`id` is the permanent internal identifier and should stay unchanged. `name` is the editable display name.\nBase price is the category starting point for market value.'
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
                    `• **${card.displayName || card.name}** — \`${card.id}\``
                ).join('\n')
                : 'No cards registered.'
        });

        embed.addFields({
            name: 'Page',
            value: `${page + 1} of ${totalPages}`
        });

        components = [
            row(
                button('admin_action_createcard', 'Create Card', ButtonStyle.Success),
                button('admin_action_editcard', 'Edit Card')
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
                button('admin_action_addshoppack', 'Add Shop Pack', ButtonStyle.Success),
                button('admin_action_removeshoppack', 'Remove Shop Pack', ButtonStyle.Danger)
            ),
            row(
                button('admin_action_editshoppackprice', 'Change Pack Price')
            )
        ];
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
                const name = item.card.displayName || item.card.name;

                return (
                    `• **${name}** (${item.card.category})\n` +
                    `Base: ${item.basePrice.toLocaleString('en-GB')} · ` +
                    `Current: **${item.marketValue.toLocaleString('en-GB')}** MossCoins\n` +
                    `Global copies: ${item.supply.toLocaleString('en-GB')}`
                );
            }).join('\n\n');

            embed.addFields({
                name: 'Listed Cards',
                value: listingText || 'No cards have been added to the Card Shop.'
            });

            embed.addFields({
                name: 'Page',
                value: `${page + 1} of ${totalPages}`
            });

            const categoryPriceLines = allCategories.map(category =>
                `${category.emoji || '🎴'} **${category.name}:** ` +
                `${Number(category.basePrice).toLocaleString('en-GB')} MossCoins`
            );

            embed.addFields({
                name: 'Category Base Prices',
                value: categoryPriceLines.join('\n').slice(0, 1024) ||
                    'No categories have been configured.'
            });

            embed.addFields({
                name: 'How pricing works',
                value:
                    'Each category has its own minimum base price. ' +
                    'These values are managed in the Categories section. ' +
                    'The market value then adjusts according to global card supply.'
            });

            components = [
                row(
                    button('admin_action_toggle_cardshop', 'Enable / Disable Shop'),
                    button('admin_action_addcardshop', 'Add Card', ButtonStyle.Success)
                ),
                row(
                    button('admin_action_editcardshopprice', 'Change Card Price'),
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
                    (total, item) => total + item.amount,
                    0
                );

                const packCount = (contents.packs || []).reduce(
                    (total, item) => total + item.amount,
                    0
                );

                const coins = contents.coins || 0;

                return (
                    `**${gift.name}**\n` +
                    `ID: \`${gift.id}\`\n` +
                    `Cards: ${cardCount} · Packs: ${packCount} · ` +
                    `MossCoins: ${coins.toLocaleString('en-GB')}`
                );
            }).join('\n\n');

            embed.addFields(
                {
                    name: `Saved Gift Templates (${allGifts.length})`,
                    value: giftText || 'No gift templates created yet.'
                },
                {
                    name: 'Page',
                    value: `${page + 1} of ${totalPages}`
                }
            );

            const deliveries = gifts.getDeliveries();
            const recentDeliveries = deliveries.slice(-5).reverse();

            embed.addFields({
                name: 'Recent Gift Deliveries',
                value: recentDeliveries.length
                    ? recentDeliveries.map(delivery =>
                        `• \`${delivery.id}\` — **${delivery.status}** (${delivery.deliveredUserIds?.length || 0}/${delivery.recipients?.length || 0} delivered)`
                    ).join('\n')
                    : 'No gift deliveries yet.'
            });

            components = [
                row(
                    button('admin_action_creategift', 'Create Gift', ButtonStyle.Success),
                    button('admin_action_editgift', 'Edit Gift'),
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
                    `Price: ${item.price.toLocaleString('en-GB')} MossCoins\n` +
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
                    value: itemText || 'No cards in today’s shop.'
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
                ).join('\n')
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
                        `${pack.price} MossCoins · ${pack.amount} cards`
                    )
                    .join('\n\n') || 'No packs registered.'
            });
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    if (sectionName === 'specialshop') {
        try {
            const shop = admin.getSpecialShop();
            const packs = admin.getPacks().packs;

            const listedPacks = (shop.items || [])
                .map(item => {
                    const pack = packs[item.packId];

                    if (!pack) return null;

                    return `• **${pack.name}** (\`${item.packId}\`) — ${item.price.toLocaleString('en-GB')} MossCoins`;
                })
                .filter(Boolean);

            embed.addFields(
                {
                    name: 'Shop Status',
                    value: shop.enabled ? '🟢 Enabled' : '🔴 Disabled'
                },
                {
                    name: 'Available Packs',
                    value: listedPacks.slice(0, 15).join('\n') || 'No packs listed.'
                }
            );
        } catch (error) {
            embed.addFields({
                name: 'Loading error',
                value: error.message.slice(0, 1000)
            });
        }
    }

    components.push(row(button('admin_back', 'Back to Dashboard')));

    return { embeds: [embed], components };
}

function makeInput(id, label, style = TextInputStyle.Short, required = true, maxLength = 4000, value = null) {
    const input = new TextInputBuilder()
        .setCustomId(id)
        .setLabel(label)
        .setStyle(style)
        .setRequired(required)
        .setMaxLength(maxLength);

    if (value) input.setValue(value);

    return new ActionRowBuilder().addComponents(input);
}

function makeModal(action, title, fields) {
    return new ModalBuilder()
        .setCustomId(`adminmodal_${action}`)
        .setTitle(title)
        .addComponents(...fields);
}

function getModal(action) {
    const short = (id, label, required = true) =>
        makeInput(id, label, TextInputStyle.Short, required);

    const paragraph = (id, label, required = true, value = null) =>
        makeInput(id, label, TextInputStyle.Paragraph, required, 4000, value);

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
            paragraph('details', 'Enter card details as JSON')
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
            paragraph('odds', 'odds JSON array')
        ]),

        toggle_shop: () => makeModal('toggle_shop', 'Change Special Shop Status', [
            short('enabled', 'Enter true or false')
        ]),

        addshoppack: () => makeModal('addshoppack', 'Add Special Shop Pack', [
            short('packId', 'Existing pack ID'),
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
            paragraph('message', 'Message to send to every configured server')
        ]),

        sendbotmessage: () => makeModal('sendbotmessage', 'Send Message as MossBot', [
            short('channelId', 'Destination channel ID'),
            paragraph('message', 'Message MossBot should send')
        ]),

        createcategory: () => makeModal('createcategory', 'Create Toon Category', [
            paragraph('details', 'Category JSON template', true, '{\n  "id": "mycategory",\n  "name": "My Category",\n  "colour": "#78A878",\n  "emoji": "🌿",\n  "binderSection": "normal",\n  "basePrice": 50\n}')
        ]),

        editcategory: () => makeModal('editcategory', 'Edit Toon Category', [
            short('categoryId', 'Existing category ID'),
            paragraph('changes', 'JSON fields to change', true, '{\n  "name": "New Display Name",\n  "colour": "#78A878",\n  "emoji": "🌿",\n  "binderSection": "normal",\n  "basePrice": 50\n}')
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
            paragraph('contents', 'Contents JSON: cards, packs and coins')
        ]),

        editgift: () => makeModal('editgift', 'Edit Gift Template', [
            short('giftId', 'Existing gift template ID'),
            paragraph('changes', 'JSON changes: name and/or contents')
        ]),

        deletegift: () => makeModal('deletegift', 'Delete Gift Template', [
            short('giftId', 'Gift template ID')
        ]),

        sendgiftuser: () => makeModal('sendgiftuser', 'Send Gift to Player', [
            short('giftId', 'Saved gift template ID'),
            short('userId', 'Recipient Discord user ID')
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

function buildDailyShopAnnouncement() {
    const shop = dailyshop.getShop();

    const lines = shop.items.map((item, index) => {
        const card = cards.getCardById(item.cardId);

        const name = card
            ? card.displayName || card.name
            : item.cardId;

        return (
            `**${index + 1}. ${name}**\n` +
            `Price: ${item.price.toLocaleString('en-GB')} MossCoins\n` +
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
                const pack = admin.createPack(
                    getText(interaction, 'packId'),
                    getJSON(interaction, 'details')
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
                break;

            case 'editshoppackprice':
                admin.editSpecialShopPackPrice(
                    getText(interaction, 'packId'),
                    getNumber(interaction, 'price')
                );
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
                const created = admin.createCategory(
                    getJSON(interaction, 'details')
                );

                result =
                    `Created ${created.emoji || '🎴'} **${created.name}** ` +
                    `(\`${created.id}\`). Base price: ` +
                    `${Number(created.basePrice).toLocaleString('en-GB')} MossCoins.`;
                break;
            }

            case 'editcategory': {
                const updated = admin.editCategory(
                    getText(interaction, 'categoryId'),
                    getJSON(interaction, 'changes')
                );

                result =
                    `Updated ${updated.emoji || '🎴'} **${updated.name}**. ` +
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

                    weekly.setReward(dayIndex, {
                        type: 'coins',
                        amount
                    });

                    result =
                        `${weekly.DAYS[dayIndex]} reward set to ` +
                        `${amount.toLocaleString('en-GB')} MossCoins.`;
                } else if (type === 'card') {
                    weekly.setReward(dayIndex, {
                        type: 'card',
                        cardId: value
                    });

                    result =
                        `${weekly.DAYS[dayIndex]} reward set to card ID ${value}.`;
                } else {
                    throw new Error('Reward type must be coins or card.');
                }

                break;
            }

            case 'creategift': {
                const created = gifts.createGift(
                    getText(interaction, 'name'),
                    getJSON(interaction, 'contents')
                );

                if (!created.success) {
                    throw new Error('Invalid gift. Check its name and contents.');
                }

                result = `Created gift template **${created.gift.name}**.\nID: \`${created.gift.id}\``;
                break;
            }

            case 'editgift': {
                const updated = gifts.editGift(
                    getText(interaction, 'giftId'),
                    getJSON(interaction, 'changes')
                );

                if (!updated.success) {
                    throw new Error(
                        updated.reason === 'not_found'
                            ? 'Gift template not found.'
                            : 'Invalid gift changes.'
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
                    throw new Error('Please enter a valid Discord user ID.');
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

                result = `Sent gift to user ${userId}.\n${formatGiftDelivery(delivery)}`;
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

                result = `Processed gift delivery for server ${guildId}.\n${formatGiftDelivery(delivery)}`;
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