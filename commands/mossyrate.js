
const { SlashCommandBuilder } = require('discord.js');

const responses = {
    0: [
        "0/10. At least you tried..",
        "Mossy regrets witnessing this. 0/10.",
        "Never show me this again. 0/10."
    ],
    1: ["Oh dear. 1/10.", "Absolutely not. 1/10."],
    2: ["I'll give it a 2/10... generously.", "Not looking too good. 2/10."],
    3: ["A questionable 3/10.", "I'm not impressed. 3/10."],
    4: ["Slightly below average. 4/10.", "Hmm. 4/10."],
    5: ["Perfectly average. 5/10.", "A solidly mediocre 5/10."],
    6: ["Not bad! 6/10.", "Pretty decent. 6/10."],
    7: ["Actually pretty good! 7/10.", "A respectable 7/10."],
    8: ["OHH, I like this! 8/10.", "I approve. 8/10."],
    9: ["AMAZING. 9/10.", "Almost perfect! 9/10."],
    10: ["PERFECTION. 10/10.", "My favourite. 10/10."],
    11: [
        "HOW IS THIS EVEN POSSIBLE. 11/10.",
        "I am beyond impressed. 11/10.",
        "BRAVO. 11/10."
    ],
    100: [
        "THE GREATEST THING TO EVER EXIST. 100/10.",
        "Holy.. 100/10.",
        "THERE ARE NO WORDS. 100/10.",
        "100/10. THIS IS ART."
    ]
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('mossyrate')
        .setDescription('Let Mossy rate something!')
        .addStringOption(option =>
            option.setName('thing')
                .setDescription('What should Mossy rate?')
                .setRequired(true)
        ),

    async execute(interaction) {
        const thing = interaction.options.getString('thing');

        const possibleRatings = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 100];
        const rating = possibleRatings[
            Math.floor(Math.random() * possibleRatings.length)
        ];

        const options = responses[rating];
        const response = options[
            Math.floor(Math.random() * options.length)
        ];

        await interaction.reply({
            content: `**${thing}**\n\n${response}`
        });
    }
};
