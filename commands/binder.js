
const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

const { createCanvas, loadImage } = require('@napi-rs/canvas');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');
const categorySystem = require('../utils/categories');

const cardsFolder = path.join(__dirname, '..', 'cards');
const unownedPath = path.join(cardsFolder, 'unowned.png');

const WIDTH = 2400;
const HEIGHT = 1600;

const CARDS_PER_PAGE = 12;
const CARDS_PER_SPREAD = 24;

const PAGE_WIDTH = 1155;
const PAGE_HEIGHT = 1365;
const PAGE_Y = 140;

const PAGE_POSITIONS = [25, 1220];

const CARD_WIDTH = 250;
const CARD_HEIGHT = 390;

const DEFAULT_SECTIONS = {
    normal: {
        name: 'Normal Toons',
        colour: '#D5D5D5',
        dark: '#777777',
        button: ButtonStyle.Secondary,
        emoji: '⬜'
    },
    mains: {
        name: 'Main Toons',
        colour: '#8EC5FF',
        dark: '#2879C7',
        button: ButtonStyle.Primary,
        emoji: '🟦'
    },
    lethals: {
        name: 'Lethals',
        colour: '#F08B8B',
        dark: '#C43B3B',
        button: ButtonStyle.Danger,
        emoji: '🟥'
    },
    special: {
        name: 'Special Cards',
        colour: '#F2D06B',
        dark: '#B58A22',
        button: ButtonStyle.Secondary,
        emoji: '🟨'
    }
};

const imageCache = new Map();

function darkenColour(hex) {
    const value = hex.replace('#', '');

    if (!/^[0-9a-fA-F]{6}$/.test(value)) {
        return '#777777';
    }

    const number = parseInt(value, 16);

    const red = Math.max(0, ((number >> 16) & 255) - 65);
    const green = Math.max(0, ((number >> 8) & 255) - 65);
    const blue = Math.max(0, (number & 255) - 65);

    return '#' + [red, green, blue]
        .map(channel => channel.toString(16).padStart(2, '0'))
        .join('');
}

function getSectionInfo(sectionId) {
    const section = categorySystem.getSections().find(
        entry => entry.id === sectionId
    );

    if (!section) {
        return null;
    }

    const defaults = DEFAULT_SECTIONS[sectionId];

    return {
        ...section,
        name: defaults?.name || section.name,
        colour: section.colour || defaults?.colour || '#D5D5D5',
        dark: defaults?.dark || darkenColour(section.colour || '#D5D5D5'),
        emoji: section.emoji || defaults?.emoji || '📁',
        button: defaults?.button || ButtonStyle.Secondary
    };
}

function getAvailableSections() {
    return categorySystem.getSections()
        .map(section => getSectionInfo(section.id))
        .filter(Boolean);
}

function roundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(
        x + width,
        y + height,
        x + width - radius,
        y + height
    );
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(
        x,
        y + height,
        x,
        y + height - radius
    );
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

async function getCachedImage(file) {
    if (!file || !fs.existsSync(file)) {
        return null;
    }

    if (!imageCache.has(file)) {
        imageCache.set(file, loadImage(file));
    }

    try {
        return await imageCache.get(file);
    } catch (error) {
        imageCache.delete(file);
        console.error(`Binder image failed to load: ${file}`, error);
        return null;
    }
}

// Shows the entire image while preserving its original proportions.
function drawImageContained(ctx, image, x, y, width, height) {
    const scale = Math.min(
        width / image.width,
        height / image.height
    );

    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;

    ctx.drawImage(
        image,
        x + (width - drawWidth) / 2,
        y + (height - drawHeight) / 2,
        drawWidth,
        drawHeight
    );
}

function drawFallback(ctx, x, y, width, height, label) {
    ctx.save();

    roundedRect(ctx, x, y, width, height, 12);
    ctx.fillStyle = '#454545';
    ctx.fill();

    ctx.strokeStyle = '#777777';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#BBBBBB';
    ctx.font = 'bold 25px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + width / 2, y + height / 2);

    ctx.restore();
}

function drawPageBackground(ctx, pageX, section) {
    ctx.save();

    roundedRect(
        ctx,
        pageX,
        PAGE_Y,
        PAGE_WIDTH,
        PAGE_HEIGHT,
        24
    );

    ctx.clip();

    if (section.id === 'mains') {
        const gradient = ctx.createLinearGradient(
            pageX,
            PAGE_Y,
            pageX + PAGE_WIDTH,
            PAGE_Y + PAGE_HEIGHT
        );

        gradient.addColorStop(0, '#FFD1DC');
        gradient.addColorStop(0.18, '#FFE4B5');
        gradient.addColorStop(0.36, '#FFF4B8');
        gradient.addColorStop(0.54, '#CFF4D2');
        gradient.addColorStop(0.72, '#CDEBFF');
        gradient.addColorStop(0.88, '#DCD2FF');
        gradient.addColorStop(1, '#F2D5F0');

        ctx.fillStyle = gradient;
    } else {
        ctx.fillStyle = section.colour;
    }

    ctx.fillRect(
        pageX,
        PAGE_Y,
        PAGE_WIDTH,
        PAGE_HEIGHT
    );

    ctx.restore();

    ctx.save();

    roundedRect(
        ctx,
        pageX,
        PAGE_Y,
        PAGE_WIDTH,
        PAGE_HEIGHT,
        24
    );

    ctx.strokeStyle = section.dark;
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.restore();
}

