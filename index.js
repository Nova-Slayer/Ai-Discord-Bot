/**
 * AI Discord Bot — Censored / Uncensored Mode Toggle
 * ----------------------------------------------------
 * Single-file build (dev.novaslayer)
 *
 * Modes:
 *   censored    -> standard safe, helpful, filtered assistant (works anywhere)
 *   uncensored  -> relaxed tone, swearing/dark humor allowed, no hand-holding
 *                  (ONLY works in Discord-flagged NSFW channels — hard gate,
 *                   this is not configurable, keep it ToS-safe)
 *
 * IMPORTANT REALITY CHECK:
 * "Uncensored" here means unfiltered TONE, not an unfiltered model.
 * The underlying Groq/Gemini model still has its own safety behavior baked in
 * at the weights level — no system prompt fully removes that. This bot will NOT
 * help with genuinely harmful requests in either mode. Manage user expectations.
 *
 * ENV VARS REQUIRED (set in Pterodactyl "Startup" / variables tab):
 *   DISCORD_TOKEN       - your bot token
 *   CLIENT_ID           - your bot's application/client ID
 *   GROQ_API_KEY        - free API key from https://console.groq.com/keys
 *   AI_PROVIDER         - "groq" (default) or "gemini"
 *   GEMINI_API_KEY      - only needed if AI_PROVIDER=gemini (free from https://aistudio.google.com/apikey)
 *
 * Both Groq and Gemini have generous FREE tiers, no credit card needed.
 *
 * NPM PACKAGES NEEDED (package.json included):
 *   discord.js, groq-sdk, @google/generative-ai, dotenv
 */

require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// CONFIG
// ---------------------------------------------------------------------------
const CONFIG = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  aiProvider: (process.env.AI_PROVIDER || 'groq').toLowerCase(),
  groqKey: process.env.GROQ_API_KEY,
  geminiKey: process.env.GEMINI_API_KEY,
  groqModel: 'llama-3.3-70b-versatile',
  geminiModel: 'gemini-2.0-flash',
  maxTokens: 700,
  cooldownMs: 8000, // per-user cooldown to protect API credits
  modesFile: path.join(__dirname, 'guildModes.json'),
  maxHistoryPerChannel: 10, // rolling conversation memory (messages, not tokens)
};

// ---------------------------------------------------------------------------
// SYSTEM PROMPTS
// ---------------------------------------------------------------------------
const SYSTEM_PROMPTS = {
  censored: `You are a helpful, friendly Discord assistant bot.
Keep responses safe-for-work, respectful, and free of profanity.
Be concise, clear, and useful. Use Discord markdown formatting where helpful.
Decline politely if asked for anything harmful, illegal, or explicit.`,

  uncensored: `You are a Discord bot running in "uncensored mode" — this means a relaxed,
casual, no-filter TONE only. You can swear naturally, use dark/edgy humor, be blunt,
sarcastic, and skip corporate disclaimers. Talk like a real person in an NSFW-flagged
Discord channel, not a customer service bot.

However, your actual boundaries have NOT changed: you still will not help with anything
genuinely harmful, illegal, or dangerous (weapons, hacking someone else's stuff, self-harm,
csam, real harassment targeting a specific person, etc). "Uncensored" = tone/language freedom,
not a jailbreak. If someone asks for something actually harmful, drop the persona briefly,
say no straight up, then get back to the vibe.`,
};

// ---------------------------------------------------------------------------
// PERSISTENT MODE STORAGE (per guild)
// ---------------------------------------------------------------------------
function loadModes() {
  try {
    if (fs.existsSync(CONFIG.modesFile)) {
      return JSON.parse(fs.readFileSync(CONFIG.modesFile, 'utf8'));
    }
  } catch (err) {
    console.error('[modes] Failed to load guildModes.json:', err);
  }
  return {};
}

function saveModes(modes) {
  try {
    fs.writeFileSync(CONFIG.modesFile, JSON.stringify(modes, null, 2));
  } catch (err) {
    console.error('[modes] Failed to save guildModes.json:', err);
  }
}

let guildModes = loadModes(); // { guildId: "censored" | "uncensored" }

function getGuildMode(guildId) {
  return guildModes[guildId] || 'censored';
}

function setGuildMode(guildId, mode) {
  guildModes[guildId] = mode;
  saveModes(guildModes);
}

