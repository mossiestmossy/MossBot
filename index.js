
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  Events
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

const dailyshop = require('./utils/dailyshop');
const announcements = require('./utils/announcements');
const cards = require('./utils/cards');
const weekly = require('./utils/weeklyrewards');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN || !CLIENT_ID) {
  throw new Error('Missing Discord environment variables!');
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

const dataFolder = path.join(__dirname, 'data');

const announcementDateFile = path.join(
  dataFolder,
  'dailyshop-announcements.json'
);

const guildCleanupFile = path.join(
  dataFolder,
  'guild-commands-cleared.json'
);

let announcementRunning = false;

// Toon facts and their source.
// These facts are taken from the publicly accessible Dandy's World Wiki.
const TOON_FACTS = [
  {
    toon: 'Boxten',
    fact: 'Boxten gains 6% more Extraction Speed for every alive Toon in the round, up to a maximum of 48%.',
    source: 'https://dandysworldwiki.org/wiki/abilities/'
  },
  {
    toon: 'Rodger',
    fact: 'Rodger gains twice the Research from Capsules and encountering Twisteds.',
    source: 'https://dandysworldwiki.org/wiki/abilities/'
  },
  {
    toon: 'Vee',
    fact: 'Vee can see the two nearest uncompleted Machines thanks to her passive ability, Camera Hijack.',
    source: 'https://dandysworldwiki.org/wiki/abilities/'
  },
  {
    toon: 'Pebble',
    fact: 'Pebble can sniff out nearby items, causing them to become highlighted.',
    source: 'https://dandysworldwiki.org/wiki/abilities/'
  },
  {
    toon: 'Finn',
    fact: 'Finn receives a Movement Speed boost whenever a Machine is completed.',
    source: 'https://dandysworldwiki.org/wiki/abilities/'
  },
  {
    toon: 'Gigi',
    fact: 'Gigi can grant herself a random item from any tier, including items from Dandy’s Shop.',
    source: 'https://dandysworldwiki.org/wiki/abilities/'
  }
];

// Load command files
client.commands = new Map();

const commandsPath = path.join(__dirname, 'commands');

const commandFiles = fs.readdirSync(commandsPath)
  .filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
  const filePath = path.join(commandsPath, file);
  const command = require(filePath);

  if (!command.data || !command.execute) {
    console.log(`Skipping invalid command: ${file}`);
    continue;
  }

  client.commands.set(command.data.name, command);
}

console.log(`Loaded ${client.commands.size} commands!`);

// Register slash commands globally
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);

  const commandData = [...client.commands.values()]
    .map(command => command.data.toJSON());

  await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    { body: commandData }
  );

  console.log('Global slash commands registered!');
}

// Clear old server-specific commands once
async function clearOldGuildCommands() {
  if (!GUILD_ID) {
    console.log('No GUILD_ID set. Skipping old command cleanup.');
    return;
  }

  fs.mkdirSync(dataFolder, { recursive: true });

  let clearedGuilds = {};

  if (fs.existsSync(guildCleanupFile)) {
    try {
      clearedGuilds = JSON.parse(
        fs.readFileSync(guildCleanupFile, 'utf8')
      );
    } catch {
      console.error('Guild cleanup tracking file is invalid.');
    }
  }

  if (clearedGuilds[GUILD_ID]) {
    console.log('Old server-specific commands were already cleared.');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(TOKEN);

  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    { body: [] }
  );

  clearedGuilds[GUILD_ID] = true;

  fs.writeFileSync(
    guildCleanupFile,
    JSON.stringify(clearedGuilds, null, 2)
  );

  console.log('Old server-specific commands cleared!');
}

// Get announcement dates for each server
function getAnnouncementDates() {
  fs.mkdirSync(dataFolder, { recursive: true });

  if (!fs.existsSync(announcementDateFile)) {
    return {};
  }

  try {
    const data = JSON.parse(
      fs.readFileSync(announcementDateFile, 'utf8')
    );

    return data.announcedDates || {};
  } catch {
    console.error('Daily announcement tracking file is invalid.');
    return {};
  }
}

// Save announcement date for one server
function saveAnnouncementDate(guildId, date) {
  fs.mkdirSync(dataFolder, { recursive: true });

  const dates = getAnnouncementDates();

  dates[guildId] = date;

  const temporaryFile = `${announcementDateFile}.tmp`;

  fs.writeFileSync(
    temporaryFile,
    JSON.stringify({ announcedDates: dates }, null, 2)
  );

  fs.renameSync(temporaryFile, announcementDateFile);
}

