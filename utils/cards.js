
const fs = require('fs');
const path = require('path');

const cardsFolder = path.join(__dirname, '..', 'cards');
const dataFolder = path.join(__dirname, '..', 'data');
const cardsFile = path.join(dataFolder, 'cards.json');

// Generate consistent IDs from card names.
function makeId(name) {
    return name.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

// The original 44 Toons.
const originalCards = [
    // NORMAL
    'Blot', 'Boxten', 'Brightney', 'Brusha',
    'Connie', 'Cosmo', 'Finn', 'Flutter',
    'Gigi', 'Glisten', 'Goob', 'Looey',
    'Poppy', 'Razzle & Dazzle', 'Rodger', 'Scraps',
    'Shrimpo', 'Squirm', 'Teagan', 'Tisha',
    'Toodles', 'Waxwell', 'Yatta',

    // EVENT NORMAL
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

// Initial Full Art cards.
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

// Find a card image, using a placeholder if necessary.
function getCardImage(card) {
    const image = card.file;

    if (image && fs.existsSync(image)) {
        return image;
    }

    const placeholder = card.category === 'special'
        ? path.join(cardsFolder, 'special', 'placeholder.png')
        : path.join(cardsFolder, card.category, 'placeholder.png');

    if (fs.existsSync(placeholder)) {
        return placeholder;
    }

    throw new Error(
        `Missing image and placeholder for ${card.displayName || card.name}`
    );
}

// Pick a random card from a category.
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

// Add a new card to the database.
function addCardDefinition(card) {
    const cards = loadCards();

    const id = card.id || (
        `${card.category}:${makeId(card.name)}`
    );

    if (cards.some(existing => existing.id === id)) {
        throw new Error(`A card with ID ${id} already exists.`);
    }

    const newCard = {
        id,
        name: card.name,
        displayName: card.displayName || card.name,
        category: card.category,
        edition: card.edition || 'standard',
        image: card.image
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
    getCardById,
    addCardDefinition,
    updateCardDefinition,
    removeCardDefinition
};
