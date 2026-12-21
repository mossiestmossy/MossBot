
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  Events
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  throw new Error('Missing Discord environment variables!');
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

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

// Register slash commands
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);

  const commandData = [...client.commands.values()]
    .map(command => command.data.toJSON());

  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    { body: commandData }
  );

  console.log('Slash commands registered!');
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
        name: "Dandy’s World",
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
});

client.login(TOKEN);
