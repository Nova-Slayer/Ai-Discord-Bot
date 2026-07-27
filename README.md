# 🤖 AI Mode Discord Bot

A lightweight, fast, and customizable Discord AI bot built with **discord.js**. It supports **Groq** and **Google Gemini**, offers per-server AI mode switching, conversation memory, slash commands, and safe or relaxed chat modes for an enhanced Discord experience.

---

## ✨ Features

- ⚡ Fast AI-powered responses
- 🧠 Supports Groq & Google Gemini
- 🔄 Switch AI provider using environment variables
- 💬 Per-channel conversation memory
- 🛡️ Safe (Censored) mode
- 🌙 Relaxed (Uncensored Tone) mode for NSFW channels
- 🎯 Slash Commands
- 👥 Per-server AI mode storage
- ⏱️ Built-in cooldown protection
- 📦 Lightweight and easy to customize
- 🚀 Deploy on Pterodactyl, VPS, Railway, Render, or any Node.js host

---

## 📦 Requirements

- Node.js 18 or newer
- Discord Bot Token
- Discord Client ID
- Groq API Key or Google Gemini API Key

---

## 🚀 Installation

```bash
git clone https://github.com/yourusername/ai-mode-discord-bot.git

cd ai-mode-discord-bot

npm install

npm start
```

---

## 🔑 Environment Variables

Create a `.env` file in the project root.

```env
DISCORD_TOKEN=YOUR_DISCORD_TOKEN
CLIENT_ID=YOUR_CLIENT_ID

AI_PROVIDER=groq

GROQ_API_KEY=YOUR_GROQ_API_KEY

# Required only if using Gemini
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
```

### Supported Providers

- `groq`
- `gemini`

---

## 📂 Project Structure

```
.
├── index.js
├── package.json
├── .env
├── guildModes.json
└── README.md
```

---

## ⚠️ About Relaxed Mode

The Relaxed (Uncensored Tone) mode is intended **only for Discord NSFW channels**.

It changes the style and tone of responses while still respecting the safety policies of the underlying AI provider. It does **not** bypass model restrictions.

---

## 🛠️ Built With

- discord.js
- Groq SDK
- Google Generative AI
- dotenv
- Node.js

---

## 📄 License

This project is licensed under the **MIT License**.

---

## 🤝 Contributing

Contributions are welcome!

If you find a bug or have an idea for a new feature, feel free to open an Issue or submit a Pull Request.

---

## 🌐 Community

Join the **Nova Slayer** Discord community for support, updates, and discussions.

**Discord:** https://discord.gg/VTU9XYJeqR

---

# ❤️ Made By Nova Slayer
