
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

const { createCanvas, loadImage } = require('@napi-rs/canvas');

const economy = require('../utils/economy');
const cardSystem = require('../utils/cards');

const cardsFolder = path.join(__dirname, '..', 'cards');
const unownedPath = path.join(cardsFolder, 'unowned.png');

const WIDTH = 1800;
const HEIGHT = 1350;

const CARDS_PER_PAGE = 12;
const PAGES_PER_SPREAD = 2;
const CARDS_PER_SPREAD = CARDS_PER_PAGE * PAGES_PER_SPREAD;

const SECTION_INFO = {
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
    if (!file || !fs.existsSync(file)) return null;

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

function drawFallbackUnowned(ctx, x, y, width, height) {
    ctx.save();

    roundedRect(ctx, x, y, width, height, 10);
    ctx.fillStyle = '#454545';
    ctx.fill();

    ctx.strokeStyle = '#777777';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#BBBBBB';
    ctx.font = 'bold 23px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('UNOWNED', x + width / 2, y + height / 2);

    ctx.restore();
}

function drawImageContained(ctx, image, x, y, width, height) {
    const scale = Math.min(
        width / image.width,
        height / image.height
    );

    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;

    const drawX = x + (width - drawWidth) / 2;
    const drawY = y + (height - drawHeight) / 2;

    ctx.drawImage(
        image,
        drawX,
        drawY,
        drawWidth,
        drawHeight
    );
}

function drawEmptySlot(ctx, x, y, width, height, colour) {
    ctx.save();

    roundedRect(ctx, x, y, width, height, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();

    ctx.strokeStyle = colour;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.restore();
}

async function drawCard(ctx, card, user, x, y, section) {
    const width = 210;
    const imageWidth = 190;
    const imageHeight = 210;

    const amount = user.cards[card.id] || 0;
    const owned = amount > 0;

    const imageX = x + 10;
    const imageY = y;

    ctx.save();

    // Card holder.
    roundedRect(ctx, x, y - 5, width, 250, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();

    ctx.strokeStyle = section.dark;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Card artwork.
    if (owned) {
        const imagePath = cardSystem.getCardImage(card);
        const image = await getCachedImage(imagePath);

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
            drawFallbackUnowned(
                ctx,
                imageX,
                imageY,
                imageWidth,
                imageHeight
            );
        }
    } else {
        const image = await getCachedImage(unownedPath);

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
            drawFallbackUnowned(
                ctx,
                imageX,
                imageY,
                imageWidth,
                imageHeight
            );
        }
    }

    // Card name.
    ctx.fillStyle = '#252525';
    ctx.font = 'bold 18px Arial';
    ctx.textAlign = 'center';

    const name = card.displayName || card.name;

    ctx.fillText(
        name,
        x + width / 2,
        y + 235,
        width - 12
    );

    ctx.restore();
}

async function generateBinder(user, category, spread) {
    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d');

    const section = SECTION_INFO[category];

    const allCards = cardSystem.getAllCards();

    // Keep the database order so every card has a permanent position.
    const cards = allCards.filter(
        card => card.category === category
    );

    const totalOwned = cards.filter(
        card => (user.cards[card.id] || 0) > 0
    ).length;

    const totalPages = Math.max(
        2,
        Math.ceil(cards.length / CARDS_PER_PAGE)
    );

    const totalSpreads = Math.ceil(
        totalPages / PAGES_PER_SPREAD
    );

    const spreadCards = cards.slice(
        spread * CARDS_PER_SPREAD,
        (spread + 1) * CARDS_PER_SPREAD
    );

    // Outer binder cover.
    ctx.fillStyle = '#263C32';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Header.
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px Arial';
    ctx.fillText('MOSSBOT CARD BINDER', WIDTH / 2, 65);

    ctx.font = '24px Arial';
    ctx.fillText(
        `${section.name} • ${totalOwned}/${cards.length} collected`,
        WIDTH / 2,
        108
    );

    // The two pages.
    const pageY = 150;
    const pageHeight = 1140;
    const pageWidth = 850;

    const pagePositions = [35, 915];

    for (let side = 0; side < 2; side++) {
        const pageX = pagePositions[side];

        // Page background.
        roundedRect(
            ctx,
            pageX,
            pageY,
            pageWidth,
            pageHeight,
            22
        );

        ctx.fillStyle = section.colour;
        ctx.fill();

        ctx.strokeStyle = section.dark;
        ctx.lineWidth = 7;
        ctx.stroke();

        const physicalPage = spread * 2 + side + 1;

        ctx.fillStyle = '#292929';
        ctx.font = 'bold 23px Arial';
        ctx.textAlign = 'center';

        ctx.fillText(
            `PAGE ${physicalPage}`,
            pageX + pageWidth / 2,
            pageY + 42
        );

        // Draw the 12 card positions on this page.
        const pageStart = side * CARDS_PER_PAGE;

        for (let index = 0; index < CARDS_PER_PAGE; index++) {
            const card = spreadCards[pageStart + index];

            const row = Math.floor(index / 3);
            const column = index % 3;

            const cardX = pageX + 65 + column * 245;
            const cardY = pageY + 100 + row * 265;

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
                    210,
                    250,
                    section.dark
                );
            }
        }
    }

    // Binder spine.
    ctx.fillStyle = '#17271F';
    ctx.fillRect(885, 145, 30, 1150);

    ctx.fillStyle = '#A6B9AA';

    for (let y = 210; y <= 1150; y += 100) {
        ctx.beginPath();
        ctx.arc(900, y, 9, 0, Math.PI * 2);
        ctx.fill();
    }

    // Bottom label.
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '20px Arial';
    ctx.textAlign = 'center';

    ctx.fillText(
        `Spread ${spread + 1}/${totalSpreads}`,
        WIDTH / 2,
        1325
    );

    return {
        buffer: await canvas.encode('png'),
        totalSpreads,
        totalOwned,
        totalCards: cards.length
    };
}

