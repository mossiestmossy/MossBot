
async function resolveUserId(guild, input) {
    const value = String(input || '').trim();

    if (!value) {
        throw new Error('Enter a Discord username or user ID.');
    }

    // Keep supporting Discord IDs.
    const id = value.replace(/^<@!?(\d+)>$/, '$1');

    if (/^\d{17,20}$/.test(id)) {
        return id;
    }

    if (!guild) {
        throw new Error('Username lookup is only available inside a server. Use a Discord user ID instead.');
    }

    let matches;

    try {
        matches = await guild.members.search({
            query: value,
            limit: 10
        });
    } catch {
        throw new Error('Could not search server members. Try using their Discord user ID.');
    }

    const exactMatches = [...matches.values()].filter(member =>
        member.user.username.toLowerCase() === value.toLowerCase() ||
        member.displayName.toLowerCase() === value.toLowerCase()
    );

    if (exactMatches.length === 0) {
        throw new Error(`Couldn't find an exact match for "${value}" in this server.`);
    }

    if (exactMatches.length > 1) {
        throw new Error(
            `More than one member matches "${value}". Please use their Discord user ID.`
        );
    }

    return exactMatches[0].id;
}

module.exports = {
    resolveUserId
};