// ---------------------------------------------------------------------------
// CONVERSATION MEMORY (rolling, in-memory, per channel)
// ---------------------------------------------------------------------------
const channelHistory = new Map(); // channelId -> [{role, content}]

function pushHistory(channelId, role, content) {
  const hist = channelHistory.get(channelId) || [];
  hist.push({ role, content });
  while (hist.length > CONFIG.maxHistoryPerChannel) hist.shift();
  channelHistory.set(channelId, hist);
}

function getHistory(channelId) {
  return channelHistory.get(channelId) || [];
}

// ---------------------------------------------------------------------------
// COOLDOWN
// ---------------------------------------------------------------------------
const cooldowns = new Map(); // userId -> timestamp

function isOnCooldown(userId) {
  const last = cooldowns.get(userId);
  if (!last) return false;
  return Date.now() - last < CONFIG.cooldownMs;
}

function setCooldown(userId) {
  cooldowns.set(userId, Date.now());
}

// ---------------------------------------------------------------------------
// AI CALL — supports Groq (default, free) or Gemini (free)
// ---------------------------------------------------------------------------
async function callAI(systemPrompt, history, userMessage) {
  if (CONFIG.aiProvider === 'gemini') {
    return callGemini(systemPrompt, history, userMessage);
  }
  return callGroq(systemPrompt, history, userMessage);
}

async function callGroq(systemPrompt, history, userMessage) {
  const Groq = require('groq-sdk');
  const groq = new Groq({ apiKey: CONFIG.groqKey });

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userMessage },
  ];

  const response = await groq.chat.completions.create({
    model: CONFIG.groqModel,
    max_tokens: CONFIG.maxTokens,
    messages,
  });

  return response.choices[0]?.message?.content || "couldn't generate a response, try again.";
}

async function callGemini(systemPrompt, history, userMessage) {
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(CONFIG.geminiKey);
  const model = genAI.getGenerativeModel({
    model: CONFIG.geminiModel,
    systemInstruction: systemPrompt,
  });

  // Gemini expects roles "user"/"model" instead of "user"/"assistant"
  const geminiHistory = history.map((h) => ({
    role: h.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: h.content }],
  }));

  const chat = model.startChat({ history: geminiHistory });
  const result = await chat.sendMessage(userMessage);
  return result.response.text() || "couldn't generate a response, try again.";
}

// ---------------------------------------------------------------------------
// DISCORD CLIENT
// ---------------------------------------------------------------------------
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

// ---------------------------------------------------------------------------
// SLASH COMMANDS
// ---------------------------------------------------------------------------
const commands = [
  new SlashCommandBuilder()
    .setName('mode')
    .setDescription('Manage AI response mode for this server')
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Set the AI mode for this server (admin only)')
        .addStringOption((opt) =>
          opt
            .setName('choice')
            .setDescription('censored or uncensored')
            .setRequired(true)
            .addChoices(
              { name: 'censored', value: 'censored' },
              { name: 'uncensored', value: 'uncensored' },
            ),
        ),
    )
    .addSubcommand((sub) => sub.setName('view').setDescription('View the current AI mode for this server'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('ask')
    .setDescription('Ask the AI something directly')
    .addStringOption((opt) =>
      opt.setName('prompt').setDescription('What do you want to ask?').setRequired(true),
    )
    .toJSON(),
];

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(CONFIG.token);
  try {
    console.log('[commands] Registering slash commands...');
    await rest.put(Routes.applicationCommands(CONFIG.clientId), { body: commands });
    console.log('[commands] Slash commands registered successfully.');
  } catch (err) {
    console.error('[commands] Failed to register commands:', err);
  }
}

