
const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const weekly = require('../utils/weeklyrewards');

function buildWeeklyMessage(userId) {
    const schedule = weekly.getSchedule(userId);

    const lines = schedule.days.map(day => {
        const reward = weekly.getRewardText(day.reward);
        const claimedText = day.claimed ? ' ✓ Claimed' : '';

        const text = `${day.name} — ${reward}${claimedText}`;

        if (day.status === 'past') {
            return `~~${text}~~`;
        }

        if (day.status === 'today') {
            return `**${text}**`;
        }

        return text;
    });

    const today = schedule.days[schedule.currentDay];
    const alreadyClaimed = today.claimed;

    const embed = new EmbedBuilder()
        .setColor(0x78A878)
        .setTitle('🌿 Weekly Rewards')
        .setDescription(
            lines.join('\n') +
            '\n\n' +
            (alreadyClaimed
                ? '✅ You have already claimed today’s reward!'
                : 'Claim today’s reward below!')
        )
        .setFooter({
            text: `Week starting ${schedule.weekStart} (UTC)`
        });

    const claimButton = new ButtonBuilder()
        .setCustomId(`weekly_claim_${userId}`)
        .setLabel(alreadyClaimed ? 'Already Claimed' : 'Claim')
        .setStyle(ButtonStyle.Success)
        .setDisabled(alreadyClaimed);

    const row = new ActionRowBuilder()
        .addComponents(claimButton);

    return {
        embeds: [embed],
        components: [row]
    };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('weekly')
        .setDescription('View and claim your weekly rewards!'),

    async execute(interaction) {
        const userId = interaction.user.id;

        await interaction.reply({
            ...buildWeeklyMessage(userId)
        });

        const message = await interaction.fetchReply();

        const collector = message.createMessageComponentCollector({
            time: 5 * 60 * 1000,
            filter: i =>
                i.customId === `weekly_claim_${userId}`
        });

        collector.on('collect', async i => {
            try {
                const result = weekly.claimReward(userId);

                if (!result.success) {
                    return i.reply({
                        content: 'You have already claimed today’s reward!',
                        ephemeral: true
                    });
                }

                await i.update({
                    ...buildWeeklyMessage(userId)
                });

                await i.followUp({
                    content: `🎉 You received **${result.rewardText}**!`,
                    ephemeral: true
                });

            } catch (error) {
                console.error('Weekly reward error:', error);

                if (!i.replied && !i.deferred) {
                    await i.reply({
                        content: 'Something went wrong claiming your reward.',
                        ephemeral: true
                    });
                }
            }
        });

        collector.on('end', async () => {
            try {
                await message.edit({
                    components: []
                });
            } catch (error) {
                console.error('Could not close weekly rewards button:', error);
            }
        });
    }
};
