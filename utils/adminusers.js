const USER_ACTIONS = [
    'givecoins',
    'removecoins',
    'setcoins',
    'givecard',
    'removecard',
    'sendgiftuser'
];

function normalise(value) {
    return String(value || '').trim().toLowerCase();
}

async function resolveUser(guild, input) {
    const value = String(input || '').trim();

    if (!value) {
        throw new Error(
            'Enter a Discord username, display name, mention or user ID.'
        );
    }

    const mention = value.match(/^<@!?(\d+)>$/);
    const userId = mention ? mention[1] : value;

    if (/^\d{17,20}$/.test(userId)) {
        if (!guild) {
            return {
                id: userId,
                username: null,
                displayName: null,
                globalName: null
            };
        }

        try {
            const member = await guild.members.fetch(userId);

            return {
                id: member.id,
                username: member.user.username,
                displayName: member.displayName,
                globalName: member.user.globalName || null
            };
        } catch {
            return {
                id: userId,
                username: null,
                displayName: null,
                globalName: null
            };
        }
    }

    if (!guild) {
        throw new Error(
            'Username lookup requires a Discord server. Use a user ID instead.'
        );
    }

    let members;

    try {
        members = await guild.members.search({
            query: value,
            limit: 100
        });
    } catch (error) {
        console.error('Discord member search failed:', error);

        throw new Error(
            'Discord could not search server members. Check the bot permissions or use a Discord user ID.'
        );
    }

    const search = normalise(value);

    const exactMatches = [...members.values()].filter(member => {
        return (
            normalise(member.user.username) === search ||
            normalise(member.displayName) === search ||
            normalise(member.user.globalName) === search
        );
    });

    const uniqueMatches = [
        ...new Map(
            exactMatches.map(member => [member.id, member])
        ).values()
    ];

    if (uniqueMatches.length === 0) {
        throw new Error(
            `No exact username or display-name match was found for "${value}".`
        );
    }

    if (uniqueMatches.length > 1) {
        throw new Error(
            `Multiple players match "${value}". Please use their Discord user ID.`
        );
    }

    const member = uniqueMatches[0];

    return {
        id: member.id,
        username: member.user.username,
        displayName: member.displayName,
        globalName: member.user.globalName || null
    };
}

async function resolveUserId(guild, input) {
    const user = await resolveUser(guild, input);
    return user.id;
}

async function getUserDisplayName(guild, userId) {
    if (!guild) {
        return `<@${userId}>`;
    }

    try {
        const member = await guild.members.fetch(userId);

        return (
            member.displayName ||
            member.user.globalName ||
            member.user.username
        );
    } catch {
        return `<@${userId}>`;
    }
}

async function withResolvedUserId(interaction) {
    if (!interaction.customId?.startsWith('adminmodal_')) {
        return interaction;
    }

    const action = interaction.customId.slice(
        'adminmodal_'.length
    );

    if (!USER_ACTIONS.includes(action)) {
        return interaction;
    }

    let resolvedUser;

    try {
        const input = interaction.fields.getTextInputValue('userId');

        resolvedUser = await resolveUser(
            interaction.guild,
            input
        );
    } catch (error) {
        return new Proxy(interaction, {
            get(target, property) {
                if (property === 'resolutionError') {
                    return error;
                }

                const value = Reflect.get(
                    target,
                    property,
                    target
                );

                return typeof value === 'function'
                    ? value.bind(target)
                    : value;
            }
        });
    }

    const originalFields = interaction.fields;

    const fieldsProxy = new Proxy(originalFields, {
        get(target, property) {
            if (property === 'getTextInputValue') {
                return id => {
                    if (id === 'userId') {
                        return resolvedUser.id;
                    }

                    return target.getTextInputValue(id);
                };
            }

            const value = Reflect.get(
                target,
                property,
                target
            );

            return typeof value === 'function'
                ? value.bind(target)
                : value;
        }
    });

    return new Proxy(interaction, {
        get(target, property) {
            if (property === 'fields') {
                return fieldsProxy;
            }

            if (property === 'resolvedUser') {
                return resolvedUser;
            }

            if (property === 'resolutionError') {
                return null;
            }

            const value = Reflect.get(
                target,
                property,
                target
            );

            return typeof value === 'function'
                ? value.bind(target)
                : value;
        }
    });
}

module.exports = {
    resolveUser,
    resolveUserId,
    getUserDisplayName,
    withResolvedUserId
};