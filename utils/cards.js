
const fs = require('node:fs');
const path = require('node:path');

const categories = require('./categories');

const cardsFolder = path.join(__dirname, '..', 'cards');
const dataFolder = path.join(__dirname, '..', 'data');
const cardsFile = path.join(dataFolder, 'cards.json');

// Generate consistent IDs from card names.
function makeId(name) {
    return String(name).toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

// The original 44 Toons.
const originalCards = [
    'Blot', 'Boxten', 'Brightney', 'Brusha',
    'Connie', 'Cosmo', 'Finn', 'Flutter',
    'Gigi', 'Glisten', 'Goob', 'Looey',
    'Poppy', 'Razzle & Dazzle', 'Rodger', 'Scraps',
    'Shrimpo', 'Squirm', 'Teagan', 'Tisha',
    'Toodles', 'Waxwell', 'Yatta',
    'Coal', 'Cocoa', 'Eclipse', 'Eggson',
    'Flyte', 'Ginger', 'Ribecca', 'Rudie',
    'Soulvester'
].map(name => ({
    id: `normal:${makeId(name)}`,
    name,
    displayName: name,
    category: 'normal',
    edition: 'standard',
    image: `normal/${name}.png`
}));

const mainCards = [
    'Astro', 'Pebble', 'Shelly', 'Sprout',
    'Vee', 'Bassie', 'Bobette', 'Gourdy'
].map(name => ({
    id: `mains:${makeId(name)}`,
    name,
    displayName: name,
    category: 'mains',
    edition: 'standard',
    image: `mains/${name}.png`
}));

const lethalCards = [
    'Dandy', 'Dessa', 'Dioda', 'Dyle'
].map(name => ({
    id: `lethals:${makeId(name)}`,
    name,
    displayName: name,
    category: 'lethals',
    edition: 'standard',
    image: `lethals/${name}.png`
}));

const specialCards = [
    'Dessa',
    'Dioda',
    'Brightney',
    'Vee',
    'Finn + Shrimpo',
    'Astro'
].map(name => ({
    id: `special:${makeId(name)}_fullart`,
    name,
    displayName: `${name} (Full Art)`,
    category: 'special',
    edition: 'fullart',
    image: `special/fullart/${name}.png`
}));

const starterCards = [
    ...originalCards,
    ...mainCards,
    ...lethalCards,
    ...specialCards
];

// Save the card database.
function saveCards(cards) {
    fs.mkdirSync(dataFolder, { recursive: true });

    const tempFile = `${cardsFile}.tmp`;

    fs.writeFileSync(
        tempFile,
        JSON.stringify(cards, null, 2)
    );

    fs.renameSync(tempFile, cardsFile);
}

// Check that a category exists.
function validateCategory(category) {
    const result = categories.getCategory(category);

    if (!result) {
        throw new Error(`Unknown card category: ${category}`);
    }

    return result;
}

// Load the database, creating it if necessary.
function loadCards() {
    fs.mkdirSync(dataFolder, { recursive: true });

    if (!fs.existsSync(cardsFile)) {
        saveCards(starterCards);
    }

    const contents = fs.readFileSync(cardsFile, 'utf8').trim();

    if (!contents) {
        saveCards(starterCards);
        return starterCards;
    }

    let cards;

    try {
        cards = JSON.parse(contents);
    } catch {
        throw new Error(
            'cards.json contains invalid JSON. Please repair it before starting MossBot.'
        );
    }

    if (!Array.isArray(cards)) {
        throw new Error('cards.json must contain a JSON array.');
    }

    if (cards.length === 0) {
        saveCards(starterCards);
        return starterCards;
    }

    for (const card of cards) {
        if (!card.id || !card.name || !card.category || !card.image) {
            throw new Error('A card in cards.json is missing required fields.');
        }

        validateCategory(card.category);
    }

    return cards;
}

// Return every registered card.
function getAllCards() {
    return loadCards().map(card => ({
        ...card,
        file: path.join(cardsFolder, card.image)
    }));
}

// Find a card using its unique ID.
function getCardById(id) {
    return getAllCards().find(card => card.id === id) || null;
}

// Find a card image, using category and section placeholders.
function getCardImage(card) {
    const image = card.file || path.join(cardsFolder, card.image);

    if (image && fs.existsSync(image)) {
        return image;
    }

    const category = validateCategory(card.category);

    const placeholderPaths = [
        path.join(cardsFolder, category.id, 'placeholder.png'),
        path.join(cardsFolder, category.binderSection, 'placeholder.png'),
        path.join(cardsFolder, 'placeholder.png')
    ];

    for (const placeholder of placeholderPaths) {
        if (fs.existsSync(placeholder)) {
            return placeholder;
        }
    }

    throw new Error(
        `Missing image and placeholder for ${card.displayName || card.name}`
    );
}

// Pick a random card from a category.
function getRandomCard(category) {
    validateCategory(category);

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

// Get cards belonging to a category.
function getCardsByCategory(category) {
    validateCategory(category);

    return getAllCards().filter(
        card => card.category === category
    );
}

// Get cards belonging to a Binder section.
function getCardsBySection(sectionId) {
    const sectionCategories = categories.getCategoriesForSection(sectionId);
    const categoryIds = new Set(
        sectionCategories.map(category => category.id)
    );

    return getAllCards().filter(
        card => categoryIds.has(card.category)
    );
}

// Add a new card to the database.
function addCardDefinition(card) {
    const cards = loadCards();

    if (!card || !card.name || !card.category) {
        throw new Error('Card name and category are required.');
    }

    const name = String(card.name).trim();

    if (!name) {
        throw new Error('Card name cannot be empty.');
    }

    validateCategory(card.category);

    const id = card.id || (
        `${card.category}:${makeId(name)}`
    );

    if (cards.some(existing => existing.id === id)) {
        throw new Error(`A card with ID ${id} already exists.`);
    }

    const newCard = {
        id,
        name,
        displayName: card.displayName || name,
        category: card.category,
        edition: card.edition || 'standard',
        image: card.image || `${card.category}/placeholder.png`
    };

    cards.push(newCard);
    saveCards(cards);

    return newCard;
}

// Update an existing card.
function updateCardDefinition(id, changes) {
    const cards = loadCards();
    const index = cards.findIndex(card => card.id === id);

    if (index === -1) {
        throw new Error('Card not found.');
    }

    if (
        changes.category !== undefined &&
        changes.category !== cards[index].category
    ) {
        validateCategory(changes.category);
    }

    cards[index] = {
        ...cards[index],
        ...changes,
        id: cards[index].id
    };

    saveCards(cards);

    return cards[index];
}

// Remove a card from the database.
function removeCardDefinition(id) {
    const cards = loadCards();
    const updatedCards = cards.filter(card => card.id !== id);

    if (updatedCards.length === cards.length) {
        return false;
    }

    saveCards(updatedCards);
    return true;
}

module.exports = {
    getAllCards,
    getCardImage,
    getRandomCard,
    getCardsByCategory,
    getCardsBySection,
    getCardById,
    addCardDefinition,
    updateCardDefinition,
    removeCardDefinition
};
