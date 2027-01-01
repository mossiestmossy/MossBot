
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const fs = require('fs');
const path = require('path');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

const dataFolder = path.join(__dirname, '..', 'data');
const factsFile = path.join(dataFolder, 'cardfacts.json');
const progressFile = path.join(dataFolder, 'cardopedia-progress.json');

const PAGE_SIZE = 25;

function readJSON(file, fallback = {}) {
    if (!fs.existsSync(file)) return fallback;

    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        console.error(`Cardopedia: Could not read ${path.basename(file)}:`, error);
        return fallback;
    }
}

function saveJSON(file, data) {
    fs.mkdirSync(dataFolder, { recursive: true });

    const temporaryFile = `${file}.tmp`;

    fs.writeFileSync(temporaryFile, JSON.stringify(data, null, 2));
    fs.renameSync(temporaryFile, file);
}

function getOwnedCards(user, cards) {
    return cards.filter(card => (user.cards[card.id] || 0) > 0);
}

function getFilteredCards(cards, user, filter) {
    return cards.filter(card => {
        const owned = (user.cards[card.id] || 0) > 0;

        if (filter === 'owned') return owned;
        if (filter === 'unowned') return !owned;

        return true;
    });
}

function buildListEmbed(user, cards, filter, page, targetUser) {
    const filtered = getFilteredCards(cards, user, filter);
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const start = page * PAGE_SIZE;
    const pageCards = filtered.slice(start, start + PAGE_SIZE);

    const filterNames = {
        all: 'All Cards',
        owned: 'Owned Cards',
        unowned: 'Unowned Cards'
    };

    const lines = pageCards.map(card => {
        const owned = (user.cards[card.id] || 0) > 0;
        const name = card.displayName || card.name;

        return `${owned ? '✅' : '🔒'} **${name}**`;
    });

    const uniqueOwned = getOwnedCards(user, cards).length;

    const embed = new EmbedBuilder()
        .setColor(0x79BFA1)
        .setTitle('📖 MossBot Cardopedia')
        .setDescription(
            `**${filterNames[filter]}**\n\n` +
            (lines.length ? lines.join('\n') : 'No cards found.') +
            `\n\n**Collection progress:** ${uniqueOwned}/${cards.length} cards`
        )
        .setFooter({
            text: `Page ${page + 1}/${totalPages} • ${filtered.length} cards • ${targetUser.username}`
        });

    return { embed, totalPages, pageCards };
}

function buildComponents(pageCards, page, totalPages, filter) {
    const menu = new StringSelectMenuBuilder()
        .setCustomId('cardopedia_select')
        .setPlaceholder('Choose a card to inspect...')
        .setDisabled(pageCards.length === 0);

    if (pageCards.length > 0) {
        menu.addOptions(
            pageCards.map(card => ({
                label: (card.displayName || card.name).slice(0, 100),
                description: `${card.category} • ${card.edition || 'standard'}`.slice(0, 100),
                value: card.id,
                emoji: '🎴'
            }))
        );
    } else {
        menu.addOptions({
            label: 'No cards on this page',
            value: 'none'
        });
    }

    const selectRow = new ActionRowBuilder()
        .addComponents(menu);

    const filterRow = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('cardopedia_filter_all')
                .setLabel('All')
                .setStyle(filter === 'all' ? ButtonStyle.Success : ButtonStyle.Secondary),

            new ButtonBuilder()
                .setCustomId('cardopedia_filter_owned')
                .setLabel('Owned')
                .setStyle(filter === 'owned' ? ButtonStyle.Success : ButtonStyle.Secondary),

            new ButtonBuilder()
                .setCustomId('cardopedia_filter_unowned')
                .setLabel('Unowned')
                .setStyle(filter === 'unowned' ? ButtonStyle.Success : ButtonStyle.Secondary),

            new ButtonBuilder()
                .setCustomId('cardopedia_previous')
                .setLabel('Previous')
                .setStyle(ButtonStyle.Primary)
                .setDisabled(page <= 0),

            new ButtonBuilder()
                .setCustomId('cardopedia_next')
                .setLabel('Next')
                .setStyle(ButtonStyle.Primary)
                .setDisabled(page >= totalPages - 1)
        );

    return [selectRow, filterRow];
}

