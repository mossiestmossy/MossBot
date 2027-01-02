
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const dataFolder = path.join(root, 'data');
const categoriesFile = path.join(dataFolder, 'categories.json');
const cardsFile = path.join(dataFolder, 'cards.json');
const packsFile = path.join(dataFolder, 'packs.json');

const DEFAULT_BASE_PRICES = {
    normal: 50,
    mains: 275,
    lethals: 1000,
    special: 1250
};

const DEFAULT_CATEGORIES = [
    {
        id: 'normal',
        name: 'Normal',
        colour: '#D5D5D5',
        emoji: '⬜',
        binderSection: 'normal',
        basePrice: 50
    },
    {
        id: 'mains',
        name: 'Mains',
        colour: '#8EC5FF',
        emoji: '🟦',
        binderSection: 'mains',
        basePrice: 275
    },
    {
        id: 'lethals',
        name: 'Lethals',
        colour: '#F08B8B',
        emoji: '🟥',
        binderSection: 'lethals',
        basePrice: 1000
    },
    {
        id: 'special',
        name: 'Special',
        colour: '#F2D06B',
        emoji: '🟨',
        binderSection: 'special',
        basePrice: 1250
    },
    {
        id: 'normaloc',
        name: 'Normal OC',
        colour: '#78A878',
        emoji: '🌿',
        binderSection: 'normal',
        basePrice: 50
    },
    {
        id: 'mainoc',
        name: 'Main OC',
        colour: '#3977D5',
        emoji: '💙',
        binderSection: 'mains',
        basePrice: 275
    },
    {
        id: 'lethaloc',
        name: 'Lethal OC',
        colour: '#D54444',
        emoji: '❤️',
        binderSection: 'lethals',
        basePrice: 1000
    },
    {
        id: 'specialoc',
        name: 'Special OC',
        colour: '#D6A62C',
        emoji: '⭐',
        binderSection: 'special',
        basePrice: 1250
    }
];

const ESSENTIAL_IDS = ['normal', 'mains', 'lethals', 'special'];

function ensureFolder() {
    fs.mkdirSync(dataFolder, { recursive: true });
}

function readJSON(file, fallback) {
    if (!fs.existsSync(file)) return fallback;

    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
        throw new Error(`${path.basename(file)} contains invalid JSON.`);
    }
}

function writeCategories(categories) {
    ensureFolder();

    const temporary = `${categoriesFile}.tmp`;

    fs.writeFileSync(
        temporary,
        JSON.stringify(categories, null, 2)
    );

    fs.renameSync(temporary, categoriesFile);

    return categories;
}

function getDefaultPrice(binderSection) {
    return DEFAULT_BASE_PRICES[binderSection] || 100;
}

function normaliseCategory(category) {
    const binderSection = category.binderSection || category.id;

    return {
        id: category.id,
        name: category.name,
        colour: category.colour || '#D5D5D5',
        emoji: category.emoji || '🎴',
        binderSection,
        basePrice: Number.isSafeInteger(category.basePrice) &&
            category.basePrice > 0
            ? category.basePrice
            : getDefaultPrice(binderSection)
    };
}

function loadCategories() {
    ensureFolder();

    if (!fs.existsSync(categoriesFile)) {
        writeCategories(DEFAULT_CATEGORIES);
        return DEFAULT_CATEGORIES.map(category => ({ ...category }));
    }

    const saved = readJSON(categoriesFile, []);

    if (!Array.isArray(saved)) {
        throw new Error('categories.json must contain an array.');
    }

    const categories = saved.map(normaliseCategory);

    const ids = new Set();

    for (const category of categories) {
        if (!category.id || ids.has(category.id)) {
            throw new Error('Every category must have a unique ID.');
        }

        ids.add(category.id);
    }

    // Add the basePrice field to older category files automatically.
    const changed = categories.some((category, index) =>
        saved[index]?.basePrice !== category.basePrice
    );

    if (changed) {
        writeCategories(categories);
    }

    return categories;
}

function getCategories() {
    return loadCategories();
}

function getCategory(id) {
    return loadCategories().find(category => category.id === id) || null;
}

function categoryExists(id) {
    return Boolean(getCategory(id));
}

function getCategoriesForSection(sectionId) {
    return loadCategories().filter(
        category => category.binderSection === sectionId
    );
}