// Get the Unix timestamp for midnight UTC on the shop date
function getMidnightTimestamp(dateString) {
  const date = new Date(`${dateString}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime())) {
    const now = new Date();

    return Math.floor(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate()
    ) / 1000);
  }

  return Math.floor(date.getTime() / 1000);
}

// Choose one random Toon fact for today's announcement
function getRandomToonFact() {
  return TOON_FACTS[
    Math.floor(Math.random() * TOON_FACTS.length)
  ];
}

// Build the combined daily announcement
function buildDailyAnnouncement() {
  const shop = dailyshop.getShop();

  if (!shop.items || shop.items.length === 0) {
    throw new Error('Daily Shop has no cards to announce.');
  }

  const schedule = weekly.getSchedule();
  const currentWeek = weekly.getCurrentWeek();

  const todayReward = schedule.days[currentWeek.day];

  if (!todayReward) {
    throw new Error('Could not find today’s Weekly Reward.');
  }

  const fact = getRandomToonFact();

  const shopLines = shop.items.map((item, index) => {
    const card = cards.getCardById(item.cardId);

    const name = card
      ? (card.displayName || card.name)
      : item.cardId;

    return [
      `**${index + 1}. ${name}**`,
      `Price: **${item.price.toLocaleString('en-GB')} MossCoins**`,
      `Stock: **${item.stock}/${item.initialStock}**`
    ].join('\n');
  });

  const midnightTimestamp = getMidnightTimestamp(shop.date);

  const message = [
    '🌞 **A new day has arrived!**',
    '',
    'Remember to claim your daily reward using **/daily**!',
    '',
    '🎁 **Today’s Weekly Reward**',
    `${todayReward.name}: **${weekly.getRewardText(todayReward.reward)}**`,
    '',
    '🌿 **Today’s Daily Shop**',
    `The shop has refreshed for **${shop.date} (UTC)**!`,
    '',
    ...shopLines,
    '',
    '✨ **Daily Toon Fact**',
    `**${fact.toon}:** ${fact.fact}`,
    `[Fact source](${fact.source})`,
    '',
    '⏰ **Daily reset:** 00:00 UTC (<t:' +
      midnightTimestamp +
      ':t>)'
  ];

  return {
    title: '🌿 MossBot Daily Update',
    message: message.join('\n')
  };
}

// Send the combined daily announcement to every configured server
async function announceDailyShop() {
  if (announcementRunning) return;

  announcementRunning = true;

  try {
    const shop = dailyshop.getShop();

    if (!shop.items || shop.items.length === 0) {
      console.log('Daily Shop has no cards to announce.');
      return;
    }

    const config = announcements.readConfig();
    const guilds = Object.keys(config.guilds || {});

    if (guilds.length === 0) {
      console.log('No servers have an announcement channel configured.');
      return;
    }

    const dates = getAnnouncementDates();

    const guildsToAnnounce = guilds.filter(guildId => {
      const channelId = announcements.getChannel(guildId);

      return channelId && dates[guildId] !== shop.date;
    });

    if (guildsToAnnounce.length === 0) {
      return;
    }

    // Build once so every server receives the same daily fact and reward.
    const announcement = buildDailyAnnouncement();

    for (const guildId of guildsToAnnounce) {
      try {
        await announcements.sendAnnouncement(
          client,
          guildId,
          announcement.title,
          announcement.message
        );

        saveAnnouncementDate(guildId, shop.date);

        console.log(
          `Daily update sent to server ${guildId} for ${shop.date}!`
        );
      } catch (error) {
        console.error(
          `Daily announcement failed for server ${guildId}:`,
          error.message
        );
      }
    }

  } catch (error) {
    console.error('Daily announcement failed:', error.message);
  } finally {
    announcementRunning = false;
  }
}

// Handle interactions
client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isModalSubmit()) {
      // Money trading modal
      if (interaction.customId.startsWith('trade_money_modal_')) {
        const tradeCommand = client.commands.get('trade');

        if (tradeCommand?.handleModal) {
          await tradeCommand.handleModal(interaction);
        } else {
          await interaction.reply({
            content: 'The trade form handler is not available.',
            ephemeral: true
          });
        }

        return;
      }

      // Admin panel modals
      const adminCommand = client.commands.get('admin');

      if (adminCommand?.handleModal) {
        await adminCommand.handleModal(interaction);
      } else {
        await interaction.reply({
          content: 'The admin panel form handler is not available yet.',
          ephemeral: true
        });
      }

      return;
    }

    // Handle autocomplete
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);

      if (!command || !command.autocomplete) return;

      try {
        await command.autocomplete(interaction);
      } catch (error) {
        console.error('Autocomplete error:', error);

        if (!interaction.responded) {
          await interaction.respond([]);
        }
      }

      return;
    }

    // Handle slash commands
    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);

    if (!command) return;

    await command.execute(interaction);

  } catch (error) {
    console.error('Interaction error:', error);

    const reply = {
      content: 'Something went wrong while running that interaction!',
      ephemeral: true
    };

    try {
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(reply);
      } else {
        await interaction.reply(reply);
      }
    } catch (replyError) {
      console.error('Could not send error reply:', replyError);
    }
  }
});

// Start bot
client.once(Events.ClientReady, async () => {
  console.log(`MossBot is online as ${client.user.tag}!`);

  client.user.setPresence({
    activities: [
      {
        name: 'Shuffling cards | use /help',
        type: 0
      }
    ],
    status: 'online'
  });

  console.log('MossBot status set!');

  try {
    await registerCommands();
    await clearOldGuildCommands();
  } catch (error) {
    console.error('Command registration or cleanup failed:', error);
  }

  // Try the daily update immediately
  await announceDailyShop();

  // Check every minute for a new UTC Daily Shop
  setInterval(announceDailyShop, 60 * 1000);
});

client.login(TOKEN);