async function drawCard(ctx, card, user, x, y, section) {
    const owned = (user.cards?.[card.id] || 0) > 0;

    ctx.save();

    roundedRect(
        ctx,
        x,
        y,
        CARD_WIDTH,
        CARD_HEIGHT,
        15
    );

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fill();

    ctx.strokeStyle = section.dark;
    ctx.lineWidth = 4;
    ctx.stroke();

    const imageX = x + 8;
    const imageY = y + 8;
    const imageWidth = CARD_WIDTH - 16;
    const imageHeight = 330;

    let image = null;

    if (owned) {
        try {
            image = await getCachedImage(
                cardSystem.getCardImage(card)
            );
        } catch (error) {
            console.error(
                `Could not find artwork for ${card.displayName}:`,
                error
            );
        }
    } else {
        image = await getCachedImage(unownedPath);
    }

    if (image) {
        drawImageContained(
            ctx,
            image,
            imageX,
            imageY,
            imageWidth,
            imageHeight
        );
    } else {
        drawFallback(
            ctx,
            imageX,
            imageY,
            imageWidth,
            imageHeight,
            owned ? 'NO ARTWORK' : 'UNOWNED'
        );
    }

    ctx.fillStyle = '#252525';
    ctx.font = 'bold 22px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    ctx.fillText(
        card.displayName || card.name,
        x + CARD_WIDTH / 2,
        y + 370,
        CARD_WIDTH - 16
    );

    ctx.restore();
}

function drawEmptySlot(ctx, x, y, section) {
    ctx.save();

    roundedRect(
        ctx,
        x,
        y,
        CARD_WIDTH,
        CARD_HEIGHT,
        15
    );

    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();

    ctx.strokeStyle = section.dark;
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.restore();
}

