
const fs = require('fs');
const path = require('path');

const cardsFolder = path.join(__dirname, '..', 'cards');

// Complete card database: all 44 Toons.
const cards = [
    // NORMAL TOONS
    { name: 'Blot', category: 'normal' },
    { name: 'Boxten', category: 'normal' },
    { name: 'Brightney', category: 'normal' },
    { name: 'Brusha', category: 'normal' },
    { name: 'Connie', category: 'normal' },
    { name: 'Cosmo', category: 'normal' },
    { name: 'Finn', category: 'normal' },
    { name: 'Flutter', category: 'normal' },
    { name: 'Gigi', category: 'normal' },
    { name: 'Glisten', category: 'normal' },
    { name: 'Goob', category: 'normal' },
    { name: 'Looey', category: 'normal' },
    { name: 'Poppy', category: 'normal' },
    { name: 'Razzle & Dazzle', category: 'normal' },
    { name: 'Rodger', category: 'normal' },
    { name: 'Scraps', category: 'normal' },
    { name: 'Shrimpo', category: 'normal' },
    { name: 'Squirm', category: 'normal' },
    { name: 'Teagan', category: 'normal' },
    { name: 'Tisha', category: 'normal' },
    { name: 'Toodles', category: 'normal' },
    { name: 'Waxwell', category: 'normal' },
    { name: 'Yatta', category: 'normal' },

    // EVENT NORMAL TOONS
    { name: 'Coal', category: 'normal' },
    { name: 'Cocoa', category: 'normal' },
    { name: 'Eclipse', category: 'normal' },
    { name: 'Eggson', category: 'normal' },
    { name: 'Flyte', category: 'normal' },
    { name: 'Ginger', category: 'normal' },
    { name: 'Ribecca', category: 'normal' },
    { name: 'Rudie', category: 'normal' },
    { name: 'Soulvester', category: 'normal' },

    // MAIN TOONS
    { name: 'Astro', category: 'mains' },
    { name: 'Pebble', category: 'mains' },
    { name: 'Shelly', category: 'mains' },
    { name: 'Sprout', category: 'mains' },
    { name: 'Vee', category: 'mains' },

    // EVENT MAINS
    { name: 'Bassie', category: 'mains' },
    { name: 'Bobette', category: 'mains' },
    { name: 'Gourdy', category: 'mains' },

    // LETHALS
    { name: 'Dandy', category: 'lethals' },
    { name: 'Dessa', category: 'lethals' },
    { name: 'Dioda', category: 'lethals' },
    { name: 'Dyle', category: 'lethals' }
];

// Generate a consistent ID for each Toon.
function makeId(name) {
    return name.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

// Return all 44 cards, whether or not their artwork exists.
function getAllCards() {
    return cards.map(card => ({
        id: `${card.category}:${makeId(card.name)}`,
        name: card.name,
        category: card.category,
        file: path.join(
            cardsFolder,
            card.category,
            `${card.name}.png`
        )
    }));
}

// Use the Toon image, or its category placeholder.
function getCardImage(card) {
    if (fs.existsSync(card.file)) {
        return card.file;
    }

    const placeholder = path.join(
        cardsFolder,
        card.category,
        'placeholder.png'
    );

    if (fs.existsSync(placeholder)) {
        return placeholder;
    }

    throw new Error(
        `Missing image and placeholder for ${card.name}`
    );
}

// Pick a random Toon from a category.
function getRandomCard(category) {
    const availableCards = getAllCards().filter(
        card => card.category === category
    );

    if (availableCards.length === 0) {
        throw new Error(`No cards found in category: ${category}`);
    }

    return availableCards[
        Math.floor(Math.random() * availableCards.length)
    ];
}

module.exports = {
    getAllCards,
    getCardImage,
    getRandomCard
};