function getRandomUnusedFact(userId, cardId) {
    const factsData = readJSON(factsFile, {});
    const facts = factsData[cardId];

    if (!Array.isArray(facts) || facts.length === 0) {
        return null;
    }

    const progress = readJSON(progressFile, {});

    if (!progress[userId]) progress[userId] = {};
    if (!Array.isArray(progress[userId][cardId])) {
        progress[userId][cardId] = [];
    }

    let used = progress[userId][cardId];

    // Remove invalid saved indexes if the fact list changed.
    used = used.filter(index =>
        Number.isInteger(index) && index >= 0 && index < facts.length
    );

    let available = facts
        .map((fact, index) => ({ fact, index }))
        .filter(entry => !used.includes(entry.index));

    // Start a new cycle after every fact has been shown.
    if (available.length === 0) {
        used = [];
        available = facts.map((fact, index) => ({ fact, index }));
    }

    const chosen = available[
        Math.floor(Math.random() * available.length)
    ];

    used.push(chosen.index);
    progress[userId][cardId] = used;

    saveJSON(progressFile, progress);

    return chosen.fact;
}

function buildBackRow() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('cardopedia_back')
            .setLabel('Back to Cardopedia')
            .setEmoji('📖')
            .setStyle(ButtonStyle.Primary)
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('cardopedia')
        .setDescription('Browse every card and discover facts about cards you own!'),

    async execute(interaction) {
        try {
            const cards = cardSystem.getAllCards()
                .sort((a, b) =>
                    (a.displayName || a.name).localeCompare(
                        b.displayName || b.name
                    )
                );

            const user = economy.getUser(interaction.user.id);

            let filter = 'all';
            let page = 0;

            const initial = buildListEmbed(
                user,
                cards,
                filter,
                page,
                interaction.user
            );

            await interaction.reply({
                embeds: [initial.embed],
                components: buildComponents(
                    initial.pageCards,
                    page,
                    initial.totalPages,
                    filter
                ),
                ephemeral: true
            });

            const message = await interaction.fetchReply();

            const collector = message.createMessageComponentCollector({
                time: 180000,
                filter: i => i.user.id === interaction.user.id
            });

            collector.on('collect', async i => {
                try {
                    if (i.customId === 'cardopedia_select') {
                        const cardId = i.values[0];

                        if (cardId === 'none') {
                            return i.deferUpdate();
                        }

                        const card = cardSystem.getCardById(cardId);

                        if (!card) {
                            return i.reply({
                                content: 'That card could not be found.',
                                ephemeral: true
                            });
                        }

                        const currentUser = economy.getUser(i.user.id);
                        const amount = currentUser.cards[card.id] || 0;
                        const name = card.displayName || card.name;

                        if (amount < 1) {
                            const lockedEmbed = new EmbedBuilder()
                                .setColor(0x808080)
                                .setTitle(`🔒 ${name}`)
                                .setDescription(
                                    'You have not discovered this card yet!\n\n' +
                                    'Collect this card to unlock its facts.'
                                );

                            return i.update({
                                embeds: [lockedEmbed],
                                components: [buildBackRow()]
                            });
                        }

                        const fact = getRandomUnusedFact(i.user.id, card.id);

                        if (!fact) {
                            const noFactEmbed = new EmbedBuilder()
                                .setColor(0x79BFA1)
                                .setTitle(`🎴 ${name}`)
                                .setDescription(
                                    `You own **${amount}** of this card!\n\n` +
                                    '📚 No facts have been added for this card yet.'
                                )
                                .setFooter({
                                    text: 'More facts will be added to the Cardopedia!'
                                });

                            return i.update({
                                embeds: [noFactEmbed],
                                components: [buildBackRow()]
                            });
                        }

                        const categoryNames = {
                            normal: 'Normal',
                            mains: 'Main',
                            lethals: 'Lethal',
                            special: 'Special'
                        };

                        const description = typeof fact === 'string'
                            ? fact
                            : fact.text;

                        const source = typeof fact === 'object'
                            ? fact.source
                            : null;

                        const url = typeof fact === 'object'
                            ? fact.url
                            : null;

                        const factEmbed = new EmbedBuilder()
                            .setColor(0x79BFA1)
                            .setTitle(`📖 ${name}`)
                            .setDescription(
                                `**Random Fact**\n\n${description || 'No fact text found.'}`
                            )
                            .addFields(
                                {
                                    name: 'Category',
                                    value: categoryNames[card.category] || card.category,
                                    inline: true
                                },
                                {
                                    name: 'Owned',
                                    value: `×${amount}`,
                                    inline: true
                                }
                            );

                        if (source) {
                            factEmbed.addFields({
                                name: 'Source',
                                value: url
                                    ? `[${source}](${url})`
                                    : source
                            });
                        }

                        factEmbed.setFooter({
                            text: 'One fact revealed • Select the card again for another!'
                        });

                        return i.update({
                            embeds: [factEmbed],
                            components: [buildBackRow()]
                        });
                    }

                    if (i.customId === 'cardopedia_back') {
                        const currentUser = economy.getUser(i.user.id);
                        const result = buildListEmbed(
                            currentUser,
                            cardSystem.getAllCards().sort((a, b) =>
                                (a.displayName || a.name).localeCompare(
                                    b.displayName || b.name
                                )
                            ),
                            filter,
                            page,
                            i.user
                        );

                        return i.update({
                            embeds: [result.embed],
                            components: buildComponents(
                                result.pageCards,
                                page,
                                result.totalPages,
                                filter
                            )
                        });
                    }

                    if (i.customId.startsWith('cardopedia_filter_')) {
                        filter = i.customId.replace('cardopedia_filter_', '');
                        page = 0;
                    } else if (i.customId === 'cardopedia_previous') {
                        page = Math.max(0, page - 1);
                    } else if (i.customId === 'cardopedia_next') {
                        page++;
                    } else {
                        return;
                    }

                    const currentUser = economy.getUser(i.user.id);
                    const result = buildListEmbed(
                        currentUser,
                        cards,
                        filter,
                        page,
                        i.user
                    );

                    page = Math.min(page, result.totalPages - 1);

                    const finalResult = buildListEmbed(
                        currentUser,
                        cards,
                        filter,
                        page,
                        i.user
                    );

                    return i.update({
                        embeds: [finalResult.embed],
                        components: buildComponents(
                            finalResult.pageCards,
                            page,
                            finalResult.totalPages,
                            filter
                        )
                    });

                } catch (error) {
                    console.error('Cardopedia interaction error:', error);

                    if (!i.replied && !i.deferred) {
                        return i.reply({
                            content: 'Cardopedia ran into an error. Please try again!',
                            ephemeral: true
                        }).catch(() => {});
                    }
                }
            });

            collector.on('end', async () => {
                await message.edit({
                    content: '⏳ Your Cardopedia session has expired. Use `/cardopedia` to open it again!',
                    embeds: [],
                    components: []
                }).catch(() => {});
            });

        } catch (error) {
            console.error('Cardopedia command error:', error);

            if (interaction.replied || interaction.deferred) {
                return interaction.followUp({
                    content: 'Cardopedia ran into an error.',
                    ephemeral: true
                }).catch(() => {});
            }

            return interaction.reply({
                content: 'Cardopedia ran into an error.',
                ephemeral: true
            }).catch(() => {});
        }
    }
};