async function generateBinder(user, sectionId, spread) {
    const section = getSectionInfo(sectionId);

    if (!section) {
        throw new Error('Invalid binder section.');
    }

    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d');

    const cards = cardSystem.getCardsBySection(sectionId);

    const totalOwned = cards.filter(
        card => (user.cards?.[card.id] || 0) > 0
    ).length;

    const totalPages = Math.max(
        2,
        Math.ceil(cards.length / CARDS_PER_PAGE)
    );

    const totalSpreads = Math.ceil(totalPages / 2);

    spread = Math.max(
        0,
        Math.min(spread, totalSpreads - 1)
    );

    const spreadCards = cards.slice(
        spread * CARDS_PER_SPREAD,
        (spread + 1) * CARDS_PER_SPREAD
    );

    ctx.fillStyle = '#263C32';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';

    ctx.font = 'bold 58px Arial';
    ctx.fillText(
        'MOSSBOT CARD BINDER',
        WIDTH / 2,
        65
    );

    ctx.font = '30px Arial';
    ctx.fillText(
        `${section.name} • ${totalOwned}/${cards.length} collected`,
        WIDTH / 2,
        112
    );

    for (let side = 0; side < 2; side++) {
        const pageX = PAGE_POSITIONS[side];

        drawPageBackground(ctx, pageX, section);

        ctx.fillStyle = '#292929';
        ctx.font = 'bold 28px Arial';
        ctx.textAlign = 'center';

        ctx.fillText(
            `PAGE ${spread * 2 + side + 1}`,
            pageX + PAGE_WIDTH / 2,
            PAGE_Y + 48
        );

        const pageStart = side * CARDS_PER_PAGE;

        for (let index = 0; index < CARDS_PER_PAGE; index++) {
            const card = spreadCards[pageStart + index];

            const row = Math.floor(index / 4);
            const column = index % 4;

            const cardX = pageX + 20 + column * 280;
            const cardY = PAGE_Y + 85 + row * 410;

            if (card) {
                await drawCard(
                    ctx,
                    card,
                    user,
                    cardX,
                    cardY,
                    section
                );
            } else {
                drawEmptySlot(
                    ctx,
                    cardX,
                    cardY,
                    section
                );
            }
        }
    }

    // Binder spine.
    ctx.fillStyle = '#17271F';
    ctx.fillRect(1180, 135, 40, 1375);

    ctx.fillStyle = '#A6B9AA';

    for (let y = 210; y <= 1450; y += 110) {
        ctx.beginPath();
        ctx.arc(1200, y, 11, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '26px Arial';
    ctx.textAlign = 'center';

    ctx.fillText(
        `Spread ${spread + 1}/${totalSpreads}`,
        WIDTH / 2,
        1565
    );

    return {
        buffer: await canvas.encode('png'),
        totalSpreads,
        totalOwned,
        totalCards: cards.length,
        spread
    };
}

function buildComponents(sectionId, spread, totalSpreads) {
    const pageRow = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('binder_previous')
                .setLabel('Previous')
                .setEmoji('◀️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(spread <= 0),

            new ButtonBuilder()
                .setCustomId('binder_next')
                .setLabel('Next')
                .setEmoji('▶️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(spread >= totalSpreads - 1)
        );

    const sectionRow = new ActionRowBuilder();

    for (const [key, info] of Object.entries(DEFAULT_SECTIONS)) {
        sectionRow.addComponents(
            new ButtonBuilder()
                .setCustomId(`binder_section_${key}`)
                .setLabel(info.name.replace(' Toons', '').replace(' Cards', ''))
                .setEmoji(info.emoji)
                .setStyle(info.button)
                .setDisabled(sectionId === key)
        );
    }

    const rows = [pageRow, sectionRow];

    const customSections = getAvailableSections()
        .filter(section => !DEFAULT_SECTIONS[section.id]);

    if (customSections.length > 0) {
        const menu = new StringSelectMenuBuilder()
            .setCustomId('binder_custom_section')
            .setPlaceholder('Open a custom Binder section...')
            .addOptions(
                customSections.slice(0, 25).map(section => ({
                    label: section.name.slice(0, 100),
                    description: `View ${section.name} cards`.slice(0, 100),
                    value: section.id,
                    emoji: section.emoji
                }))
            );

        rows.push(
            new ActionRowBuilder().addComponents(menu)
        );
    }

    return rows;
}

function buildContent(sectionId, spread, result) {
    const section = getSectionInfo(sectionId);

    return (
        `📖 **${section.emoji} ${section.name}**\n` +
        `Collected: **${result.totalOwned}/${result.totalCards}**` +
        ` • Spread: **${spread + 1}/${result.totalSpreads}**`
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('binder')
        .setDescription('Open your personal card binder!'),

    async execute(interaction) {
        await interaction.deferReply({
            ephemeral: true
        });

        try {
            const user = economy.getUser(interaction.user.id);

            let sectionId = 'normal';
            let spread = 0;

            let result = await generateBinder(
                user,
                sectionId,
                spread
            );

            spread = result.spread;

            const message = await interaction.editReply({
                content: buildContent(sectionId, spread, result),
                files: [{
                    attachment: result.buffer,
                    name: 'binder.png'
                }],
                components: buildComponents(
                    sectionId,
                    spread,
                    result.totalSpreads
                )
            });

            const collector = message.createMessageComponentCollector({
                time: 600000,
                filter: i => i.user.id === interaction.user.id
            });

            collector.on('collect', async i => {
                try {
                    if (i.customId === 'binder_previous') {
                        spread--;
                    } else if (i.customId === 'binder_next') {
                        spread++;
                    } else if (i.customId.startsWith('binder_section_')) {
                        const selected = i.customId.replace(
                            'binder_section_',
                            ''
                        );

                        if (!DEFAULT_SECTIONS[selected]) {
                            return i.deferUpdate();
                        }

                        sectionId = selected;
                        spread = 0;
                    } else if (i.customId === 'binder_custom_section') {
                        const selected = i.values[0];

                        if (!getSectionInfo(selected)) {
                            return i.reply({
                                content: 'That Binder section no longer exists.',
                                ephemeral: true
                            });
                        }

                        sectionId = selected;
                        spread = 0;
                    } else {
                        return;
                    }

                    const currentUser = economy.getUser(i.user.id);

                    result = await generateBinder(
                        currentUser,
                        sectionId,
                        spread
                    );

                    spread = result.spread;

                    await i.update({
                        content: buildContent(
                            sectionId,
                            spread,
                            result
                        ),
                        files: [{
                            attachment: result.buffer,
                            name: 'binder.png'
                        }],
                        attachments: [],
                        components: buildComponents(
                            sectionId,
                            spread,
                            result.totalSpreads
                        )
                    });

                } catch (error) {
                    console.error('Binder interaction error:', error);

                    if (!i.replied && !i.deferred) {
                        await i.reply({
                            content: 'Something went wrong while updating your binder!',
                            ephemeral: true
                        }).catch(() => {});
                    }
                }
            });

            collector.on('end', async () => {
                await message.edit({
                    components: []
                }).catch(() => {});
            });

        } catch (error) {
            console.error('Binder command error:', error);

            await interaction.editReply({
                content: 'The binder could not be opened. Please check the card images and try again!',
                embeds: [],
                files: [],
                components: []
            }).catch(() => {});
        }
    }
};