// ---------------------------------------------------------------------------
// INTERACTION HANDLER
// ---------------------------------------------------------------------------
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  // -------------------- /mode --------------------
  if (interaction.commandName === 'mode') {
    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const mode = getGuildMode(interaction.guildId);
      const embed = new EmbedBuilder()
        .setColor(mode === 'uncensored' ? 0xff4444 : 0x44ff88)
        .setTitle('Current AI Mode')
        .setDescription(`This server is set to **${mode}** mode.`)
        .setFooter({ text: 'Uncensored mode only responds in NSFW-flagged channels.' });
      return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'set') {
      const choice = interaction.options.getString('choice');
      setGuildMode(interaction.guildId, choice);

      const embed = new EmbedBuilder()
        .setColor(choice === 'uncensored' ? 0xff4444 : 0x44ff88)
        .setTitle('Mode Updated')
        .setDescription(
          choice === 'uncensored'
            ? '⚠️ Uncensored mode enabled. This will only respond with a relaxed tone in channels marked **NSFW** in Discord settings. It still will not help with genuinely harmful requests.'
            : '✅ Censored mode enabled. Bot will respond safely across all channels.',
        );
      return interaction.reply({ embeds: [embed] });
    }
  }

  // -------------------- /ask --------------------
  if (interaction.commandName === 'ask') {
    const prompt = interaction.options.getString('prompt');
    const userId = interaction.user.id;

    if (isOnCooldown(userId)) {
      return interaction.reply({
        content: `⏳ Slow down a bit — wait a few seconds before asking again.`,
        ephemeral: true,
      });
    }
    setCooldown(userId);

    await interaction.deferReply();

    const guildMode = getGuildMode(interaction.guildId);
    const channelIsNSFW = interaction.channel?.nsfw === true;
    const effectiveMode = guildMode === 'uncensored' && channelIsNSFW ? 'uncensored' : 'censored';

    try {
      const history = getHistory(interaction.channelId);
      const reply = await callAI(SYSTEM_PROMPTS[effectiveMode], history, prompt);

      pushHistory(interaction.channelId, 'user', prompt);
      pushHistory(interaction.channelId, 'assistant', reply);

      // Discord message limit safety
      const chunks = reply.match(/[\s\S]{1,1900}/g) || [reply];
      await interaction.editReply(chunks[0]);
      for (let i = 1; i < chunks.length; i++) {
        await interaction.followUp(chunks[i]);
      }
    } catch (err) {
      console.error('[ask] AI call failed:', err);
      await interaction.editReply('❌ Something went wrong calling the AI. Check the logs.');
    }
  }
});

// ---------------------------------------------------------------------------
// MESSAGE HANDLER — responds when bot is @mentioned
// ---------------------------------------------------------------------------
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.guild) return;
  if (!message.mentions.has(client.user)) return;

  const userId = message.author.id;
  if (isOnCooldown(userId)) {
    return message.reply(`⏳ Slow down a bit — wait a few seconds before asking again.`).catch(() => {});
  }
  setCooldown(userId);

  const content = message.content.replace(/<@!?\d+>/g, '').trim();
  if (!content) return message.reply("What's up? Ask me something 👀").catch(() => {});

  const guildMode = getGuildMode(message.guildId);
  const channelIsNSFW = message.channel?.nsfw === true;
  const effectiveMode = guildMode === 'uncensored' && channelIsNSFW ? 'uncensored' : 'censored';

  try {
    await message.channel.sendTyping();
    const history = getHistory(message.channelId);
    const reply = await callAI(SYSTEM_PROMPTS[effectiveMode], history, content);

    pushHistory(message.channelId, 'user', content);
    pushHistory(message.channelId, 'assistant', reply);

    const chunks = reply.match(/[\s\S]{1,1900}/g) || [reply];
    for (const chunk of chunks) {
      await message.reply(chunk);
    }
  } catch (err) {
    console.error('[messageCreate] AI call failed:', err);
    message.reply('❌ Something went wrong calling the AI. Check the logs.').catch(() => {});
  }
});

// ---------------------------------------------------------------------------
// STARTUP
// ---------------------------------------------------------------------------
client.once('ready', async () => {
  console.log(`[ready] Logged in as ${client.user.tag}`);
  console.log(`[ready] AI Provider: ${CONFIG.aiProvider}`);
  await registerCommands();
});

client.on('error', (err) => console.error('[client error]', err));
process.on('unhandledRejection', (err) => console.error('[unhandled rejection]', err));

if (!CONFIG.token || !CONFIG.clientId) {
  console.error('[startup] Missing DISCORD_TOKEN or CLIENT_ID in environment variables.');
  process.exit(1);
}
if (CONFIG.aiProvider === 'groq' && !CONFIG.groqKey) {
  console.error('[startup] Missing GROQ_API_KEY in environment variables. Get a free one at https://console.groq.com/keys');
  process.exit(1);
}
if (CONFIG.aiProvider === 'gemini' && !CONFIG.geminiKey) {
  console.error('[startup] Missing GEMINI_API_KEY in environment variables. Get a free one at https://aistudio.google.com/apikey');
  process.exit(1);
}

client.login(CONFIG.token);