function buildComponents(category, spread, totalSpreads) {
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

    for (const [key, info] of Object.entries(SECTION_INFO)) {
        const button = new ButtonBuilder()
            .setCustomId(`binder_section_${key}`)
            .setLabel(
                key === 'normal' ? 'Normal' :
                key === 'mains' ? 'Mains' :
                key === 'lethals' ? 'Lethals' :
                'Special'
            )
            .setEmoji(info.emoji)
            .setStyle(info.button)
            .setDisabled(category === key);

        sectionRow.addComponents(button);
    }

    return [pageRow, sectionRow];
}

function buildEmbed(category, spread, result) {
    const section = SECTION_INFO[category];

    return new EmbedBuilder()
        .setColor(section.dark)
        .setTitle(`📖 ${section.name}`)
        .setDescription(
            `**Collected:** ${result.totalOwned}/${result.totalCards}\n` +
            `**Spread:** ${spread + 1}/${result.totalSpreads}`
        )
        .setImage('attachment://binder.png')
        .setFooter({
            text: 'MossBot Card Binder • Your collection, your album!'
        });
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

            let category = 'normal';
            let spread = 0;

            let result = await generateBinder(
                user,
                category,
                spread
            );

            const message = await interaction.editReply({
                embeds: [
                    buildEmbed(category, spread, result)
                ],
                files: [
                    {
                        attachment: result.buffer,
                        name: 'binder.png'
                    }
                ],
                components: buildComponents(
                    category,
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
                        spread = Math.max(0, spread - 1);
                    } else if (i.customId === 'binder_next') {
                        spread++;
                    } else if (
                        i.customId.startsWith('binder_section_')
                    ) {
                        category = i.customId.replace(
                            'binder_section_',
                            ''
                        );

                        if (!SECTION_INFO[category]) {
                            return i.deferUpdate();
                        }

                        spread = 0;
                    } else {
                        return;
                    }

                    const currentUser = economy.getUser(i.user.id);

                    result = await generateBinder(
                        currentUser,
                        category,
                        spread
                    );

                    spread = Math.min(
                        spread,
                        result.totalSpreads - 1
                    );

                    await i.update({
                        embeds: [
                            buildEmbed(category, spread, result)
                        ],
                        files: [
                            {
                                attachment: result.buffer,
                                name: 'binder.png'
                            }
                        ],
                        attachments: [],
                        components: buildComponents(
                            category,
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
