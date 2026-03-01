# Telegram Bot Integration Setup Guide

This guide walks you through setting up Telegram Bot integration to quickly add income, expenses, and todos directly from Telegram.

## Prerequisites

1. A Telegram account
2. A Telegram bot created via BotFather
3. Supabase project with edge functions enabled

## Shared Bot Mode (Recommended for SaaS)

Your SaaS uses **one shared Telegram bot**. Users do **not** create their own bots.

Admin manages the bot + webhook, and each user links their Telegram chat to their account using a **link code**.

## Admin Setup (one-time)

### 1) Create the shared bot

1. Open Telegram and search for [@BotFather](https://t.me/BotFather)
2. Send `/newbot`
3. Copy the bot token

### 2) Configure Supabase secrets

In Supabase Dashboard → Project Settings → Edge Functions → Secrets, set:

```bash
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
TELEGRAM_WEBHOOK_SECRET=some-random-secret-string
```

### 3) Deploy the shared webhook function

```bash
supabase functions deploy telegram-webhook-shared
```

### 4) Set the Telegram webhook (shared bot)

Set webhook to your function endpoint:

```bash
curl -X POST "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://YOUR_PROJECT_REF.supabase.co/functions/v1/telegram-webhook-shared",
    "secret_token": "YOUR_TELEGRAM_WEBHOOK_SECRET"
  }'
```

Replace:
- `YOUR_PROJECT_REF` with your Supabase project ref
- `YOUR_TELEGRAM_WEBHOOK_SECRET` with the same `TELEGRAM_WEBHOOK_SECRET` you set in secrets

## User Setup

### 1) Generate a link code

1. Go to **Settings → Integrations**
2. Click **Generate Link Code**

### 2) Link Telegram chat

1. Open Telegram and message the shared bot
2. Send: `/link <code>`
3. Then send `/start` to open the menu

---

## Legacy Mode: Per-user bots (optional)

If you previously used “each user connects their own bot”, that flow is now deprecated in favor of the shared bot.

## Step 1: Create Telegram Bot

1. Open Telegram and search for [@BotFather](https://t.me/BotFather)
2. Start a chat with BotFather
3. Send the command `/newbot`
4. Follow the prompts:
   - Choose a name for your bot (e.g., "My Finance Bot")
   - Choose a username (must end in "bot", e.g., "myfinance_bot")
5. BotFather will provide you with a **bot token** (looks like: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)
6. **Save this token** - you'll need it in the next step

## Step 2: Connect Bot in Settings

1. Go to **Settings** → **Integrations** tab
2. Paste your bot token in the "Bot Token" field
3. Click **Connect**
4. You'll see a **Link Code** displayed (e.g., `ABC123XYZ456`)
5. **Copy this code** - you'll need it to link your chat

## Step 3: Link Your Chat

1. Open Telegram and start a chat with your bot (search for `@your_bot_username`)
2. Send the command: `/link <your_code>`
   - Example: `/link ABC123XYZ456`
3. The bot will respond with: "✅ Linked successfully!"
4. Your chat is now linked and ready to use

## Step 4: Use Commands / Buttons

Once linked, you can use the following commands in your Telegram chat:

## Step 4 (Recommended): Use Buttons (Better UX)

After linking, send `/start` to open the **button menu**. From there you can:

- Tap **➕ Income** → bot asks amount → choose currency → optional notes → **Confirm**
- Tap **➕ Income** → bot asks amount → choose currency → **choose client (optional)** → **choose payment method** → optional notes → **Confirm**
- Tap **➖ Expense** → bot asks amount → choose currency → choose category → description → **Confirm**
- Tap **✅ Todo** → bot asks title → **Confirm**
- Tap **📊 Report** → month-to-date summary

You can tap **✖ Cancel** anytime to exit a flow.

### Add Income
```
/income <amount> [currency] [notes]
```
Examples:
- `/income 1000 EGP Payment from client`
- `/income 500 USD`
- `/income 2000`

### Add Expense
```
/expense <amount> [currency] [category] [description]
```
Examples:
- `/expense 50 USD tools Figma subscription`
- `/expense 200 EGP subscriptions Netflix`
- `/expense 100`

### Add Todo
```
/todo <title>
```
Examples:
- `/todo Follow up with client`
- `/todo Review monthly report`
- `/todo Call accountant`

### View Report
```
/report
```
Shows month-to-date summary:
- Total income
- Total expenses
- Net amount
- Todo statistics

### Get Help
```
/help
```
Shows all available commands

### Show Menu
```
/start
```
Shows the button-based menu (recommended).

## How It Works

1. **Connection**: Your bot token is encrypted and stored securely in the database
2. **Webhook**: Telegram sends updates directly to your Supabase Edge Function
3. **Chat Linking**: Only the chat you link can use commands (security)
4. **Data Storage**: Commands create entries in your income, expenses, and todos tables

## Security Features

- **Encrypted Storage**: Bot tokens are encrypted using pgcrypto before storage
- **Chat Isolation**: Only the linked chat ID can send commands
- **Webhook Secret**: Each connection has a unique secret for webhook verification
- **Link Code Expiry**: Link codes expire after 24 hours
- **RLS Policies**: Database rows are isolated per user (Row Level Security)

## Troubleshooting

### "Invalid bot token"
- Make sure you copied the entire token from BotFather
- Check for extra spaces or characters
- Verify the token hasn't been revoked (create a new bot if needed)

### "Connection not found or invalid"
- Make sure you're using the correct connection
- Try disconnecting and reconnecting your bot

### "This chat is not linked"
- You need to link your chat first using `/link <code>`
- Generate a new link code in Settings → Integrations if yours expired
- Make sure you're messaging the correct bot

### "Link code has expired"
- Link codes expire after 24 hours
- Go to Settings → Integrations and click "Generate Link Code"
- Use the new code with `/link <new_code>`

### Bot not responding
- Check that the webhook was set successfully (check connection status)
- Verify your bot token is still valid
- Try disconnecting and reconnecting

### Commands not working
- Make sure your chat is linked (check connection status)
- Verify you're using the correct bot
- Check that the command format is correct (use `/help` for reference)

## Regenerating Link Code

If you need to link a different chat or your code expired:

1. Go to **Settings** → **Integrations**
2. Click **Generate Link Code**
3. Copy the new code
4. Send `/link <new_code>` to your bot

**Note**: Regenerating a link code will unlink the previous chat.

## Disconnecting Your Bot

To disconnect your bot:

1. Go to **Settings** → **Integrations**
2. Click **Disconnect**
3. Confirm the action

This will:
- Remove the webhook from Telegram
- Clear the stored bot token
- Unlink your chat

## Data Privacy

- All bot tokens are encrypted at rest
- Only you can access your own connections (RLS)
- Commands only work from your linked chat
- No data is shared between users

## Next Steps

- Add more commands (suggestions welcome!)
- Set up automatic reminders
- Add support for recurring expenses
- Integrate with other platforms

## Support

If you encounter issues not covered here:
1. Check the browser console for errors
2. Verify your Supabase edge functions are deployed
3. Ensure your database schema is up to date
4. Contact support with error details
