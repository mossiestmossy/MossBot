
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

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

if (!TOKEN || !CLIENT_ID) {
  throw new Error('Missing Discord environment variables!');
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

// Daily Shop announcement tracking
const dataFolder = path.join(__dirname, 'data');
const announcementDateFile = path.join(
  dataFolder,
  'dailyshop-announcements.json'
);

let announcementRunning = false;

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
    console.error('Daily Shop announcement tracking file is invalid.');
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

// Build and send the Daily Shop announcement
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

    const lines = shop.items.map((item, index) => {
      const card = cards.getCardById(item.cardId);

      const name = card
        ? (card.displayName || card.name)
        : item.cardId;

      return [
        `**${index + 1}. ${name}**`,
        `Price: **${item.price.toLocaleString('en-GB')} coins**`,
        `Stock: **${item.stock}/${item.initialStock}**`
      ].join('\n');
    });

    const message = [
      `The Daily Shop has refreshed for **${shop.date} (UTC)**!`,
      '',
      ...lines
    ].join('\n\n');

    for (const guildId of guilds) {
      const channelId = announcements.getChannel(guildId);

      if (!channelId) continue;

      const dates = getAnnouncementDates();

      if (dates[guildId] === shop.date) {
        continue;
      }

      try {
        await announcements.sendAnnouncement(
          client,
          guildId,
          '🌿 Daily Shop is Here!',
          message
        );

        saveAnnouncementDate(guildId, shop.date);

        console.log(
          `Daily Shop announcement sent to server ${guildId} for ${shop.date}!`
        );
      } catch (error) {
        console.error(
          `Daily Shop announcement failed for server ${guildId}:`,
          error.message
        );
      }
    }

  } catch (error) {
    console.error('Daily Shop announcement failed:', error.message);
  } finally {
    announcementRunning = false;
  }
}

// Handle interactions
client.on(Events.InteractionCreate, async interaction => {
  try {
    // Handle modal submissions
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

  // Set MossBot's Discord presence
  client.user.setPresence({
    activities: [
      {
        name: "Shuffling cards | use /help",
        type: 0
      }
    ],
    status: 'online'
  });

  console.log('MossBot status set to Playing Dandy’s World!');

  try {
    await registerCommands();
  } catch (error) {
    console.error('Command registration failed:', error);
  }

  // Try the Daily Shop announcement immediately
  await announceDailyShop();

  // Check every minute for a new UTC Daily Shop
  setInterval(announceDailyShop, 60 * 1000);
});

client.login(TOKEN);