function getSections() {
    const categories = loadCategories();
    const sectionIds = [...new Set(
        categories.map(category => category.binderSection)
    )];

    return sectionIds.map(sectionId => {
        const sectionCategories = categories.filter(
            category => category.binderSection === sectionId
        );

        const mainCategory = sectionCategories.find(
            category => category.id === sectionId
        ) || sectionCategories[0];

        return {
            id: sectionId,
            name: mainCategory.name,
            colour: mainCategory.colour,
            emoji: mainCategory.emoji,
            categories: sectionCategories
        };
    });
}

function validateId(id) {
    if (
        typeof id !== 'string' ||
        !/^[a-z0-9_-]{2,30}$/.test(id)
    ) {
        throw new Error(
            'Category ID must be 2–30 lowercase letters, numbers, underscores or hyphens.'
        );
    }
}

function validateDetails(details, existingId = null) {
    if (!details || typeof details !== 'object') {
        throw new Error('Category details are required.');
    }

    const name = String(details.name || '').trim();

    if (!name || name.length > 50) {
        throw new Error('Category name must be between 1 and 50 characters.');
    }

    const colour = String(details.colour || '').trim();

    if (!/^#[0-9a-fA-F]{6}$/.test(colour)) {
        throw new Error('Colour must be a valid hex colour, such as #D5D5D5.');
    }

    const emoji = String(details.emoji || '').trim();

    if (!emoji || emoji.length > 32) {
        throw new Error('Please provide a valid category emoji.');
    }

    const binderSection = String(
        details.binderSection || ''
    ).trim().toLowerCase();

    if (!/^[a-z0-9_-]{2,30}$/.test(binderSection)) {
        throw new Error(
            'Binder section must be 2–30 lowercase letters, numbers, underscores or hyphens.'
        );
    }

    const basePrice = details.basePrice === undefined
        ? getDefaultPrice(binderSection)
        : Number(details.basePrice);

    if (
        !Number.isSafeInteger(basePrice) ||
        basePrice < 1 ||
        basePrice > 1000000000
    ) {
        throw new Error(
            'Base price must be a whole number between 1 and 1 billion.'
        );
    }

    return {
        name,
        colour,
        emoji,
        binderSection,
        basePrice
    };
}

function createCategory(details) {
    const id = String(details?.id || '').trim().toLowerCase();

    validateId(id);

    const categories = loadCategories();

    if (categories.some(category => category.id === id)) {
        throw new Error('A category with that ID already exists.');
    }

    const cleaned = validateDetails(details);

    categories.push({
        id,
        ...cleaned
    });

    writeCategories(categories);

    return getCategory(id);
}

function editCategory(id, changes) {
    const categories = loadCategories();
    const index = categories.findIndex(
        category => category.id === id
    );

    if (index === -1) {
        throw new Error('Category not found.');
    }

    if (changes.id !== undefined && changes.id !== id) {
        throw new Error('Category IDs cannot be changed after creation.');
    }

    const current = categories[index];

    const cleaned = validateDetails({
        name: changes.name ?? current.name,
        colour: changes.colour ?? current.colour,
        emoji: changes.emoji ?? current.emoji,
        binderSection: changes.binderSection ?? current.binderSection,
        basePrice: changes.basePrice ?? current.basePrice
    });

    categories[index] = {
        id,
        ...cleaned
    };

    writeCategories(categories);

    return categories[index];
}

function deleteCategory(id) {
    if (ESSENTIAL_IDS.includes(id)) {
        throw new Error('The four default categories cannot be deleted.');
    }

    const categories = loadCategories();
    const category = categories.find(item => item.id === id);

    if (!category) {
        throw new Error('Category not found.');
    }

    const cardsData = readJSON(cardsFile, []);
    const cardList = Array.isArray(cardsData)
        ? cardsData
        : cardsData.cards || [];

    if (cardList.some(card => card.category === id)) {
        throw new Error(
            'This category still has cards assigned to it. Move or delete those cards first.'
        );
    }

    const packsData = readJSON(packsFile, { packs: {} });

    for (const pack of Object.values(packsData.packs || {})) {
        if ((pack.odds || []).some(entry => entry.category === id)) {
            throw new Error(
                `Pack "${pack.name || 'Unknown'}" still uses this category in its odds.`
            );
        }
    }

    const remaining = categories.filter(
        item => item.id !== id
    );

    writeCategories(remaining);

    return true;
}

module.exports = {
    DEFAULT_CATEGORIES,
    DEFAULT_BASE_PRICES,
    ESSENTIAL_IDS,
    loadCategories,
    getCategories,
    getCategory,
    categoryExists,
    getCategoriesForSection,
    getSections,
    createCategory,
    editCategory,
    deleteCategory
};
